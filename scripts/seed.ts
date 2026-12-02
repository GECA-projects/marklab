import fs from "node:fs";
import path from "node:path";
import { getAdminAuth, getAdminDb } from "../src/lib/firebase/admin";
import type {
  Department,
  Membership,
  MembershipRole,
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
  membership?: {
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

const DEMO_ACCOUNTS: SeedAccount[] = [
  {
    key: "admin",
    email: "admin.demo@geca.ac.in",
    displayName: "Dr. R. K. Sharma (Demo Admin)",
    isSuperAdmin: true,
    membership: {
      id: "geca_admin_demo",
      tenantId: "geca",
      departmentId: "geca-it",
      roles: ["hod"],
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

  await db
    .collection("tenants")
    .doc(tenant.id)
    .set(
      {
        name: tenant.name,
        shortCode: tenant.shortCode,
        status: tenant.status,
        updatedAt: now,
        createdAt: tenant.createdAt,
      },
      { merge: true },
    );

  await db
    .collection("departments")
    .doc(department.id)
    .set(
      {
        tenantId: department.tenantId,
        name: department.name,
        shortCode: department.shortCode,
        emailDeptCode: department.emailDeptCode,
        status: department.status,
        updatedAt: now,
        createdAt: department.createdAt,
      },
      { merge: true },
    );

  console.log("Seeded tenant: GECA (geca) -> Department: IT (geca-it)");

  for (const account of DEMO_ACCOUNTS) {
    const { uid, created } = await ensureAuthUser(
      account.email,
      account.displayName,
      demoPassword,
    );

    const userDoc: UserProfile = {
      uid,
      email: account.email,
      displayName: account.displayName,
      isSuperAdmin: account.isSuperAdmin,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    await db.collection("users").doc(uid).set(userDoc, { merge: true });

    if (account.membership) {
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
        ...(account.membership.rollNo
          ? { rollNo: account.membership.rollNo }
          : {}),
        status: "active",
        createdAt: now,
        updatedAt: now,
      };

      await db.collection("memberships").doc(m.id).set(m, { merge: true });
    }

    console.log(
      `${created ? "Created" : "Updated"} ${account.key} account: ${account.email} (uid=${uid})`,
    );
  }

  console.log("MarkLab Phase 1 seed complete.");
}

seed().catch((err) => {
  console.error("Seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
