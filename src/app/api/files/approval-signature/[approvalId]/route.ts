import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import {
  canTeacherAccessBatch,
  canTeacherAccessOfferingComponent,
} from "@/lib/auth/teacher-scope";
import { loadTeacherScopedOfferings } from "@/lib/data/academic-store";
import { getAdminDb } from "@/lib/firebase/admin";
import { getPrivateAssetStream } from "@/lib/storage/pdf-storage";
import type { ApprovalRecord } from "@/types/domain";

export async function GET(
  _request: Request,
  context: { params: Promise<{ approvalId: string }> },
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const { approvalId } = await context.params;
  const db = getAdminDb();
  const snap = await db.collection("approvals").doc(approvalId).get();

  if (!snap.exists) {
    return NextResponse.json(
      { error: "Approval signature record not found." },
      { status: 404 },
    );
  }

  const approval = { id: snap.id, ...snap.data() } as ApprovalRecord;

  if (!approval.signatureBlobPathname) {
    return NextResponse.json(
      { error: "No signature image attached to this approval." },
      { status: 404 },
    );
  }

  let authorized = false;

  if (auth.session.isSuperAdmin) {
    authorized = true;
  } else if (approval.studentId === auth.session.uid) {
    authorized = true;
  } else if (approval.approvedByUid === auth.session.uid) {
    authorized = true;
  } else if (
    auth.session.memberships.some(
      (m) =>
        m.status === "active" &&
        m.departmentId === approval.departmentId &&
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
        approval.subjectOfferingId,
        approval.activityType,
      )
    ) {
      const matching = allocations.filter(
        (a) =>
          a.subjectOfferingId === approval.subjectOfferingId &&
          a.component === approval.activityType,
      );
      authorized =
        !approval.batchId ||
        matching.some((a) => canTeacherAccessBatch(a, approval.batchId!));
    }
  }

  if (!authorized) {
    return NextResponse.json(
      {
        error:
          "Forbidden: you are not authorized to view this approval signature.",
      },
      { status: 403 },
    );
  }

  const asset = await getPrivateAssetStream(
    approval.signatureBlobPathname,
    approval.signatureMimeType ?? "image/png",
  );
  if (!asset) {
    return NextResponse.json(
      { error: "Signature asset could not be retrieved from private storage." },
      { status: 404 },
    );
  }

  return new Response(asset.stream, {
    status: 200,
    headers: {
      "Content-Type": approval.signatureMimeType ?? "image/png",
      "Cache-Control": "private, max-age=300",
    },
  });
}
