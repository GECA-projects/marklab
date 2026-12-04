import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { invalidateDataCaches } from "@/lib/cache/server-cache";
import { getAdminDb } from "@/lib/firebase/admin";
import { uploadPrivateAsset } from "@/lib/storage/pdf-storage";
import {
  decodeSignatureDataUrl,
  saveSignatureMetaSchema,
  validateSignatureImageBytes,
} from "@/lib/validation/phase4";
import type { AuditEvent, TeacherSignatureProfile } from "@/types/domain";

function sanitizeProfile(profile: TeacherSignatureProfile) {
  return {
    id: profile.id,
    teacherId: profile.teacherId,
    label: profile.label,
    mode: profile.mode,
    mimeType: profile.mimeType,
    fileName: profile.fileName,
    fileSizeBytes: profile.fileSizeBytes,
    version: profile.version,
    isPrototypeDemo: profile.isPrototypeDemo,
    status: profile.status,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
    previewUrl: `/api/files/signature?v=${profile.version}`,
  };
}

export async function GET() {
  const auth = await requireApiAuth(["teacher", "hod"]);
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  const snap = await db
    .collection("teacherSignatureProfiles")
    .doc(auth.session.uid)
    .get();

  if (!snap.exists || snap.data()?.status !== "active") {
    return NextResponse.json({ profile: null });
  }

  const profile = {
    id: snap.id,
    ...snap.data(),
  } as TeacherSignatureProfile;

  return NextResponse.json({ profile: sanitizeProfile(profile) });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["teacher", "hod"], { request, rateLimitTier: "upload" });
  if (!auth.ok) return auth.response;

  try {
    const formData = await request.formData();
    const mode = String(formData.get("mode") ?? "").trim();
    const label = String(formData.get("label") ?? auth.session.displayName).trim();
    const confirmReplace = String(formData.get("confirmReplace") ?? "") === "true";

    const parsedMeta = saveSignatureMetaSchema.safeParse({
      mode,
      label,
      confirmReplace,
    });
    if (!parsedMeta.success) {
      return NextResponse.json(
        {
          error:
            parsedMeta.error.issues[0]?.message ?? "Invalid signature settings.",
        },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const profileRef = db
      .collection("teacherSignatureProfiles")
      .doc(auth.session.uid);
    const existingSnap = await profileRef.get();
    const existing = existingSnap.exists
      ? ({ id: existingSnap.id, ...existingSnap.data() } as TeacherSignatureProfile)
      : null;

    if (existing && existing.status === "active" && !parsedMeta.data.confirmReplace) {
      return NextResponse.json(
        {
          error:
            "A signature is already registered. Check the confirmation box to deliberately replace it for future approvals.",
        },
        { status: 409 },
      );
    }

    let imageBuffer: Buffer;
    let fileName: string;
    let validatedMime: "image/png" | "image/jpeg";

    if (parsedMeta.data.mode === "draw") {
      const dataUrl = String(formData.get("dataUrl") ?? "");
      const decoded = decodeSignatureDataUrl(dataUrl);
      if (!decoded.ok) {
        return NextResponse.json({ error: decoded.error }, { status: 400 });
      }
      imageBuffer = decoded.buffer;
      validatedMime = decoded.mimeType;
      fileName = validatedMime === "image/png" ? "drawn-signature.png" : "drawn-signature.jpg";
    } else {
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Select a PNG or JPEG signature image to upload." },
          { status: 400 },
        );
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const check = validateSignatureImageBytes(buffer, file.name, file.type);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      imageBuffer = buffer;
      validatedMime = check.mimeType;
      fileName = file.name;
    }

    const nextVersion = (existing?.version ?? 0) + 1;
    const ext = validatedMime === "image/png" ? "png" : "jpg";
    const stored = await uploadPrivateAsset(
      `signatures/${auth.session.uid}/sig-v${nextVersion}.${ext}`,
      imageBuffer,
      validatedMime,
    );

    const now = new Date().toISOString();
    const profile: TeacherSignatureProfile = {
      id: auth.session.uid,
      teacherId: auth.session.uid,
      label: parsedMeta.data.label,
      mode: parsedMeta.data.mode,
      blobPathname: stored.pathname,
      mimeType: validatedMime,
      fileName,
      fileSizeBytes: stored.sizeBytes,
      version: nextVersion,
      isPrototypeDemo: true,
      status: "active",
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const auditId = `audit-${crypto.randomUUID().slice(0, 12)}`;
    const primaryMem = auth.session.memberships.find((m) => m.status === "active");
    const auditEvent: AuditEvent = {
      id: auditId,
      action: existing ? "signature_replaced" : "signature_registered",
      actorUid: auth.session.uid,
      actorName: auth.session.displayName,
      tenantId: primaryMem?.tenantId,
      departmentId: primaryMem?.departmentId,
      targetType: "teacher_signature",
      targetId: profile.id,
      metadata: {
        version: nextVersion,
        mode: parsedMeta.data.mode,
        label: parsedMeta.data.label,
      },
      createdAt: now,
    };

    await Promise.all([
      profileRef.set(profile),
      db.collection("auditEvents").doc(auditId).set(auditEvent),
    ]);

    invalidateDataCaches();
    return NextResponse.json(
      { ok: true, profile: sanitizeProfile(profile) },
      { status: existing ? 200 : 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save signature.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
