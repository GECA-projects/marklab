import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { loadStudentWorkContext } from "@/lib/data/activity-store";

export async function GET() {
  const auth = await requireApiAuth(["student"]);
  if (!auth.ok) return auth.response;

  const context = await loadStudentWorkContext(auth.session.uid);
  return NextResponse.json(context);
}
