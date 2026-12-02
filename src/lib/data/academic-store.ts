import { getAdminDb } from "@/lib/firebase/admin";
import type {
  AcademicClass,
  AcademicSession,
  Batch,
  Department,
  Membership,
  Program,
  StudentEnrollment,
  Subject,
  SubjectOffering,
  TeachingAllocation,
  Tenant,
  UserProfile,
} from "@/types/domain";

export interface AcademicSnapshot {
  tenants: Tenant[];
  departments: Department[];
  programs: Program[];
  academicSessions: AcademicSession[];
  classes: AcademicClass[];
  batches: Batch[];
  subjects: Subject[];
  subjectOfferings: SubjectOffering[];
  teachingAllocations: TeachingAllocation[];
  studentEnrollments: StudentEnrollment[];
  users: UserProfile[];
  memberships: Membership[];
}

function mapDocs<T>(
  docs: FirebaseFirestore.QueryDocumentSnapshot[],
): T[] {
  return docs.map((d) => ({ id: d.id, ...d.data() }) as T);
}

export async function loadAcademicSnapshot(): Promise<AcademicSnapshot> {
  const db = getAdminDb();

  const [
    tenantsSnap,
    departmentsSnap,
    programsSnap,
    sessionsSnap,
    classesSnap,
    batchesSnap,
    subjectsSnap,
    offeringsSnap,
    allocationsSnap,
    enrollmentsSnap,
    usersSnap,
    membershipsSnap,
  ] = await Promise.all([
    db.collection("tenants").get(),
    db.collection("departments").get(),
    db.collection("programs").get(),
    db.collection("academicSessions").get(),
    db.collection("classes").get(),
    db.collection("batches").get(),
    db.collection("subjects").get(),
    db.collection("subjectOfferings").get(),
    db.collection("teachingAllocations").get(),
    db.collection("studentEnrollments").get(),
    db.collection("users").get(),
    db.collection("memberships").get(),
  ]);

  return {
    tenants: mapDocs<Tenant>(tenantsSnap.docs),
    departments: mapDocs<Department>(departmentsSnap.docs),
    programs: mapDocs<Program>(programsSnap.docs),
    academicSessions: mapDocs<AcademicSession>(sessionsSnap.docs),
    classes: mapDocs<AcademicClass>(classesSnap.docs),
    batches: mapDocs<Batch>(batchesSnap.docs),
    subjects: mapDocs<Subject>(subjectsSnap.docs),
    subjectOfferings: mapDocs<SubjectOffering>(offeringsSnap.docs),
    teachingAllocations: mapDocs<TeachingAllocation>(allocationsSnap.docs),
    studentEnrollments: mapDocs<StudentEnrollment>(enrollmentsSnap.docs),
    users: usersSnap.docs.map((d) => d.data() as UserProfile),
    memberships: mapDocs<Membership>(membershipsSnap.docs),
  };
}

export interface ScopedTeacherOfferingItem {
  allocation: TeachingAllocation;
  offering: SubjectOffering;
  subject: Subject;
  academicClass: AcademicClass;
  academicSession: AcademicSession;
  department: Department;
  batches: Batch[];
  enrolledStudentCount: number;
}

export async function loadTeacherScopedOfferings(
  teacherId: string,
): Promise<ScopedTeacherOfferingItem[]> {
  const db = getAdminDb();
  const allocationsSnap = await db
    .collection("teachingAllocations")
    .where("teacherId", "==", teacherId)
    .where("status", "==", "active")
    .get();

  const allocations = mapDocs<TeachingAllocation>(allocationsSnap.docs);
  if (allocations.length === 0) {
    return [];
  }

  const [
    offeringsSnap,
    subjectsSnap,
    classesSnap,
    sessionsSnap,
    deptsSnap,
    batchesSnap,
    enrollmentsSnap,
  ] = await Promise.all([
    db.collection("subjectOfferings").where("status", "==", "active").get(),
    db.collection("subjects").where("status", "==", "active").get(),
    db.collection("classes").where("status", "==", "active").get(),
    db.collection("academicSessions").where("status", "==", "active").get(),
    db.collection("departments").where("status", "==", "active").get(),
    db.collection("batches").where("status", "==", "active").get(),
    db.collection("studentEnrollments").where("status", "==", "active").get(),
  ]);

  const offerings = new Map(
    mapDocs<SubjectOffering>(offeringsSnap.docs).map((o) => [o.id, o]),
  );
  const subjects = new Map(
    mapDocs<Subject>(subjectsSnap.docs).map((s) => [s.id, s]),
  );
  const classes = new Map(
    mapDocs<AcademicClass>(classesSnap.docs).map((c) => [c.id, c]),
  );
  const sessions = new Map(
    mapDocs<AcademicSession>(sessionsSnap.docs).map((s) => [s.id, s]),
  );
  const departments = new Map(
    mapDocs<Department>(deptsSnap.docs).map((d) => [d.id, d]),
  );
  const allBatches = mapDocs<Batch>(batchesSnap.docs);
  const allEnrollments = mapDocs<StudentEnrollment>(enrollmentsSnap.docs);

  const items: ScopedTeacherOfferingItem[] = [];

  for (const allocation of allocations) {
    const offering = offerings.get(allocation.subjectOfferingId);
    if (!offering) continue;
    const subject = subjects.get(offering.subjectId);
    const academicClass = classes.get(offering.classId);
    const academicSession = sessions.get(offering.academicSessionId);
    const department = departments.get(offering.departmentId);
    if (!subject || !academicClass || !academicSession || !department) continue;

    const classBatches = allBatches.filter(
      (b) => b.classId === academicClass.id,
    );
    const scopedBatches =
      allocation.batchIds.length > 0
        ? classBatches.filter((b) => allocation.batchIds.includes(b.id))
        : classBatches;

    const scopedBatchIds = new Set(scopedBatches.map((b) => b.id));
    const enrolledStudentCount = allEnrollments.filter(
      (e) =>
        e.classId === academicClass.id &&
        (allocation.batchIds.length === 0 || scopedBatchIds.has(e.batchId)),
    ).length;

    items.push({
      allocation,
      offering,
      subject,
      academicClass,
      academicSession,
      department,
      batches: scopedBatches,
      enrolledStudentCount,
    });
  }

  return items;
}

export interface ScopedStudentEnrollmentItem {
  enrollment: StudentEnrollment;
  academicClass: AcademicClass;
  batch: Batch;
  academicSession: AcademicSession;
  department: Department;
  offerings: Array<{
    offering: SubjectOffering;
    subject: Subject;
  }>;
}

export async function loadStudentScopedEnrollments(
  studentId: string,
): Promise<ScopedStudentEnrollmentItem[]> {
  const db = getAdminDb();
  const enrollmentsSnap = await db
    .collection("studentEnrollments")
    .where("studentId", "==", studentId)
    .where("status", "==", "active")
    .get();

  const enrollments = mapDocs<StudentEnrollment>(enrollmentsSnap.docs);
  if (enrollments.length === 0) {
    return [];
  }

  const [classesSnap, batchesSnap, sessionsSnap, deptsSnap, offeringsSnap, subjectsSnap] =
    await Promise.all([
      db.collection("classes").where("status", "==", "active").get(),
      db.collection("batches").where("status", "==", "active").get(),
      db.collection("academicSessions").where("status", "==", "active").get(),
      db.collection("departments").where("status", "==", "active").get(),
      db.collection("subjectOfferings").where("status", "==", "active").get(),
      db.collection("subjects").where("status", "==", "active").get(),
    ]);

  const classes = new Map(
    mapDocs<AcademicClass>(classesSnap.docs).map((c) => [c.id, c]),
  );
  const batches = new Map(mapDocs<Batch>(batchesSnap.docs).map((b) => [b.id, b]));
  const sessions = new Map(
    mapDocs<AcademicSession>(sessionsSnap.docs).map((s) => [s.id, s]),
  );
  const departments = new Map(
    mapDocs<Department>(deptsSnap.docs).map((d) => [d.id, d]),
  );
  const allOfferings = mapDocs<SubjectOffering>(offeringsSnap.docs);
  const subjects = new Map(
    mapDocs<Subject>(subjectsSnap.docs).map((s) => [s.id, s]),
  );

  const result: ScopedStudentEnrollmentItem[] = [];
  for (const enrollment of enrollments) {
    const academicClass = classes.get(enrollment.classId);
    const batch = batches.get(enrollment.batchId);
    const academicSession = sessions.get(enrollment.academicSessionId);
    const department = departments.get(enrollment.departmentId);
    if (!academicClass || !batch || !academicSession || !department) continue;

    const allowedOfferingIds =
      enrollment.subjectOfferingIds && enrollment.subjectOfferingIds.length > 0
        ? new Set(enrollment.subjectOfferingIds)
        : null;

    const classOfferings = allOfferings
      .filter(
        (o) =>
          o.classId === academicClass.id &&
          o.academicSessionId === academicSession.id &&
          (!allowedOfferingIds || allowedOfferingIds.has(o.id)),
      )
      .map((offering) => {
        const subject = subjects.get(offering.subjectId);
        return subject ? { offering, subject } : null;
      })
      .filter((x): x is { offering: SubjectOffering; subject: Subject } => x !== null);

    result.push({
      enrollment,
      academicClass,
      batch,
      academicSession,
      department,
      offerings: classOfferings,
    });
  }

  return result;
}
