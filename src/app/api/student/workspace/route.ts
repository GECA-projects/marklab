import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { loadStudentScopedEnrollments } from "@/lib/data/academic-store";

export async function GET() {
  const auth = await requireApiAuth(["student"]);
  if (!auth.ok) {
    return auth.response;
  }

  const studentMemberships = auth.session.memberships.filter((m) =>
    m.roles.includes("student"),
  );
  const enrollments = await loadStudentScopedEnrollments(auth.session.uid);

  return NextResponse.json({
    scope: "student",
    uid: auth.session.uid,
    displayName: auth.session.displayName,
    memberships: studentMemberships,
    enrollments,
  });
}
