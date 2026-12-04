import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { invalidateDataCaches } from "@/lib/cache/server-cache";
import { loadTeacherScopedOfferings } from "@/lib/data/academic-store";
import { loadTeacherEvaluationContext } from "@/lib/data/evaluation-store";
import {
  canTeacherEvaluateSubmission,
  validateEvaluationPreconditions,
} from "@/lib/evaluation/approval-logic";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  evaluateSubmissionSchema,
  formatApprovalDate,
} from "@/lib/validation/phase4";
import type {
  Activity,
  ActivityDistribution,
  ApprovalRecord,
  AuditEvent,
  Submission,
  SubmissionRevision,
  TeacherSignatureProfile,
} from "@/types/domain";

export async function GET() {
  const auth = await requireApiAuth(["teacher", "hod"]);
  if (!auth.ok) return auth.response;

  const context = await loadTeacherEvaluationContext(auth.session.uid);
  return NextResponse.json(context);
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["teacher", "hod"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const raw = await request.json();
    const parsed = evaluateSubmissionSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid evaluation payload.",
        },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const [subSnap, revSnap, sigSnap, scopedOfferings] = await Promise.all([
      db.collection("submissions").doc(parsed.data.submissionId).get(),
      db.collection("submissionRevisions").doc(parsed.data.revisionId).get(),
      db
        .collection("teacherSignatureProfiles")
        .doc(auth.session.uid)
        .get(),
      loadTeacherScopedOfferings(auth.session.uid),
    ]);

    if (!subSnap.exists) {
      return NextResponse.json(
        { error: "Submission record not found." },
        { status: 404 },
      );
    }
    if (!revSnap.exists) {
      return NextResponse.json(
        { error: "Submission revision not found." },
        { status: 404 },
      );
    }

    const submission = { id: subSnap.id, ...subSnap.data() } as Submission;
    const revision = { id: revSnap.id, ...revSnap.data() } as SubmissionRevision;

    if (
      revision.submissionId !== submission.id ||
      submission.latestRevisionId !== revision.id
    ) {
      return NextResponse.json(
        {
          error:
            "This revision is outdated or does not match the student's latest uploaded revision. Refresh and review the latest revision.",
        },
        { status: 409 },
      );
    }

    const [actSnap, distSnap] = await Promise.all([
      db.collection("activities").doc(submission.activityId).get(),
      db
        .collection("activityDistributions")
        .doc(submission.distributionId)
        .get(),
    ]);

    if (!actSnap.exists || actSnap.data()?.status !== "active") {
      return NextResponse.json(
        { error: "Activity is no longer active." },
        { status: 404 },
      );
    }
    if (!distSnap.exists || distSnap.data()?.status !== "active") {
      return NextResponse.json(
        { error: "Distribution record is no longer active." },
        { status: 404 },
      );
    }

    const activity = { id: actSnap.id, ...actSnap.data() } as Activity;
    const distribution = {
      id: distSnap.id,
      ...distSnap.data(),
    } as ActivityDistribution;

    const allocations = scopedOfferings.map((o) => o.allocation);
    const scopeCheck = canTeacherEvaluateSubmission({
      allocations,
      teacherId: auth.session.uid,
      activity,
      distribution,
      submission,
    });
    if (!scopeCheck.ok) {
      return NextResponse.json({ error: scopeCheck.error }, { status: 403 });
    }

    const signatureProfile =
      sigSnap.exists && sigSnap.data()?.status === "active"
        ? ({ id: sigSnap.id, ...sigSnap.data() } as TeacherSignatureProfile)
        : null;

    const preconditionCheck = validateEvaluationPreconditions({
      activity,
      decision: parsed.data.decision,
      labVerified: parsed.data.labVerified,
      signatureProfile,
    });
    if (!preconditionCheck.ok) {
      return NextResponse.json(
        { error: preconditionCheck.error },
        { status: 400 },
      );
    }

    const now = new Date().toISOString();
    const feedback = parsed.data.feedback?.trim() || null;
    const normalizedMarks =
      activity.type === "theory" &&
      parsed.data.marks !== undefined &&
      parsed.data.marks !== "" &&
      parsed.data.marks !== null
        ? Number(parsed.data.marks)
        : null;

    const existingActiveApprovalsSnap = await db
      .collection("approvals")
      .where("submissionId", "==", submission.id)
      .where("state", "==", "active")
      .get();

    const writeBatch = db.batch();

    for (const prevDoc of existingActiveApprovalsSnap.docs) {
      writeBatch.set(
        prevDoc.ref,
        {
          state: "superseded",
          supersededAt: now,
          supersededByRevisionId: revision.id,
        },
        { merge: true },
      );
    }

    if (parsed.data.decision === "completed") {
      const approvalId = `apr-${crypto.randomUUID().slice(0, 12)}`;
      const approvalDate = formatApprovalDate(now);

      const approval: ApprovalRecord = {
        id: approvalId,
        submissionId: submission.id,
        revisionId: revision.id,
        revisionNumber: revision.revisionNumber,
        activityId: activity.id,
        distributionId: distribution.id,
        tenantId: submission.tenantId,
        departmentId: submission.departmentId,
        subjectOfferingId: submission.subjectOfferingId,
        classId: submission.classId,
        ...(submission.batchId ? { batchId: submission.batchId } : {}),
        activityType: activity.type,
        studentId: submission.studentId,
        approvedByUid: auth.session.uid,
        approvedByName: auth.session.displayName,
        approvedAt: now,
        approvalDate,
        state: "active",
        ...(activity.type === "practical" && activity.requiresLabVerification
          ? { labVerified: Boolean(parsed.data.labVerified) }
          : {}),
        ...(feedback ? { remarks: feedback } : {}),
        ...(normalizedMarks !== null ? { marks: normalizedMarks } : {}),
        ...(activity.type === "practical" && signatureProfile
          ? {
              signatureVersion: signatureProfile.version,
              signatureBlobPathname: signatureProfile.blobPathname,
              signatureMimeType: signatureProfile.mimeType,
              signatureLabel: signatureProfile.label,
            }
          : {}),
      };

      const updatedSubmissionFields: Partial<Submission> = {
        status: "completed",
        updatedAt: now,
        latestEvaluationDecision: "completed",
        latestEvaluationFeedback: feedback,
        latestEvaluationMarks: normalizedMarks,
        latestLabVerified:
          activity.type === "practical" && activity.requiresLabVerification
            ? Boolean(parsed.data.labVerified)
            : null,
        latestEvaluatedByUid: auth.session.uid,
        latestEvaluatedByName: auth.session.displayName,
        latestEvaluatedAt: now,
        latestEvaluatedRevisionId: revision.id,
        activeApprovalId: approvalId,
        approvedRevisionId: revision.id,
        approvedRevisionNumber: revision.revisionNumber,
        approvedAt: now,
        approvalDate,
        priorApprovalInvalidatedAt: null,
      };

      const auditId = `audit-${approvalId}`;
      const auditEvent: AuditEvent = {
        id: auditId,
        action: "submission_approved",
        actorUid: auth.session.uid,
        actorName: auth.session.displayName,
        tenantId: submission.tenantId,
        departmentId: submission.departmentId,
        targetType: "approval",
        targetId: approvalId,
        metadata: {
          submissionId: submission.id,
          revisionId: revision.id,
          revisionNumber: revision.revisionNumber,
          activityType: activity.type,
          approvalDate,
        },
        createdAt: now,
      };

      writeBatch.set(db.collection("approvals").doc(approvalId), approval);
      writeBatch.set(subSnap.ref, updatedSubmissionFields, { merge: true });
      writeBatch.set(db.collection("auditEvents").doc(auditId), auditEvent);

      await writeBatch.commit();
      invalidateDataCaches();

      return NextResponse.json({
        ok: true,
        decision: "completed",
        approvalId,
        approvalDate,
        revisionId: revision.id,
      });
    }

    // Request Corrections
    const updatedSubmissionFields: Partial<Submission> = {
      status: "needs_correction",
      updatedAt: now,
      latestEvaluationDecision: "needs_correction",
      latestEvaluationFeedback: feedback,
      latestEvaluationMarks: normalizedMarks,
      latestLabVerified:
        activity.type === "practical" && activity.requiresLabVerification
          ? Boolean(parsed.data.labVerified)
          : null,
      latestEvaluatedByUid: auth.session.uid,
      latestEvaluatedByName: auth.session.displayName,
      latestEvaluatedAt: now,
      latestEvaluatedRevisionId: revision.id,
      activeApprovalId: null,
      approvedRevisionId: null,
      approvedRevisionNumber: null,
      approvedAt: null,
      approvalDate: null,
    };

    const auditId = `audit-corr-${crypto.randomUUID().slice(0, 12)}`;
    const auditEvent: AuditEvent = {
      id: auditId,
      action: "submission_correction_requested",
      actorUid: auth.session.uid,
      actorName: auth.session.displayName,
      tenantId: submission.tenantId,
      departmentId: submission.departmentId,
      targetType: "submission",
      targetId: submission.id,
      metadata: {
        revisionId: revision.id,
        revisionNumber: revision.revisionNumber,
        activityType: activity.type,
      },
      createdAt: now,
    };

    writeBatch.set(subSnap.ref, updatedSubmissionFields, { merge: true });
    writeBatch.set(db.collection("auditEvents").doc(auditId), auditEvent);
    await writeBatch.commit();
    invalidateDataCaches();

    return NextResponse.json({
      ok: true,
      decision: "needs_correction",
      revisionId: revision.id,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Evaluation update failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
