import { canTeacherAccessBatch } from "@/lib/auth/teacher-scope";
import { cachedAsync } from "@/lib/cache/server-cache";
import { authorizeIndexCertificationActor } from "@/lib/certification/eligibility";
import { isDistributionVisibleToStudent } from "@/lib/data/activity-store";
import {
  type PracticalIndexRow,
  toPublicApprovalView,
} from "@/lib/data/evaluation-store";
import { resolveCurrentActiveApproval } from "@/lib/evaluation/approval-logic";
import {
  countFirestoreQuery,
  fetchDocsByIds,
  queryFieldIn,
} from "@/lib/data/firestore-helpers";
import { getAdminDb } from "@/lib/firebase/admin";
import type {
  AcademicClass,
  AcademicSession,
  Activity,
  ActivityDistribution,
  ApprovalRecord,
  AuthSession,
  Batch,
  CertificationDelegation,
  Department,
  HodSignatureProfile,
  IncompleteIndexFlag,
  IndexCertification,
  Membership,
  StudentEnrollment,
  Subject,
  SubjectOffering,
  Submission,
  SubmissionRevision,
  TeachingAllocation,
  Tenant,
  UserProfile,
} from "@/types/domain";

export interface CertificationCandidateView {
  subjectOfferingId: string;
  subjectName: string;
  subjectShortName: string;
  subjectCode: string;
  tenantId: string;
  tenantName: string;
  departmentId: string;
  departmentName: string;
  departmentShortCode: string;
  academicSessionId: string;
  academicSessionName: string;
  classId: string;
  className: string;
  semesterLabel: string;
  batchId: string;
  batchName: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  rollNo: string;
  totalPracticals: number;
  completedCount: number;
  eligible: boolean;
  missingPracticals: Array<{
    activityId: string;
    practicalNumber: number;
    title: string;
    reason: string;
  }>;
  rows: PracticalIndexRow[];
  activeCertification: {
    id: string;
    verificationId: string;
    certifiedAs: "HOD";
    certifiedDisplayLabel: string;
    certificationDate: string;
    certifiedAt: string;
    hodSignatureUrl: string;
    hodSignatureLabel: string;
    pdfUrl: string;
  } | null;
  openFlag: IncompleteIndexFlag | null;
}

export interface HodSignaturePublicView {
  departmentId: string;
  tenantId: string;
  label: string;
  mode: "draw" | "upload";
  version: number;
  updatedAt: string;
  previewUrl: string;
}

export interface CertificationWorkspaceContext {
  departments: Array<{
    id: string;
    tenantId: string;
    name: string;
    shortCode: string;
    canManageSignatureAndDelegation: boolean;
    hasActiveCertificationAuthority: boolean;
  }>;
  hodSignatures: Record<string, HodSignaturePublicView>;
  delegations: CertificationDelegation[];
  paCandidates: Array<{
    uid: string;
    displayName: string;
    email: string;
    departmentId: string;
  }>;
  candidates: CertificationCandidateView[];
  auditSummary: Array<{
    id: string;
    verificationId: string;
    studentName: string;
    rollNo: string;
    subjectOfferingId: string;
    certificationDate: string;
    actorName: string;
    actorRole: "hod" | "pa" | "admin";
    delegationId?: string | null;
    state: "active" | "superseded";
  }>;
}

export async function loadStudentOfferingIndexDetail(
  subjectOfferingId: string,
  studentId: string,
) {
  const db = getAdminDb();
  const [offeringSnap, enrollmentsSnap] = await Promise.all([
    db.collection("subjectOfferings").doc(subjectOfferingId).get(),
    db
      .collection("studentEnrollments")
      .where("studentId", "==", studentId)
      .where("status", "==", "active")
      .get(),
  ]);

  if (!offeringSnap.exists || offeringSnap.data()?.status !== "active") {
    return null;
  }
  const offering = {
    id: offeringSnap.id,
    ...offeringSnap.data(),
  } as SubjectOffering;

  const enrollment = enrollmentsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as StudentEnrollment)
    .find(
      (e) =>
        e.classId === offering.classId &&
        (!e.subjectOfferingIds ||
          e.subjectOfferingIds.length === 0 ||
          e.subjectOfferingIds.includes(offering.id)),
    );

  if (!enrollment) {
    return null;
  }

  const [
    tenantSnap,
    deptSnap,
    sessionSnap,
    classSnap,
    batchSnap,
    subjectSnap,
    studentSnap,
    activitiesSnap,
    distributionsSnap,
    submissionsSnap,
    revisionsSnap,
    approvalsSnap,
    certsSnap,
    allocationsSnap,
  ] = await Promise.all([
    db.collection("tenants").doc(offering.tenantId).get(),
    db.collection("departments").doc(offering.departmentId).get(),
    db.collection("academicSessions").doc(offering.academicSessionId).get(),
    db.collection("classes").doc(offering.classId).get(),
    db.collection("batches").doc(enrollment.batchId).get(),
    db.collection("subjects").doc(offering.subjectId).get(),
    db.collection("users").doc(studentId).get(),
    db
      .collection("activities")
      .where("subjectOfferingId", "==", offering.id)
      .where("type", "==", "practical")
      .where("status", "==", "active")
      .get(),
    db
      .collection("activityDistributions")
      .where("subjectOfferingId", "==", offering.id)
      .where("status", "==", "active")
      .get(),
    db
      .collection("submissions")
      .where("subjectOfferingId", "==", offering.id)
      .where("studentId", "==", studentId)
      .get(),
    db.collection("submissionRevisions").where("studentId", "==", studentId).get(),
    db.collection("approvals").where("studentId", "==", studentId).get(),
    db
      .collection("indexCertifications")
      .where("subjectOfferingId", "==", offering.id)
      .where("studentId", "==", studentId)
      .where("state", "==", "active")
      .get(),
    db
      .collection("teachingAllocations")
      .where("subjectOfferingId", "==", offering.id)
      .where("component", "==", "practical")
      .where("status", "==", "active")
      .get(),
  ]);

  if (
    !tenantSnap.exists ||
    !deptSnap.exists ||
    !sessionSnap.exists ||
    !classSnap.exists ||
    !batchSnap.exists ||
    !subjectSnap.exists ||
    !studentSnap.exists
  ) {
    return null;
  }

  const tenant = { id: tenantSnap.id, ...tenantSnap.data() } as Tenant;
  const department = { id: deptSnap.id, ...deptSnap.data() } as Department;
  const academicSession = {
    id: sessionSnap.id,
    ...sessionSnap.data(),
  } as AcademicSession;
  const academicClass = {
    id: classSnap.id,
    ...classSnap.data(),
  } as AcademicClass;
  const batch = { id: batchSnap.id, ...batchSnap.data() } as Batch;
  const subject = { id: subjectSnap.id, ...subjectSnap.data() } as Subject;
  const student = studentSnap.data() as UserProfile;

  const practicalActivities = activitiesSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as Activity)
    .sort(
      (a, b) =>
        (a.practicalNumber ?? 0) - (b.practicalNumber ?? 0) ||
        a.createdAt.localeCompare(b.createdAt),
    );
  const distributions = distributionsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as ActivityDistribution,
  );
  const subByDist = new Map(
    submissionsSnap.docs.map((d) => {
      const s = { id: d.id, ...d.data() } as Submission;
      return [s.distributionId, s];
    }),
  );
  const revsBySub = new Map<string, SubmissionRevision[]>();
  for (const d of revisionsSnap.docs) {
    const r = { id: d.id, ...d.data() } as SubmissionRevision;
    const list = revsBySub.get(r.submissionId) ?? [];
    list.push(r);
    revsBySub.set(r.submissionId, list);
  }
  for (const list of revsBySub.values()) {
    list.sort((a, b) => b.revisionNumber - a.revisionNumber);
  }

  const approvalsBySub = new Map<string, ApprovalRecord[]>();
  for (const d of approvalsSnap.docs) {
    const a = { id: d.id, ...d.data() } as ApprovalRecord;
    const list = approvalsBySub.get(a.submissionId) ?? [];
    list.push(a);
    approvalsBySub.set(a.submissionId, list);
  }

  const rows: PracticalIndexRow[] = [];
  const rawActiveApprovals: ApprovalRecord[] = [];
  for (const act of practicalActivities) {
    const dist = distributions.find(
      (d) =>
        d.activityId === act.id &&
        isDistributionVisibleToStudent(d, enrollment),
    );
    if (!dist) continue;

    const submission = subByDist.get(dist.id);
    const revs = submission ? (revsBySub.get(submission.id) ?? []) : [];
    const subApps = submission ? (approvalsBySub.get(submission.id) ?? []) : [];
    const activeApp = resolveCurrentActiveApproval(submission, subApps);
    if (activeApp) {
      rawActiveApprovals.push(activeApp);
    }

    rows.push({
      activity: act,
      distribution: dist,
      submission,
      latestRevision: revs[0],
      activeApproval: toPublicApprovalView(activeApp),
      priorApprovalInvalidated:
        !activeApp &&
        Boolean(
          submission &&
            (submission.priorApprovalInvalidatedAt ||
              subApps.some((a) => a.state === "superseded")),
        ),
      canApproveInRow: false,
    });
  }

  const activeCert = certsSnap.docs[0]
    ? ({
        id: certsSnap.docs[0].id,
        ...certsSnap.docs[0].data(),
      } as IndexCertification)
    : null;

  const targetTeacherIds = allocationsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as TeachingAllocation)
    .filter((a) => canTeacherAccessBatch(a, enrollment.batchId))
    .map((a) => a.teacherId);

  return {
    offering,
    tenant,
    department,
    academicSession,
    academicClass,
    batch,
    subject,
    student,
    enrollment,
    rows,
    rawActiveApprovals,
    activeCert,
    targetTeacherIds: Array.from(new Set(targetTeacherIds)),
  };
}

export async function loadCertificationWorkspaceContext(
  session: AuthSession,
): Promise<CertificationWorkspaceContext> {
  return cachedAsync(`cert-workspace:${session.uid}`, 30_000, async () => {
    const db = getAdminDb();
  const [deptsSnap, delegationsSnap] = await Promise.all([
    db.collection("departments").where("status", "==", "active").get(),
    db.collection("certificationDelegations").get(),
  ]);

  const departments = deptsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as Department,
  );
  const allDelegations = delegationsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as CertificationDelegation)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  // Filter departments this user is permitted to view/act in
  const visibleDepts = departments
    .map((dept) => {
      const canManageSignatureAndDelegation =
        session.isSuperAdmin ||
        session.memberships.some(
          (m) =>
            m.status === "active" &&
            m.departmentId === dept.id &&
            m.roles.includes("hod"),
        );
      const authCheck = authorizeIndexCertificationActor({
        session,
        departmentId: dept.id,
        activeDelegations: allDelegations,
      });
      const isAssociatedPa = session.memberships.some(
        (m) =>
          m.status === "active" &&
          m.departmentId === dept.id &&
          m.roles.includes("pa"),
      );
      if (!canManageSignatureAndDelegation && !authCheck.ok && !isAssociatedPa) {
        return null;
      }
      return {
        id: dept.id,
        tenantId: dept.tenantId,
        name: dept.name,
        shortCode: dept.shortCode,
        canManageSignatureAndDelegation,
        hasActiveCertificationAuthority: authCheck.ok,
      };
    })
    .filter((d): d is NonNullable<typeof d> => d !== null);

  const visibleDeptIds = new Set(visibleDepts.map((d) => d.id));
  const authorizedDeptIds = new Set(
    visibleDepts
      .filter((d) => d.hasActiveCertificationAuthority)
      .map((d) => d.id),
  );

  const scopedDelegations = allDelegations.filter((d) => {
    if (!visibleDeptIds.has(d.departmentId)) return false;
    const deptMeta = visibleDepts.find((vd) => vd.id === d.departmentId);
    if (deptMeta?.canManageSignatureAndDelegation) return true;
    return d.paUid === session.uid;
  });

  const canManageAny = visibleDepts.some(
    (d) => d.canManageSignatureAndDelegation,
  );

  // Early exit for revoked or unassigned PAs so no extra collection reads occur
  if (authorizedDeptIds.size === 0 && !canManageAny) {
    return {
      departments: visibleDepts,
      hodSignatures: {},
      delegations: scopedDelegations,
      paCandidates: [],
      candidates: [],
      auditSummary: [],
    };
  }

  const scopeDeptIds = Array.from(visibleDeptIds);
  const tenantIds = Array.from(new Set(visibleDepts.map((d) => d.tenantId)));

  const [
    tenantsList,
    classesList,
    batchesList,
    subjectsList,
    offeringsList,
    enrollmentsList,
    membershipsList,
    activitiesList,
    distributionsList,
    submissions,
    approvals,
    hodSigsList,
    allCerts,
    flagsList,
  ] = await Promise.all([
    fetchDocsByIds<Tenant>("tenants", tenantIds),
    queryFieldIn<AcademicClass>("classes", "departmentId", scopeDeptIds),
    queryFieldIn<Batch>("batches", "departmentId", scopeDeptIds),
    queryFieldIn<Subject>("subjects", "departmentId", scopeDeptIds),
    queryFieldIn<SubjectOffering>(
      "subjectOfferings",
      "departmentId",
      scopeDeptIds,
    ),
    queryFieldIn<StudentEnrollment>(
      "studentEnrollments",
      "departmentId",
      scopeDeptIds,
    ),
    queryFieldIn<Membership>("memberships", "departmentId", scopeDeptIds),
    queryFieldIn<Activity>("activities", "departmentId", scopeDeptIds),
    queryFieldIn<ActivityDistribution>(
      "activityDistributions",
      "departmentId",
      scopeDeptIds,
    ),
    queryFieldIn<Submission>("submissions", "departmentId", scopeDeptIds),
    queryFieldIn<ApprovalRecord>("approvals", "departmentId", scopeDeptIds),
    fetchDocsByIds<HodSignatureProfile>("hodSignatureProfiles", scopeDeptIds),
    queryFieldIn<IndexCertification>(
      "indexCertifications",
      "departmentId",
      scopeDeptIds,
    ),
    queryFieldIn<IncompleteIndexFlag>(
      "incompleteIndexFlags",
      "departmentId",
      scopeDeptIds,
    ),
  ]);

  const offerings = offeringsList.filter((o) => o.status === "active");
  const enrollments = enrollmentsList.filter((e) => e.status === "active");
  const memberships = membershipsList.filter((m) => m.status === "active");
  const practicalActivities = activitiesList.filter(
    (a) => a.status === "active" && a.type === "practical",
  );
  const distributions = distributionsList.filter(
    (d) => d.status === "active",
  );

  const sessionIds = offerings.map((o) => o.academicSessionId);
  const userIds = Array.from(
    new Set([
      ...enrollments.map((e) => e.studentId),
      ...memberships.filter((m) => m.roles.includes("pa")).map((m) => m.userId),
    ]),
  );
  const latestRevIds = submissions.map((s) => s.latestRevisionId);

  const [sessionsList, usersList, latestRevisions] = await Promise.all([
    fetchDocsByIds<AcademicSession>("academicSessions", sessionIds),
    fetchDocsByIds<UserProfile>("users", userIds),
    fetchDocsByIds<SubmissionRevision>("submissionRevisions", latestRevIds),
  ]);

  const tenantsMap = new Map(tenantsList.map((t) => [t.id, t]));
  const sessionsMap = new Map(sessionsList.map((s) => [s.id, s]));
  const classesMap = new Map(classesList.map((c) => [c.id, c]));
  const batchesMap = new Map(batchesList.map((b) => [b.id, b]));
  const subjectsMap = new Map(subjectsList.map((s) => [s.id, s]));
  const usersMap = new Map(usersList.map((u) => [u.uid, u]));

  const hodSignatures: Record<string, HodSignaturePublicView> = {};
  for (const sig of hodSigsList) {
    if (!visibleDeptIds.has(sig.departmentId) || sig.status !== "active") {
      continue;
    }
    hodSignatures[sig.departmentId] = {
      departmentId: sig.departmentId,
      tenantId: sig.tenantId,
      label: sig.label,
      mode: sig.mode,
      version: sig.version,
      updatedAt: sig.updatedAt,
      previewUrl: `/api/files/hod-signature/${sig.departmentId}?v=${sig.version}`,
    };
  }

  const paCandidates: CertificationWorkspaceContext["paCandidates"] = [];
  for (const m of memberships) {
    if (!visibleDeptIds.has(m.departmentId)) continue;
    const deptMeta = visibleDepts.find((vd) => vd.id === m.departmentId);
    if (!deptMeta?.canManageSignatureAndDelegation) continue;
    if (!m.roles.includes("pa")) continue;
    const u = usersMap.get(m.userId);
    if (!u || u.status !== "active") continue;
    paCandidates.push({
      uid: u.uid,
      displayName: u.displayName,
      email: u.email,
      departmentId: m.departmentId,
    });
  }

  const subByDistStudent = new Map<string, Submission>();
  for (const s of submissions) {
    subByDistStudent.set(`${s.distributionId}:${s.studentId}`, s);
  }
  const revsBySub = new Map<string, SubmissionRevision[]>();
  for (const r of latestRevisions) {
    const list = revsBySub.get(r.submissionId) ?? [];
    list.push(r);
    revsBySub.set(r.submissionId, list);
  }
  const approvalsBySub = new Map<string, ApprovalRecord[]>();
  for (const a of approvals) {
    const list = approvalsBySub.get(a.submissionId) ?? [];
    list.push(a);
    approvalsBySub.set(a.submissionId, list);
  }

  const activeCertByKey = new Map<string, IndexCertification>();
  for (const c of allCerts) {
    if (c.state === "active") {
      activeCertByKey.set(`${c.subjectOfferingId}:${c.studentId}`, c);
    }
  }

  const openFlagByKey = new Map<string, IncompleteIndexFlag>();
  for (const f of flagsList) {
    if (f.status === "open") {
      openFlagByKey.set(`${f.subjectOfferingId}:${f.studentId}`, f);
    }
  }

  const candidates: CertificationCandidateView[] = [];
  for (const offering of offerings) {
    if (!authorizedDeptIds.has(offering.departmentId)) continue;
    const subject = subjectsMap.get(offering.subjectId);
    if (!subject || !subject.hasPractical) continue;
    const dept = departments.find((d) => d.id === offering.departmentId);
    const tenant = tenantsMap.get(offering.tenantId);
    const sessionItem = sessionsMap.get(offering.academicSessionId);
    const cls = classesMap.get(offering.classId);
    if (!dept || !tenant || !sessionItem || !cls) continue;

    const offeringPracticals = practicalActivities
      .filter((a) => a.subjectOfferingId === offering.id)
      .sort(
        (a, b) =>
          (a.practicalNumber ?? 0) - (b.practicalNumber ?? 0) ||
          a.createdAt.localeCompare(b.createdAt),
      );

    const matchingEnrollments = enrollments
      .filter(
        (e) =>
          e.classId === offering.classId &&
          (!e.subjectOfferingIds ||
            e.subjectOfferingIds.length === 0 ||
            e.subjectOfferingIds.includes(offering.id)),
      )
      .sort((a, b) => a.rollNo.localeCompare(b.rollNo));

    for (const enrollment of matchingEnrollments) {
      const student = usersMap.get(enrollment.studentId);
      const batch = batchesMap.get(enrollment.batchId);
      if (!student || student.status !== "active" || !batch) continue;

      const rows: PracticalIndexRow[] = [];
      const missingPracticals: CertificationCandidateView["missingPracticals"] =
        [];

      for (const act of offeringPracticals) {
        const dist = distributions.find(
          (d) =>
            d.activityId === act.id &&
            isDistributionVisibleToStudent(d, enrollment),
        );
        if (!dist) continue;

        const submission = subByDistStudent.get(`${dist.id}:${student.uid}`);
        const revs = submission ? (revsBySub.get(submission.id) ?? []) : [];
        const subApps = submission
          ? (approvalsBySub.get(submission.id) ?? [])
          : [];
        const activeApp = resolveCurrentActiveApproval(submission, subApps);
        const invalidated =
          !activeApp &&
          Boolean(
            submission &&
              (submission.priorApprovalInvalidatedAt ||
                subApps.some((a) => a.state === "superseded")),
          );

        rows.push({
          activity: act,
          distribution: dist,
          submission,
          latestRevision: revs[0],
          activeApproval: toPublicApprovalView(activeApp),
          priorApprovalInvalidated: invalidated,
          canApproveInRow: false,
        });

        if (!activeApp || submission?.status !== "completed") {
          missingPracticals.push({
            activityId: act.id,
            practicalNumber: act.practicalNumber ?? 1,
            title: act.title,
            reason: !submission
              ? "Not submitted"
              : submission.status === "needs_correction"
                ? "Correction requested"
                : invalidated
                  ? "Resubmitted — pending re-approval"
                  : "Pending teacher approval",
          });
        }
      }

      const completedCount = rows.filter((r) => Boolean(r.activeApproval)).length;
      const cert = activeCertByKey.get(`${offering.id}:${student.uid}`);
      const openFlag = openFlagByKey.get(`${offering.id}:${student.uid}`) ?? null;

      candidates.push({
        subjectOfferingId: offering.id,
        subjectName: subject.name,
        subjectShortName: subject.shortName,
        subjectCode: subject.code,
        tenantId: tenant.id,
        tenantName: tenant.name,
        departmentId: dept.id,
        departmentName: dept.name,
        departmentShortCode: dept.shortCode,
        academicSessionId: sessionItem.id,
        academicSessionName: sessionItem.name,
        classId: cls.id,
        className: cls.name,
        semesterLabel: cls.semesterLabel,
        batchId: batch.id,
        batchName: batch.name,
        studentId: student.uid,
        studentName: student.displayName,
        studentEmail: student.email,
        rollNo: enrollment.rollNo,
        totalPracticals: rows.length,
        completedCount,
        eligible: rows.length > 0 && missingPracticals.length === 0,
        missingPracticals,
        rows,
        activeCertification: cert
          ? {
              id: cert.id,
              verificationId: cert.verificationId,
              certifiedAs: "HOD",
              certifiedDisplayLabel: cert.certifiedDisplayLabel,
              certificationDate: cert.certificationDate,
              certifiedAt: cert.certifiedAt,
              hodSignatureUrl: `/api/files/certification-signature/${cert.id}`,
              hodSignatureLabel: cert.hodSignatureLabel,
              pdfUrl: `/api/files/index-pdf?offeringId=${encodeURIComponent(offering.id)}&studentId=${encodeURIComponent(student.uid)}`,
            }
          : null,
        openFlag,
      });
    }
  }

  const auditSummary = allCerts
    .filter((c) => {
      const deptMeta = visibleDepts.find((vd) => vd.id === c.departmentId);
      return Boolean(deptMeta?.canManageSignatureAndDelegation);
    })
    .sort((a, b) => b.certifiedAt.localeCompare(a.certifiedAt))
    .map((c) => ({
      id: c.id,
      verificationId: c.verificationId,
      studentName: c.studentName,
      rollNo: c.rollNo,
      subjectOfferingId: c.subjectOfferingId,
      certificationDate: c.certificationDate,
      actorName: c.actorName,
      actorRole: c.actorRole,
      delegationId: c.delegationId ?? null,
      state: c.state,
    }));

  return {
    departments: visibleDepts,
    hodSignatures,
    delegations: scopedDelegations,
    paCandidates,
    candidates,
    auditSummary,
  };
  });
}

export async function loadAdminOverviewMetrics() {
  return cachedAsync("admin-overview", 45_000, async () => {
    const db = getAdminDb();
  const [
    tenantsSnap,
    departmentsSnap,
    usersSnap,
    membershipsSnap,
    publishedActivities,
    totalSubmissions,
    submittedCount,
    resubmittedCount,
    needsCorrectionSubmissions,
    completedSubmissions,
    certifiedIndexes,
    activeDelegations,
    pendingFacultyRequests,
  ] = await Promise.all([
    db.collection("tenants").get(),
    db.collection("departments").get(),
    db.collection("users").get(),
    db.collection("memberships").get(),
    countFirestoreQuery(
      db.collection("activities").where("status", "==", "active"),
    ),
    countFirestoreQuery(db.collection("submissions")),
    countFirestoreQuery(
      db.collection("submissions").where("status", "==", "submitted"),
    ),
    countFirestoreQuery(
      db.collection("submissions").where("status", "==", "resubmitted"),
    ),
    countFirestoreQuery(
      db.collection("submissions").where("status", "==", "needs_correction"),
    ),
    countFirestoreQuery(
      db.collection("submissions").where("status", "==", "completed"),
    ),
    countFirestoreQuery(
      db.collection("indexCertifications").where("state", "==", "active"),
    ),
    countFirestoreQuery(
      db.collection("certificationDelegations").where("status", "==", "active"),
    ),
    countFirestoreQuery(
      db.collection("teacherOnboardingRequests").where("status", "==", "pending"),
    ),
  ]);

  const memberships = membershipsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as Membership,
  );
  const users = usersSnap.docs.map((d) => d.data() as UserProfile);

  return {
    tenants: tenantsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Tenant),
    departments: departmentsSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as Department,
    ),
    users,
    memberships,
    counts: {
      activeUsers: users.filter((u) => u.status === "active").length,
      facultyCount: memberships.filter(
        (m) =>
          m.status === "active" &&
          (m.roles.includes("teacher") || m.roles.includes("hod")),
      ).length,
      studentCount: memberships.filter(
        (m) => m.status === "active" && m.roles.includes("student"),
      ).length,
      paCount: memberships.filter(
        (m) => m.status === "active" && m.roles.includes("pa"),
      ).length,
      publishedActivities,
      totalSubmissions,
      pendingSubmissions: submittedCount + resubmittedCount,
      needsCorrectionSubmissions,
      completedSubmissions,
      certifiedIndexes,
      activeDelegations,
      pendingFacultyRequests,
    },
  };
  });
}
