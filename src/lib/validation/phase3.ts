import { z } from "zod";

export const MAX_PDF_BYTES = 4 * 1024 * 1024; // 4 MB (fits Vercel serverless body limit safely)

export const assignmentPurposeSchema = z.enum([
  "Regular",
  "TA-related",
  "Attendance-related",
  "Detention-related",
  "Other",
]);

export const createTheoryActivitySchema = z.object({
  type: z.literal("theory"),
  subjectOfferingId: z.string().trim().min(1),
  purpose: assignmentPurposeSchema,
  title: z.string().trim().min(2).max(160),
  instructions: z.string().trim().min(2).max(4000),
  audienceType: z.enum(["class", "students"]),
  targetStudentIds: z.array(z.string().trim().min(1)).default([]),
  dueAt: z.string().trim().min(4),
});

export const practicalBatchScheduleSchema = z.object({
  batchId: z.string().trim().min(1),
  labDate: z.string().trim().min(4),
  dueAt: z.string().trim().min(4),
});

export const createPracticalActivitySchema = z.object({
  type: z.literal("practical"),
  subjectOfferingId: z.string().trim().min(1),
  practicalNumber: z.coerce.number().int().min(1).max(100),
  title: z.string().trim().min(2).max(160),
  instructions: z.string().trim().min(2).max(4000),
  requiresLabVerification: z.boolean().default(false),
  batches: z.array(practicalBatchScheduleSchema).min(1),
});

export const updateActivitySchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(2).max(160).optional(),
  instructions: z.string().trim().min(2).max(4000).optional(),
  purpose: assignmentPurposeSchema.optional(),
  practicalNumber: z.coerce.number().int().min(1).max(100).optional(),
  requiresLabVerification: z.boolean().optional(),
  dueAt: z.string().trim().min(4).optional(),
  audienceType: z.enum(["class", "students"]).optional(),
  targetStudentIds: z.array(z.string().trim().min(1)).optional(),
  batches: z.array(practicalBatchScheduleSchema).min(1).optional(),
  status: z.enum(["active", "inactive"]).optional(),
});

export function validatePdfBytes(
  buffer: Buffer,
  fileName: string,
  mimeType?: string,
): { ok: true } | { ok: false; error: string } {
  if (buffer.length === 0) {
    return { ok: false, error: "Uploaded PDF file is empty." };
  }
  if (buffer.length > MAX_PDF_BYTES) {
    return {
      ok: false,
      error: "PDF file exceeds the 4 MB limit.",
    };
  }
  const lower = fileName.toLowerCase();
  if (!lower.endsWith(".pdf")) {
    return {
      ok: false,
      error: "Only PDF files (.pdf) are allowed.",
    };
  }
  if (mimeType && mimeType !== "application/pdf" && mimeType !== "application/octet-stream") {
    return {
      ok: false,
      error: "Only PDF files (application/pdf) are allowed.",
    };
  }
  // Verify actual PDF magic header (%PDF-)
  const header = buffer.subarray(0, 5).toString("ascii");
  if (header !== "%PDF-") {
    return {
      ok: false,
      error: "File content is not a valid PDF document (%PDF- header missing).",
    };
  }
  return { ok: true };
}
