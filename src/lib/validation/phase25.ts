import { z } from "zod";
import { teachingComponentSchema } from "@/lib/validation/phase2";

export const teacherOnboardingSelectionSchema = z.object({
  subjectOfferingId: z.string().trim().min(1),
  component: teachingComponentSchema,
});

export const teacherOnboardingRequestSchema = z.object({
  displayName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  tenantId: z.string().trim().min(1),
  departmentId: z.string().trim().min(1),
  yearLevels: z.array(z.string().trim().min(1)).min(1),
  selections: z.array(teacherOnboardingSelectionSchema).min(1),
});

export const reviewOnboardingRequestSchema = z.object({
  requestId: z.string().trim().min(1),
  decision: z.enum(["approve", "reject"]),
  reviewNote: z.string().trim().max(300).optional(),
  selections: z.array(teacherOnboardingSelectionSchema).optional(),
});

export const studentActivationSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(2).max(100).optional(),
});

export const rosterRowInputSchema = z.object({
  rollNo: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  batchName: z.string().trim().min(1).max(40),
});
