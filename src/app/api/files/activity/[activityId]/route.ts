import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { canTeacherAccessOfferingComponent } from "@/lib/auth/teacher-scope";
import {
  loadStudentScopedEnrollments,
  loadTeacherScopedOfferings,
} from "@/lib/data/academic-store";
import { isDistributionVisibleToStudent } from "@/lib/data/activity-store";
import { getAdminDb } from "@/lib/firebase/admin";
import { getPrivatePdfStream } from "@/lib/storage/pdf-storage";
import type { Activity, ActivityDistribution } from "@/types/domain";

export async function GET(
  request: Request,
  context: { params: Promise<{ activityId: string }> },
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const { activityId } = await context.params;
  const db = getAdminDb();
  const actSnap = await db.collection("activities").doc(activityId).get();
  if (!actSnap.exists) {
    return NextResponse.json({ error: "Activity not found." }, { status: 404 });
  }
  const activity = { id: actSnap.id, ...actSnap.data() } as Activity;

  if (!activity.attachmentPathname) {
    return NextResponse.json(
      { error: "No attachment exists for this activity." },
      { status: 404 },
    );
  }

  let authorized = false;

  if (auth.session.isSuperAdmin) {
    authorized = true;
  } else if (
    auth.session.memberships.some(
      (m) =>
        m.status === "active" &&
        m.departmentId === activity.departmentId &&
        m.roles.includes("hod"),
    )
  ) {
    authorized = true;
  } else if (auth.session.roles.includes("teacher")) {
    const scoped = await loadTeacherScopedOfferings(auth.session.uid);
    authorized = canTeacherAccessOfferingComponent(
      scoped.map((o) => o.allocation),
      auth.session.uid,
      activity.subjectOfferingId,
      activity.type,
    );
  }

  if (!authorized && auth.session.roles.includes("student")) {
    const [enrollments, distSnap] = await Promise.all([
      loadStudentScopedEnrollments(auth.session.uid),
      db
        .collection("activityDistributions")
        .where("activityId", "==", activity.id)
        .where("status", "==", "active")
        .get(),
    ]);
    const dists = distSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as ActivityDistribution,
    );
    authorized = enrollments.some((e) =>
      dists.some((dist) => isDistributionVisibleToStudent(dist, e.enrollment)),
    );
  }

  if (!authorized) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const file = await getPrivatePdfStream(activity.attachmentPathname);
  if (!file) {
    return NextResponse.json(
      { error: "Attachment file not found in storage." },
      { status: 404 },
    );
  }

  const { searchParams } = new URL(request.url);
  const disposition =
    searchParams.get("download") === "1" ? "attachment" : "inline";
  const safeName = (activity.attachmentFileName ?? "attachment.pdf").replace(
    /["\\]/g,
    "_",
  );

  return new Response(file.stream, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
