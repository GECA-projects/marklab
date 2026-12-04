import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { invalidateDataCaches } from "@/lib/cache/server-cache";
import {
  canTeacherAccessBatch,
  canTeacherAccessOfferingComponent,
  slugifyId,
} from "@/lib/auth/teacher-scope";
import { loadTeacherScopedOfferings } from "@/lib/data/academic-store";
import { loadTeacherPublishingContext } from "@/lib/data/activity-store";
import { getAdminDb } from "@/lib/firebase/admin";
import { uploadPrivatePdf } from "@/lib/storage/pdf-storage";
import {
  createPracticalActivitySchema,
  createTheoryActivitySchema,
  updateActivitySchema,
  validatePdfBytes,
} from "@/lib/validation/phase3";
import type { Activity, ActivityDistribution, Batch } from "@/types/domain";

export async function GET() {
  const auth = await requireApiAuth(["teacher", "hod"]);
  if (!auth.ok) return auth.response;

  const context = await loadTeacherPublishingContext(auth.session.uid);
  return NextResponse.json(context);
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["teacher", "hod"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    let rawPayload: unknown;
    let attachmentFile: File | null = null;

    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const payloadStr = String(formData.get("payload") ?? "");
      rawPayload = JSON.parse(payloadStr);
      const fileField = formData.get("attachment");
      if (fileField instanceof File && fileField.size > 0) {
        attachmentFile = fileField;
      }
    } else {
      rawPayload = await request.json();
    }

    const type =
      typeof rawPayload === "object" && rawPayload !== null && "type" in rawPayload
        ? (rawPayload as { type: unknown }).type
        : undefined;

    if (type !== "theory" && type !== "practical") {
      return NextResponse.json(
        { error: "Activity type must be theory or practical." },
        { status: 400 },
      );
    }

    const parsed =
      type === "theory"
        ? createTheoryActivitySchema.safeParse(rawPayload)
        : createPracticalActivitySchema.safeParse(rawPayload);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid activity payload.",
        },
        { status: 400 },
      );
    }

    const scopedOfferings = await loadTeacherScopedOfferings(auth.session.uid);
    const allocations = scopedOfferings.map((o) => o.allocation);

    if (
      !canTeacherAccessOfferingComponent(
        allocations,
        auth.session.uid,
        parsed.data.subjectOfferingId,
        parsed.data.type,
      )
    ) {
      return NextResponse.json(
        {
          error: `Forbidden: you do not have an active ${parsed.data.type} allocation for this subject offering.`,
        },
        { status: 403 },
      );
    }

    const offeringItem = scopedOfferings.find(
      (o) =>
        o.offering.id === parsed.data.subjectOfferingId &&
        o.allocation.component === parsed.data.type,
    )!;

    let attachmentMeta:
      | {
          attachmentPathname: string;
          attachmentFileName: string;
          attachmentSizeBytes: number;
        }
      | undefined;

    if (attachmentFile) {
      const buffer = Buffer.from(await attachmentFile.arrayBuffer());
      const check = validatePdfBytes(
        buffer,
        attachmentFile.name,
        attachmentFile.type,
      );
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      const stored = await uploadPrivatePdf(
        `activities/${offeringItem.offering.id}/${attachmentFile.name}`,
        buffer,
      );
      attachmentMeta = {
        attachmentPathname: stored.pathname,
        attachmentFileName: attachmentFile.name,
        attachmentSizeBytes: stored.sizeBytes,
      };
    }

    const db = getAdminDb();
    const now = new Date().toISOString();
    const activityId = `${parsed.data.type}-${crypto.randomUUID().slice(0, 12)}`;

    if (parsed.data.type === "theory") {
      if (
        parsed.data.audienceType === "students" &&
        parsed.data.targetStudentIds.length === 0
      ) {
        return NextResponse.json(
          { error: "Select at least one target student." },
          { status: 400 },
        );
      }

      const activity: Activity = {
        id: activityId,
        tenantId: offeringItem.offering.tenantId,
        departmentId: offeringItem.offering.departmentId,
        academicSessionId: offeringItem.offering.academicSessionId,
        classId: offeringItem.offering.classId,
        subjectOfferingId: offeringItem.offering.id,
        type: "theory",
        title: parsed.data.title,
        instructions: parsed.data.instructions,
        purpose: parsed.data.purpose,
        ...(attachmentMeta ?? {}),
        createdByUid: auth.session.uid,
        status: "active",
        createdAt: now,
        updatedAt: now,
      };

      const distId = `${activityId}-dist`;
      const distribution: ActivityDistribution = {
        id: distId,
        activityId,
        tenantId: activity.tenantId,
        departmentId: activity.departmentId,
        subjectOfferingId: activity.subjectOfferingId,
        classId: activity.classId,
        audienceType: parsed.data.audienceType,
        ...(parsed.data.audienceType === "students"
          ? { targetStudentIds: parsed.data.targetStudentIds }
          : {}),
        dueAt: parsed.data.dueAt,
        status: "active",
        createdAt: now,
        updatedAt: now,
      };

      await Promise.all([
        db.collection("activities").doc(activityId).set(activity),
        db.collection("activityDistributions").doc(distId).set(distribution),
      ]);

      return NextResponse.json(
        { ok: true, activity, distributions: [distribution] },
        { status: 201 },
      );
    }

    // Practical creation: validate each batch belongs to class & teacher's batch scope
    const batchesSnap = await db
      .collection("batches")
      .where("classId", "==", offeringItem.offering.classId)
      .where("status", "==", "active")
      .get();
    const classBatchesMap = new Map(
      batchesSnap.docs.map((d) => [d.id, { id: d.id, ...d.data() } as Batch]),
    );

    const matchingAllocations = allocations.filter(
      (a) =>
        a.subjectOfferingId === offeringItem.offering.id &&
        a.component === "practical",
    );

    for (const b of parsed.data.batches) {
      if (!classBatchesMap.has(b.batchId)) {
        return NextResponse.json(
          { error: `Batch (${b.batchId}) does not belong to this class.` },
          { status: 400 },
        );
      }
      if (!matchingAllocations.some((a) => canTeacherAccessBatch(a, b.batchId))) {
        return NextResponse.json(
          { error: `Forbidden: you are not allocated to batch ${b.batchId}.` },
          { status: 403 },
        );
      }
    }

    const activity: Activity = {
      id: activityId,
      tenantId: offeringItem.offering.tenantId,
      departmentId: offeringItem.offering.departmentId,
      academicSessionId: offeringItem.offering.academicSessionId,
      classId: offeringItem.offering.classId,
      subjectOfferingId: offeringItem.offering.id,
      type: "practical",
      title: parsed.data.title,
      instructions: parsed.data.instructions,
      practicalNumber: parsed.data.practicalNumber,
      requiresLabVerification: parsed.data.requiresLabVerification,
      ...(attachmentMeta ?? {}),
      createdByUid: auth.session.uid,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    const distributions: ActivityDistribution[] = parsed.data.batches.map(
      (b) => ({
        id: slugifyId(activityId, b.batchId),
        activityId,
        tenantId: activity.tenantId,
        departmentId: activity.departmentId,
        subjectOfferingId: activity.subjectOfferingId,
        classId: activity.classId,
        audienceType: "batch",
        batchId: b.batchId,
        labDate: b.labDate,
        dueAt: b.dueAt,
        status: "active",
        createdAt: now,
        updatedAt: now,
      }),
    );

    await Promise.all([
      db.collection("activities").doc(activityId).set(activity),
      ...distributions.map((dist) =>
        db.collection("activityDistributions").doc(dist.id).set(dist),
      ),
    ]);

    invalidateDataCaches();
    return NextResponse.json(
      { ok: true, activity, distributions },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to publish activity.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(["teacher", "hod"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = updateActivitySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const db = getAdminDb();
    const actRef = db.collection("activities").doc(input.id);
    const actSnap = await actRef.get();
    if (!actSnap.exists) {
      return NextResponse.json(
        { error: "Activity not found." },
        { status: 404 },
      );
    }

    const activity = { id: actSnap.id, ...actSnap.data() } as Activity;
    const scopedOfferings = await loadTeacherScopedOfferings(auth.session.uid);
    const allocations = scopedOfferings.map((o) => o.allocation);

    if (
      !canTeacherAccessOfferingComponent(
        allocations,
        auth.session.uid,
        activity.subjectOfferingId,
        activity.type,
      )
    ) {
      return NextResponse.json(
        { error: "Forbidden: you cannot edit this activity." },
        { status: 403 },
      );
    }

    const now = new Date().toISOString();
    const actUpdates: Record<string, unknown> = { updatedAt: now };
    if (input.title !== undefined) actUpdates.title = input.title;
    if (input.instructions !== undefined)
      actUpdates.instructions = input.instructions;
    if (input.purpose !== undefined) actUpdates.purpose = input.purpose;
    if (input.practicalNumber !== undefined)
      actUpdates.practicalNumber = input.practicalNumber;
    if (input.requiresLabVerification !== undefined)
      actUpdates.requiresLabVerification = input.requiresLabVerification;
    if (input.status !== undefined) actUpdates.status = input.status;

    await actRef.update(actUpdates);

    const distSnap = await db
      .collection("activityDistributions")
      .where("activityId", "==", activity.id)
      .get();

    if (input.status === "inactive") {
      await Promise.all(
        distSnap.docs.map((d) =>
          d.ref.update({ status: "inactive", updatedAt: now }),
        ),
      );
    } else if (activity.type === "theory") {
      const distDoc = distSnap.docs[0];
      if (distDoc) {
        const distUpdates: Record<string, unknown> = { updatedAt: now };
        if (input.dueAt !== undefined) distUpdates.dueAt = input.dueAt;
        if (input.audienceType !== undefined)
          distUpdates.audienceType = input.audienceType;
        if (input.targetStudentIds !== undefined)
          distUpdates.targetStudentIds = input.targetStudentIds;
        await distDoc.ref.update(distUpdates);
      }
    } else if (activity.type === "practical" && input.batches) {
      const existingByBatch = new Map(
        distSnap.docs.map((d) => [
          (d.data() as ActivityDistribution).batchId ?? d.id,
          d,
        ]),
      );
      const nextBatchIds = new Set(input.batches.map((b) => b.batchId));

      await Promise.all([
        ...input.batches.map(async (b) => {
          const existing = existingByBatch.get(b.batchId);
          if (existing) {
            await existing.ref.update({
              labDate: b.labDate,
              dueAt: b.dueAt,
              status: "active",
              updatedAt: now,
            });
          } else {
            const distId = slugifyId(activity.id, b.batchId);
            const newDist: ActivityDistribution = {
              id: distId,
              activityId: activity.id,
              tenantId: activity.tenantId,
              departmentId: activity.departmentId,
              subjectOfferingId: activity.subjectOfferingId,
              classId: activity.classId,
              audienceType: "batch",
              batchId: b.batchId,
              labDate: b.labDate,
              dueAt: b.dueAt,
              status: "active",
              createdAt: now,
              updatedAt: now,
            };
            await db.collection("activityDistributions").doc(distId).set(newDist);
          }
        }),
        ...distSnap.docs
          .filter((d) => {
            const bId = (d.data() as ActivityDistribution).batchId;
            return bId && !nextBatchIds.has(bId);
          })
          .map((d) => d.ref.update({ status: "inactive", updatedAt: now })),
      ]);
    }

    invalidateDataCaches();
    return NextResponse.json({ ok: true, id: activity.id });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update activity.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
