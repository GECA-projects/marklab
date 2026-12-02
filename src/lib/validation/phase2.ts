import { z } from "zod";

export const entityStatusSchema = z.enum(["active", "inactive"]);
export const membershipRoleSchema = z.enum(["teacher", "student", "hod", "pa"]);
export const teachingComponentSchema = z.enum(["theory", "practical"]);

export const createTenantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  shortCode: z.string().trim().min(2).max(20).toUpperCase(),
});

export const updateTenantSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(2).max(120).optional(),
  shortCode: z.string().trim().min(2).max(20).toUpperCase().optional(),
  status: entityStatusSchema.optional(),
});

export const createDepartmentSchema = z.object({
  tenantId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(120),
  shortCode: z.string().trim().min(2).max(20).toUpperCase(),
  emailDeptCode: z.string().trim().max(20).optional(),
});

export const updateDepartmentSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(2).max(120).optional(),
  shortCode: z.string().trim().min(2).max(20).toUpperCase().optional(),
  emailDeptCode: z.string().trim().max(20).optional(),
  status: entityStatusSchema.optional(),
});

export const createProgramSchema = z.object({
  tenantId: z.string().trim().min(1),
  departmentId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(120),
  shortCode: z.string().trim().min(2).max(30),
  durationYears: z.coerce.number().int().min(1).max(6),
});

export const updateProgramSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(2).max(120).optional(),
  shortCode: z.string().trim().min(2).max(30).optional(),
  durationYears: z.coerce.number().int().min(1).max(6).optional(),
  status: entityStatusSchema.optional(),
});

export const createSessionSchema = z.object({
  tenantId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(40),
  isCurrent: z.boolean().default(true),
});

export const updateSessionSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(2).max(40).optional(),
  isCurrent: z.boolean().optional(),
  status: entityStatusSchema.optional(),
});

export const createClassSchema = z.object({
  tenantId: z.string().trim().min(1),
  departmentId: z.string().trim().min(1),
  programId: z.string().trim().min(1),
  academicSessionId: z.string().trim().min(1),
  yearLabel: z.string().trim().min(1).max(40),
  semesterLabel: z.string().trim().min(1).max(40),
  name: z.string().trim().min(2).max(60),
});

export const updateClassSchema = z.object({
  id: z.string().trim().min(1),
  yearLabel: z.string().trim().min(1).max(40).optional(),
  semesterLabel: z.string().trim().min(1).max(40).optional(),
  name: z.string().trim().min(2).max(60).optional(),
  status: entityStatusSchema.optional(),
});

export const createBatchSchema = z.object({
  tenantId: z.string().trim().min(1),
  departmentId: z.string().trim().min(1),
  classId: z.string().trim().min(1),
  name: z.string().trim().min(1).max(40),
});

export const updateBatchSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1).max(40).optional(),
  status: entityStatusSchema.optional(),
});

export const createSubjectSchema = z.object({
  tenantId: z.string().trim().min(1),
  departmentId: z.string().trim().min(1),
  code: z.string().trim().min(2).max(30).toUpperCase(),
  name: z.string().trim().min(2).max(120),
  shortName: z.string().trim().min(1).max(30),
  hasTheory: z.boolean().default(true),
  hasPractical: z.boolean().default(true),
});

export const updateSubjectSchema = z.object({
  id: z.string().trim().min(1),
  code: z.string().trim().min(2).max(30).toUpperCase().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  shortName: z.string().trim().min(1).max(30).optional(),
  hasTheory: z.boolean().optional(),
  hasPractical: z.boolean().optional(),
  status: entityStatusSchema.optional(),
});

export const createOfferingSchema = z.object({
  tenantId: z.string().trim().min(1),
  departmentId: z.string().trim().min(1),
  academicSessionId: z.string().trim().min(1),
  classId: z.string().trim().min(1),
  subjectId: z.string().trim().min(1),
});

export const updateOfferingSchema = z.object({
  id: z.string().trim().min(1),
  status: entityStatusSchema.optional(),
});

export const createAllocationSchema = z.object({
  subjectOfferingId: z.string().trim().min(1),
  teacherId: z.string().trim().min(1),
  component: teachingComponentSchema,
  batchIds: z.array(z.string().trim().min(1)).default([]),
});

export const updateAllocationSchema = z.object({
  id: z.string().trim().min(1),
  component: teachingComponentSchema.optional(),
  batchIds: z.array(z.string().trim().min(1)).optional(),
  status: entityStatusSchema.optional(),
});

export const createEnrollmentSchema = z.object({
  studentId: z.string().trim().min(1),
  classId: z.string().trim().min(1),
  batchId: z.string().trim().min(1),
  rollNo: z.string().trim().min(2).max(40),
});

export const updateEnrollmentSchema = z.object({
  id: z.string().trim().min(1),
  batchId: z.string().trim().min(1).optional(),
  rollNo: z.string().trim().min(2).max(40).optional(),
  status: entityStatusSchema.optional(),
});

export const createUserSchema = z.object({
  email: z.string().trim().email(),
  displayName: z.string().trim().min(2).max(100),
  password: z.string().min(8).max(128).optional(),
  isSuperAdmin: z.boolean().default(false),
  tenantId: z.string().trim().min(1),
  departmentId: z.string().trim().min(1),
  roles: z.array(membershipRoleSchema).min(1),
  yearLevels: z.array(z.string().trim().min(1)).default([]),
  rollNo: z.string().trim().max(40).optional(),
  classId: z.string().trim().optional(),
  batchId: z.string().trim().optional(),
});

export const updateUserSchema = z.object({
  uid: z.string().trim().min(1),
  displayName: z.string().trim().min(2).max(100).optional(),
  status: entityStatusSchema.optional(),
  isSuperAdmin: z.boolean().optional(),
  membershipId: z.string().trim().optional(),
  departmentId: z.string().trim().optional(),
  roles: z.array(membershipRoleSchema).min(1).optional(),
  yearLevels: z.array(z.string().trim().min(1)).optional(),
});
