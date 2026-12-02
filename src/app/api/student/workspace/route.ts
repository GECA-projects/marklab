import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";

export async function GET() {
  const auth = await requireApiAuth(["student"]);
  if (!auth.ok) {
    return auth.response;
  }

  const studentMemberships = auth.session.memberships.filter((m) =>
    m.roles.includes("student"),
  );

  return NextResponse.json({
    scope: "student",
    uid: auth.session.uid,
    displayName: auth.session.displayName,
    memberships: studentMemberships,
  });
}
