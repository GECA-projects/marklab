import {
  canTeacherAccessBatch,
  canTeacherAccessOfferingComponent,
} from "@/lib/auth/teacher-scope";
import type {
  Activity,
  ActivityDistribution,
  ApprovalRecord,
  EvaluationDecision,
  Submission,
  TeacherSignatureProfile,
  TeachingAllocation,
} from "@/types/domain";

export function canTeacherEvaluateSubmission(params: {
  allocations: readonly TeachingAllocation[];
  teacherId: string;
  activity: Pick<Activity, "subjectOfferingId" | "type">;
  distribution: Pick<ActivityDistribution, "audienceType" | "batchId">;
  submission: Pick<Submission, "batchId">;
}): { ok: true } | { ok: false; error: string } {
  const { allocations, teacherId, activity, distribution, submission } = params;

  if (
    !canTeacherAccessOfferingComponent(
      allocations,
      teacherId,
      activity.subjectOfferingId,
      activity.type,
    )
  ) {
    return {
      ok: false,
      error: `Forbidden: you do not have an active ${activity.type} allocation for this subject offering.`,
    };
  }

  const matchingAllocations = allocations.filter(
    (a) =>
      a.status === "active" &&
      a.teacherId === teacherId &&
      a.subjectOfferingId === activity.subjectOfferingId &&
      a.component === activity.type,
  );

  const effectiveBatchId = submission.batchId ?? distribution.batchId;
  if (activity.type === "practical") {
    if (!effectiveBatchId) {
      return {
        ok: false,
        error: "Forbidden: practical submission has no verifiable batch scope.",
      };
    }
    const batchAllowed = matchingAllocations.some((a) =>
      canTeacherAccessBatch(a, effectiveBatchId),
    );
    if (!batchAllowed) {
      return {
        ok: false,
        error: `Forbidden: you are not allocated to evaluate batch ${effectiveBatchId}.`,
      };
    }
  } else if (effectiveBatchId) {
    const batchAllowed = matchingAllocations.some((a) =>
      canTeacherAccessBatch(a, effectiveBatchId),
    );
    if (!batchAllowed) {
      return {
        ok: false,
        error: `Forbidden: this student's batch (${effectiveBatchId}) is outside your allocation scope.`,
      };
    }
  }

  return { ok: true };
}

export function validateEvaluationPreconditions(params: {
  activity: Pick<Activity, "type" | "requiresLabVerification">;
  decision: EvaluationDecision;
  labVerified?: boolean;
  signatureProfile: TeacherSignatureProfile | null;
}): { ok: true } | { ok: false; error: string } {
  const { activity, decision, labVerified, signatureProfile } = params;

  if (decision === "completed" && activity.type === "practical") {
    if (!signatureProfile || signatureProfile.status !== "active") {
      return {
        ok: false,
        error:
          "Register your signature once in Settings -> My Signature before approving a practical.",
      };
    }

    if (activity.requiresLabVerification && !labVerified) {
      return {
        ok: false,
        error:
          "This practical requires lab verification to be checked before marking Completed.",
      };
    }
  }

  return { ok: true };
}

/**
 * Only an active approval bound to the current latest revision of a completed
 * submission is valid for display on a live Practical Index row.
 */
export function resolveCurrentActiveApproval(
  submission: Submission | undefined,
  approvalsForSubmission: readonly ApprovalRecord[],
): ApprovalRecord | undefined {
  if (!submission || submission.status !== "completed") {
    return undefined;
  }

  return approvalsForSubmission.find(
    (approval) =>
      approval.state === "active" &&
      approval.revisionId === submission.latestRevisionId &&
      (!submission.activeApprovalId ||
        approval.id === submission.activeApprovalId),
  );
}
