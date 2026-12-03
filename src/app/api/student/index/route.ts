import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { loadStudentPracticalIndexContext } from "@/lib/data/evaluation-store";

export async function GET() {
  const auth = await requireApiAuth(["student"]);
  if (!auth.ok) return auth.response;

  const context = await loadStudentPracticalIndexContext(auth.session.uid);
  return NextResponse.json(context);
}
