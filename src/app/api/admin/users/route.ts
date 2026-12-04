import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import {
  invalidateAuthSessionCache,
  invalidateDataCaches,
} from "@/lib/cache/server-cache";
import { slugifyId } from "@/lib/auth/teacher-scope";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { createUserSchema, updateUserSchema } from "@/lib/validation/phase2";
import type {
  AcademicClass,
  Batch,
  Membership,
  StudentEnrollment,
  UserProfile,
} from "@/types/domain";

export async function GET() {
  const auth = await requireApiAuth(["admin"]);
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  const [usersSnap, membershipsSnap, enrollmentsSnap] = await Promise.all([
    db.collection("users").get(),
    db.collection("memberships").get(),
    db.collection("studentEnrollments").get(),
  ]);

  return NextResponse.json({
    users: usersSnap.docs.map((d) => d.data() as UserProfile),
    memberships: membershipsSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as Membership,
    ),
    studentEnrollments: enrollmentsSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as StudentEnrollment,
    ),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["admin"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid user payload." },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const db = getAdminDb();
    const adminAuth = getAdminAuth();
    const now = new Date().toISOString();

    const [tenantSnap, deptSnap] = await Promise.all([
      db.collection("tenants").doc(input.tenantId).get(),
      db.collection("departments").doc(input.departmentId).get(),
    ]);
    if (!tenantSnap.exists || !deptSnap.exists) {
      return NextResponse.json(
        { error: "Selected college or department does not exist." },
        { status: 400 },
      );
    }

    let classDoc: AcademicClass | null = null;
    let batchDoc: Batch | null = null;
    if (input.classId && input.batchId) {
      const [cSnap, bSnap] = await Promise.all([
        db.collection("classes").doc(input.classId).get(),
        db.collection("batches").doc(input.batchId).get(),
      ]);
      if (!cSnap.exists || !bSnap.exists) {
        return NextResponse.json(
          { error: "Selected class or batch does not exist." },
          { status: 400 },
        );
      }
      classDoc = { id: cSnap.id, ...cSnap.data() } as AcademicClass;
      batchDoc = { id: bSnap.id, ...bSnap.data() } as Batch;
      if (batchDoc.classId !== classDoc.id) {
        return NextResponse.json(
          { error: "Selected batch does not belong to the chosen class." },
          { status: 400 },
        );
      }
    }

    let uid: string;
    try {
      const existingAuth = await adminAuth.getUserByEmail(input.email);
      uid = existingAuth.uid;
      await adminAuth.updateUser(uid, {
        displayName: input.displayName,
        disabled: false,
      });
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code: unknown }).code)
          : "";
      if (code !== "auth/user-not-found") {
        throw err;
      }
      if (!input.password) {
        return NextResponse.json(
          {
            error:
              "Password (min 8 characters) is required when creating a new user account.",
          },
          { status: 400 },
        );
      }
      const created = await adminAuth.createUser({
        email: input.email,
        displayName: input.displayName,
        password: input.password,
        emailVerified: true,
        disabled: false,
      });
      uid = created.uid;
    }

    const userProfile: UserProfile = {
      uid,
      email: input.email.toLowerCase(),
      displayName: input.displayName,
      isSuperAdmin: input.isSuperAdmin,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    await db.collection("users").doc(uid).set(userProfile, { merge: true });

    const membershipId = slugifyId(input.departmentId, uid);
    const membership: Membership = {
      id: membershipId,
      userId: uid,
      tenantId: input.tenantId,
      departmentId: input.departmentId,
      roles: input.roles,
      ...(input.yearLevels.length > 0 ? { yearLevels: input.yearLevels } : {}),
      ...(classDoc ? { classLabel: classDoc.name, semesterLabel: classDoc.semesterLabel } : {}),
      ...(batchDoc ? { batchLabel: batchDoc.name } : {}),
      ...(input.rollNo ? { rollNo: input.rollNo } : {}),
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    await db.collection("memberships").doc(membershipId).set(membership, { merge: true });

    let enrollment: StudentEnrollment | null = null;
    if (input.roles.includes("student") && classDoc && batchDoc) {
      const rollNo =
        input.rollNo?.trim() || input.email.split("@")[0] || uid.slice(0, 8);
      const enrollmentId = slugifyId(classDoc.id, uid);
      enrollment = {
        id: enrollmentId,
        tenantId: input.tenantId,
        departmentId: input.departmentId,
        academicSessionId: classDoc.academicSessionId,
        studentId: uid,
        classId: classDoc.id,
        batchId: batchDoc.id,
        rollNo,
        status: "active",
        createdAt: now,
        updatedAt: now,
      };
      await db
        .collection("studentEnrollments")
        .doc(enrollmentId)
        .set(enrollment, { merge: true });
    }

    invalidateDataCaches();
    invalidateAuthSessionCache(uid);
    return NextResponse.json(
      { ok: true, user: userProfile, membership, enrollment },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save user.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(["admin"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid user update." },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const db = getAdminDb();
    const adminAuth = getAdminAuth();
    const now = new Date().toISOString();

    const userRef = db.collection("users").doc(input.uid);
    const userSnap = await userRef.get();
    if (!userSnap.exists) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }
    const existingUser = userSnap.data() as UserProfile;

    // Prevent deactivating or demoting the last active Super-Admin
    if (
      existingUser.isSuperAdmin &&
      (input.status === "inactive" || input.isSuperAdmin === false)
    ) {
      const superAdminsSnap = await db
        .collection("users")
        .where("isSuperAdmin", "==", true)
        .where("status", "==", "active")
        .get();
      const otherActiveSuperAdmins = superAdminsSnap.docs.filter(
        (d) => d.id !== input.uid,
      );
      if (otherActiveSuperAdmins.length === 0) {
        return NextResponse.json(
          {
            error:
              "Cannot deactivate or remove super-admin rights from the last active Super-Admin.",
          },
          { status: 400 },
        );
      }
    }

    const userUpdates: Record<string, unknown> = { updatedAt: now };
    if (input.displayName !== undefined) {
      userUpdates.displayName = input.displayName;
    }
    if (input.status !== undefined) {
      userUpdates.status = input.status;
    }
    if (input.isSuperAdmin !== undefined) {
      userUpdates.isSuperAdmin = input.isSuperAdmin;
    }

    await userRef.update(userUpdates);

    if (input.status !== undefined || input.displayName !== undefined) {
      await adminAuth.updateUser(input.uid, {
        ...(input.displayName !== undefined
          ? { displayName: input.displayName }
          : {}),
        ...(input.status !== undefined
          ? { disabled: input.status === "inactive" }
          : {}),
      });
      if (input.status === "inactive") {
        await adminAuth.revokeRefreshTokens(input.uid);
      }
    }

    if (input.membershipId) {
      const mRef = db.collection("memberships").doc(input.membershipId);
      const mSnap = await mRef.get();
      if (mSnap.exists) {
        const mUpdates: Record<string, unknown> = { updatedAt: now };
        if (input.roles !== undefined) mUpdates.roles = input.roles;
        if (input.yearLevels !== undefined)
          mUpdates.yearLevels = input.yearLevels;
        if (input.departmentId !== undefined)
          mUpdates.departmentId = input.departmentId;
        if (input.status !== undefined) mUpdates.status = input.status;
        await mRef.update(mUpdates);
      }
    }

    invalidateDataCaches();
    invalidateAuthSessionCache(input.uid);
    return NextResponse.json({ ok: true, uid: input.uid });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update user.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
