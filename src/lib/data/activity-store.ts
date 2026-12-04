import {
  canTeacherAccessBatch,
  canTeacherAccessOfferingComponent,
} from "@/lib/auth/teacher-scope";
import {
  loadStudentScopedEnrollments,
  loadTeacherScopedOfferings,
  type ScopedStudentEnrollmentItem,
  type ScopedTeacherOfferingItem,
} from "@/lib/data/academic-store";
import { fetchDocsByIds, queryFieldIn } from "@/lib/data/firestore-helpers";
import { cachedAsync } from "@/lib/cache/server-cache";
import { getAdminDb } from "@/lib/firebase/admin";
import type {
  Activity,
  ActivityDistribution,
  Batch,
  StudentEnrollment,
  Submission,
  SubmissionRevision,
  UserProfile,
} from "@/types/domain";

export function isDistributionVisibleToStudent(
  distribution: ActivityDistribution,
  enrollment: StudentEnrollment,
): boolean {
  if (distribution.status !== "active" || enrollment.status !== "active") {
    return false;
  }
  if (distribution.classId !== enrollment.classId) {
    return false;
  }
  if (
    enrollment.subjectOfferingIds &&
    enrollment.subjectOfferingIds.length > 0 &&
    !enrollment.subjectOfferingIds.includes(distribution.subjectOfferingId)
  ) {
    return false;
  }
  if (distribution.audienceType === "class") {
    return true;
  }
  if (distribution.audienceType === "batch") {
    return distribution.batchId === enrollment.batchId;
  }
  if (distribution.audienceType === "students") {
    return (
      distribution.targetStudentIds?.includes(enrollment.studentId) ?? false
    );
  }
  return false;
}

export interface TeacherSubmissionView {
  submission: Submission;
  studentName: string;
  studentEmail: string;
  rollNo: string;
  batchName?: string;
  latestRevision?: SubmissionRevision;
  revisions: SubmissionRevision[];
}

export interface TeacherActivityView {
  activity: Activity;
  subjectName: string;
  subjectShortName: string;
  subjectCode: string;
  className: string;
  distributions: Array<{
    distribution: ActivityDistribution;
    batchName?: string;
  }>;
  submissions: TeacherSubmissionView[];
}

export interface TeacherPublishingContext {
  offerings: ScopedTeacherOfferingItem[];
  studentsByClass: Record<
    string,
    Array<{
      uid: string;
      displayName: string;
      email: string;
      rollNo: string;
      batchId: string;
      batchName: string;
    }>
  >;
  activities: TeacherActivityView[];
}

export async function loadTeacherPublishingContext(
  teacherId: string,
): Promise<TeacherPublishingContext> {
  return cachedAsync(`teacher-publishing:${teacherId}`, 20_000, async () => {
    const offerings = await loadTeacherScopedOfferings(teacherId);
  if (offerings.length === 0) {
    return { offerings: [], studentsByClass: {}, activities: [] };
  }

  const offeringIds = Array.from(
    new Set(offerings.map((o) => o.offering.id)),
  );
  const classIds = Array.from(
    new Set(offerings.map((o) => o.academicClass.id)),
  );

  const [activitiesList, distributionsList, submissionsList, enrollmentsList] =
    await Promise.all([
      queryFieldIn<Activity>("activities", "subjectOfferingId", offeringIds),
      queryFieldIn<ActivityDistribution>(
        "activityDistributions",
        "subjectOfferingId",
        offeringIds,
      ),
      queryFieldIn<Submission>("submissions", "subjectOfferingId", offeringIds),
      queryFieldIn<StudentEnrollment>(
        "studentEnrollments",
        "classId",
        classIds,
      ),
    ]);

  const activeActivities = activitiesList.filter((a) => a.status === "active");
  const allDistributions = distributionsList.filter(
    (d) => d.status === "active",
  );
  const allSubmissions = submissionsList;
  const enrollments = enrollmentsList.filter((e) => e.status === "active");

  const [allRevisions, usersList] = await Promise.all([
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

  const allocations = offerings.map((o) => o.allocation);
  const offeringMap = new Map(offerings.map((o) => [o.offering.id, o]));
  const usersMap = new Map(usersList.map((u) => [u.uid, u]));
  const batchMap = new Map<string, Batch>();
  for (const off of offerings) {
    for (const b of off.batches) {
      batchMap.set(b.id, b);
    }
  }

  // Build eligible student list per class for targeted theory assignment dropdowns
  const studentsByClass: TeacherPublishingContext["studentsByClass"] = {};
  for (const enrollment of enrollments) {
    const u = usersMap.get(enrollment.studentId);
    if (!u || u.status !== "active") continue;
    const batch = batchMap.get(enrollment.batchId);
    const list = studentsByClass[enrollment.classId] ?? [];
    list.push({
      uid: u.uid,
      displayName: u.displayName,
      email: u.email,
      rollNo: enrollment.rollNo,
      batchId: enrollment.batchId,
      batchName: batch?.name ?? enrollment.batchId,
    });
    studentsByClass[enrollment.classId] = list;
  }

  const revisionsBySub = new Map<string, SubmissionRevision[]>();
  for (const rev of allRevisions) {
    const list = revisionsBySub.get(rev.submissionId) ?? [];
    list.push(rev);
    revisionsBySub.set(rev.submissionId, list);
  }
  for (const list of revisionsBySub.values()) {
    list.sort((a, b) => b.revisionNumber - a.revisionNumber);
  }

  const enrollmentByStudentClass = new Map<string, StudentEnrollment>();
  for (const e of enrollments) {
    enrollmentByStudentClass.set(`${e.studentId}:${e.classId}`, e);
  }

  const activities: TeacherActivityView[] = [];

  for (const activity of activeActivities) {
    if (
      !canTeacherAccessOfferingComponent(
        allocations,
        teacherId,
        activity.subjectOfferingId,
        activity.type,
      )
    ) {
      continue;
    }

    const matchingOffer = offeringMap.get(activity.subjectOfferingId);
    if (!matchingOffer) continue;

    const matchingAllocations = allocations.filter(
      (a) =>
        a.subjectOfferingId === activity.subjectOfferingId &&
        a.component === activity.type,
    );

    const dists = allDistributions
      .filter((d) => d.activityId === activity.id)
      .filter((d) => {
        if (d.audienceType !== "batch" || !d.batchId) return true;
        return matchingAllocations.some((a) =>
          canTeacherAccessBatch(a, d.batchId!),
        );
      })
      .map((distribution) => ({
        distribution,
        batchName: distribution.batchId
          ? batchMap.get(distribution.batchId)?.name
          : undefined,
      }));

    const subs = allSubmissions
      .filter((s) => s.activityId === activity.id)
      .filter((s) => {
        if (!s.batchId) return true;
        return matchingAllocations.some((a) =>
          canTeacherAccessBatch(a, s.batchId!),
        );
      })
      .map((submission) => {
        const student = usersMap.get(submission.studentId);
        const enrollment = enrollmentByStudentClass.get(
          `${submission.studentId}:${submission.classId}`,
        );
        const batchName = submission.batchId
          ? batchMap.get(submission.batchId)?.name
          : enrollment
            ? batchMap.get(enrollment.batchId)?.name
            : undefined;
        const revs = revisionsBySub.get(submission.id) ?? [];
        return {
          submission,
          studentName: student?.displayName ?? submission.studentId,
          studentEmail: student?.email ?? "",
          rollNo: enrollment?.rollNo ?? "",
          batchName,
          latestRevision: revs[0],
          revisions: revs,
        };
      });

    activities.push({
      activity,
      subjectName: matchingOffer.subject.name,
      subjectShortName: matchingOffer.subject.shortName,
      subjectCode: matchingOffer.subject.code,
      className: matchingOffer.academicClass.name,
      distributions: dists,
      submissions: subs,
    });
  }

  activities.sort((a, b) =>
    b.activity.createdAt.localeCompare(a.activity.createdAt),
  );

  return {
    offerings,
    studentsByClass,
    activities,
  };
  });
}

export interface StudentAssignedActivityItem {
  activity: Activity;
  distribution: ActivityDistribution;
  subjectName: string;
  subjectShortName: string;
  subjectCode: string;
  className: string;
  batchName?: string;
  submission?: Submission;
  revisions: SubmissionRevision[];
}

export interface StudentWorkContext {
  enrollments: ScopedStudentEnrollmentItem[];
  items: StudentAssignedActivityItem[];
}

export async function loadStudentWorkContext(
  studentId: string,
): Promise<StudentWorkContext> {
  return cachedAsync(`student-workspace:${studentId}`, 20_000, async () => {
    const enrollments = await loadStudentScopedEnrollments(studentId);
  if (enrollments.length === 0) {
    return { enrollments: [], items: [] };
  }

  const db = getAdminDb();
  const offeringIds = enrollments.flatMap((e) =>
    e.offerings.map((o) => o.offering.id),
  );
  const [
    activitiesList,
    distributionsList,
    submissionsSnap,
    revisionsSnap,
  ] = await Promise.all([
    queryFieldIn<Activity>("activities", "subjectOfferingId", offeringIds),
    queryFieldIn<ActivityDistribution>(
      "activityDistributions",
      "subjectOfferingId",
      offeringIds,
    ),
    db.collection("submissions").where("studentId", "==", studentId).get(),
    db.collection("submissionRevisions").where("studentId", "==", studentId).get(),
  ]);

  const activityMap = new Map(
    activitiesList
      .filter((a) => a.status === "active")
      .map((a) => [a.id, a]),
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

  const items: StudentAssignedActivityItem[] = [];

  for (const enrollmentItem of enrollments) {
    const offeringById = new Map(
      enrollmentItem.offerings.map((o) => [o.offering.id, o]),
    );

    for (const distribution of distributions) {
      if (
        !isDistributionVisibleToStudent(distribution, enrollmentItem.enrollment)
      ) {
        continue;
      }

      const activity = activityMap.get(distribution.activityId);
      if (!activity) continue;

      const offerMeta = offeringById.get(distribution.subjectOfferingId);
      if (!offerMeta) continue;

      const submission = submissionByDist.get(distribution.id);
      const revisions = submission
        ? (revisionsBySub.get(submission.id) ?? [])
        : [];

      items.push({
        activity,
        distribution,
        subjectName: offerMeta.subject.name,
        subjectShortName: offerMeta.subject.shortName,
        subjectCode: offerMeta.subject.code,
        className: enrollmentItem.academicClass.name,
        batchName:
          distribution.audienceType === "batch"
            ? enrollmentItem.batch.name
            : undefined,
        submission,
        revisions,
      });
    }
  }

  items.sort((a, b) =>
    a.distribution.dueAt.localeCompare(b.distribution.dueAt),
  );

  return { enrollments, items };
  });
}
