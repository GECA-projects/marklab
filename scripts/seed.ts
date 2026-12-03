import fs from "node:fs";
import path from "node:path";
import { getAdminAuth, getAdminDb } from "../src/lib/firebase/admin";
import type {
  AcademicClass,
  AcademicSession,
  ApprovedStudentRosterEntry,
  Batch,
  Department,
  Membership,
  MembershipRole,
  Program,
  StudentEnrollment,
  Subject,
  SubjectOffering,
  TeachingAllocation,
  Tenant,
  UserProfile,
} from "../src/types/domain";

function loadLocalEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  }
}

interface SeedAccount {
  key: string;
  email: string;
  displayName: string;
  isSuperAdmin: boolean;
  membership: {
    id: string;
    tenantId: string;
    departmentId: string;
    roles: MembershipRole[];
    yearLevels?: string[];
    classLabel?: string;
    semesterLabel?: string;
    batchLabel?: string;
    rollNo?: string;
  };
}

function buildDemoAccounts(superAdminEmail: string): SeedAccount[] {
  const accounts: SeedAccount[] = [
    {
      key: "owner_super_admin",
      email: superAdminEmail.toLowerCase(),
      displayName: "Tareque Syed (Super-Admin)",
      isSuperAdmin: true,
      membership: {
        id: "geca_owner_super_admin",
        tenantId: "geca",
        departmentId: "geca-it",
        roles: ["hod"],
      },
    },
    {
      key: "hod_it",
      email: "hod.it@geca.ac.in",
      displayName: "Dr. R. K. Sharma (IT HOD)",
      isSuperAdmin: false,
      membership: {
        id: "geca_it_hod",
        tenantId: "geca",
        departmentId: "geca-it",
        roles: ["hod", "teacher"],
        yearLevels: ["SY", "TY", "Fourth Year"],
        classLabel: "SY IT",
      },
    },
    {
      key: "pa_it",
      email: "pa.it@geca.ac.in",
      displayName: "Meena Kulkarni (Demo PA)",
      isSuperAdmin: false,
      membership: {
        id: "geca_it_pa",
        tenantId: "geca",
        departmentId: "geca-it",
        roles: ["pa"],
      },
    },
    {
      key: "teacher_theory",
      email: "teacher.theory@geca.ac.in",
      displayName: "Prof. A. Kulkarni (Demo Teacher)",
      isSuperAdmin: false,
      membership: {
        id: "geca_it_teacher_theory",
        tenantId: "geca",
        departmentId: "geca-it",
        roles: ["teacher"],
        yearLevels: ["SY", "TY"],
        classLabel: "SY IT, TY IT",
      },
    },
    {
      key: "teacher_practical",
      email: "teacher.practical@geca.ac.in",
      displayName: "Prof. S. Deshmukh (Demo Teacher)",
      isSuperAdmin: false,
      membership: {
        id: "geca_it_teacher_practical",
        tenantId: "geca",
        departmentId: "geca-it",
        roles: ["teacher"],
        yearLevels: ["SY"],
        classLabel: "SY IT",
        batchLabel: "Batch A, Batch B",
      },
    },
    {
      key: "student_batch_a",
      email: "bt25f06f001@geca.ac.in",
      displayName: "Aarav Patil (Demo Student)",
      isSuperAdmin: false,
      membership: {
        id: "geca_it_bt25f06f001",
        tenantId: "geca",
        departmentId: "geca-it",
        roles: ["student"],
        yearLevels: ["SY"],
        classLabel: "SY IT",
        semesterLabel: "Semester 3",
        batchLabel: "Batch A",
        rollNo: "bt25f06f001",
      },
    },
    {
      key: "student_batch_b",
      email: "bt25f06f002@geca.ac.in",
      displayName: "Sneha Joshi (Demo Student)",
      isSuperAdmin: false,
      membership: {
        id: "geca_it_bt25f06f002",
        tenantId: "geca",
        departmentId: "geca-it",
        roles: ["student"],
        yearLevels: ["SY"],
        classLabel: "SY IT",
        semesterLabel: "Semester 3",
        batchLabel: "Batch B",
        rollNo: "bt25f06f002",
      },
    },
  ];

  if (superAdminEmail.toLowerCase() !== "admin.demo@geca.ac.in") {
    accounts.push({
      key: "admin_demo",
      email: "admin.demo@geca.ac.in",
      displayName: "Demo Super-Admin",
      isSuperAdmin: true,
      membership: {
        id: "geca_admin_demo",
        tenantId: "geca",
        departmentId: "geca-it",
        roles: ["hod"],
      },
    });
  }

  return accounts;
}

async function ensureAuthUser(
  email: string,
  displayName: string,
  password: string,
) {
  const auth = getAdminAuth();
  try {
    const existing = await auth.getUserByEmail(email);
    await auth.updateUser(existing.uid, {
      displayName,
      password,
      disabled: false,
      emailVerified: true,
    });
    return { uid: existing.uid, created: false };
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code: unknown }).code)
        : "";
    if (code !== "auth/user-not-found") {
      throw err;
    }
    const created = await auth.createUser({
      email,
      displayName,
      password,
      emailVerified: true,
      disabled: false,
    });
    return { uid: created.uid, created: true };
  }
}

async function seed() {
  loadLocalEnv();

  const demoPassword = process.env.SEED_DEMO_PASSWORD;
  if (!demoPassword || demoPassword.length < 8) {
    throw new Error(
      "SEED_DEMO_PASSWORD must be set in .env.local (at least 8 characters) before running the seed script.",
    );
  }

  const superAdminEmail =
    process.env.SUPER_ADMIN_EMAIL?.trim() || "tareque1234syed@gmail.com";

  const now = new Date().toISOString();
  const db = getAdminDb();

  const tenant: Tenant = {
    id: "geca",
    name: "Government College of Engineering, Aurangabad",
    shortCode: "GECA",
    status: "active",
    createdAt: now,
    updatedAt: now,
  };

  const department: Department = {
    id: "geca-it",
    tenantId: "geca",
    name: "Information Technology",
    shortCode: "IT",
    emailDeptCode: "f06",
    status: "active",
    createdAt: now,
    updatedAt: now,
  };

  const program: Program = {
    id: "geca-it-btech-it",
    tenantId: "geca",
    departmentId: "geca-it",
    name: "Bachelor of Technology (Information Technology)",
    shortCode: "B.Tech IT",
    durationYears: 4,
    status: "active",
    createdAt: now,
    updatedAt: now,
  };

  const academicSession: AcademicSession = {
    id: "geca-2026-27",
    tenantId: "geca",
    name: "2026-27",
    isCurrent: true,
    status: "active",
    createdAt: now,
    updatedAt: now,
  };

  const syItClass: AcademicClass = {
    id: "geca-it-geca-2026-27-sy-it",
    tenantId: "geca",
    departmentId: "geca-it",
    programId: program.id,
    academicSessionId: academicSession.id,
    yearLabel: "Second Year",
    semesterLabel: "Semester 3",
    name: "SY IT",
    status: "active",
    createdAt: now,
    updatedAt: now,
  };

  const batchA: Batch = {
    id: `${syItClass.id}-batch-a`,
    tenantId: "geca",
    departmentId: "geca-it",
    classId: syItClass.id,
    name: "Batch A",
    status: "active",
    createdAt: now,
    updatedAt: now,
  };

  const batchB: Batch = {
    id: `${syItClass.id}-batch-b`,
    tenantId: "geca",
    departmentId: "geca-it",
    classId: syItClass.id,
    name: "Batch B",
    status: "active",
    createdAt: now,
    updatedAt: now,
  };

  const subjects: Subject[] = [
    {
      id: "geca-it-it201",
      tenantId: "geca",
      departmentId: "geca-it",
      code: "IT201",
      name: "Object Oriented Programming",
      shortName: "OOP",
      hasTheory: true,
      hasPractical: true,
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "geca-it-it202",
      tenantId: "geca",
      departmentId: "geca-it",
      code: "IT202",
      name: "Database Management Systems",
      shortName: "DBMS",
      hasTheory: true,
      hasPractical: true,
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
  ];

  const offerings: SubjectOffering[] = subjects.map((subject) => ({
    id: `${syItClass.id}-${subject.id}`,
    tenantId: "geca",
    departmentId: "geca-it",
    academicSessionId: academicSession.id,
    classId: syItClass.id,
    subjectId: subject.id,
    status: "active",
    createdAt: now,
    updatedAt: now,
  }));

  await Promise.all([
    db.collection("tenants").doc(tenant.id).set(tenant, { merge: true }),
    db.collection("departments").doc(department.id).set(department, { merge: true }),
    db.collection("programs").doc(program.id).set(program, { merge: true }),
    db.collection("academicSessions").doc(academicSession.id).set(academicSession, { merge: true }),
    db.collection("classes").doc(syItClass.id).set(syItClass, { merge: true }),
    db.collection("batches").doc(batchA.id).set(batchA, { merge: true }),
    db.collection("batches").doc(batchB.id).set(batchB, { merge: true }),
    ...subjects.map((s) => db.collection("subjects").doc(s.id).set(s, { merge: true })),
    ...offerings.map((o) =>
      db.collection("subjectOfferings").doc(o.id).set(o, { merge: true }),
    ),
  ]);

  const accounts = buildDemoAccounts(superAdminEmail);
  const uidByKey = new Map<string, string>();

  for (const account of accounts) {
    const { uid, created } = await ensureAuthUser(
      account.email,
      account.displayName,
      demoPassword,
    );
    uidByKey.set(account.key, uid);

    const userDoc: UserProfile = {
      uid,
      email: account.email,
      displayName: account.displayName,
      isSuperAdmin: account.isSuperAdmin,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    const m: Membership = {
      id: account.membership.id,
      userId: uid,
      tenantId: account.membership.tenantId,
      departmentId: account.membership.departmentId,
      roles: account.membership.roles,
      ...(account.membership.yearLevels
        ? { yearLevels: account.membership.yearLevels }
        : {}),
      ...(account.membership.classLabel
        ? { classLabel: account.membership.classLabel }
        : {}),
      ...(account.membership.semesterLabel
        ? { semesterLabel: account.membership.semesterLabel }
        : {}),
      ...(account.membership.batchLabel
        ? { batchLabel: account.membership.batchLabel }
        : {}),
      ...(account.membership.rollNo ? { rollNo: account.membership.rollNo } : {}),
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    await Promise.all([
      db.collection("users").doc(uid).set(userDoc, { merge: true }),
      db.collection("memberships").doc(m.id).set(m, { merge: true }),
    ]);

    console.log(
      `${created ? "Created" : "Updated"} ${account.key} account: ${account.email} (uid=${uid})`,
    );
  }

  const theoryUid = uidByKey.get("teacher_theory")!;
  const practicalUid = uidByKey.get("teacher_practical")!;
  const studentAUid = uidByKey.get("student_batch_a")!;
  const studentBUid = uidByKey.get("student_batch_b")!;

  const oopOffering = offerings[0]!;
  const dbmsOffering = offerings[1]!;

  const allocations: TeachingAllocation[] = [
    {
      id: `${oopOffering.id}-theory-${theoryUid}`.toLowerCase(),
      tenantId: "geca",
      departmentId: "geca-it",
      academicSessionId: academicSession.id,
      subjectOfferingId: oopOffering.id,
      teacherId: theoryUid,
      component: "theory",
      classId: syItClass.id,
      batchIds: [],
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `${dbmsOffering.id}-theory-${theoryUid}`.toLowerCase(),
      tenantId: "geca",
      departmentId: "geca-it",
      academicSessionId: academicSession.id,
      subjectOfferingId: dbmsOffering.id,
      teacherId: theoryUid,
      component: "theory",
      classId: syItClass.id,
      batchIds: [],
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `${oopOffering.id}-practical-${practicalUid}`.toLowerCase(),
      tenantId: "geca",
      departmentId: "geca-it",
      academicSessionId: academicSession.id,
      subjectOfferingId: oopOffering.id,
      teacherId: practicalUid,
      component: "practical",
      classId: syItClass.id,
      batchIds: [batchA.id, batchB.id],
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
  ];

  const enrollments: StudentEnrollment[] = [
    {
      id: `${syItClass.id}-${studentAUid}`.toLowerCase(),
      tenantId: "geca",
      departmentId: "geca-it",
      academicSessionId: academicSession.id,
      studentId: studentAUid,
      classId: syItClass.id,
      batchId: batchA.id,
      rollNo: "bt25f06f001",
      subjectOfferingIds: [oopOffering.id, dbmsOffering.id],
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `${syItClass.id}-${studentBUid}`.toLowerCase(),
      tenantId: "geca",
      departmentId: "geca-it",
      academicSessionId: academicSession.id,
      studentId: studentBUid,
      classId: syItClass.id,
      batchId: batchB.id,
      rollNo: "bt25f06f002",
      subjectOfferingIds: [oopOffering.id, dbmsOffering.id],
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
  ];

  const rosterEntries: ApprovedStudentRosterEntry[] = [
    {
      id: `${oopOffering.id}-bt25f06f001-geca-ac-in`,
      tenantId: "geca",
      departmentId: "geca-it",
      academicSessionId: academicSession.id,
      classId: syItClass.id,
      batchId: batchA.id,
      subjectOfferingId: oopOffering.id,
      rollNo: "bt25f06f001",
      studentName: "Aarav Patil (Demo Student)",
      email: "bt25f06f001@geca.ac.in",
      uploadedByUid: theoryUid,
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `${oopOffering.id}-bt25f06f002-geca-ac-in`,
      tenantId: "geca",
      departmentId: "geca-it",
      academicSessionId: academicSession.id,
      classId: syItClass.id,
      batchId: batchB.id,
      subjectOfferingId: oopOffering.id,
      rollNo: "bt25f06f002",
      studentName: "Sneha Joshi (Demo Student)",
      email: "bt25f06f002@geca.ac.in",
      uploadedByUid: theoryUid,
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
  ];

  await Promise.all([
    ...allocations.map((a) =>
      db.collection("teachingAllocations").doc(a.id).set(a, { merge: true }),
    ),
    ...enrollments.map((e) =>
      db.collection("studentEnrollments").doc(e.id).set(e, { merge: true }),
    ),
    ...rosterEntries.map((r) =>
      db.collection("approvedStudentRoster").doc(r.id).set(r, { merge: true }),
    ),
  ]);

  console.log("MarkLab Phase 2.5 seed complete.");
}

seed().catch((err) => {
  console.error("Seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
