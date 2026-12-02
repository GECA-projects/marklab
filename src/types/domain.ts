export type EntityStatus = "active" | "inactive";

export type MembershipRole = "teacher" | "student" | "hod" | "pa";
export type WorkspaceRole = "admin" | MembershipRole;
export type PrimaryPortalRole = "admin" | "teacher" | "student" | "pa";
export type TeachingComponent = "theory" | "practical";

export interface Tenant {
  id: string;
  name: string;
  shortCode: string;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Department {
  id: string;
  tenantId: string;
  name: string;
  shortCode: string;
  emailDeptCode?: string;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Program {
  id: string;
  tenantId: string;
  departmentId: string;
  name: string;
  shortCode: string;
  durationYears: number;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AcademicSession {
  id: string;
  tenantId: string;
  name: string;
  isCurrent: boolean;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AcademicClass {
  id: string;
  tenantId: string;
  departmentId: string;
  programId: string;
  academicSessionId: string;
  yearLabel: string;
  semesterLabel: string;
  name: string;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Batch {
  id: string;
  tenantId: string;
  departmentId: string;
  classId: string;
  name: string;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Subject {
  id: string;
  tenantId: string;
  departmentId: string;
  code: string;
  name: string;
  shortName: string;
  hasTheory: boolean;
  hasPractical: boolean;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SubjectOffering {
  id: string;
  tenantId: string;
  departmentId: string;
  academicSessionId: string;
  classId: string;
  subjectId: string;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TeachingAllocation {
  id: string;
  tenantId: string;
  departmentId: string;
  academicSessionId: string;
  subjectOfferingId: string;
  teacherId: string;
  component: TeachingComponent;
  classId: string;
  batchIds: string[];
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StudentEnrollment {
  id: string;
  tenantId: string;
  departmentId: string;
  academicSessionId: string;
  studentId: string;
  classId: string;
  batchId: string;
  rollNo: string;
  subjectOfferingIds?: string[];
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export type OnboardingRequestStatus = "pending" | "approved" | "rejected";

export interface TeacherOnboardingSelection {
  subjectOfferingId: string;
  component: TeachingComponent;
}

export interface TeacherOnboardingRequest {
  id: string;
  email: string;
  displayName: string;
  tenantId: string;
  departmentId: string;
  yearLevels: string[];
  selections: TeacherOnboardingSelection[];
  status: OnboardingRequestStatus;
  createdUid?: string;
  reviewedByUid?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApprovedStudentRosterEntry {
  id: string;
  tenantId: string;
  departmentId: string;
  academicSessionId: string;
  classId: string;
  batchId: string;
  subjectOfferingId: string;
  rollNo: string;
  studentName: string;
  email: string;
  uploadedByUid: string;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  isSuperAdmin: boolean;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Membership {
  id: string;
  userId: string;
  tenantId: string;
  departmentId: string;
  roles: MembershipRole[];
  yearLevels?: string[];
  classLabel?: string;
  semesterLabel?: string;
  batchLabel?: string;
  rollNo?: string;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface EnrichedMembership extends Membership {
  tenantName?: string;
  tenantShortCode?: string;
  departmentName?: string;
  departmentShortCode?: string;
}

export interface AuthSession {
  uid: string;
  email: string;
  displayName: string;
  isSuperAdmin: boolean;
  primaryRole: PrimaryPortalRole;
  roles: WorkspaceRole[];
  memberships: EnrichedMembership[];
  activeContextLabel: string;
}
