export type EntityStatus = "active" | "inactive";

export type MembershipRole = "teacher" | "student" | "hod" | "pa";
export type WorkspaceRole = "admin" | MembershipRole;
export type PrimaryPortalRole = "admin" | "teacher" | "student" | "pa";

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
