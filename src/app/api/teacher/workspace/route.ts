import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";

export async function GET() {
  const auth = await requireApiAuth(["teacher", "hod"]);
  if (!auth.ok) {
    return auth.response;
  }

  const teacherMemberships = auth.session.memberships.filter(
    (m) => m.roles.includes("teacher") || m.roles.includes("hod"),
  );

  return NextResponse.json({
    scope: "teacher",
    uid: auth.session.uid,
    displayName: auth.session.displayName,
    memberships: teacherMemberships,
  });
}
