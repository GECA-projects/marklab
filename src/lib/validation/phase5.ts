import { z } from "zod";

export const grantDelegationSchema = z.object({
  departmentId: z.string().trim().min(1),
  paEmail: z.string().trim().email("Enter a valid PA account email."),
  paDisplayName: z.string().trim().min(2).max(120).optional(),
  note: z.string().trim().max(300).optional(),
});

export const revokeDelegationSchema = z.object({
  delegationId: z.string().trim().min(1),
});

export const certifyIndexSchema = z.object({
  subjectOfferingId: z.string().trim().min(1),
  studentId: z.string().trim().min(1),
});

export const flagIncompleteIndexSchema = z.object({
  subjectOfferingId: z.string().trim().min(1),
  studentId: z.string().trim().min(1),
  message: z.string().trim().max(500).optional(),
});

export const resolveFlagSchema = z.object({
  flagId: z.string().trim().min(1),
});
