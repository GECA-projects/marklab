import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { invalidateDataCaches } from "@/lib/cache/server-cache";
import { slugifyId } from "@/lib/auth/teacher-scope";
import { isDistributionVisibleToStudent } from "@/lib/data/activity-store";
import { getAdminDb } from "@/lib/firebase/admin";
import { uploadPrivatePdf } from "@/lib/storage/pdf-storage";
import { validatePdfBytes } from "@/lib/validation/phase3";
import type {
  Activity,
  ActivityDistribution,
  StudentEnrollment,
  Submission,
  SubmissionRevision,
} from "@/types/domain";

export async function POST(request: Request) {
  const auth = await requireApiAuth(["student"], { request, rateLimitTier: "upload" });
  if (!auth.ok) return auth.response;

  try {
    const formData = await request.formData();
    const distributionId = String(formData.get("distributionId") ?? "").trim();
    const file = formData.get("file");

    if (!distributionId) {
      return NextResponse.json(
        { error: "Missing distributionId." },
        { status: 400 },
      );
    }
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select a PDF file to upload." },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const pdfCheck = validatePdfBytes(buffer, file.name, file.type);
    if (!pdfCheck.ok) {
      return NextResponse.json({ error: pdfCheck.error }, { status: 400 });
    }

    const db = getAdminDb();
    const [distSnap, enrollmentsSnap] = await Promise.all([
      db.collection("activityDistributions").doc(distributionId).get(),
      db
        .collection("studentEnrollments")
        .where("studentId", "==", auth.session.uid)
        .where("status", "==", "active")
        .get(),
    ]);

    if (!distSnap.exists) {
      return NextResponse.json(
        { error: "Assigned work distribution not found." },
        { status: 404 },
      );
    }

    const distribution = {
      id: distSnap.id,
      ...distSnap.data(),
    } as ActivityDistribution;

    const enrollments = enrollmentsSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as StudentEnrollment,
    );
    const matchingEnrollment = enrollments.find((e) =>
      isDistributionVisibleToStudent(distribution, e),
    );

    if (!matchingEnrollment) {
      return NextResponse.json(
        {
          error:
            "Forbidden: this assignment or practical is not assigned to your enrollment/batch.",
        },
        { status: 403 },
      );
    }

    const actSnap = await db
      .collection("activities")
      .doc(distribution.activityId)
      .get();
    if (!actSnap.exists || actSnap.data()?.status !== "active") {
      return NextResponse.json(
        { error: "This activity is no longer active." },
        { status: 404 },
      );
    }
    const activity = { id: actSnap.id, ...actSnap.data() } as Activity;

    const stored = await uploadPrivatePdf(
      `submissions/${activity.subjectOfferingId}/${distribution.id}/${auth.session.uid}/${file.name}`,
      buffer,
    );

    const now = new Date().toISOString();
    const submissionId = slugifyId(distribution.id, auth.session.uid);
    const subRef = db.collection("submissions").doc(submissionId);
    const existingSubSnap = await subRef.get();

    const existingSub = existingSubSnap.exists
      ? (existingSubSnap.data() as Submission)
      : null;

    const prevRevNum = existingSub?.latestRevisionNumber ?? 0;
    const nextRevNum = prevRevNum + 1;
    const revisionId = `${submissionId}-r${nextRevNum}`;

    const revision: SubmissionRevision = {
      id: revisionId,
      submissionId,
      activityId: activity.id,
      distributionId: distribution.id,
      studentId: auth.session.uid,
      revisionNumber: nextRevNum,
      fileName: file.name,
      fileSizeBytes: stored.sizeBytes,
      blobPathname: stored.pathname,
      uploadedAt: now,
      uploadedByUid: auth.session.uid,
    };

    const existingActiveApprovalsSnap = await db
      .collection("approvals")
      .where("submissionId", "==", submissionId)
      .where("state", "==", "active")
      .get();

    const existingActiveCertsSnap =
      activity.type === "practical"
        ? await db
            .collection("indexCertifications")
            .where("subjectOfferingId", "==", activity.subjectOfferingId)
            .where("studentId", "==", auth.session.uid)
            .where("state", "==", "active")
            .get()
        : null;

    const hadPriorApproval =
      !existingActiveApprovalsSnap.empty ||
      Boolean(existingSub?.activeApprovalId) ||
      existingSub?.status === "completed";

    const submission: Submission = {
      id: submissionId,
      activityId: activity.id,
      distributionId: distribution.id,
      tenantId: activity.tenantId,
      departmentId: activity.departmentId,
      subjectOfferingId: activity.subjectOfferingId,
      classId: activity.classId,
      ...(distribution.batchId
        ? { batchId: distribution.batchId }
        : { batchId: matchingEnrollment.batchId }),
      activityType: activity.type,
      studentId: auth.session.uid,
      latestRevisionId: revisionId,
      latestRevisionNumber: nextRevNum,
      status: nextRevNum > 1 ? "resubmitted" : "submitted",
      submittedAt: now,
      updatedAt: now,
      latestEvaluationDecision: null,
      latestEvaluationFeedback: null,
      latestEvaluationMarks: null,
      latestLabVerified: null,
      activeApprovalId: null,
      approvedRevisionId: null,
      approvedRevisionNumber: null,
      approvedAt: null,
      approvalDate: null,
      priorApprovalInvalidatedAt: hadPriorApproval
        ? now
        : (existingSub?.priorApprovalInvalidatedAt ?? null),
    };

    const batch = db.batch();
    batch.set(db.collection("submissionRevisions").doc(revisionId), revision);
    batch.set(subRef, submission, { merge: true });

    for (const appDoc of existingActiveApprovalsSnap.docs) {
      batch.set(
        appDoc.ref,
        {
          state: "superseded",
          supersededAt: now,
          supersededByRevisionId: revisionId,
        },
        { merge: true },
      );
    }

    if (existingActiveCertsSnap) {
      for (const certDoc of existingActiveCertsSnap.docs) {
        batch.set(certDoc.ref, { state: "superseded" }, { merge: true });
      }
    }

    if (hadPriorApproval) {
      const auditId = `audit-${revisionId}-superseded`;
      batch.set(db.collection("auditEvents").doc(auditId), {
        id: auditId,
        action: "submission_revision_invalidated_approval",
        actorUid: auth.session.uid,
        actorName: auth.session.displayName,
        tenantId: activity.tenantId,
        departmentId: activity.departmentId,
        targetType: "submission",
        targetId: submissionId,
        metadata: {
          newRevisionId: revisionId,
          newRevisionNumber: nextRevNum,
          supersededCount: existingActiveApprovalsSnap.size,
        },
        createdAt: now,
      });
    }

    await batch.commit();
    invalidateDataCaches();

    return NextResponse.json(
      { ok: true, submission, revision },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to upload PDF submission.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
