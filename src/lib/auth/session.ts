import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import {
  deriveUserRoles,
  hasAnyRole,
  resolvePrimaryRole,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/rbac";
import type {
  AuthSession,
  Department,
  EnrichedMembership,
  Membership,
  Tenant,
  UserProfile,
  WorkspaceRole,
} from "@/types/domain";

export async function loadAuthSessionForUid(
  uid: string,
): Promise<AuthSession | null> {
  const db = getAdminDb();
  const userSnap = await db.collection("users").doc(uid).get();

  if (!userSnap.exists) {
    return null;
  }

  const user = userSnap.data() as UserProfile;
  if (user.status !== "active") {
    return null;
  }

  const membershipsSnap = await db
    .collection("memberships")
    .where("userId", "==", uid)
    .where("status", "==", "active")
    .get();

  const rawMemberships = membershipsSnap.docs.map(
    (doc) => ({ id: doc.id, ...doc.data() }) as Membership,
  );

  const roles = deriveUserRoles(user, rawMemberships);
  const primaryRole = resolvePrimaryRole(roles);

  if (!primaryRole) {
    return null;
  }

  const tenantIds = Array.from(
    new Set(rawMemberships.map((m) => m.tenantId).filter(Boolean)),
  );
  const deptIds = Array.from(
    new Set(rawMemberships.map((m) => m.departmentId).filter(Boolean)),
  );

  const tenantMap = new Map<string, Tenant>();
  const deptMap = new Map<string, Department>();

  await Promise.all([
    ...tenantIds.map(async (id) => {
      const snap = await db.collection("tenants").doc(id).get();
      if (snap.exists) {
        tenantMap.set(id, { id: snap.id, ...snap.data() } as Tenant);
      }
    }),
    ...deptIds.map(async (id) => {
      const snap = await db.collection("departments").doc(id).get();
      if (snap.exists) {
        deptMap.set(id, { id: snap.id, ...snap.data() } as Department);
      }
    }),
  ]);

  const memberships: EnrichedMembership[] = rawMemberships.map((m) => {
    const tenant = tenantMap.get(m.tenantId);
    const dept = deptMap.get(m.departmentId);
    return {
      ...m,
      tenantName: tenant?.name,
      tenantShortCode: tenant?.shortCode,
      departmentName: dept?.name,
      departmentShortCode: dept?.shortCode,
    };
  });

  const primaryMembership = memberships[0];
  const activeContextLabel = user.isSuperAdmin
    ? primaryMembership?.tenantShortCode
      ? `Platform Super-Admin · ${primaryMembership.tenantShortCode}`
      : "Platform Super-Admin"
    : primaryMembership
      ? `${primaryMembership.tenantShortCode ?? primaryMembership.tenantId} · ${primaryMembership.departmentName ?? primaryMembership.departmentId}`
      : "MarkLab Workspace";

  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    isSuperAdmin: user.isSuperAdmin,
    primaryRole,
    roles,
    memberships,
    activeContextLabel,
  };
}

export async function getServerSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  // Stop Next.js 16 Partial Prefetching runtime prerenders before Firebase
  // token verification reads current time (Date.now) synchronously.
  await io();

  if (!sessionCookie) {
    return null;
  }

  try {
    const decoded = await getAdminAuth().verifySessionCookie(
      sessionCookie,
      true,
    );
    return await loadAuthSessionForUid(decoded.uid);
  } catch {
    return null;
  }
}

export async function requireServerSession(): Promise<AuthSession> {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function requireServerRole(
  allowedRoles: readonly WorkspaceRole[],
): Promise<AuthSession> {
  const session = await requireServerSession();
  if (!hasAnyRole(session.roles, allowedRoles)) {
    redirect("/unauthorized");
  }
  return session;
}

export type ApiAuthResult =
  | { ok: true; session: AuthSession }
  | { ok: false; response: NextResponse };

export async function requireApiAuth(
  allowedRoles?: readonly WorkspaceRole[],
): Promise<ApiAuthResult> {
  const session = await getServerSession();

  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      ),
    };
  }

  if (allowedRoles && !hasAnyRole(session.roles, allowedRoles)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden: insufficient role permissions." },
        { status: 403 },
      ),
    };
  }

  return { ok: true, session };
}
