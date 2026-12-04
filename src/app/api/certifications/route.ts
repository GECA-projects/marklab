import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { invalidateDataCaches } from "@/lib/cache/server-cache";
import {
  authorizeIndexCertificationActor,
  checkPracticalIndexCertificationEligibility,
  validateHodSignatureForCertification,
} from "@/lib/certification/eligibility";
import {
  loadCertificationWorkspaceContext,
  loadStudentOfferingIndexDetail,
} from "@/lib/data/certification-store";
import { getAdminDb } from "@/lib/firebase/admin";
import { formatApprovalDate } from "@/lib/validation/phase4";
import { certifyIndexSchema } from "@/lib/validation/phase5";
import type {
  AuditEvent,
  CertificationDelegation,
  HodSignatureProfile,
  IndexCertification,
  IndexCertificationSnapshotRow,
} from "@/types/domain";

export async function GET() {
  const auth = await requireApiAuth(["hod", "admin", "pa"]);
  if (!auth.ok) return auth.response;

  const context = await loadCertificationWorkspaceContext(auth.session);
  return NextResponse.json(context);
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["hod", "admin", "pa"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const raw = await request.json();
    const parsed = certifyIndexSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid certification request.",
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
    const [delegationsSnap, hodSigSnap, openFlagsSnap] = await Promise.all([
      db
        .collection("certificationDelegations")
        .where("departmentId", "==", detail.department.id)
        .where("status", "==", "active")
        .get(),
      db.collection("hodSignatureProfiles").doc(detail.department.id).get(),
      db
        .collection("incompleteIndexFlags")
        .where("subjectOfferingId", "==", detail.offering.id)
        .where("studentId", "==", detail.student.uid)
        .where("status", "==", "open")
        .get(),
    ]);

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

    const hodSignature =
      hodSigSnap.exists && hodSigSnap.data()?.status === "active"
        ? ({ id: hodSigSnap.id, ...hodSigSnap.data() } as HodSignatureProfile)
        : null;

    const sigCheck = validateHodSignatureForCertification(hodSignature);
    if (!sigCheck.ok) {
      return NextResponse.json({ error: sigCheck.error }, { status: 400 });
    }

    const eligibility = checkPracticalIndexCertificationEligibility(detail.rows);
    if (!eligibility.eligible) {
      const missingList = eligibility.missingPracticals
        .map((m) => `P${m.practicalNumber} (${m.reason})`)
        .join(", ");
      return NextResponse.json(
        {
          error:
            eligibility.totalPracticals === 0
              ? "Cannot certify an index with zero published practicals."
              : `Incomplete practical index (${eligibility.completedCount}/${eligibility.totalPracticals} completed). Missing/unapproved: ${missingList}. Flag the practical teacher to review before certifying.`,
          eligibility,
        },
        { status: 409 },
      );
    }

    const approvalByActivity = new Map(
      detail.rawActiveApprovals.map((a) => [a.activityId, a]),
    );
    const snapshots: IndexCertificationSnapshotRow[] = detail.rows.map((row) => {
      const app = approvalByActivity.get(row.activity.id)!;
      return {
        activityId: row.activity.id,
        practicalNumber: row.activity.practicalNumber ?? 1,
        title: row.activity.title,
        ...(row.distribution.labDate ? { labDate: row.distribution.labDate } : {}),
        approvalId: app.id,
        revisionId: app.revisionId,
        revisionNumber: app.revisionNumber,
        approvalDate: app.approvalDate,
        approvedByName: app.approvedByName,
      };
    });

    const now = new Date().toISOString();
    const certificationDate = formatApprovalDate(now);
    const certId = `cert-${crypto.randomUUID().slice(0, 12)}`;
    const verificationId = `ML-${new Date(now).getUTCFullYear()}-${crypto
      .randomBytes(3)
      .toString("hex")
      .toUpperCase()}`;

    const certification: IndexCertification = {
      id: certId,
      verificationId,
      tenantId: detail.tenant.id,
      departmentId: detail.department.id,
      academicSessionId: detail.academicSession.id,
      subjectOfferingId: detail.offering.id,
      classId: detail.academicClass.id,
      batchId: detail.batch.id,
      studentId: detail.student.uid,
      studentName: detail.student.displayName,
      rollNo: detail.enrollment.rollNo,
      certifiedAs: "HOD",
      certifiedDisplayLabel: `Certified by HOD (${detail.department.shortCode})`,
      certifiedAt: now,
      certificationDate,
      actorUid: auth.session.uid,
      actorName: auth.session.displayName,
      actorRole: authResult.actorRole,
      delegationId: authResult.delegationId,
      hodSignatureVersion: hodSignature!.version,
      hodSignatureBlobPathname: hodSignature!.blobPathname,
      hodSignatureMimeType: hodSignature!.mimeType,
      hodSignatureLabel: hodSignature!.label,
      totalPracticals: eligibility.totalPracticals,
      completedCount: eligibility.completedCount,
      approvalSnapshots: snapshots,
      state: "active",
      createdAt: now,
    };

    const writeBatch = db.batch();
    if (detail.activeCert) {
      writeBatch.set(
        db.collection("indexCertifications").doc(detail.activeCert.id),
        { state: "superseded" },
        { merge: true },
      );
    }
    for (const flagDoc of openFlagsSnap.docs) {
      writeBatch.set(
        flagDoc.ref,
        { status: "resolved", resolvedAt: now },
        { merge: true },
      );
    }

    const auditId = `audit-${certId}`;
    const auditEvent: AuditEvent = {
      id: auditId,
      action: "index_certified",
      actorUid: auth.session.uid,
      actorName: auth.session.displayName,
      tenantId: detail.tenant.id,
      departmentId: detail.department.id,
      targetType: "certification",
      targetId: certId,
      metadata: {
        verificationId,
        studentId: detail.student.uid,
        subjectOfferingId: detail.offering.id,
        actorRole: authResult.actorRole,
        delegationId: authResult.delegationId,
        certificationDate,
      },
      createdAt: now,
    };

    writeBatch.set(
      db.collection("indexCertifications").doc(certId),
      certification,
    );
    writeBatch.set(db.collection("auditEvents").doc(auditId), auditEvent);
    await writeBatch.commit();
    invalidateDataCaches();

    return NextResponse.json(
      {
        ok: true,
        certification: {
          id: certification.id,
          verificationId: certification.verificationId,
          certifiedAs: certification.certifiedAs,
          certifiedDisplayLabel: certification.certifiedDisplayLabel,
          certificationDate: certification.certificationDate,
          pdfUrl: `/api/files/index-pdf?offeringId=${encodeURIComponent(detail.offering.id)}&studentId=${encodeURIComponent(detail.student.uid)}`,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to certify index.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
