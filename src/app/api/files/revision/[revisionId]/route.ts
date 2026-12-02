import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import {
  canTeacherAccessBatch,
  canTeacherAccessOfferingComponent,
} from "@/lib/auth/teacher-scope";
import { loadTeacherScopedOfferings } from "@/lib/data/academic-store";
import { getAdminDb } from "@/lib/firebase/admin";
import { getPrivatePdfStream } from "@/lib/storage/pdf-storage";
import type { Submission, SubmissionRevision } from "@/types/domain";

export async function GET(
  request: Request,
  context: { params: Promise<{ revisionId: string }> },
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const { revisionId } = await context.params;
  const db = getAdminDb();

  const revSnap = await db
    .collection("submissionRevisions")
    .doc(revisionId)
    .get();
  if (!revSnap.exists) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }
  const revision = { id: revSnap.id, ...revSnap.data() } as SubmissionRevision;

  const subSnap = await db
    .collection("submissions")
    .doc(revision.submissionId)
    .get();
  if (!subSnap.exists) {
    return NextResponse.json(
      { error: "Submission record not found." },
      { status: 404 },
    );
  }
  const submission = { id: subSnap.id, ...subSnap.data() } as Submission;

  let authorized = false;

  if (auth.session.isSuperAdmin) {
    authorized = true;
  } else if (submission.studentId === auth.session.uid) {
    authorized = true;
  } else if (
    auth.session.memberships.some(
      (m) =>
        m.status === "active" &&
        m.departmentId === submission.departmentId &&
        m.roles.includes("hod"),
    )
  ) {
    authorized = true;
  } else if (auth.session.roles.includes("teacher")) {
    const scoped = await loadTeacherScopedOfferings(auth.session.uid);
    const allocations = scoped.map((o) => o.allocation);
    if (
      canTeacherAccessOfferingComponent(
        allocations,
        auth.session.uid,
        submission.subjectOfferingId,
        submission.activityType,
      )
    ) {
      const matching = allocations.filter(
        (a) =>
          a.subjectOfferingId === submission.subjectOfferingId &&
          a.component === submission.activityType,
      );
      authorized =
        !submission.batchId ||
        matching.some((a) => canTeacherAccessBatch(a, submission.batchId!));
    }
  }

  if (!authorized) {
    return NextResponse.json(
      { error: "Forbidden: you do not have access to this submission PDF." },
      { status: 403 },
    );
  }

  const file = await getPrivatePdfStream(revision.blobPathname);
  if (!file) {
    return NextResponse.json(
      { error: "PDF file could not be retrieved from storage." },
      { status: 404 },
    );
  }

  const { searchParams } = new URL(request.url);
  const disposition =
    searchParams.get("download") === "1" ? "attachment" : "inline";
  const safeName = revision.fileName.replace(/["\\]/g, "_");

  return new Response(file.stream, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
