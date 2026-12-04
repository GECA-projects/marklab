import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import {
  invalidateAuthSessionCache,
  invalidateDataCaches,
} from "@/lib/cache/server-cache";
import { authorizeIndexCertificationActor } from "@/lib/certification/eligibility";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  grantDelegationSchema,
  revokeDelegationSchema,
} from "@/lib/validation/phase5";
import type {
  AuditEvent,
  CertificationDelegation,
  Department,
  Membership,
  UserProfile,
} from "@/types/domain";

function canManageDelegationForDept(
  auth: Extract<Awaited<ReturnType<typeof requireApiAuth>>, { ok: true }>,
  departmentId: string,
): boolean {
  if (auth.session.isSuperAdmin) return true;
  return auth.session.memberships.some(
    (m) =>
      m.status === "active" &&
      m.departmentId === departmentId &&
      m.roles.includes("hod"),
  );
}

export async function GET() {
  const auth = await requireApiAuth(["hod", "admin", "pa"]);
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  const snap = await db.collection("certificationDelegations").get();
  const all = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as CertificationDelegation)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const filtered = all.filter((d) => {
    if (canManageDelegationForDept(auth, d.departmentId)) return true;
    return d.paUid === auth.session.uid;
  });

  return NextResponse.json({ delegations: filtered });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["hod", "admin"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const raw = await request.json();
    const parsed = grantDelegationSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid delegation payload.",
        },
        { status: 400 },
      );
    }

    const { departmentId, note } = parsed.data;
    const paEmail = parsed.data.paEmail.toLowerCase();

    if (!canManageDelegationForDept(auth, departmentId)) {
      return NextResponse.json(
        {
          error:
            "Forbidden: you can only delegate final index certification inside your own HOD department.",
        },
        { status: 403 },
      );
    }

    const db = getAdminDb();
    const [deptSnap, usersSnap, existingDelSnap] = await Promise.all([
      db.collection("departments").doc(departmentId).get(),
      db.collection("users").where("email", "==", paEmail).get(),
      db
        .collection("certificationDelegations")
        .where("departmentId", "==", departmentId)
        .where("status", "==", "active")
        .get(),
    ]);

    if (!deptSnap.exists || deptSnap.data()?.status !== "active") {
      return NextResponse.json(
        { error: "Department not found." },
        { status: 404 },
      );
    }
    const department = { id: deptSnap.id, ...deptSnap.data() } as Department;

    if (usersSnap.empty) {
      return NextResponse.json(
        {
          error: `No active MarkLab user found for ${paEmail}. Provision their PA account in Admin -> Users first.`,
        },
        { status: 404 },
      );
    }

    const paUser = usersSnap.docs[0]!.data() as UserProfile;
    if (paUser.status !== "active") {
      return NextResponse.json(
        { error: "Target PA account is inactive." },
        { status: 400 },
      );
    }

    const paMemSnap = await db
      .collection("memberships")
      .where("userId", "==", paUser.uid)
      .where("departmentId", "==", departmentId)
      .where("status", "==", "active")
      .get();

    const hasPaMembership = paMemSnap.docs.some((d) =>
      (d.data() as Membership).roles.includes("pa"),
    );
    if (!hasPaMembership) {
      return NextResponse.json(
        {
          error:
            "This user must hold an active PA membership in this department to receive certification delegation (and cannot be escalated via delegation alone).",
        },
        { status: 400 },
      );
    }

    const alreadyActive = existingDelSnap.docs.find(
      (d) => (d.data() as CertificationDelegation).paUid === paUser.uid,
    );
    if (alreadyActive) {
      return NextResponse.json(
        {
          error: `${paUser.displayName} already holds active certification delegation for ${department.shortCode}.`,
        },
        { status: 409 },
      );
    }

    const now = new Date().toISOString();
    const delegationId = `del-${crypto.randomUUID().slice(0, 12)}`;
    const delegation: CertificationDelegation = {
      id: delegationId,
      tenantId: department.tenantId,
      departmentId,
      paUid: paUser.uid,
      paName: paUser.displayName,
      paEmail: paUser.email,
      grantedByUid: auth.session.uid,
      grantedByName: auth.session.displayName,
      status: "active",
      revokedByUid: null,
      revokedByName: null,
      revokedAt: null,
      ...(note ? { note } : {}),
      createdAt: now,
      updatedAt: now,
    };

    const auditId = `audit-${delegationId}`;
    const auditEvent: AuditEvent = {
      id: auditId,
      action: "delegation_granted",
      actorUid: auth.session.uid,
      actorName: auth.session.displayName,
      tenantId: department.tenantId,
      departmentId,
      targetType: "delegation",
      targetId: delegationId,
      metadata: {
        paUid: paUser.uid,
        paEmail: paUser.email,
      },
      createdAt: now,
    };

    await Promise.all([
      db.collection("certificationDelegations").doc(delegationId).set(delegation),
      db.collection("auditEvents").doc(auditId).set(auditEvent),
    ]);

    invalidateDataCaches();
    invalidateAuthSessionCache();
    return NextResponse.json({ ok: true, delegation }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to grant delegation.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(["hod", "admin"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const raw = await request.json();
    const parsed = revokeDelegationSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid delegationId." },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const ref = db
      .collection("certificationDelegations")
      .doc(parsed.data.delegationId);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { error: "Delegation record not found." },
        { status: 404 },
      );
    }

    const delegation = { id: snap.id, ...snap.data() } as CertificationDelegation;
    if (!canManageDelegationForDept(auth, delegation.departmentId)) {
      return NextResponse.json(
        {
          error:
            "Forbidden: you cannot revoke a delegation outside your department.",
        },
        { status: 403 },
      );
    }

    if (delegation.status === "revoked") {
      return NextResponse.json({ ok: true, delegation });
    }

    const now = new Date().toISOString();
    const updated: Partial<CertificationDelegation> = {
      status: "revoked",
      revokedByUid: auth.session.uid,
      revokedByName: auth.session.displayName,
      revokedAt: now,
      updatedAt: now,
    };

    const auditId = `audit-rev-${crypto.randomUUID().slice(0, 12)}`;
    const auditEvent: AuditEvent = {
      id: auditId,
      action: "delegation_revoked",
      actorUid: auth.session.uid,
      actorName: auth.session.displayName,
      tenantId: delegation.tenantId,
      departmentId: delegation.departmentId,
      targetType: "delegation",
      targetId: delegation.id,
      metadata: {
        paUid: delegation.paUid,
      },
      createdAt: now,
    };

    await Promise.all([
      ref.set(updated, { merge: true }),
      db.collection("auditEvents").doc(auditId).set(auditEvent),
    ]);

    invalidateDataCaches();
    invalidateAuthSessionCache();
    return NextResponse.json({
      ok: true,
      delegation: { ...delegation, ...updated },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to revoke delegation.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export { authorizeIndexCertificationActor };
