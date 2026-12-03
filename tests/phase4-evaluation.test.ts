import { describe, expect, it } from "vitest";
import {
  canTeacherEvaluateSubmission,
  resolveCurrentActiveApproval,
  validateEvaluationPreconditions,
} from "../src/lib/evaluation/approval-logic";
import {
  decodeSignatureDataUrl,
  evaluateSubmissionSchema,
  formatApprovalDate,
  MAX_SIGNATURE_BYTES,
  validateSignatureImageBytes,
} from "../src/lib/validation/phase4";
import type {
  Activity,
  ActivityDistribution,
  ApprovalRecord,
  Submission,
  TeacherSignatureProfile,
  TeachingAllocation,
} from "../src/types/domain";

const pngBytes = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

const practicalAlloc: TeachingAllocation = {
  id: "alloc-prac-a",
  tenantId: "geca",
  departmentId: "geca-it",
  academicSessionId: "2026-27",
  subjectOfferingId: "off-oop",
  teacherId: "teacher-prac",
  component: "practical",
  classId: "sy-it",
  batchIds: ["batch-a"],
  status: "active",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const activeSignature: TeacherSignatureProfile = {
  id: "teacher-prac",
  teacherId: "teacher-prac",
  label: "Prof. Jagruti Kulkarni",
  mode: "draw",
  blobPathname: "signatures/teacher-prac/sig-v1.png",
  mimeType: "image/png",
  fileName: "drawn-signature.png",
  fileSizeBytes: 512,
  version: 1,
  isPrototypeDemo: true,
  status: "active",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("Phase 4 evaluation & signature invariants", () => {
  it("validates actual PNG and JPEG bytes and rejects spoofed or oversized files", () => {
    const okPng = validateSignatureImageBytes(
      pngBytes,
      "sig.png",
      "image/png",
    );
    expect(okPng).toEqual({ ok: true, mimeType: "image/png" });

    const okJpg = validateSignatureImageBytes(
      jpegBytes,
      "sig.jpg",
      "image/jpeg",
    );
    expect(okJpg).toEqual({ ok: true, mimeType: "image/jpeg" });

    const spoofed = validateSignatureImageBytes(
      Buffer.from("not-an-image"),
      "fake.png",
      "image/png",
    );
    expect(spoofed.ok).toBe(false);

    const oversized = validateSignatureImageBytes(
      Buffer.concat([pngBytes, Buffer.alloc(MAX_SIGNATURE_BYTES)]),
      "big.png",
      "image/png",
    );
    expect(oversized.ok).toBe(false);
  });

  it("decodes canvas PNG data URLs cleanly", () => {
    const valid = decodeSignatureDataUrl(
      `data:image/png;base64,${pngBytes.toString("base64")}`,
    );
    expect(valid.ok).toBe(true);

    const invalid = decodeSignatureDataUrl("data:text/plain;base64,SGVsbG8=");
    expect(invalid.ok).toBe(false);
  });

  it("requires correction feedback when requesting corrections, without requiring practical marks", () => {
    const missingFeedback = evaluateSubmissionSchema.safeParse({
      submissionId: "sub-1",
      revisionId: "sub-1-r1",
      decision: "needs_correction",
      feedback: "",
    });
    expect(missingFeedback.success).toBe(false);

    const validApproveWithoutMarks = evaluateSubmissionSchema.safeParse({
      submissionId: "sub-1",
      revisionId: "sub-1-r1",
      decision: "completed",
      marks: null,
    });
    expect(validApproveWithoutMarks.success).toBe(true);
  });

  it("enforces batch and component scoping when a teacher evaluates a submission", () => {
    const activity: Pick<Activity, "subjectOfferingId" | "type"> = {
      subjectOfferingId: "off-oop",
      type: "practical",
    };
    const distBatchA: Pick<ActivityDistribution, "audienceType" | "batchId"> = {
      audienceType: "batch",
      batchId: "batch-a",
    };
    const subBatchA: Pick<Submission, "batchId"> = { batchId: "batch-a" };
    const subBatchB: Pick<Submission, "batchId"> = { batchId: "batch-b" };

    expect(
      canTeacherEvaluateSubmission({
        allocations: [practicalAlloc],
        teacherId: "teacher-prac",
        activity,
        distribution: distBatchA,
        submission: subBatchA,
      }).ok,
    ).toBe(true);

    expect(
      canTeacherEvaluateSubmission({
        allocations: [practicalAlloc],
        teacherId: "teacher-prac",
        activity,
        distribution: distBatchA,
        submission: subBatchB,
      }).ok,
    ).toBe(false);

    expect(
      canTeacherEvaluateSubmission({
        allocations: [practicalAlloc],
        teacherId: "other-teacher",
        activity,
        distribution: distBatchA,
        submission: subBatchA,
      }).ok,
    ).toBe(false);
  });

  it("requires saved teacher signature for practical approvals and honors optional lab verification without blocking others", () => {
    expect(
      validateEvaluationPreconditions({
        activity: { type: "practical", requiresLabVerification: false },
        decision: "completed",
        signatureProfile: null,
      }).ok,
    ).toBe(false);

    // Optional lab verification off -> does NOT block when labVerified is false
    expect(
      validateEvaluationPreconditions({
        activity: { type: "practical", requiresLabVerification: false },
        decision: "completed",
        labVerified: false,
        signatureProfile: activeSignature,
      }).ok,
    ).toBe(true);

    // Lab verification enabled -> blocks until checked, succeeds when checked
    expect(
      validateEvaluationPreconditions({
        activity: { type: "practical", requiresLabVerification: true },
        decision: "completed",
        labVerified: false,
        signatureProfile: activeSignature,
      }).ok,
    ).toBe(false);

    expect(
      validateEvaluationPreconditions({
        activity: { type: "practical", requiresLabVerification: true },
        decision: "completed",
        labVerified: true,
        signatureProfile: activeSignature,
      }).ok,
    ).toBe(true);
  });

  it("invalidates prior approval display whenever a newer revision is uploaded", () => {
    const baseApproval: ApprovalRecord = {
      id: "apr-1",
      submissionId: "sub-1",
      revisionId: "sub-1-r1",
      revisionNumber: 1,
      activityId: "act-1",
      distributionId: "dist-1",
      tenantId: "geca",
      departmentId: "geca-it",
      subjectOfferingId: "off-oop",
      classId: "sy-it",
      batchId: "batch-a",
      activityType: "practical",
      studentId: "stu-1",
      approvedByUid: "teacher-prac",
      approvedByName: "Prof. Jagruti",
      approvedAt: "2026-12-03T07:30:00Z",
      approvalDate: "2026-12-03",
      state: "active",
      signatureBlobPathname: "signatures/teacher-prac/sig-v1.png",
    };

    const completedSub: Submission = {
      id: "sub-1",
      activityId: "act-1",
      distributionId: "dist-1",
      tenantId: "geca",
      departmentId: "geca-it",
      subjectOfferingId: "off-oop",
      classId: "sy-it",
      batchId: "batch-a",
      activityType: "practical",
      studentId: "stu-1",
      latestRevisionId: "sub-1-r1",
      latestRevisionNumber: 1,
      status: "completed",
      submittedAt: "2026-12-03T07:00:00Z",
      updatedAt: "2026-12-03T07:30:00Z",
      activeApprovalId: "apr-1",
    };

    expect(resolveCurrentActiveApproval(completedSub, [baseApproval])).toEqual(
      baseApproval,
    );

    const resubmittedAfterApproval: Submission = {
      ...completedSub,
      latestRevisionId: "sub-1-r2",
      latestRevisionNumber: 2,
      status: "resubmitted",
      activeApprovalId: null,
      priorApprovalInvalidatedAt: "2026-12-03T08:00:00Z",
    };

    expect(
      resolveCurrentActiveApproval(resubmittedAfterApproval, [baseApproval]),
    ).toBeUndefined();

    expect(formatApprovalDate("2026-12-03T07:30:00Z")).toBe("2026-12-03");
  });
});
