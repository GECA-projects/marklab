import { canTeacherAccessBatch } from "@/lib/auth/teacher-scope";
import { loadTeacherScopedOfferings } from "@/lib/data/academic-store";
import { isDistributionVisibleToStudent } from "@/lib/data/activity-store";
import { resolveCurrentActiveApproval } from "@/lib/evaluation/approval-logic";
import { fetchDocsByIds, queryFieldIn } from "@/lib/data/firestore-helpers";
import { cachedAsync } from "@/lib/cache/server-cache";
import type {
  Activity,
  ActivityDistribution,
  ApprovalRecord,
  Batch,
  IncompleteIndexFlag,
  IndexCertification,
  StudentEnrollment,
  Submission,
  SubmissionRevision,
  UserProfile,
} from "@/types/domain";

export interface TrackerActivityRef {
  activityId: string;
  distributionId: string;
  type: "theory" | "practical";
  practicalNumber?: number;
  title: string;
  labDate?: string;
  dueAt: string;
  isPastDue: boolean;
}

export interface TrackerStudentActivityStatus {
  activityId: string;
  distributionId: string;
  type: "theory" | "practical";
  practicalNumber?: number;
  title: string;
  dueAt: string;
  isPastDue: boolean;
  hasSubmission: boolean;
  submissionStatus:
    | "not_submitted"
    | "submitted"
    | "needs_correction"
    | "resubmitted"
    | "completed";
  priorApprovalInvalidated: boolean;
  revisionId?: string;
  revisionNumber?: number;
  approvalDate?: string;
}

export interface TrackerBatchGroup {
  departmentId: string;
  departmentName: string;
  classId: string;
  className: string;
  semesterLabel: string;
  academicSessionName: string;
  subjectOfferingId: string;
  subjectName: string;
  subjectShortName: string;
  subjectCode: string;
  component: "theory" | "practical";
  batchId: string;
  batchName: string;
  activities: TrackerActivityRef[];
  students: Array<{
    studentId: string;
    studentName: string;
    studentEmail: string;
    rollNo: string;
    completedCount: number;
    submittedCount: number;
    totalCount: number;
    isCertified: boolean;
    certificationDate?: string;
    verificationId?: string;
    statuses: TrackerStudentActivityStatus[];
  }>;
}

export interface TeacherBatchTrackerContext {
  groups: TrackerBatchGroup[];
  flags: IncompleteIndexFlag[];
}

export async function loadTeacherBatchTrackerContext(
  teacherId: string,
): Promise<TeacherBatchTrackerContext> {
  return cachedAsync(`teacher-tracker:${teacherId}`, 20_000, async () => {
    const offerings = await loadTeacherScopedOfferings(teacherId);
  if (offerings.length === 0) {
    return { groups: [], flags: [] };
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
    submissions,
    approvals,
    enrollmentsList,
    certificationsList,
    flagsList,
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
    queryFieldIn<IncompleteIndexFlag>(
      "incompleteIndexFlags",
      "subjectOfferingId",
      offeringIds,
    ),
  ]);

  const activities = activitiesList.filter((a) => a.status === "active");
  const distributions = distributionsList.filter((d) => d.status === "active");
  const enrollments = enrollmentsList.filter((e) => e.status === "active");

  const [revisions, usersList] = await Promise.all([
    fetchDocsByIds<SubmissionRevision>(
      "submissionRevisions",
      submissions.map((s) => s.latestRevisionId),
    ),
    fetchDocsByIds<UserProfile>(
      "users",
      enrollments.map((e) => e.studentId),
    ),
  ]);

  const usersMap = new Map(usersList.map((u) => [u.uid, u]));
  const batchMap = new Map<string, Batch>();
  for (const off of offerings) {
    for (const b of off.batches) {
      batchMap.set(b.id, b);
    }
  }

  const subByDistStudent = new Map<string, Submission>();
  for (const s of submissions) {
    subByDistStudent.set(`${s.distributionId}:${s.studentId}`, s);
  }

  const revsBySub = new Map<string, SubmissionRevision[]>();
  for (const r of revisions) {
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

  const certByOfferingStudent = new Map<string, IndexCertification>();
  for (const c of certificationsList) {
    if (c.state !== "active") continue;
    certByOfferingStudent.set(`${c.subjectOfferingId}:${c.studentId}`, c);
  }

  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const groups: TrackerBatchGroup[] = [];
  const seenGroup = new Set<string>();

  for (const item of offerings) {
    const classActivities = activities
      .filter(
        (a) =>
          a.subjectOfferingId === item.offering.id &&
          a.type === item.allocation.component,
      )
      .sort(
        (a, b) =>
          (a.practicalNumber ?? 0) - (b.practicalNumber ?? 0) ||
          a.createdAt.localeCompare(b.createdAt),
      );

    for (const batch of item.batches) {
      if (!canTeacherAccessBatch(item.allocation, batch.id)) continue;
      const groupKey = `${item.offering.id}:${item.allocation.component}:${batch.id}`;
      if (seenGroup.has(groupKey)) continue;
      seenGroup.add(groupKey);

      const batchEnrollments = enrollments
        .filter(
          (e) =>
            e.classId === item.academicClass.id &&
            e.batchId === batch.id &&
            (!e.subjectOfferingIds ||
              e.subjectOfferingIds.length === 0 ||
              e.subjectOfferingIds.includes(item.offering.id)),
        )
        .sort((a, b) => a.rollNo.localeCompare(b.rollNo));

      const activityRefs: TrackerActivityRef[] = [];
      for (const act of classActivities) {
        const dist = distributions.find((d) => {
          if (d.activityId !== act.id) return false;
          if (d.audienceType === "batch") return d.batchId === batch.id;
          return d.audienceType === "class" || d.audienceType === "students";
        });
        if (!dist) continue;
        activityRefs.push({
          activityId: act.id,
          distributionId: dist.id,
          type: act.type,
          practicalNumber: act.practicalNumber,
          title: act.title,
          labDate: dist.labDate,
          dueAt: dist.dueAt,
          isPastDue: dist.dueAt < todayStr,
        });
      }

      const students = batchEnrollments
        .map((enrollment) => {
          const user = usersMap.get(enrollment.studentId);
          if (!user || user.status !== "active") return null;

          const statuses: TrackerStudentActivityStatus[] = [];
          for (const act of classActivities) {
            const dist = distributions.find(
              (d) =>
                d.activityId === act.id &&
                isDistributionVisibleToStudent(d, enrollment),
            );
            if (!dist) continue;

            const sub = subByDistStudent.get(`${dist.id}:${user.uid}`);
            const revs = sub ? (revsBySub.get(sub.id) ?? []) : [];
            const subApps = sub ? (approvalsBySub.get(sub.id) ?? []) : [];
            const activeApp = resolveCurrentActiveApproval(sub, subApps);
            const invalidated =
              !activeApp &&
              Boolean(
                sub &&
                  (sub.priorApprovalInvalidatedAt ||
                    subApps.some((a) => a.state === "superseded")),
              );

            statuses.push({
              activityId: act.id,
              distributionId: dist.id,
              type: act.type,
              practicalNumber: act.practicalNumber,
              title: act.title,
              dueAt: dist.dueAt,
              isPastDue: dist.dueAt < todayStr,
              hasSubmission: Boolean(sub && revs.length > 0),
              submissionStatus: sub ? sub.status : "not_submitted",
              priorApprovalInvalidated: invalidated,
              revisionId: revs[0]?.id,
              revisionNumber: revs[0]?.revisionNumber,
              approvalDate: activeApp?.approvalDate,
            });
          }

          const cert = certByOfferingStudent.get(
            `${item.offering.id}:${user.uid}`,
          );

          return {
            studentId: user.uid,
            studentName: user.displayName,
            studentEmail: user.email,
            rollNo: enrollment.rollNo,
            completedCount: statuses.filter(
              (st) => st.submissionStatus === "completed",
            ).length,
            submittedCount: statuses.filter((st) => st.hasSubmission).length,
            totalCount: statuses.length,
            isCertified: Boolean(cert && item.allocation.component === "practical"),
            certificationDate: cert?.certificationDate,
            verificationId: cert?.verificationId,
            statuses,
          };
        })
        .filter((s): s is NonNullable<typeof s> => s !== null);

      groups.push({
        departmentId: item.department.id,
        departmentName: `${item.department.name} (${item.department.shortCode})`,
        classId: item.academicClass.id,
        className: item.academicClass.name,
        semesterLabel: item.academicClass.semesterLabel,
        academicSessionName: item.academicSession.name,
        subjectOfferingId: item.offering.id,
        subjectName: item.subject.name,
        subjectShortName: item.subject.shortName,
        subjectCode: item.subject.code,
        component: item.allocation.component,
        batchId: batch.id,
        batchName: batchMap.get(batch.id)?.name ?? batch.name,
        activities: activityRefs,
        students,
      });
    }
  }

  const flags = flagsList
    .filter((f) => f.status === "open" && f.targetTeacherIds.includes(teacherId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { groups, flags };
  });
}
