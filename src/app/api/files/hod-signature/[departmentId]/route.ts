import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { authorizeIndexCertificationActor } from "@/lib/certification/eligibility";
import { getAdminDb } from "@/lib/firebase/admin";
import { getPrivateAssetStream } from "@/lib/storage/pdf-storage";
import type {
  CertificationDelegation,
  HodSignatureProfile,
} from "@/types/domain";

export async function GET(
  _request: Request,
  context: { params: Promise<{ departmentId: string }> },
) {
  const auth = await requireApiAuth(["hod", "admin", "pa"]);
  if (!auth.ok) return auth.response;

  const { departmentId } = await context.params;
  const db = getAdminDb();

  const [delegationsSnap, sigSnap] = await Promise.all([
    db
      .collection("certificationDelegations")
      .where("departmentId", "==", departmentId)
      .where("status", "==", "active")
      .get(),
    db.collection("hodSignatureProfiles").doc(departmentId).get(),
  ]);

  const activeDelegations = delegationsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as CertificationDelegation,
  );
  const authCheck = authorizeIndexCertificationActor({
    session: auth.session,
    departmentId,
    activeDelegations,
  });

  if (!authCheck.ok) {
    return NextResponse.json({ error: authCheck.error }, { status: 403 });
  }

  if (!sigSnap.exists || sigSnap.data()?.status !== "active") {
    return NextResponse.json(
      { error: "HOD signature profile not found." },
      { status: 404 },
    );
  }

  const profile = { id: sigSnap.id, ...sigSnap.data() } as HodSignatureProfile;
  const asset = await getPrivateAssetStream(
    profile.blobPathname,
    profile.mimeType,
  );
  if (!asset) {
    return NextResponse.json(
      { error: "Signature asset missing in private storage." },
      { status: 404 },
    );
  }

  return new Response(asset.stream, {
    status: 200,
    headers: {
      "Content-Type": profile.mimeType,
      "Cache-Control": "private, max-age=300",
    },
  });
}
