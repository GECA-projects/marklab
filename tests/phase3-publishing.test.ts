import { beforeEach, describe, expect, it, vi } from "vitest";
import { isDistributionVisibleToStudent } from "@/lib/data/activity-store";
import { MAX_PDF_BYTES, validatePdfBytes } from "@/lib/validation/phase3";
import type {
  ActivityDistribution,
  AuthSession,
  StudentEnrollment,
} from "@/types/domain";

const mockGetServerSession = vi.fn<() => Promise<AuthSession | null>>();
const mockRevisions = new Map<string, Record<string, unknown>>();
const mockSubmissions = new Map<string, Record<string, unknown>>();

vi.mock("@/lib/auth/session", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/session")>(
    "@/lib/auth/session",
  );
  return {
    ...actual,
    getServerSession: () => mockGetServerSession(),
    requireApiAuth: async (allowedRoles?: readonly string[]) => {
      const session = await mockGetServerSession();
      if (!session) {
        return {
          ok: false,
          response: Response.json(
            { error: "Authentication required." },
            { status: 401 },
          ),
        };
      }
      if (
        allowedRoles &&
        !allowedRoles.some((r) => session.roles.includes(r as never))
      ) {
        return {
          ok: false,
          response: Response.json(
            { error: "Forbidden: insufficient role permissions." },
            { status: 403 },
          ),
        };
      }
      return { ok: true, session };
    },
  };
});

vi.mock("@/lib/data/academic-store", () => ({
  loadTeacherScopedOfferings: async () => [],
  loadStudentScopedEnrollments: async () => [],
}));

vi.mock("@/lib/storage/pdf-storage", () => ({
  uploadPrivatePdf: async () => ({ pathname: "p.pdf", sizeBytes: 10 }),
  getPrivatePdfStream: async () => null,
  deletePrivatePdf: async () => undefined,
}));

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => ({
    collection: (name: string) => ({
      doc: (id: string) => ({
        get: async () => {
          const map =
            name === "submissionRevisions" ? mockRevisions : mockSubmissions;
          const item = map.get(id);
          return { exists: !!item, id, data: () => item };
        },
      }),
    }),
  }),
}));

import { GET as getRevisionFile } from "@/app/api/files/revision/[revisionId]/route";
import { POST as postTeacherActivity } from "@/app/api/teacher/activities/route";

describe("Phase 3 PDF validation", () => {
  it("accepts a real PDF buffer with %PDF- magic bytes", () => {
    const buf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n", "utf8");
    expect(validatePdfBytes(buf, "journal.pdf", "application/pdf")).toEqual({
      ok: true,
    });
  });

  it("rejects non-PDF extensions, fake PDF headers, and oversized files", () => {
    const fakePdf = Buffer.from("PK\x03\x04fake-docx", "utf8");
    expect(validatePdfBytes(fakePdf, "journal.docx").ok).toBe(false);
    expect(validatePdfBytes(fakePdf, "renamed.pdf").ok).toBe(false);

    const oversized = Buffer.alloc(MAX_PDF_BYTES + 1, 0x25);
    expect(validatePdfBytes(oversized, "big.pdf").ok).toBe(false);
  });
});

describe("Phase 3 distribution audience & batch visibility", () => {
  const enrollmentA: StudentEnrollment = {
    id: "enr-a",
    tenantId: "geca",
    departmentId: "geca-it",
    academicSessionId: "geca-2026-27",
    studentId: "stu-a",
    classId: "sy-it",
    batchId: "batch-a",
    rollNo: "bt25f06f001",
    subjectOfferingIds: ["off-oop"],
    status: "active",
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
  };

  const enrollmentB: StudentEnrollment = {
    ...enrollmentA,
    id: "enr-b",
    studentId: "stu-b",
    batchId: "batch-b",
    rollNo: "bt25f06f002",
  };

  it("isolates batch-specific practical distributions by student batch", () => {
    const batchADist: ActivityDistribution = {
      id: "d-a",
      activityId: "act-1",
      tenantId: "geca",
      departmentId: "geca-it",
      subjectOfferingId: "off-oop",
      classId: "sy-it",
      audienceType: "batch",
      batchId: "batch-a",
      labDate: "2026-12-10",
      dueAt: "2026-12-14",
      status: "active",
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    };

    expect(isDistributionVisibleToStudent(batchADist, enrollmentA)).toBe(true);
    expect(isDistributionVisibleToStudent(batchADist, enrollmentB)).toBe(false);
  });

  it("isolates student-targeted theory assignments to named students only", () => {
    const targetedDist: ActivityDistribution = {
      id: "d-t",
      activityId: "act-2",
      tenantId: "geca",
      departmentId: "geca-it",
      subjectOfferingId: "off-oop",
      classId: "sy-it",
      audienceType: "students",
      targetStudentIds: ["stu-a"],
      dueAt: "2026-12-12",
      status: "active",
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    };

    expect(isDistributionVisibleToStudent(targetedDist, enrollmentA)).toBe(true);
    expect(isDistributionVisibleToStudent(targetedDist, enrollmentB)).toBe(
      false,
    );
  });
});

describe("Phase 3 cross-role & cross-student file access", () => {
  beforeEach(() => {
    mockGetServerSession.mockReset();
    mockRevisions.clear();
    mockSubmissions.clear();

    mockRevisions.set("rev-1", {
      id: "rev-1",
      submissionId: "sub-1",
      activityId: "act-1",
      distributionId: "dist-a",
      studentId: "stu-a",
      revisionNumber: 1,
      fileName: "practical1.pdf",
      fileSizeBytes: 120,
      blobPathname: "submissions/off-oop/dist-a/stu-a/practical1.pdf",
      uploadedAt: "2026-12-02T00:00:00Z",
      uploadedByUid: "stu-a",
    });
    mockSubmissions.set("sub-1", {
      id: "sub-1",
      activityId: "act-1",
      distributionId: "dist-a",
      tenantId: "geca",
      departmentId: "geca-it",
      subjectOfferingId: "off-oop",
      classId: "sy-it",
      batchId: "batch-a",
      activityType: "practical",
      studentId: "stu-a",
      latestRevisionId: "rev-1",
      latestRevisionNumber: 1,
      status: "submitted",
      submittedAt: "2026-12-02T00:00:00Z",
      updatedAt: "2026-12-02T00:00:00Z",
    });
  });

  it("blocks another student or unauthorized teacher from downloading a student's submission PDF", async () => {
    mockGetServerSession.mockResolvedValue({
      uid: "stu-b",
      email: "bt25f06f002@geca.ac.in",
      displayName: "Student B",
      isSuperAdmin: false,
      primaryRole: "student",
      roles: ["student"],
      memberships: [],
      activeContextLabel: "GECA · IT",
    });

    const studentRes = await getRevisionFile(
      new Request("http://localhost/api/files/revision/rev-1"),
      { params: Promise.resolve({ revisionId: "rev-1" }) },
    );
    expect(studentRes.status).toBe(403);

    mockGetServerSession.mockResolvedValue({
      uid: "other-teacher",
      email: "other@geca.ac.in",
      displayName: "Other Teacher",
      isSuperAdmin: false,
      primaryRole: "teacher",
      roles: ["teacher"],
      memberships: [],
      activeContextLabel: "GECA · IT",
    });

    const teacherRes = await getRevisionFile(
      new Request("http://localhost/api/files/revision/rev-1"),
      { params: Promise.resolve({ revisionId: "rev-1" }) },
    );
    expect(teacherRes.status).toBe(403);
  });

  it("blocks a teacher without theory allocation from publishing a theory assignment", async () => {
    mockGetServerSession.mockResolvedValue({
      uid: "practical-only",
      email: "teacher.practical@geca.ac.in",
      displayName: "Practical Teacher",
      isSuperAdmin: false,
      primaryRole: "teacher",
      roles: ["teacher"],
      memberships: [],
      activeContextLabel: "GECA · IT",
    });

    const res = await postTeacherActivity(
      new Request("http://localhost/api/teacher/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "theory",
          subjectOfferingId: "off-oop",
          purpose: "Regular",
          title: "Unauthorized Theory",
          instructions: "Should fail 403",
          audienceType: "class",
          dueAt: "2026-12-10",
        }),
      }),
    );
    expect(res.status).toBe(403);
  });
});
