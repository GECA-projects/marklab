import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { loadTeacherScopedOfferings } from "@/lib/data/academic-store";

export async function GET() {
  const auth = await requireApiAuth(["teacher", "hod"]);
  if (!auth.ok) {
    return auth.response;
  }

  const teacherMemberships = auth.session.memberships.filter(
    (m) => m.roles.includes("teacher") || m.roles.includes("hod"),
  );
  const offerings = await loadTeacherScopedOfferings(auth.session.uid);

  return NextResponse.json({
    scope: "teacher",
    uid: auth.session.uid,
    displayName: auth.session.displayName,
    memberships: teacherMemberships,
    offerings,
  });
}
