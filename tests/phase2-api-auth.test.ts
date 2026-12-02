import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthSession, TeachingAllocation } from "@/types/domain";
import type { ScopedTeacherOfferingItem } from "@/lib/data/academic-store";

const mockGetServerSession = vi.fn<() => Promise<AuthSession | null>>();
const mockLoadTeacherScopedOfferings = vi.fn<
  (teacherId: string) => Promise<ScopedTeacherOfferingItem[]>
>();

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
  loadAcademicSnapshot: async () => ({
    tenants: [],
    departments: [],
    programs: [],
    academicSessions: [],
    classes: [],
    batches: [],
    subjects: [],
    subjectOfferings: [],
    teachingAllocations: [],
    studentEnrollments: [],
    users: [],
    memberships: [],
  }),
  loadTeacherScopedOfferings: (teacherId: string) =>
    mockLoadTeacherScopedOfferings(teacherId),
  loadStudentScopedEnrollments: async () => [],
}));

import {
  GET as getStructure,
  POST as postStructure,
} from "@/app/api/admin/structure/route";
import { POST as postUser } from "@/app/api/admin/users/route";
import { POST as postAllocation } from "@/app/api/admin/allocations/route";
import { GET as getTeacherOffering } from "@/app/api/teacher/offerings/[offeringId]/route";

function makeSession(overrides: Partial<AuthSession>): AuthSession {
  return {
    uid: "user-1",
    email: "user@geca.ac.in",
    displayName: "Demo User",
    isSuperAdmin: false,
    primaryRole: "teacher",
    roles: ["teacher"],
    memberships: [],
    activeContextLabel: "GECA · IT",
    ...overrides,
  };
}

function makeScopedItem(
  teacherId: string,
  offeringId: string,
  component: "theory" | "practical",
): ScopedTeacherOfferingItem {
  const allocation: TeachingAllocation = {
    id: `alloc-${offeringId}-${component}`,
    tenantId: "geca",
    departmentId: "geca-it",
    academicSessionId: "geca-2026-27",
    subjectOfferingId: offeringId,
    teacherId,
    component,
    classId: "sy-it",
    batchIds: component === "practical" ? ["batch-a"] : [],
    status: "active",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
  return {
    allocation,
    offering: {
      id: offeringId,
      tenantId: "geca",
      departmentId: "geca-it",
      academicSessionId: "geca-2026-27",
      classId: "sy-it",
      subjectId: "it201",
      status: "active",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    subject: {
      id: "it201",
      tenantId: "geca",
      departmentId: "geca-it",
      code: "IT201",
      name: "Object Oriented Programming",
      shortName: "OOP",
      hasTheory: true,
      hasPractical: true,
      status: "active",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    academicClass: {
      id: "sy-it",
      tenantId: "geca",
      departmentId: "geca-it",
      programId: "btech-it",
      academicSessionId: "geca-2026-27",
      yearLabel: "Second Year",
      semesterLabel: "Semester 3",
      name: "SY IT",
      status: "active",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    academicSession: {
      id: "geca-2026-27",
      tenantId: "geca",
      name: "2026-27",
      isCurrent: true,
      status: "active",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    department: {
      id: "geca-it",
      tenantId: "geca",
      name: "Information Technology",
      shortCode: "IT",
      status: "active",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    batches: [],
    enrolledStudentCount: 1,
  };
}

describe("Phase 2 API authorization enforcement", () => {
  beforeEach(() => {
    mockGetServerSession.mockReset();
    mockLoadTeacherScopedOfferings.mockReset();
  });

  it("blocks non-admin roles from creating or reading admin structure/users/allocations", async () => {
    for (const role of ["teacher", "student", "pa"] as const) {
      mockGetServerSession.mockResolvedValue(
        makeSession({ primaryRole: role, roles: [role] }),
      );

      expect((await getStructure()).status).toBe(403);
      expect(
        (
          await postStructure(
            new Request("http://localhost/api/admin/structure", {
              method: "POST",
              body: JSON.stringify({ entityType: "department", data: {} }),
            }),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await postUser(
            new Request("http://localhost/api/admin/users", {
              method: "POST",
              body: JSON.stringify({}),
            }),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await postAllocation(
            new Request("http://localhost/api/admin/allocations", {
              method: "POST",
              body: JSON.stringify({}),
            }),
          )
        ).status,
      ).toBe(403);
    }
  });

  it("blocks a practical-only teacher from accessing theory-only offering resources", async () => {
    mockGetServerSession.mockResolvedValue(
      makeSession({ uid: "practical-teacher", roles: ["teacher"] }),
    );
    mockLoadTeacherScopedOfferings.mockResolvedValue([
      makeScopedItem("practical-teacher", "off-oop", "practical"),
    ]);

    const allowedRes = await getTeacherOffering(
      new Request(
        "http://localhost/api/teacher/offerings/off-oop?component=practical",
      ),
      { params: Promise.resolve({ offeringId: "off-oop" }) },
    );
    expect(allowedRes.status).toBe(200);

    const deniedTheoryRes = await getTeacherOffering(
      new Request(
        "http://localhost/api/teacher/offerings/off-oop?component=theory",
      ),
      { params: Promise.resolve({ offeringId: "off-oop" }) },
    );
    expect(deniedTheoryRes.status).toBe(403);

    const deniedOtherOfferingRes = await getTeacherOffering(
      new Request("http://localhost/api/teacher/offerings/off-dbms"),
      { params: Promise.resolve({ offeringId: "off-dbms" }) },
    );
    expect(deniedOtherOfferingRes.status).toBe(403);
  });
});
