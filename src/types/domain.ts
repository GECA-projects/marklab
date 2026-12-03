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

export type ActivityType = "theory" | "practical";

export type AssignmentPurpose =
  | "Regular"
  | "TA-related"
  | "Attendance-related"
  | "Detention-related"
  | "Other";

export interface Activity {
  id: string;
  tenantId: string;
  departmentId: string;
  academicSessionId: string;
  classId: string;
  subjectOfferingId: string;
  type: ActivityType;
  title: string;
  instructions: string;
  purpose?: AssignmentPurpose;
  practicalNumber?: number;
  requiresLabVerification?: boolean;
  attachmentPathname?: string;
  attachmentFileName?: string;
  attachmentSizeBytes?: number;
  createdByUid: string;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityDistribution {
  id: string;
  activityId: string;
  tenantId: string;
  departmentId: string;
  subjectOfferingId: string;
  classId: string;
  audienceType: "class" | "students" | "batch";
  batchId?: string;
  targetStudentIds?: string[];
  labDate?: string;
  dueAt: string;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export type SubmissionStatus =
  | "submitted"
  | "needs_correction"
  | "resubmitted"
  | "completed";

export type EvaluationDecision = "completed" | "needs_correction";

export interface Submission {
  id: string;
  activityId: string;
  distributionId: string;
  tenantId: string;
  departmentId: string;
  subjectOfferingId: string;
  classId: string;
  batchId?: string;
  activityType: ActivityType;
  studentId: string;
  latestRevisionId: string;
  latestRevisionNumber: number;
  status: SubmissionStatus;
  submittedAt: string;
  updatedAt: string;
  latestEvaluationDecision?: EvaluationDecision | null;
  latestEvaluationFeedback?: string | null;
  latestEvaluationMarks?: number | null;
  latestLabVerified?: boolean | null;
  latestEvaluatedByUid?: string | null;
  latestEvaluatedByName?: string | null;
  latestEvaluatedAt?: string | null;
  latestEvaluatedRevisionId?: string | null;
  activeApprovalId?: string | null;
  approvedRevisionId?: string | null;
  approvedRevisionNumber?: number | null;
  approvedAt?: string | null;
  approvalDate?: string | null;
  priorApprovalInvalidatedAt?: string | null;
}

export interface SubmissionRevision {
  id: string;
  submissionId: string;
  activityId: string;
  distributionId: string;
  studentId: string;
  revisionNumber: number;
  fileName: string;
  fileSizeBytes: number;
  blobPathname: string;
  uploadedAt: string;
  uploadedByUid: string;
}

export type SignatureImageMimeType = "image/png" | "image/jpeg";

export interface TeacherSignatureProfile {
  id: string;
  teacherId: string;
  label: string;
  mode: "draw" | "upload";
  blobPathname: string;
  mimeType: SignatureImageMimeType;
  fileName: string;
  fileSizeBytes: number;
  version: number;
  isPrototypeDemo: boolean;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export type ApprovalState = "active" | "superseded";

export interface ApprovalRecord {
  id: string;
  submissionId: string;
  revisionId: string;
  revisionNumber: number;
  activityId: string;
  distributionId: string;
  tenantId: string;
  departmentId: string;
  subjectOfferingId: string;
  classId: string;
  batchId?: string;
  activityType: ActivityType;
  studentId: string;
  approvedByUid: string;
  approvedByName: string;
  approvedAt: string;
  approvalDate: string;
  state: ApprovalState;
  supersededAt?: string | null;
  supersededByRevisionId?: string | null;
  labVerified?: boolean;
  remarks?: string;
  marks?: number | null;
  signatureVersion?: number;
  signatureBlobPathname?: string;
  signatureMimeType?: SignatureImageMimeType;
  signatureLabel?: string;
}

export type AuditAction =
  | "signature_registered"
  | "signature_replaced"
  | "submission_approved"
  | "submission_correction_requested"
  | "submission_revision_invalidated_approval"
  | "hod_signature_registered"
  | "hod_signature_replaced"
  | "delegation_granted"
  | "delegation_revoked"
  | "index_certified"
  | "index_incomplete_flagged"
  | "index_flag_resolved";

export interface AuditEvent {
  id: string;
  action: AuditAction;
  actorUid: string;
  actorName: string;
  tenantId?: string;
  departmentId?: string;
  targetType:
    | "teacher_signature"
    | "submission"
    | "approval"
    | "hod_signature"
    | "delegation"
    | "certification"
    | "incomplete_flag";
  targetId: string;
  metadata?: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface HodSignatureProfile {
  id: string;
  tenantId: string;
  departmentId: string;
  hodUid: string;
  hodName: string;
  label: string;
  mode: "draw" | "upload";
  blobPathname: string;
  mimeType: SignatureImageMimeType;
  fileName: string;
  fileSizeBytes: number;
  version: number;
  isPrototypeDemo: boolean;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CertificationDelegation {
  id: string;
  tenantId: string;
  departmentId: string;
  paUid: string;
  paName: string;
  paEmail: string;
  grantedByUid: string;
  grantedByName: string;
  status: "active" | "revoked";
  revokedByUid?: string | null;
  revokedByName?: string | null;
  revokedAt?: string | null;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IndexCertificationSnapshotRow {
  activityId: string;
  practicalNumber: number;
  title: string;
  labDate?: string;
  approvalId: string;
  revisionId: string;
  revisionNumber: number;
  approvalDate: string;
  approvedByName: string;
}

export interface IndexCertification {
  id: string;
  verificationId: string;
  tenantId: string;
  departmentId: string;
  academicSessionId: string;
  subjectOfferingId: string;
  classId: string;
  batchId: string;
  studentId: string;
  studentName: string;
  rollNo: string;
  certifiedAs: "HOD";
  certifiedDisplayLabel: string;
  certifiedAt: string;
  certificationDate: string;
  actorUid: string;
  actorName: string;
  actorRole: "hod" | "pa" | "admin";
  delegationId?: string | null;
  hodSignatureVersion: number;
  hodSignatureBlobPathname: string;
  hodSignatureMimeType: SignatureImageMimeType;
  hodSignatureLabel: string;
  totalPracticals: number;
  completedCount: number;
  approvalSnapshots: IndexCertificationSnapshotRow[];
  state: "active" | "superseded";
  createdAt: string;
}

export interface IncompleteIndexFlag {
  id: string;
  tenantId: string;
  departmentId: string;
  subjectOfferingId: string;
  subjectName: string;
  classId: string;
  className: string;
  batchId: string;
  batchName: string;
  studentId: string;
  studentName: string;
  rollNo: string;
  missingPracticalTitles: string[];
  targetTeacherIds: string[];
  flaggedByUid: string;
  flaggedByRole: "hod" | "pa" | "admin";
  message: string;
  status: "open" | "resolved";
  resolvedAt?: string | null;
  createdAt: string;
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
