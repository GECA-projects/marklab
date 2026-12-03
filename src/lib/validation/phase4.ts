import { z } from "zod";
import type { SignatureImageMimeType } from "@/types/domain";

export const MAX_SIGNATURE_BYTES = 1024 * 1024; // 1 MB

export const evaluateSubmissionSchema = z
  .object({
    submissionId: z.string().trim().min(1),
    revisionId: z.string().trim().min(1),
    decision: z.enum(["completed", "needs_correction"]),
    feedback: z.string().trim().max(2000).optional(),
    marks: z
      .union([z.coerce.number().min(0).max(1000), z.null(), z.literal("")])
      .optional(),
    labVerified: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.decision === "needs_correction" &&
      (!data.feedback || data.feedback.trim().length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["feedback"],
        message:
          "Please provide correction feedback explaining what the student needs to update.",
      });
    }
  });

export const saveSignatureMetaSchema = z.object({
  mode: z.enum(["draw", "upload"]),
  label: z.string().trim().min(2).max(120),
  confirmReplace: z.boolean().default(false),
});

export function validateSignatureImageBytes(
  buffer: Buffer,
  fileName: string,
  declaredMime?: string,
):
  | { ok: true; mimeType: SignatureImageMimeType }
  | { ok: false; error: string } {
  if (buffer.length === 0) {
    return { ok: false, error: "Signature image file is empty." };
  }
  if (buffer.length > MAX_SIGNATURE_BYTES) {
    return {
      ok: false,
      error: "Signature image exceeds the 1 MB upload limit.",
    };
  }

  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;

  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;

  if (!isPng && !isJpeg) {
    return {
      ok: false,
      error: "Only PNG or JPEG signature images are supported.",
    };
  }

  const detectedMime: SignatureImageMimeType = isPng
    ? "image/png"
    : "image/jpeg";

  if (
    declaredMime &&
    declaredMime !== "image/png" &&
    declaredMime !== "image/jpeg" &&
    declaredMime !== "application/octet-stream"
  ) {
    return {
      ok: false,
      error: "Signature image must be PNG or JPEG.",
    };
  }

  const lowerName = fileName.toLowerCase();
  if (
    lowerName &&
    !lowerName.endsWith(".png") &&
    !lowerName.endsWith(".jpg") &&
    !lowerName.endsWith(".jpeg")
  ) {
    return {
      ok: false,
      error: "Signature filename must end with .png, .jpg, or .jpeg.",
    };
  }

  return { ok: true, mimeType: detectedMime };
}

export function decodeSignatureDataUrl(
  dataUrl: string,
):
  | { ok: true; buffer: Buffer; mimeType: SignatureImageMimeType }
  | { ok: false; error: string } {
  const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(
    dataUrl.trim(),
  );
  if (!match) {
    return {
      ok: false,
      error: "Drawn signature must be a valid PNG or JPEG image.",
    };
  }
  const buffer = Buffer.from(match[2]!, "base64");
  const ext = match[1] === "image/png" ? "signature.png" : "signature.jpg";
  const check = validateSignatureImageBytes(buffer, ext, match[1]);
  if (!check.ok) {
    return check;
  }
  return { ok: true, buffer, mimeType: check.mimeType };
}

export function formatApprovalDate(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return isoTimestamp.slice(0, 10);
  }
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
