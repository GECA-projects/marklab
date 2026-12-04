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
import type { AuditEvent, Department, HodSignatureProfile } from "@/types/domain";

function canManageDepartmentHod(
  auth: Extract<Awaited<ReturnType<typeof requireApiAuth>>, { ok: true }>,
  departmentId: string,
): boolean {
  if (auth.session.isSuperAdmin) return true;
  return auth.session.memberships.some(
    (m) =>
      m.status === "active" &&
      m.departmentId === departmentId &&
      m.roles.includes("hod"),
  );
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["hod", "admin"], { request, rateLimitTier: "upload" });
  if (!auth.ok) return auth.response;

  try {
    const formData = await request.formData();
    const departmentId = String(formData.get("departmentId") ?? "").trim();
    const mode = String(formData.get("mode") ?? "").trim();
    const label = String(
      formData.get("label") ?? `HOD (${auth.session.displayName})`,
    ).trim();
    const confirmReplace = String(formData.get("confirmReplace") ?? "") === "true";

    if (!departmentId) {
      return NextResponse.json(
        { error: "Missing departmentId." },
        { status: 400 },
      );
    }
    if (!canManageDepartmentHod(auth, departmentId)) {
      return NextResponse.json(
        {
          error:
            "Forbidden: only this department's HOD or a Super-Admin can manage the HOD certification signature.",
        },
        { status: 403 },
      );
    }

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
    const [deptSnap, existingSnap] = await Promise.all([
      db.collection("departments").doc(departmentId).get(),
      db.collection("hodSignatureProfiles").doc(departmentId).get(),
    ]);

    if (!deptSnap.exists || deptSnap.data()?.status !== "active") {
      return NextResponse.json(
        { error: "Department not found." },
        { status: 404 },
      );
    }
    const department = { id: deptSnap.id, ...deptSnap.data() } as Department;
    const existing = existingSnap.exists
      ? ({ id: existingSnap.id, ...existingSnap.data() } as HodSignatureProfile)
      : null;

    if (existing && existing.status === "active" && !parsedMeta.data.confirmReplace) {
      return NextResponse.json(
        {
          error:
            "An HOD certification signature is already saved for this department. Confirm replacement to update it for future certifications.",
        },
        { status: 409 },
      );
    }

    let imageBuffer: Buffer;
    let fileName: string;
    let validatedMime: "image/png" | "image/jpeg";

    if (parsedMeta.data.mode === "draw") {
      const decoded = decodeSignatureDataUrl(String(formData.get("dataUrl") ?? ""));
      if (!decoded.ok) {
        return NextResponse.json({ error: decoded.error }, { status: 400 });
      }
      imageBuffer = decoded.buffer;
      validatedMime = decoded.mimeType;
      fileName =
        validatedMime === "image/png"
          ? "hod-drawn-signature.png"
          : "hod-drawn-signature.jpg";
    } else {
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Select a PNG or JPEG HOD signature image to upload." },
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
      `hod-signatures/${departmentId}/hod-v${nextVersion}.${ext}`,
      imageBuffer,
      validatedMime,
    );

    const now = new Date().toISOString();
    const profile: HodSignatureProfile = {
      id: departmentId,
      tenantId: department.tenantId,
      departmentId,
      hodUid: auth.session.uid,
      hodName: auth.session.displayName,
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
    const auditEvent: AuditEvent = {
      id: auditId,
      action: existing ? "hod_signature_replaced" : "hod_signature_registered",
      actorUid: auth.session.uid,
      actorName: auth.session.displayName,
      tenantId: department.tenantId,
      departmentId,
      targetType: "hod_signature",
      targetId: departmentId,
      metadata: {
        version: nextVersion,
        mode: parsedMeta.data.mode,
      },
      createdAt: now,
    };

    await Promise.all([
      db.collection("hodSignatureProfiles").doc(departmentId).set(profile),
      db.collection("auditEvents").doc(auditId).set(auditEvent),
    ]);

    invalidateDataCaches();
    return NextResponse.json(
      {
        ok: true,
        profile: {
          departmentId: profile.departmentId,
          tenantId: profile.tenantId,
          label: profile.label,
          mode: profile.mode,
          version: profile.version,
          updatedAt: profile.updatedAt,
          previewUrl: `/api/files/hod-signature/${profile.departmentId}?v=${profile.version}`,
        },
      },
      { status: existing ? 200 : 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save HOD signature.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
