import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import {
  canTeacherAccessBatch,
  canTeacherAccessOfferingComponent,
} from "@/lib/auth/teacher-scope";
import { authorizeIndexCertificationActor } from "@/lib/certification/eligibility";
import { loadTeacherScopedOfferings } from "@/lib/data/academic-store";
import { getAdminDb } from "@/lib/firebase/admin";
import { getPrivateAssetStream } from "@/lib/storage/pdf-storage";
import type {
  CertificationDelegation,
  IndexCertification,
} from "@/types/domain";

export async function GET(
  _request: Request,
  context: { params: Promise<{ certId: string }> },
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const { certId } = await context.params;
  const db = getAdminDb();
  const certSnap = await db.collection("indexCertifications").doc(certId).get();

  if (!certSnap.exists) {
    return NextResponse.json(
      { error: "Certification record not found." },
      { status: 404 },
    );
  }

  const cert = { id: certSnap.id, ...certSnap.data() } as IndexCertification;
  let authorized = false;

  if (auth.session.isSuperAdmin || cert.studentId === auth.session.uid) {
    authorized = true;
  } else {
    const delegationsSnap = await db
      .collection("certificationDelegations")
      .where("departmentId", "==", cert.departmentId)
      .where("status", "==", "active")
      .get();
    const activeDelegations = delegationsSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as CertificationDelegation,
    );
    const certAuth = authorizeIndexCertificationActor({
      session: auth.session,
      departmentId: cert.departmentId,
      activeDelegations,
    });
    if (certAuth.ok) {
      authorized = true;
    } else if (auth.session.roles.includes("teacher")) {
      const scoped = await loadTeacherScopedOfferings(auth.session.uid);
      const allocations = scoped.map((o) => o.allocation);
      if (
        canTeacherAccessOfferingComponent(
          allocations,
          auth.session.uid,
          cert.subjectOfferingId,
          "practical",
        )
      ) {
        const matching = allocations.filter(
          (a) =>
            a.subjectOfferingId === cert.subjectOfferingId &&
            a.component === "practical",
        );
        authorized = matching.some((a) => canTeacherAccessBatch(a, cert.batchId));
      }
    }
  }

  if (!authorized) {
    return NextResponse.json(
      { error: "Forbidden: cannot access this certification signature." },
      { status: 403 },
    );
  }

  const asset = await getPrivateAssetStream(
    cert.hodSignatureBlobPathname,
    cert.hodSignatureMimeType,
  );
  if (!asset) {
    return NextResponse.json(
      { error: "Certification signature image missing from storage." },
      { status: 404 },
    );
  }

  return new Response(asset.stream, {
    status: 200,
    headers: {
      "Content-Type": cert.hodSignatureMimeType,
      "Cache-Control": "private, max-age=300",
    },
  });
}
