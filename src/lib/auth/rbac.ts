import type {
  Membership,
  PrimaryPortalRole,
  UserProfile,
  WorkspaceRole,
} from "@/types/domain";

export const SESSION_COOKIE_NAME = "marklab_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 5; // 5 days

export function deriveUserRoles(
  user: Pick<UserProfile, "isSuperAdmin" | "status">,
  memberships: Pick<Membership, "roles" | "status">[],
): WorkspaceRole[] {
  if (user.status !== "active") {
    return [];
  }

  const roleSet = new Set<WorkspaceRole>();

  if (user.isSuperAdmin) {
    roleSet.add("admin");
  }

  for (const membership of memberships) {
    if (membership.status !== "active") {
      continue;
    }
    for (const role of membership.roles) {
      roleSet.add(role);
    }
  }

  return Array.from(roleSet);
}

export function resolvePrimaryRole(
  roles: WorkspaceRole[],
): PrimaryPortalRole | null {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("teacher") || roles.includes("hod")) return "teacher";
  if (roles.includes("pa")) return "pa";
  if (roles.includes("student")) return "student";
  return null;
}

export function getRoleHomePath(role: PrimaryPortalRole): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "teacher":
      return "/teacher";
    case "student":
      return "/student";
    case "pa":
      return "/pa";
  }
}

export function hasAnyRole(
  userRoles: readonly WorkspaceRole[],
  allowedRoles: readonly WorkspaceRole[],
): boolean {
  return allowedRoles.some((role) => userRoles.includes(role));
}

export function canAccessPortalRoute(
  userRoles: readonly WorkspaceRole[],
  portal: "admin" | "teacher" | "student" | "pa",
): boolean {
  if (portal === "admin") {
    return userRoles.includes("admin");
  }
  if (portal === "teacher") {
    return userRoles.includes("teacher") || userRoles.includes("hod");
  }
  if (portal === "student") {
    return userRoles.includes("student");
  }
  if (portal === "pa") {
    return userRoles.includes("pa");
  }
  return false;
}
