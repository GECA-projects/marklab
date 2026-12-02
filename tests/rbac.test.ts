import { describe, expect, it } from "vitest";
import {
  canAccessPortalRoute,
  deriveUserRoles,
  getRoleHomePath,
  hasAnyRole,
  resolvePrimaryRole,
} from "@/lib/auth/rbac";

describe("RBAC role derivation and portal access", () => {
  it("denies all roles when user account is inactive", () => {
    const roles = deriveUserRoles(
      { isSuperAdmin: true, status: "inactive" },
      [{ roles: ["teacher", "hod"], status: "active" }],
    );
    expect(roles).toEqual([]);
    expect(resolvePrimaryRole(roles)).toBeNull();
  });

  it("ignores inactive memberships when deriving roles", () => {
    const roles = deriveUserRoles(
      { isSuperAdmin: false, status: "active" },
      [
        { roles: ["teacher"], status: "inactive" },
        { roles: ["student"], status: "active" },
      ],
    );
    expect(roles).toEqual(["student"]);
    expect(canAccessPortalRoute(roles, "teacher")).toBe(false);
    expect(canAccessPortalRoute(roles, "student")).toBe(true);
  });

  it("keeps PA strictly scoped without teacher or admin portal permissions", () => {
    const roles = deriveUserRoles(
      { isSuperAdmin: false, status: "active" },
      [{ roles: ["pa"], status: "active" }],
    );
    expect(roles).toEqual(["pa"]);
    expect(canAccessPortalRoute(roles, "admin")).toBe(false);
    expect(canAccessPortalRoute(roles, "teacher")).toBe(false);
    expect(canAccessPortalRoute(roles, "student")).toBe(false);
    expect(hasAnyRole(roles, ["admin", "teacher", "hod"])).toBe(false);
  });

  it("supports an HOD who also teaches without granting super-admin", () => {
    const roles = deriveUserRoles(
      { isSuperAdmin: false, status: "active" },
      [{ roles: ["hod", "teacher"], status: "active" }],
    );
    expect(roles).toEqual(["hod", "teacher"]);
    expect(resolvePrimaryRole(roles)).toBe("teacher");
    expect(getRoleHomePath("teacher")).toBe("/teacher");
    expect(canAccessPortalRoute(roles, "teacher")).toBe(true);
    expect(canAccessPortalRoute(roles, "admin")).toBe(false);
    expect(canAccessPortalRoute(roles, "student")).toBe(false);
  });

  it("routes super-admin to /admin and blocks student-only access unless enrolled", () => {
    const roles = deriveUserRoles(
      { isSuperAdmin: true, status: "active" },
      [{ roles: ["hod"], status: "active" }],
    );
    expect(resolvePrimaryRole(roles)).toBe("admin");
    expect(getRoleHomePath("admin")).toBe("/admin");
    expect(canAccessPortalRoute(roles, "admin")).toBe(true);
    expect(canAccessPortalRoute(roles, "student")).toBe(false);
  });
});
