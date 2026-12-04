import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import {
  invalidateAuthSessionCache,
  invalidateDataCaches,
} from "@/lib/cache/server-cache";
import { slugifyId } from "@/lib/auth/teacher-scope";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { reviewOnboardingRequestSchema } from "@/lib/validation/phase25";
import type {
  AuthSession,
  Membership,
  SubjectOffering,
  TeacherOnboardingRequest,
  TeachingAllocation,
  UserProfile,
} from "@/types/domain";

function getAuthorizedDeptIds(session: AuthSession): "ALL" | string[] {
  if (session.isSuperAdmin) return "ALL";
  return session.memberships
    .filter((m) => m.status === "active" && m.roles.includes("hod"))
    .map((m) => m.departmentId);
}

export async function GET() {
  const auth = await requireApiAuth(["admin", "hod"]);
  if (!auth.ok) return auth.response;

  const deptScope = getAuthorizedDeptIds(auth.session);
  if (deptScope !== "ALL" && deptScope.length === 0) {
    return NextResponse.json(
      { error: "Forbidden: no active HOD department scope." },
      { status: 403 },
    );
  }

  const db = getAdminDb();
  const snap = await db.collection("teacherOnboardingRequests").get();
  const allRequests = snap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as TeacherOnboardingRequest,
  );

  const visible =
    deptScope === "ALL"
      ? allRequests
      : allRequests.filter((r) => deptScope.includes(r.departmentId));

  visible.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return NextResponse.json({ requests: visible });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["admin", "hod"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  const deptScope = getAuthorizedDeptIds(auth.session);
  if (deptScope !== "ALL" && deptScope.length === 0) {
    return NextResponse.json(
      { error: "Forbidden: no active HOD department scope." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json();
    const parsed = reviewOnboardingRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid review payload." },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const db = getAdminDb();
    const adminAuth = getAdminAuth();
    const now = new Date().toISOString();

    const reqRef = db
      .collection("teacherOnboardingRequests")
      .doc(input.requestId);
    const reqSnap = await reqRef.get();
    if (!reqSnap.exists) {
      return NextResponse.json(
        { error: "Onboarding request not found." },
        { status: 404 },
      );
    }

    const reqDoc = {
      id: reqSnap.id,
      ...reqSnap.data(),
    } as TeacherOnboardingRequest;

    if (deptScope !== "ALL" && !deptScope.includes(reqDoc.departmentId)) {
      return NextResponse.json(
        {
          error:
            "Forbidden: you can only review faculty requests inside your own department.",
        },
        { status: 403 },
      );
    }

    if (reqDoc.status !== "pending") {
      return NextResponse.json(
        { error: `Request has already been ${reqDoc.status}.` },
        { status: 409 },
      );
    }

    if (input.decision === "reject") {
      await reqRef.update({
        status: "rejected",
        reviewedByUid: auth.session.uid,
        reviewedAt: now,
        ...(input.reviewNote ? { reviewNote: input.reviewNote } : {}),
        updatedAt: now,
      });
      invalidateDataCaches();
      return NextResponse.json({ ok: true, status: "rejected" });
    }

    // Approve: enable Firebase Auth account + create user + membership + allocations
    const uid =
      reqDoc.createdUid ?? (await adminAuth.getUserByEmail(reqDoc.email)).uid;

    await adminAuth.updateUser(uid, {
      disabled: false,
      emailVerified: true,
      displayName: reqDoc.displayName,
    });

    const userProfile: UserProfile = {
      uid,
      email: reqDoc.email,
      displayName: reqDoc.displayName,
      isSuperAdmin: false,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    const membershipId = slugifyId(reqDoc.departmentId, uid);
    const existingMembershipSnap = await db
      .collection("memberships")
      .doc(membershipId)
      .get();
    const existingRoles = existingMembershipSnap.exists
      ? ((existingMembershipSnap.data() as Membership).roles ?? [])
      : [];
    const mergedRoles = Array.from(new Set([...existingRoles, "teacher"]));

    const membership: Membership = {
      id: membershipId,
      userId: uid,
      tenantId: reqDoc.tenantId,
      departmentId: reqDoc.departmentId,
      roles: mergedRoles as Membership["roles"],
      yearLevels: reqDoc.yearLevels,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    const selections =
      input.selections && input.selections.length > 0
        ? input.selections
        : reqDoc.selections;

    const allocationsToCreate: TeachingAllocation[] = [];
    for (const sel of selections) {
      const offSnap = await db
        .collection("subjectOfferings")
        .doc(sel.subjectOfferingId)
        .get();
      if (!offSnap.exists) continue;
      const offering = { id: offSnap.id, ...offSnap.data() } as SubjectOffering;
      if (offering.departmentId !== reqDoc.departmentId) continue;

      const allocId = slugifyId(sel.subjectOfferingId, sel.component, uid);
      allocationsToCreate.push({
        id: allocId,
        tenantId: offering.tenantId,
        departmentId: offering.departmentId,
        academicSessionId: offering.academicSessionId,
        subjectOfferingId: offering.id,
        teacherId: uid,
        component: sel.component,
        classId: offering.classId,
        batchIds: [],
        status: "active",
        createdAt: now,
        updatedAt: now,
      });
    }

    await Promise.all([
      db.collection("users").doc(uid).set(userProfile, { merge: true }),
      db.collection("memberships").doc(membershipId).set(membership, { merge: true }),
      ...allocationsToCreate.map((a) =>
        db.collection("teachingAllocations").doc(a.id).set(a, { merge: true }),
      ),
      reqRef.update({
        status: "approved",
        selections,
        reviewedByUid: auth.session.uid,
        reviewedAt: now,
        ...(input.reviewNote ? { reviewNote: input.reviewNote } : {}),
        updatedAt: now,
      }),
    ]);

    invalidateDataCaches();
    invalidateAuthSessionCache();
    return NextResponse.json({
      ok: true,
      status: "approved",
      uid,
      allocationsCreated: allocationsToCreate.length,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to review request.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
