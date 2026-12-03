import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { getAdminDb } from "@/lib/firebase/admin";
import { getPrivateAssetStream } from "@/lib/storage/pdf-storage";
import type { TeacherSignatureProfile } from "@/types/domain";

export async function GET() {
  const auth = await requireApiAuth(["teacher", "hod"]);
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  const snap = await db
    .collection("teacherSignatureProfiles")
    .doc(auth.session.uid)
    .get();

  if (!snap.exists || snap.data()?.status !== "active") {
    return NextResponse.json(
      { error: "No saved signature profile found." },
      { status: 404 },
    );
  }

  const profile = {
    id: snap.id,
    ...snap.data(),
  } as TeacherSignatureProfile;

  const asset = await getPrivateAssetStream(
    profile.blobPathname,
    profile.mimeType,
  );
  if (!asset) {
    return NextResponse.json(
      { error: "Signature image could not be retrieved from private storage." },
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
