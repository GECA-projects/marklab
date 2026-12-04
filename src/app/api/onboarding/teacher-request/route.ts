import { NextResponse } from "next/server";
import { slugifyId } from "@/lib/auth/teacher-scope";
import { invalidateDataCaches } from "@/lib/cache/server-cache";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { teacherOnboardingRequestSchema } from "@/lib/validation/phase25";
import type {
  Department,
  Subject,
  SubjectOffering,
  TeacherOnboardingRequest,
} from "@/types/domain";

export async function POST(request: Request) {
  const limited = enforceRateLimit({ request, tier: "auth" });
  if (limited) return limited;

  try {
    const body = await request.json();
    const parsed = teacherOnboardingRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid onboarding request.",
        },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const db = getAdminDb();
    const adminAuth = getAdminAuth();
    const now = new Date().toISOString();

    const deptSnap = await db
      .collection("departments")
      .doc(input.departmentId)
      .get();
    if (!deptSnap.exists) {
      return NextResponse.json(
        { error: "Selected department does not exist." },
        { status: 400 },
      );
    }
    const dept = deptSnap.data() as Department;
    if (dept.tenantId !== input.tenantId) {
      return NextResponse.json(
        { error: "Department does not belong to selected college." },
        { status: 400 },
      );
    }

    // Validate all requested offerings belong to this department & support the component
    for (const sel of input.selections) {
      const offSnap = await db
        .collection("subjectOfferings")
        .doc(sel.subjectOfferingId)
        .get();
      if (!offSnap.exists) {
        return NextResponse.json(
          { error: `Subject offering ${sel.subjectOfferingId} not found.` },
          { status: 400 },
        );
      }
      const offering = offSnap.data() as SubjectOffering;
      if (offering.departmentId !== input.departmentId) {
        return NextResponse.json(
          {
            error:
              "All requested subjects must belong to your selected department.",
          },
          { status: 400 },
        );
      }
      const subjSnap = await db
        .collection("subjects")
        .doc(offering.subjectId)
        .get();
      if (subjSnap.exists) {
        const subj = subjSnap.data() as Subject;
        if (sel.component === "theory" && !subj.hasTheory) {
          return NextResponse.json(
            { error: `${subj.name} does not have a theory component.` },
            { status: 400 },
          );
        }
        if (sel.component === "practical" && !subj.hasPractical) {
          return NextResponse.json(
            { error: `${subj.name} does not have a practical component.` },
            { status: 400 },
          );
        }
      }
    }

    // Check existing pending request or active user
    const existingReqs = await db
      .collection("teacherOnboardingRequests")
      .where("email", "==", input.email)
      .where("status", "==", "pending")
      .get();
    if (!existingReqs.empty) {
      return NextResponse.json(
        {
          error:
            "A faculty onboarding request for this email is already pending HOD approval.",
        },
        { status: 409 },
      );
    }

    let uid: string;
    try {
      const existingAuth = await adminAuth.getUserByEmail(input.email);
      const userDoc = await db.collection("users").doc(existingAuth.uid).get();
      if (userDoc.exists && userDoc.data()?.status === "active") {
        return NextResponse.json(
          {
            error:
              "An active account with this email already exists. Please sign in.",
          },
          { status: 409 },
        );
      }
      uid = existingAuth.uid;
      await adminAuth.updateUser(uid, {
        displayName: input.displayName,
        password: input.password,
        disabled: true,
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
        displayName: input.displayName,
        password: input.password,
        disabled: true,
      });
      uid = created.uid;
    }

    const requestId = slugifyId(input.departmentId, input.email, Date.now().toString());
    const reqDoc: TeacherOnboardingRequest = {
      id: requestId,
      email: input.email,
      displayName: input.displayName,
      tenantId: input.tenantId,
      departmentId: input.departmentId,
      yearLevels: input.yearLevels,
      selections: input.selections,
      status: "pending",
      createdUid: uid,
      createdAt: now,
      updatedAt: now,
    };

    await db.collection("teacherOnboardingRequests").doc(requestId).set(reqDoc);
    invalidateDataCaches();

    return NextResponse.json(
      {
        ok: true,
        requestId,
        status: "pending",
        message:
          "Request submitted. Your department HOD or Admin will review and approve it before you can sign in.",
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to submit faculty request.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
