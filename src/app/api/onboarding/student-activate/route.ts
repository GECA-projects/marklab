import { NextResponse } from "next/server";
import { slugifyId } from "@/lib/auth/teacher-scope";
import {
  invalidateAuthSessionCache,
  invalidateDataCaches,
} from "@/lib/cache/server-cache";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { studentActivationSchema } from "@/lib/validation/phase25";
import type {
  AcademicClass,
  ApprovedStudentRosterEntry,
  Batch,
  Membership,
  StudentEnrollment,
  UserProfile,
} from "@/types/domain";

export async function POST(request: Request) {
  const limited = enforceRateLimit({ request, tier: "auth" });
  if (limited) return limited;

  try {
    const body = await request.json();
    const parsed = studentActivationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid activation details.",
        },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const db = getAdminDb();
    const adminAuth = getAdminAuth();
    const now = new Date().toISOString();

    const rosterSnap = await db
      .collection("approvedStudentRoster")
      .where("email", "==", input.email)
      .where("status", "==", "active")
      .get();

    const rosterEntries = rosterSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as ApprovedStudentRosterEntry,
    );

    if (rosterEntries.length === 0) {
      return NextResponse.json(
        {
          error:
            "Your college email is not on the approved subject roster. Please contact your subject teacher, HOD, or admin.",
        },
        { status: 403 },
      );
    }

    const firstEntry = rosterEntries[0]!;
    const resolvedName =
      input.displayName?.trim() || firstEntry.studentName || input.email;

    let uid: string;
    try {
      const existingAuth = await adminAuth.getUserByEmail(input.email);
      const userDoc = await db.collection("users").doc(existingAuth.uid).get();
      if (userDoc.exists && userDoc.data()?.status === "active") {
        return NextResponse.json(
          {
            error:
              "Your account is already active. Please sign in with your password.",
          },
          { status: 409 },
        );
      }
      uid = existingAuth.uid;
      await adminAuth.updateUser(uid, {
        displayName: resolvedName,
        password: input.password,
        emailVerified: true,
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
      const created = await adminAuth.createUser({
        email: input.email,
        displayName: resolvedName,
        password: input.password,
        emailVerified: true,
        disabled: false,
      });
      uid = created.uid;
    }

    const userDoc: UserProfile = {
      uid,
      email: input.email,
      displayName: resolvedName,
      isSuperAdmin: false,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };
    await db.collection("users").doc(uid).set(userDoc, { merge: true });

    // Group roster entries by classId so each class gets an accurate StudentEnrollment
    const byClass = new Map<string, ApprovedStudentRosterEntry[]>();
    for (const entry of rosterEntries) {
      const list = byClass.get(entry.classId) ?? [];
      list.push(entry);
      byClass.set(entry.classId, list);
    }

    for (const [classId, entries] of byClass.entries()) {
      const lead = entries[0]!;
      const [classSnap, batchSnap] = await Promise.all([
        db.collection("classes").doc(classId).get(),
        db.collection("batches").doc(lead.batchId).get(),
      ]);
      const cls = classSnap.exists
        ? (classSnap.data() as AcademicClass)
        : null;
      const batch = batchSnap.exists ? (batchSnap.data() as Batch) : null;

      const membershipId = slugifyId(lead.departmentId, uid);
      const membership: Membership = {
        id: membershipId,
        userId: uid,
        tenantId: lead.tenantId,
        departmentId: lead.departmentId,
        roles: ["student"],
        ...(cls ? { yearLevels: [cls.yearLabel], classLabel: cls.name, semesterLabel: cls.semesterLabel } : {}),
        ...(batch ? { batchLabel: batch.name } : {}),
        rollNo: lead.rollNo,
        status: "active",
        createdAt: now,
        updatedAt: now,
      };

      const enrollmentId = slugifyId(classId, uid);
      const subjectOfferingIds = Array.from(
        new Set(entries.map((e) => e.subjectOfferingId)),
      );
      const enrollment: StudentEnrollment = {
        id: enrollmentId,
        tenantId: lead.tenantId,
        departmentId: lead.departmentId,
        academicSessionId: lead.academicSessionId,
        studentId: uid,
        classId,
        batchId: lead.batchId,
        rollNo: lead.rollNo,
        subjectOfferingIds,
        status: "active",
        createdAt: now,
        updatedAt: now,
      };

      await Promise.all([
        db.collection("memberships").doc(membershipId).set(membership, { merge: true }),
        db
          .collection("studentEnrollments")
          .doc(enrollmentId)
          .set(enrollment, { merge: true }),
      ]);
    }

    invalidateDataCaches();
    invalidateAuthSessionCache();

    return NextResponse.json(
      {
        ok: true,
        email: input.email,
        enrolledSubjectsCount: rosterEntries.length,
        message: "Student account activated. You can now sign in.",
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to activate student account.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
