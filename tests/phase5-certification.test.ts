import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  authorizeIndexCertificationActor,
  checkPracticalIndexCertificationEligibility,
  validateHodSignatureForCertification,
} from "../src/lib/certification/eligibility";
import { generatePracticalIndexPdf } from "../src/lib/pdf/index-pdf-generator";
import type {
  CertificationDelegation,
  HodSignatureProfile,
  IndexCertification,
} from "../src/types/domain";

const pngBytes = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const activeDelegation: CertificationDelegation = {
  id: "del-1",
  tenantId: "geca",
  departmentId: "geca-it",
  paUid: "pa-1",
  paName: "Meena Kulkarni",
  paEmail: "pa.it@geca.ac.in",
  grantedByUid: "hod-1",
  grantedByName: "Dr. Sharma",
  status: "active",
  createdAt: "2026-12-03T00:00:00Z",
  updatedAt: "2026-12-03T00:00:00Z",
};

const revokedDelegation: CertificationDelegation = {
  ...activeDelegation,
  id: "del-2",
  status: "revoked",
  revokedAt: "2026-12-03T01:00:00Z",
};

const activeHodSig: HodSignatureProfile = {
  id: "geca-it",
  tenantId: "geca",
  departmentId: "geca-it",
  hodUid: "hod-1",
  hodName: "Dr. Sharma",
  label: "Head of Department · IT",
  mode: "upload",
  blobPathname: "hod-signatures/geca-it/hod-v1.png",
  mimeType: "image/png",
  fileName: "hod.png",
  fileSizeBytes: pngBytes.length,
  version: 1,
  isPrototypeDemo: true,
  status: "active",
  createdAt: "2026-12-03T00:00:00Z",
  updatedAt: "2026-12-03T00:00:00Z",
};

describe("Phase 5 certification eligibility, PA delegation, and PDF export", () => {
  it("enforces strict 100% practical completion before final certification", () => {
    expect(checkPracticalIndexCertificationEligibility([]).eligible).toBe(false);

    const incomplete = checkPracticalIndexCertificationEligibility([
      {
        activity: { id: "p1", title: "Lab 1", practicalNumber: 1 },
        submission: { status: "completed" },
        activeApproval: { id: "apr-1" },
      },
      {
        activity: { id: "p2", title: "Lab 2", practicalNumber: 2 },
        submission: { status: "submitted" },
        activeApproval: undefined,
      },
    ]);

    expect(incomplete.eligible).toBe(false);
    expect(incomplete.completedCount).toBe(1);
    expect(incomplete.totalPracticals).toBe(2);
    expect(incomplete.missingPracticals).toHaveLength(1);
    expect(incomplete.missingPracticals[0]?.title).toBe("Lab 2");

    const complete = checkPracticalIndexCertificationEligibility([
      {
        activity: { id: "p1", title: "Lab 1", practicalNumber: 1 },
        submission: { status: "completed" },
        activeApproval: { id: "apr-1" },
      },
      {
        activity: { id: "p2", title: "Lab 2", practicalNumber: 2 },
        submission: { status: "completed" },
        activeApproval: { id: "apr-2" },
      },
    ]);

    expect(complete.eligible).toBe(true);
    expect(complete.missingPracticals).toHaveLength(0);
  });

  it("restricts certification authority to scoped HOD, actively delegated PA, or Super-Admin", () => {
    const hodAuth = authorizeIndexCertificationActor({
      session: {
        uid: "hod-1",
        isSuperAdmin: false,
        memberships: [
          {
            id: "m1",
            userId: "hod-1",
            tenantId: "geca",
            departmentId: "geca-it",
            roles: ["hod", "teacher"],
            status: "active",
            createdAt: "",
            updatedAt: "",
          },
        ],
      },
      departmentId: "geca-it",
      activeDelegations: [],
    });
    expect(hodAuth).toEqual({
      ok: true,
      actorRole: "hod",
      delegationId: null,
    });

    const otherDeptHod = authorizeIndexCertificationActor({
      session: {
        uid: "hod-cse",
        isSuperAdmin: false,
        memberships: [
          {
            id: "m2",
            userId: "hod-cse",
            tenantId: "geca",
            departmentId: "geca-cse",
            roles: ["hod"],
            status: "active",
            createdAt: "",
            updatedAt: "",
          },
        ],
      },
      departmentId: "geca-it",
      activeDelegations: [],
    });
    expect(otherDeptHod.ok).toBe(false);

    const activePa = authorizeIndexCertificationActor({
      session: {
        uid: "pa-1",
        isSuperAdmin: false,
        memberships: [
          {
            id: "m3",
            userId: "pa-1",
            tenantId: "geca",
            departmentId: "geca-it",
            roles: ["pa"],
            status: "active",
            createdAt: "",
            updatedAt: "",
          },
        ],
      },
      departmentId: "geca-it",
      activeDelegations: [activeDelegation],
    });
    expect(activePa).toEqual({
      ok: true,
      actorRole: "pa",
      delegationId: "del-1",
    });

    const revokedPa = authorizeIndexCertificationActor({
      session: {
        uid: "pa-1",
        isSuperAdmin: false,
        memberships: [
          {
            id: "m3",
            userId: "pa-1",
            tenantId: "geca",
            departmentId: "geca-it",
            roles: ["pa"],
            status: "active",
            createdAt: "",
            updatedAt: "",
          },
        ],
      },
      departmentId: "geca-it",
      activeDelegations: [revokedDelegation],
    });
    expect(revokedPa.ok).toBe(false);

    const teacherOnly = authorizeIndexCertificationActor({
      session: {
        uid: "teacher-1",
        isSuperAdmin: false,
        memberships: [
          {
            id: "m4",
            userId: "teacher-1",
            tenantId: "geca",
            departmentId: "geca-it",
            roles: ["teacher"],
            status: "active",
            createdAt: "",
            updatedAt: "",
          },
        ],
      },
      departmentId: "geca-it",
      activeDelegations: [],
    });
    expect(teacherOnly.ok).toBe(false);
  });

  it("requires an active department HOD signature profile to certify", () => {
    expect(validateHodSignatureForCertification(null).ok).toBe(false);
    expect(validateHodSignatureForCertification(activeHodSig).ok).toBe(true);
  });

  it("generates a valid PDF practical index containing embedded teacher and HOD signatures", async () => {
    const cert: IndexCertification = {
      id: "cert-1",
      verificationId: "ML-2026-AB12CD",
      tenantId: "geca",
      departmentId: "geca-it",
      academicSessionId: "2026-27",
      subjectOfferingId: "off-oop",
      classId: "sy-it",
      batchId: "batch-a",
      studentId: "stu-1",
      studentName: "Aarav Patil",
      rollNo: "bt25f06f001",
      certifiedAs: "HOD",
      certifiedDisplayLabel: "Certified by HOD (IT)",
      certifiedAt: "2026-12-03T08:00:00Z",
      certificationDate: "2026-12-03",
      actorUid: "pa-1",
      actorName: "Meena Kulkarni",
      actorRole: "pa",
      delegationId: "del-1",
      hodSignatureVersion: 1,
      hodSignatureBlobPathname: activeHodSig.blobPathname,
      hodSignatureMimeType: "image/png",
      hodSignatureLabel: activeHodSig.label,
      totalPracticals: 1,
      completedCount: 1,
      approvalSnapshots: [],
      state: "active",
      createdAt: "2026-12-03T08:00:00Z",
    };

    const bytes = await generatePracticalIndexPdf({
      meta: {
        tenantName: "GECA",
        departmentName: "Information Technology (IT)",
        academicSessionName: "2026-27",
        className: "SY IT",
        semesterLabel: "Semester 3",
        batchName: "Batch A",
        subjectName: "Object Oriented Programming",
        subjectCode: "IT201",
        studentName: "Aarav Patil",
        rollNo: "bt25f06f001",
      },
      rows: [
        {
          activity: {
            id: "act-1",
            tenantId: "geca",
            departmentId: "geca-it",
            academicSessionId: "2026-27",
            classId: "sy-it",
            subjectOfferingId: "off-oop",
            type: "practical",
            title: "Operator Overloading",
            instructions: "Submit PDF",
            practicalNumber: 1,
            createdByUid: "t-1",
            status: "active",
            createdAt: "2026-12-01T00:00:00Z",
            updatedAt: "2026-12-01T00:00:00Z",
          },
          distribution: {
            id: "dist-1",
            activityId: "act-1",
            tenantId: "geca",
            departmentId: "geca-it",
            subjectOfferingId: "off-oop",
            classId: "sy-it",
            audienceType: "batch",
            batchId: "batch-a",
            labDate: "2026-12-02",
            dueAt: "2026-12-05",
            status: "active",
            createdAt: "2026-12-01T00:00:00Z",
            updatedAt: "2026-12-01T00:00:00Z",
          },
          submission: {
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
            submittedAt: "2026-12-02T00:00:00Z",
            updatedAt: "2026-12-03T00:00:00Z",
          },
          activeApproval: {
            id: "apr-1",
            submissionId: "sub-1",
            revisionId: "sub-1-r1",
            revisionNumber: 1,
            approvedByUid: "t-1",
            approvedByName: "Prof. Deshmukh",
            approvedAt: "2026-12-03T00:00:00Z",
            approvalDate: "2026-12-03",
            signatureUrl: "/api/files/approval-signature/apr-1",
          },
          priorApprovalInvalidated: false,
          canApproveInRow: false,
        },
      ],
      signatureAssetsByApprovalId: {
        "apr-1": { bytes: pngBytes, mimeType: "image/png" },
      },
      activeCertification: cert,
      hodSignatureAsset: { bytes: pngBytes, mimeType: "image/png" },
    });

    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
    const parsedPdf = await PDFDocument.load(bytes);
    expect(parsedPdf.getPageCount()).toBe(1);
  });
});
