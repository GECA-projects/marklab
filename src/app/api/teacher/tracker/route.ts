import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { invalidateDataCaches } from "@/lib/cache/server-cache";
import { loadTeacherBatchTrackerContext } from "@/lib/data/tracker-store";
import { getAdminDb } from "@/lib/firebase/admin";
import { resolveFlagSchema } from "@/lib/validation/phase5";
import type { IncompleteIndexFlag } from "@/types/domain";

export async function GET() {
  const auth = await requireApiAuth(["teacher", "hod"]);
  if (!auth.ok) return auth.response;

  const context = await loadTeacherBatchTrackerContext(auth.session.uid);
  return NextResponse.json(context);
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(["teacher", "hod"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const raw = await request.json();
    const parsed = resolveFlagSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid flag identifier." },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const ref = db.collection("incompleteIndexFlags").doc(parsed.data.flagId);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Alert not found." }, { status: 404 });
    }

    const flag = { id: snap.id, ...snap.data() } as IncompleteIndexFlag;
    if (
      !auth.session.isSuperAdmin &&
      !flag.targetTeacherIds.includes(auth.session.uid)
    ) {
      return NextResponse.json(
        { error: "Forbidden: this escalation flag belongs to another teacher." },
        { status: 403 },
      );
    }

    const now = new Date().toISOString();
    await ref.set(
      {
        status: "resolved",
        resolvedAt: now,
      },
      { merge: true },
    );

    invalidateDataCaches();
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update alert.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
