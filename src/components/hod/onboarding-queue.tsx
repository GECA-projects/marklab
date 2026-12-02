"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, ClipboardCheck, X } from "lucide-react";
import type { TeacherOnboardingRequest } from "@/types/domain";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/feedback/state-views";

export interface EnrichedOnboardingRequest extends TeacherOnboardingRequest {
  departmentName: string;
  selectionLabels: string[];
}

export function OnboardingQueue({
  requests,
}: {
  requests: EnrichedOnboardingRequest[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleReview(
    requestId: string,
    decision: "approve" | "reject",
  ) {
    setBusyId(requestId);
    setFeedback(null);
    try {
      const res = await fetch("/api/hod/onboarding-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, decision }),
      });
      const json = (await res.json()) as {
        error?: string;
        allocationsCreated?: number;
      };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Unable to process request.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text:
          decision === "approve"
            ? `Approved faculty onboarding (${json.allocationsCreated ?? 0} allocation(s) created).`
            : "Faculty onboarding request rejected.",
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error reviewing request." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {feedback ? (
        <Alert variant={feedback.type === "error" ? "error" : "success"}>
          {feedback.text}
        </Alert>
      ) : null}

      <div className="bento-card p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="h-4 w-4 text-[#16b33e]" />
            <div>
              <h2 className="text-base font-medium text-[#111318]">
                Pending &amp; Reviewed Faculty Requests
              </h2>
              <p className="text-xs text-[#6b7280]">
                Approving activates the faculty account and creates their subject teaching allocations.
              </p>
            </div>
          </div>
          <Badge variant="default">{requests.length} Total</Badge>
        </div>

        {requests.length === 0 ? (
          <EmptyState
            title="No faculty onboarding requests yet"
            description="Teachers can request access from /onboarding; pending requests for your department will appear here."
          />
        ) : (
          <div className="divide-y divide-[#f0f1f5]">
            {requests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-[#111318]">
                      {req.displayName}
                    </p>
                    <Badge
                      variant={
                        req.status === "approved"
                          ? "success"
                          : req.status === "rejected"
                            ? "destructive"
                            : "warning"
                      }
                    >
                      {req.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-[#6b7280]">
                    {req.email} · {req.departmentName} · Years:{" "}
                    {req.yearLevels.join(", ")}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {req.selectionLabels.map((label) => (
                      <span
                        key={label}
                        className="rounded-full bg-[#f7f8fa] px-2.5 py-0.5 text-[11px] font-medium text-[#374151] ring-1 ring-black/[0.05]"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                </div>

                {req.status === "pending" ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={busyId === req.id}
                      onClick={() => handleReview(req.id, "approve")}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyId === req.id}
                      onClick={() => handleReview(req.id, "reject")}
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
