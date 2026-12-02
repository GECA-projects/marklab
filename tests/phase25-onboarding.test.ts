import { beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { parseRosterSpreadsheet } from "@/lib/roster/excel-parser";
import type { AuthSession, TeacherOnboardingRequest } from "@/types/domain";

const mockGetServerSession = vi.fn<() => Promise<AuthSession | null>>();
const mockRequestsMap = new Map<string, TeacherOnboardingRequest>();
const mockOfferingsMap = new Map<string, Record<string, unknown>>();
const mockAllocationsList: Array<Record<string, unknown>> = [];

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

vi.mock("@/lib/firebase/admin", () => ({
  getAdminAuth: () => ({
    updateUser: async () => ({}),
    getUserByEmail: async () => ({ uid: "u-new" }),
  }),
  getAdminDb: () => ({
    collection: (name: string) => ({
      get: async () => {
        if (name === "teacherOnboardingRequests") {
          const docs = Array.from(mockRequestsMap.values()).map((r) => ({
            id: r.id,
            data: () => r,
          }));
          return { docs, empty: docs.length === 0 };
        }
        return { docs: [], empty: true };
      },
      doc: (id: string) => ({
        get: async () => {
          if (name === "teacherOnboardingRequests") {
            const req = mockRequestsMap.get(id);
            return { exists: !!req, id, data: () => req };
          }
          if (name === "subjectOfferings") {
            const off = mockOfferingsMap.get(id);
            return { exists: !!off, id, data: () => off };
          }
          return { exists: false, id, data: () => undefined };
        },
        update: async () => ({}),
        set: async () => ({}),
      }),
      where: () => ({
        where: () => ({
          where: () => ({
            get: async () => ({
              docs: mockAllocationsList.map((a, i) => ({
                id: `a-${i}`,
                data: () => a,
              })),
              empty: mockAllocationsList.length === 0,
            }),
          }),
          get: async () => ({ docs: [], empty: true }),
        }),
        get: async () => ({ docs: [], empty: true }),
      }),
    }),
  }),
}));

import {
  GET as getHodRequests,
  POST as postHodReview,
} from "@/app/api/hod/onboarding-requests/route";
import { POST as postRoster } from "@/app/api/teacher/roster/route";

function makeSession(overrides: Partial<AuthSession>): AuthSession {
  return {
    uid: "hod-it-uid",
    email: "hod.it@geca.ac.in",
    displayName: "IT HOD",
    isSuperAdmin: false,
    primaryRole: "teacher",
    roles: ["hod", "teacher"],
    memberships: [
      {
        id: "m-it-hod",
        userId: "hod-it-uid",
        tenantId: "geca",
        departmentId: "geca-it",
        roles: ["hod", "teacher"],
        status: "active",
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
    ],
    activeContextLabel: "GECA · IT",
    ...overrides,
  };
}

describe("Excel / CSV roster spreadsheet parser", () => {
  it("parses valid XLSX workbook with flexible header names", () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ["Roll Number", "Student Name", "College Email", "Lab Batch"],
      ["bt25f06f003", "Rohan Kulkarni", "BT25F06F003@geca.ac.in", "Batch C"],
      ["bt25f06f004", "Priya More", "bt25f06f004@geca.ac.in", "Batch D"],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    const buffer = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

    const { rows, errors } = parseRosterSpreadsheet(buffer);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      {
        rollNo: "bt25f06f003",
        name: "Rohan Kulkarni",
        email: "bt25f06f003@geca.ac.in",
        batchName: "Batch C",
      },
      {
        rollNo: "bt25f06f004",
        name: "Priya More",
        email: "bt25f06f004@geca.ac.in",
        batchName: "Batch D",
      },
    ]);
  });

  it("reports row-level validation errors for invalid email or missing batch", () => {
    const csv = "Roll No,Name,Email,Batch\nbt25f06f009,Test,not-an-email,Batch A\n";
    const buf = new TextEncoder().encode(csv).buffer;
    const { rows, errors } = parseRosterSpreadsheet(buf);
    expect(rows).toEqual([]);
    expect(errors[0]).toContain("invalid email");
  });
});

describe("HOD department isolation & PA restriction", () => {
  beforeEach(() => {
    mockGetServerSession.mockReset();
    mockRequestsMap.clear();
    mockOfferingsMap.clear();
    mockAllocationsList.length = 0;

    mockRequestsMap.set("req-cse-1", {
      id: "req-cse-1",
      email: "cse.prof@geca.ac.in",
      displayName: "CSE Prof",
      tenantId: "geca",
      departmentId: "geca-cse",
      yearLevels: ["FY"],
      selections: [{ subjectOfferingId: "off-cse", component: "theory" }],
      status: "pending",
      createdUid: "u-cse",
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    });

    mockRequestsMap.set("req-it-1", {
      id: "req-it-1",
      email: "it.prof@geca.ac.in",
      displayName: "IT Prof",
      tenantId: "geca",
      departmentId: "geca-it",
      yearLevels: ["SY"],
      selections: [{ subjectOfferingId: "off-it", component: "theory" }],
      status: "pending",
      createdUid: "u-it",
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    });

    mockOfferingsMap.set("off-dbms", {
      id: "off-dbms",
      tenantId: "geca",
      departmentId: "geca-it",
      academicSessionId: "geca-2026-27",
      classId: "sy-it",
      subjectId: "it202",
      status: "active",
    });
  });

  it("blocks PA, plain teacher, and student from HOD onboarding queue", async () => {
    for (const role of ["pa", "teacher", "student"] as const) {
      mockGetServerSession.mockResolvedValue(
        makeSession({
          primaryRole: role,
          roles: [role],
          memberships: [],
        }),
      );
      expect((await getHodRequests()).status).toBe(403);
    }
  });

  it("scopes IT HOD queue to IT requests only and blocks approving CSE requests", async () => {
    mockGetServerSession.mockResolvedValue(makeSession({}));

    const listRes = await getHodRequests();
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      requests: TeacherOnboardingRequest[];
    };
    expect(listJson.requests.map((r) => r.id)).toEqual(["req-it-1"]);

    const crossDeptRes = await postHodReview(
      new Request("http://localhost/api/hod/onboarding-requests", {
        method: "POST",
        body: JSON.stringify({ requestId: "req-cse-1", decision: "approve" }),
      }),
    );
    expect(crossDeptRes.status).toBe(403);
  });

  it("blocks a teacher from uploading a student roster for an unallocated offering", async () => {
    mockGetServerSession.mockResolvedValue(
      makeSession({
        uid: "teacher-1",
        roles: ["teacher"],
        memberships: [
          {
            id: "m-t1",
            userId: "teacher-1",
            tenantId: "geca",
            departmentId: "geca-it",
            roles: ["teacher"],
            status: "active",
            createdAt: "2026-12-01T00:00:00Z",
            updatedAt: "2026-12-01T00:00:00Z",
          },
        ],
      }),
    );

    const form = new FormData();
    form.append("subjectOfferingId", "off-dbms");
    form.append(
      "file",
      new File(["Roll No,Name,Email,Batch\n"], "roster.csv", {
        type: "text/csv",
      }),
    );

    const res = await postRoster(
      new Request("http://localhost/api/teacher/roster", {
        method: "POST",
        body: form,
      }),
    );
    expect(res.status).toBe(403);
  });
});
