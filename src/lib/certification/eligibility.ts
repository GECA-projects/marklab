import type {
  AuthSession,
  CertificationDelegation,
  HodSignatureProfile,
} from "@/types/domain";

export interface EligibilityRowInput {
  activity: {
    id: string;
    title: string;
    practicalNumber?: number;
  };
  submission?: {
    status: string;
  };
  activeApproval?: {
    id: string;
  };
}

export interface EligibilityCheckResult {
  eligible: boolean;
  totalPracticals: number;
  completedCount: number;
  missingPracticals: Array<{
    activityId: string;
    practicalNumber: number;
    title: string;
    reason: string;
  }>;
}

export function checkPracticalIndexCertificationEligibility(
  rows: readonly EligibilityRowInput[],
): EligibilityCheckResult {
  if (rows.length === 0) {
    return {
      eligible: false,
      totalPracticals: 0,
      completedCount: 0,
      missingPracticals: [],
    };
  }

  const missingPracticals: EligibilityCheckResult["missingPracticals"] = [];
  let completedCount = 0;

  for (const row of rows) {
    const isCompleted =
      Boolean(row.activeApproval) && row.submission?.status === "completed";
    if (isCompleted) {
      completedCount += 1;
    } else {
      const reason = !row.submission
        ? "Not submitted"
        : row.submission.status === "needs_correction"
          ? "Correction requested"
          : row.submission.status === "resubmitted"
            ? "Resubmitted — pending teacher approval"
            : "Pending teacher approval";

      missingPracticals.push({
        activityId: row.activity.id,
        practicalNumber: row.activity.practicalNumber ?? 1,
        title: row.activity.title,
        reason,
      });
    }
  }

  return {
    eligible: missingPracticals.length === 0,
    totalPracticals: rows.length,
    completedCount,
    missingPracticals,
  };
}

export type CertifyingAuthorityResult =
  | {
      ok: true;
      actorRole: "admin" | "hod" | "pa";
      delegationId: string | null;
    }
  | {
      ok: false;
      error: string;
    };

export function authorizeIndexCertificationActor(params: {
  session: Pick<AuthSession, "uid" | "isSuperAdmin" | "memberships">;
  departmentId: string;
  activeDelegations: readonly CertificationDelegation[];
}): CertifyingAuthorityResult {
  const { session, departmentId, activeDelegations } = params;

  if (session.isSuperAdmin) {
    return { ok: true, actorRole: "admin", delegationId: null };
  }

  const isDeptHod = session.memberships.some(
    (m) =>
      m.status === "active" &&
      m.departmentId === departmentId &&
      m.roles.includes("hod"),
  );
  if (isDeptHod) {
    return { ok: true, actorRole: "hod", delegationId: null };
  }

  const isDeptPa = session.memberships.some(
    (m) =>
      m.status === "active" &&
      m.departmentId === departmentId &&
      m.roles.includes("pa"),
  );
  if (isDeptPa) {
    const activeDelegation = activeDelegations.find(
      (d) =>
        d.status === "active" &&
        d.departmentId === departmentId &&
        d.paUid === session.uid,
    );
    if (!activeDelegation) {
      return {
        ok: false,
        error:
          "Forbidden: your PA certification delegation is inactive or has been revoked by the HOD.",
      };
    }
    return {
      ok: true,
      actorRole: "pa",
      delegationId: activeDelegation.id,
    };
  }

  return {
    ok: false,
    error:
      "Forbidden: only this department's HOD, an actively delegated PA, or a Super-Admin can certify final practical indexes.",
  };
}

export function validateHodSignatureForCertification(
  hodSignature: HodSignatureProfile | null,
): { ok: true } | { ok: false; error: string } {
  if (!hodSignature || hodSignature.status !== "active") {
    return {
      ok: false,
      error:
        "Register the department HOD Certification Signature first before certifying final practical indexes.",
    };
  }
  return { ok: true };
}
