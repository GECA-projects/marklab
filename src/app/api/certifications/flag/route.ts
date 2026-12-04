import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { invalidateDataCaches } from "@/lib/cache/server-cache";
import {
  authorizeIndexCertificationActor,
  checkPracticalIndexCertificationEligibility,
} from "@/lib/certification/eligibility";
import { loadStudentOfferingIndexDetail } from "@/lib/data/certification-store";
import { getAdminDb } from "@/lib/firebase/admin";
import { flagIncompleteIndexSchema } from "@/lib/validation/phase5";
import type {
  AuditEvent,
  CertificationDelegation,
  IncompleteIndexFlag,
} from "@/types/domain";

export async function POST(request: Request) {
  const auth = await requireApiAuth(["hod", "admin", "pa"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const raw = await request.json();
    const parsed = flagIncompleteIndexSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid incomplete-flag request.",
        },
        { status: 400 },
      );
    }

    const detail = await loadStudentOfferingIndexDetail(
      parsed.data.subjectOfferingId,
      parsed.data.studentId,
    );
    if (!detail) {
      return NextResponse.json(
        { error: "Student offering enrollment not found." },
        { status: 404 },
      );
    }

    const db = getAdminDb();
    const delegationsSnap = await db
      .collection("certificationDelegations")
      .where("departmentId", "==", detail.department.id)
      .where("status", "==", "active")
      .get();

    const activeDelegations = delegationsSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as CertificationDelegation,
    );
    const authResult = authorizeIndexCertificationActor({
      session: auth.session,
      departmentId: detail.department.id,
      activeDelegations,
    });
    if (!authResult.ok) {
      return NextResponse.json({ error: authResult.error }, { status: 403 });
    }

    const eligibility = checkPracticalIndexCertificationEligibility(detail.rows);
    if (eligibility.eligible) {
      return NextResponse.json(
        { error: "All practicals are already completed for this student." },
        { status: 400 },
      );
    }

    const now = new Date().toISOString();
    const flagId = `flag-${crypto.randomUUID().slice(0, 12)}`;
    const missingTitles = eligibility.missingPracticals.map(
      (m) => `P${m.practicalNumber}: ${m.title} (${m.reason})`,
    );
    const message =
      parsed.data.message?.trim() ||
      `Cannot certify ${detail.student.displayName} (${detail.enrollment.rollNo}) yet — remaining practical(s) need completion/approval before HOD sign-off.`;

    const flag: IncompleteIndexFlag = {
      id: flagId,
      tenantId: detail.tenant.id,
      departmentId: detail.department.id,
      subjectOfferingId: detail.offering.id,
      subjectName: `${detail.subject.shortName} (${detail.subject.code})`,
      classId: detail.academicClass.id,
      className: detail.academicClass.name,
      batchId: detail.batch.id,
      batchName: detail.batch.name,
      studentId: detail.student.uid,
      studentName: detail.student.displayName,
      rollNo: detail.enrollment.rollNo,
      missingPracticalTitles: missingTitles,
      targetTeacherIds: detail.targetTeacherIds,
      flaggedByUid: auth.session.uid,
      flaggedByRole: authResult.actorRole,
      message,
      status: "open",
      resolvedAt: null,
      createdAt: now,
    };

    const auditId = `audit-${flagId}`;
    const auditEvent: AuditEvent = {
      id: auditId,
      action: "index_incomplete_flagged",
      actorUid: auth.session.uid,
      actorName: auth.session.displayName,
      tenantId: detail.tenant.id,
      departmentId: detail.department.id,
      targetType: "incomplete_flag",
      targetId: flagId,
      metadata: {
        studentId: detail.student.uid,
        subjectOfferingId: detail.offering.id,
        missingCount: missingTitles.length,
      },
      createdAt: now,
    };

    await Promise.all([
      db.collection("incompleteIndexFlags").doc(flagId).set(flag),
      db.collection("auditEvents").doc(auditId).set(auditEvent),
    ]);

    invalidateDataCaches();
    return NextResponse.json({ ok: true, flag }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to notify teacher.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
