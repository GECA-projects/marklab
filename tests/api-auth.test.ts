import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthSession } from "@/types/domain";

const mockGetServerSession = vi.fn<() => Promise<AuthSession | null>>();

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
  getAdminDb: () => ({
    collection: (name: string) => {
      const makeSnapshot = (docs: Array<{ id: string; data: () => unknown }>) => ({
        docs,
        size: docs.length,
      });
      const emptyQuery: {
        where: () => typeof emptyQuery;
        get: () => Promise<ReturnType<typeof makeSnapshot>>;
      } = {
        where: () => emptyQuery,
        get: async () => makeSnapshot([]),
      };
      return {
        get: async () => {
          if (name === "tenants") {
            return makeSnapshot([
              { id: "geca", data: () => ({ name: "GECA", shortCode: "GECA" }) },
            ]);
          }
          if (name === "departments") {
            return makeSnapshot([
              {
                id: "geca-it",
                data: () => ({ tenantId: "geca", name: "IT", shortCode: "IT" }),
              },
            ]);
          }
          return makeSnapshot([]);
        },
        where: () => emptyQuery,
      };
    },
  }),
}));

import { GET as getMe } from "@/app/api/me/route";
import { GET as getAdminSummary } from "@/app/api/admin/tenant-summary/route";
import { GET as getTeacherWorkspace } from "@/app/api/teacher/workspace/route";
import { GET as getStudentWorkspace } from "@/app/api/student/workspace/route";

function makeSession(
  overrides: Partial<AuthSession>,
): AuthSession {
  return {
    uid: "user-1",
    email: "demo@geca.ac.in",
    displayName: "Demo User",
    isSuperAdmin: false,
    primaryRole: "student",
    roles: ["student"],
    memberships: [],
    activeContextLabel: "GECA · Information Technology",
    ...overrides,
  };
}

describe("Phase 1 protected API routes", () => {
  beforeEach(() => {
    mockGetServerSession.mockReset();
  });

  it("blocks unauthenticated requests with 401 across all endpoints", async () => {
    mockGetServerSession.mockResolvedValue(null);

    expect((await getMe()).status).toBe(401);
    expect((await getAdminSummary()).status).toBe(401);
    expect((await getTeacherWorkspace()).status).toBe(401);
    expect((await getStudentWorkspace()).status).toBe(401);
  });

  it("prevents student role from accessing admin or teacher APIs", async () => {
    mockGetServerSession.mockResolvedValue(
      makeSession({ primaryRole: "student", roles: ["student"] }),
    );

    expect((await getMe()).status).toBe(200);
    expect((await getAdminSummary()).status).toBe(403);
    expect((await getTeacherWorkspace()).status).toBe(403);
    expect((await getStudentWorkspace()).status).toBe(200);
  });

  it("prevents teacher role from accessing admin or student APIs", async () => {
    mockGetServerSession.mockResolvedValue(
      makeSession({ primaryRole: "teacher", roles: ["teacher"] }),
    );

    expect((await getAdminSummary()).status).toBe(403);
    expect((await getTeacherWorkspace()).status).toBe(200);
    expect((await getStudentWorkspace()).status).toBe(403);
  });

  it("prevents PA role from accessing admin, teacher, or student APIs", async () => {
    mockGetServerSession.mockResolvedValue(
      makeSession({ primaryRole: "pa", roles: ["pa"] }),
    );

    expect((await getAdminSummary()).status).toBe(403);
    expect((await getTeacherWorkspace()).status).toBe(403);
    expect((await getStudentWorkspace()).status).toBe(403);
  });

  it("allows super-admin access to admin tenant summary", async () => {
    mockGetServerSession.mockResolvedValue(
      makeSession({
        isSuperAdmin: true,
        primaryRole: "admin",
        roles: ["admin"],
      }),
    );

    const response = await getAdminSummary();
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.scope).toBe("super_admin");
  });
});
