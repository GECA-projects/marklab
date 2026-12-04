import { canTeacherAccessBatch } from "@/lib/auth/teacher-scope";
import {
  loadStudentScopedEnrollments,
  loadTeacherScopedOfferings,
  type ScopedTeacherOfferingItem,
} from "@/lib/data/academic-store";
import { isDistributionVisibleToStudent } from "@/lib/data/activity-store";
import { resolveCurrentActiveApproval } from "@/lib/evaluation/approval-logic";
import { cachedAsync } from "@/lib/cache/server-cache";
import { fetchDocsByIds, queryFieldIn } from "@/lib/data/firestore-helpers";
import { getAdminDb } from "@/lib/firebase/admin";
import type {
  Activity,
  ActivityDistribution,
  ApprovalRecord,
  Batch,
  IndexCertification,
  StudentEnrollment,
  Submission,
  SubmissionRevision,
  TeacherSignatureProfile,
  UserProfile,
} from "@/types/domain";

export interface PublicApprovalView {
  id: string;
  submissionId: string;
  revisionId: string;
  revisionNumber: number;
  approvedByUid: string;
  approvedByName: string;
  approvedAt: string;
  approvalDate: string;
  labVerified?: boolean;
  remarks?: string;
  marks?: number | null;
  signatureUrl?: string;
  signatureLabel?: string;
}

export function toPublicApprovalView(
  approval: ApprovalRecord | undefined,
): PublicApprovalView | undefined {
  if (!approval) return undefined;
  return {
    id: approval.id,
    submissionId: approval.submissionId,
    revisionId: approval.revisionId,
    revisionNumber: approval.revisionNumber,
    approvedByUid: approval.approvedByUid,
    approvedByName: approval.approvedByName,
    approvedAt: approval.approvedAt,
    approvalDate: approval.approvalDate,
    labVerified: approval.labVerified,
    remarks: approval.remarks,
    marks: approval.marks ?? null,
    signatureUrl: approval.signatureBlobPathname
      ? `/api/files/approval-signature/${approval.id}`
      : undefined,
    signatureLabel: approval.signatureLabel,
  };
}

export interface PracticalIndexRow {
  activity: Activity;
  distribution: ActivityDistribution;
  submission?: Submission;
  latestRevision?: SubmissionRevision;
  activeApproval?: PublicApprovalView;
  priorApprovalInvalidated: boolean;
  canApproveInRow: boolean;
}

export interface SubjectPracticalIndexView {
  subjectOfferingId: string;
  subjectName: string;
  subjectShortName: string;
  subjectCode: string;
  classId: string;
  className: string;
  semesterLabel: string;
  academicSessionName: string;
  departmentName: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  rollNo: string;
  batchId: string;
  batchName: string;
  totalPracticals: number;
  completedCount: number;
  rows: PracticalIndexRow[];
  activeCertification?: {
    id: string;
    verificationId: string;
    certifiedAs: "HOD";
    certifiedDisplayLabel: string;
    certificationDate: string;
    hodSignatureUrl: string;
    hodSignatureLabel: string;
  } | null;
}

function toPublicCertView(cert: IndexCertification | undefined) {
  if (!cert || cert.state !== "active") return null;
  return {
    id: cert.id,
    verificationId: cert.verificationId,
    certifiedAs: "HOD" as const,
    certifiedDisplayLabel: cert.certifiedDisplayLabel,
    certificationDate: cert.certificationDate,
    hodSignatureUrl: `/api/files/certification-signature/${cert.id}`,
    hodSignatureLabel: cert.hodSignatureLabel,
  };
}

export interface TeacherEvaluationQueueItem {
  submission: Submission;
  activity: Activity;
  distribution: ActivityDistribution;
  subjectName: string;
  subjectShortName: string;
  subjectCode: string;
  className: string;
  studentName: string;
  studentEmail: string;
  rollNo: string;
  batchName?: string;
  latestRevision?: SubmissionRevision;
  revisions: SubmissionRevision[];
  activeApproval?: PublicApprovalView;
  priorApprovalInvalidated: boolean;
}

export interface TeacherEvaluationContext {
  signatureProfile: {
    label: string;
    mode: "draw" | "upload";
    version: number;
    updatedAt: string;
    previewUrl: string;
  } | null;
  offerings: ScopedTeacherOfferingItem[];
  queueItems: TeacherEvaluationQueueItem[];
  practicalIndexes: SubjectPracticalIndexView[];
}

export async function loadTeacherEvaluationContext(
  teacherId: string,
): Promise<TeacherEvaluationContext> {
  return cachedAsync(`teacher-evaluations:${teacherId}`, 20_000, async () => {
    const db = getAdminDb();
  const [offerings, sigSnap] = await Promise.all([
    loadTeacherScopedOfferings(teacherId),
    db.collection("teacherSignatureProfiles").doc(teacherId).get(),
  ]);

  const rawSig =
    sigSnap.exists && sigSnap.data()?.status === "active"
      ? ({ id: sigSnap.id, ...sigSnap.data() } as TeacherSignatureProfile)
      : null;

  const signatureProfile = rawSig
    ? {
        label: rawSig.label,
        mode: rawSig.mode,
        version: rawSig.version,
        updatedAt: rawSig.updatedAt,
        previewUrl: `/api/files/signature?v=${rawSig.version}`,
      }
    : null;

  if (offerings.length === 0) {
    return {
      signatureProfile,
      offerings: [],
      queueItems: [],
      practicalIndexes: [],
    };
  }

  const offeringIds = Array.from(
    new Set(offerings.map((o) => o.offering.id)),
  );
  const classIds = Array.from(
    new Set(offerings.map((o) => o.academicClass.id)),
  );

  const [
    activitiesList,
    distributionsList,
    submissionsList,
    approvalsList,
    enrollmentsList,
    certsList,
  ] = await Promise.all([
    queryFieldIn<Activity>("activities", "subjectOfferingId", offeringIds),
    queryFieldIn<ActivityDistribution>(
      "activityDistributions",
      "subjectOfferingId",
      offeringIds,
    ),
    queryFieldIn<Submission>("submissions", "subjectOfferingId", offeringIds),
    queryFieldIn<ApprovalRecord>("approvals", "subjectOfferingId", offeringIds),
    queryFieldIn<StudentEnrollment>("studentEnrollments", "classId", classIds),
    queryFieldIn<IndexCertification>(
      "indexCertifications",
      "subjectOfferingId",
      offeringIds,
    ),
  ]);

  const enrollments = enrollmentsList.filter((e) => e.status === "active");
  const allSubmissions = submissionsList;

  const [revisionsList, usersList] = await Promise.all([
    queryFieldIn<SubmissionRevision>(
      "submissionRevisions",
      "submissionId",
      allSubmissions.map((s) => s.id),
    ),
    fetchDocsByIds<UserProfile>(
      "users",
      enrollments.map((e) => e.studentId),
    ),
  ]);

  const certByOfferingStudent = new Map<string, IndexCertification>();
  for (const c of certsList) {
    if (c.state !== "active") continue;
    certByOfferingStudent.set(`${c.subjectOfferingId}:${c.studentId}`, c);
  }

  const activityMap = new Map(
    activitiesList
      .filter((a) => a.status === "active")
      .map((a) => [a.id, a]),
  );
  const distributionMap = new Map(
    distributionsList
      .filter((d) => d.status === "active")
      .map((d) => [d.id, d]),
  );
  const usersMap = new Map(usersList.map((u) => [u.uid, u]));
  const batchMap = new Map<string, Batch>();
  for (const off of offerings) {
    for (const b of off.batches) {
      batchMap.set(b.id, b);
    }
  }

  const revisionsBySub = new Map<string, SubmissionRevision[]>();
  for (const rev of revisionsList) {
    const list = revisionsBySub.get(rev.submissionId) ?? [];
    list.push(rev);
    revisionsBySub.set(rev.submissionId, list);
  }
  for (const list of revisionsBySub.values()) {
    list.sort((a, b) => b.revisionNumber - a.revisionNumber);
  }

  const approvalsBySub = new Map<string, ApprovalRecord[]>();
  for (const app of approvalsList) {
    const list = approvalsBySub.get(app.submissionId) ?? [];
    list.push(app);
    approvalsBySub.set(app.submissionId, list);
  }

  const enrollmentByStudentClass = new Map<string, StudentEnrollment>();
  for (const e of enrollments) {
    enrollmentByStudentClass.set(`${e.studentId}:${e.classId}`, e);
  }

  const offeringMap = new Map(
    offerings.map((o) => [`${o.offering.id}:${o.allocation.component}`, o]),
  );

  const queueItems: TeacherEvaluationQueueItem[] = [];

  for (const submission of allSubmissions) {
    const activity = activityMap.get(submission.activityId);
    const distribution = distributionMap.get(submission.distributionId);
    if (!activity || !distribution) continue;

    const offeringItem = offeringMap.get(
      `${activity.subjectOfferingId}:${activity.type}`,
    );
    if (!offeringItem) continue;

    const matchingAllocs = offerings
      .filter(
        (o) =>
          o.offering.id === activity.subjectOfferingId &&
          o.allocation.component === activity.type,
      )
      .map((o) => o.allocation);

    const effectiveBatchId = submission.batchId ?? distribution.batchId;
    if (
      effectiveBatchId &&
      !matchingAllocs.some((a) => canTeacherAccessBatch(a, effectiveBatchId))
    ) {
      continue;
    }

    const student = usersMap.get(submission.studentId);
    const enrollment = enrollmentByStudentClass.get(
      `${submission.studentId}:${submission.classId}`,
    );
    const revs = revisionsBySub.get(submission.id) ?? [];
    const subApprovals = approvalsBySub.get(submission.id) ?? [];
    const activeApproval = resolveCurrentActiveApproval(submission, subApprovals);
    const hasSuperseded = subApprovals.some((a) => a.state === "superseded");

    queueItems.push({
      submission,
      activity,
      distribution,
      subjectName: offeringItem.subject.name,
      subjectShortName: offeringItem.subject.shortName,
      subjectCode: offeringItem.subject.code,
      className: offeringItem.academicClass.name,
      studentName: student?.displayName ?? submission.studentId,
      studentEmail: student?.email ?? "",
      rollNo: enrollment?.rollNo ?? "",
      batchName: effectiveBatchId
        ? batchMap.get(effectiveBatchId)?.name
        : undefined,
      latestRevision: revs[0],
      revisions: revs,
      activeApproval: toPublicApprovalView(activeApproval),
      priorApprovalInvalidated:
        !activeApproval &&
        (Boolean(submission.priorApprovalInvalidatedAt) || hasSuperseded),
    });
  }

  queueItems.sort((a, b) =>
    b.submission.updatedAt.localeCompare(a.submission.updatedAt),
  );

  // Construct student-specific practical index views for practical offerings allocated to this teacher
  const practicalOfferings = offerings.filter(
    (o) => o.allocation.component === "practical",
  );
  const submissionByDistStudent = new Map<string, Submission>();
  for (const s of allSubmissions) {
    submissionByDistStudent.set(`${s.distributionId}:${s.studentId}`, s);
  }

  const allActivities = Array.from(activityMap.values());
  const allDistributions = Array.from(distributionMap.values());
  const practicalIndexes: SubjectPracticalIndexView[] = [];
  const seenOfferingStudent = new Set<string>();

  for (const pracOffer of practicalOfferings) {
    const classPracticals = allActivities
      .filter(
        (a) =>
          a.type === "practical" &&
          a.subjectOfferingId === pracOffer.offering.id,
      )
      .sort(
        (a, b) =>
          (a.practicalNumber ?? 0) - (b.practicalNumber ?? 0) ||
          a.createdAt.localeCompare(b.createdAt),
      );

    if (classPracticals.length === 0) continue;

    const matchingEnrollments = enrollments
      .filter((e) => e.classId === pracOffer.academicClass.id)
      .filter(
        (e) =>
          !e.subjectOfferingIds ||
          e.subjectOfferingIds.length === 0 ||
          e.subjectOfferingIds.includes(pracOffer.offering.id),
      )
      .filter((e) => canTeacherAccessBatch(pracOffer.allocation, e.batchId))
      .sort((a, b) => a.rollNo.localeCompare(b.rollNo));

    for (const enrollment of matchingEnrollments) {
      const pairKey = `${pracOffer.offering.id}:${enrollment.studentId}`;
      if (seenOfferingStudent.has(pairKey)) continue;
      seenOfferingStudent.add(pairKey);

      const student = usersMap.get(enrollment.studentId);
      if (!student || student.status !== "active") continue;
      const batch = batchMap.get(enrollment.batchId);

      const rows: PracticalIndexRow[] = [];
      for (const act of classPracticals) {
        const matchingDist = allDistributions.find(
          (d) =>
            d.activityId === act.id &&
            isDistributionVisibleToStudent(d, enrollment),
        );
        if (!matchingDist) continue;

        const submission = submissionByDistStudent.get(
          `${matchingDist.id}:${enrollment.studentId}`,
        );
        const revs = submission ? (revisionsBySub.get(submission.id) ?? []) : [];
        const subApprovals = submission
          ? (approvalsBySub.get(submission.id) ?? [])
          : [];
        const activeApproval = resolveCurrentActiveApproval(
          submission,
          subApprovals,
        );
        const hasSuperseded = subApprovals.some(
          (a) => a.state === "superseded",
        );

        rows.push({
          activity: act,
          distribution: matchingDist,
          submission,
          latestRevision: revs[0],
          activeApproval: toPublicApprovalView(activeApproval),
          priorApprovalInvalidated:
            !activeApproval &&
            Boolean(
              submission &&
                (submission.priorApprovalInvalidatedAt || hasSuperseded),
            ),
          canApproveInRow: Boolean(
            submission &&
              revs[0] &&
              !activeApproval &&
              submission.status !== "completed",
          ),
        });
      }

      if (rows.length === 0) continue;

      practicalIndexes.push({
        subjectOfferingId: pracOffer.offering.id,
        subjectName: pracOffer.subject.name,
        subjectShortName: pracOffer.subject.shortName,
        subjectCode: pracOffer.subject.code,
        classId: pracOffer.academicClass.id,
        className: pracOffer.academicClass.name,
        semesterLabel: pracOffer.academicClass.semesterLabel,
        academicSessionName: pracOffer.academicSession.name,
        departmentName: pracOffer.department.name,
        studentId: student.uid,
        studentName: student.displayName,
        studentEmail: student.email,
        rollNo: enrollment.rollNo,
        batchId: enrollment.batchId,
        batchName: batch?.name ?? enrollment.batchId,
        totalPracticals: rows.length,
        completedCount: rows.filter((r) => Boolean(r.activeApproval)).length,
        rows,
        activeCertification: toPublicCertView(
          certByOfferingStudent.get(`${pracOffer.offering.id}:${student.uid}`),
        ),
      });
    }
  }

  return {
    signatureProfile,
    offerings,
    queueItems,
    practicalIndexes,
  };
  });
}

export interface StudentPracticalIndexContext {
  studentName: string;
  studentEmail: string;
  indexes: SubjectPracticalIndexView[];
}

export async function loadStudentPracticalIndexContext(
  studentId: string,
): Promise<StudentPracticalIndexContext> {
  return cachedAsync(`student-index:${studentId}`, 20_000, async () => {
    const db = getAdminDb();
  const [enrollments, userSnap] = await Promise.all([
    loadStudentScopedEnrollments(studentId),
    db.collection("users").doc(studentId).get(),
  ]);

  const user = userSnap.exists ? (userSnap.data() as UserProfile) : null;
  if (enrollments.length === 0) {
    return {
      studentName: user?.displayName ?? studentId,
      studentEmail: user?.email ?? "",
      indexes: [],
    };
  }

  const practicalOfferingIds = enrollments.flatMap((e) =>
    e.offerings.filter((o) => o.subject.hasPractical).map((o) => o.offering.id),
  );

  const [
    activitiesList,
    distributionsList,
    submissionsSnap,
    revisionsSnap,
    approvalsSnap,
    studentCertsSnap,
  ] = await Promise.all([
    queryFieldIn<Activity>(
      "activities",
      "subjectOfferingId",
      practicalOfferingIds,
    ),
    queryFieldIn<ActivityDistribution>(
      "activityDistributions",
      "subjectOfferingId",
      practicalOfferingIds,
    ),
    db.collection("submissions").where("studentId", "==", studentId).get(),
    db
      .collection("submissionRevisions")
      .where("studentId", "==", studentId)
      .get(),
    db.collection("approvals").where("studentId", "==", studentId).get(),
    db
      .collection("indexCertifications")
      .where("studentId", "==", studentId)
      .where("state", "==", "active")
      .get(),
  ]);

  const studentCertByOffering = new Map<string, IndexCertification>();
  for (const doc of studentCertsSnap.docs) {
    const c = { id: doc.id, ...doc.data() } as IndexCertification;
    studentCertByOffering.set(c.subjectOfferingId, c);
  }

  const practicalActivities = activitiesList.filter(
    (a) => a.status === "active" && a.type === "practical",
  );
  const distributions = distributionsList.filter(
    (d) => d.status === "active",
  );

  const submissionByDist = new Map<string, Submission>();
  for (const doc of submissionsSnap.docs) {
    const s = { id: doc.id, ...doc.data() } as Submission;
    submissionByDist.set(s.distributionId, s);
  }

  const revisionsBySub = new Map<string, SubmissionRevision[]>();
  for (const doc of revisionsSnap.docs) {
    const rev = { id: doc.id, ...doc.data() } as SubmissionRevision;
    const list = revisionsBySub.get(rev.submissionId) ?? [];
    list.push(rev);
    revisionsBySub.set(rev.submissionId, list);
  }
  for (const list of revisionsBySub.values()) {
    list.sort((a, b) => b.revisionNumber - a.revisionNumber);
  }

  const approvalsBySub = new Map<string, ApprovalRecord[]>();
  for (const doc of approvalsSnap.docs) {
    const app = { id: doc.id, ...doc.data() } as ApprovalRecord;
    const list = approvalsBySub.get(app.submissionId) ?? [];
    list.push(app);
    approvalsBySub.set(app.submissionId, list);
  }

  const indexes: SubjectPracticalIndexView[] = [];

  for (const item of enrollments) {
    const practicalOfferings = item.offerings.filter(
      (o) => o.subject.hasPractical,
    );

    for (const offerMeta of practicalOfferings) {
      const subjectPracticals = practicalActivities
        .filter((a) => a.subjectOfferingId === offerMeta.offering.id)
        .sort(
          (a, b) =>
            (a.practicalNumber ?? 0) - (b.practicalNumber ?? 0) ||
            a.createdAt.localeCompare(b.createdAt),
        );

      const rows: PracticalIndexRow[] = [];
      for (const act of subjectPracticals) {
        const dist = distributions.find(
          (d) =>
            d.activityId === act.id &&
            isDistributionVisibleToStudent(d, item.enrollment),
        );
        if (!dist) continue;

        const submission = submissionByDist.get(dist.id);
        const revs = submission ? (revisionsBySub.get(submission.id) ?? []) : [];
        const subApprovals = submission
          ? (approvalsBySub.get(submission.id) ?? [])
          : [];
        const activeApproval = resolveCurrentActiveApproval(
          submission,
          subApprovals,
        );
        const hasSuperseded = subApprovals.some(
          (a) => a.state === "superseded",
        );

        rows.push({
          activity: act,
          distribution: dist,
          submission,
          latestRevision: revs[0],
          activeApproval: toPublicApprovalView(activeApproval),
          priorApprovalInvalidated:
            !activeApproval &&
            Boolean(
              submission &&
                (submission.priorApprovalInvalidatedAt || hasSuperseded),
            ),
          canApproveInRow: false,
        });
      }

      indexes.push({
        subjectOfferingId: offerMeta.offering.id,
        subjectName: offerMeta.subject.name,
        subjectShortName: offerMeta.subject.shortName,
        subjectCode: offerMeta.subject.code,
        classId: item.academicClass.id,
        className: item.academicClass.name,
        semesterLabel: item.academicClass.semesterLabel,
        academicSessionName: item.academicSession.name,
        departmentName: item.department.name,
        studentId,
        studentName: user?.displayName ?? studentId,
        studentEmail: user?.email ?? "",
        rollNo: item.enrollment.rollNo,
        batchId: item.batch.id,
        batchName: item.batch.name,
        totalPracticals: rows.length,
        completedCount: rows.filter((r) => Boolean(r.activeApproval)).length,
        rows,
        activeCertification: toPublicCertView(
          studentCertByOffering.get(offerMeta.offering.id),
        ),
      });
    }
  }

  return {
    studentName: user?.displayName ?? studentId,
    studentEmail: user?.email ?? "",
    indexes,
  };
  });
}
