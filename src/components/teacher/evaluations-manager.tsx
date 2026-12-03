"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  PenTool,
  RotateCcw,
} from "lucide-react";
import type {
  PracticalIndexRow,
  TeacherEvaluationContext,
  TeacherEvaluationQueueItem,
} from "@/lib/data/evaluation-store";
import { PracticalIndexTable } from "@/components/index/practical-index-table";
import { EmptyState } from "@/components/feedback/state-views";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function statusBadge(item: TeacherEvaluationQueueItem) {
  if (item.activeApproval && item.submission.status === "completed") {
    return <Badge variant="success">Completed</Badge>;
  }
  if (item.submission.status === "needs_correction") {
    return <Badge variant="warning">Needs Correction</Badge>;
  }
  if (item.priorApprovalInvalidated) {
    return <Badge variant="pink">Resubmitted · Re-approval Required</Badge>;
  }
  if (item.submission.status === "resubmitted") {
    return <Badge variant="indigo">Resubmitted</Badge>;
  }
  return <Badge variant="indigo">Submitted</Badge>;
}

export function EvaluationsManager({
  context,
  initialView = "queue",
  initialIndexKey = "",
}: {
  context: TeacherEvaluationContext;
  initialView?: "queue" | "index";
  initialIndexKey?: string;
}) {
  const router = useRouter();
  const [view, setView] = React.useState<"queue" | "index">(initialView);
  const [statusFilter, setStatusFilter] = React.useState<
    "pending" | "needs_correction" | "completed" | "all"
  >("pending");
  const [offeringFilter, setOfferingFilter] = React.useState<string>("all");

  const [feedbackDrafts, setFeedbackDrafts] = React.useState<
    Record<string, string>
  >({});
  const [marksDrafts, setMarksDrafts] = React.useState<Record<string, string>>(
    {},
  );
  const [labChecks, setLabChecks] = React.useState<Record<string, boolean>>({});
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [selectedIndexKey, setSelectedIndexKey] = React.useState<string>(
    initialIndexKey &&
      context.practicalIndexes.some(
        (i) => `${i.subjectOfferingId}:${i.studentId}` === initialIndexKey,
      )
      ? initialIndexKey
      : context.practicalIndexes[0]
        ? `${context.practicalIndexes[0].subjectOfferingId}:${context.practicalIndexes[0].studentId}`
        : "",
  );

  const hasPracticalAllocation = context.offerings.some(
    (o) => o.allocation.component === "practical",
  );
  const hasSignature = Boolean(context.signatureProfile);

  const uniqueOfferings = Array.from(
    new Map(
      context.offerings.map((o) => [
        o.offering.id,
        {
          id: o.offering.id,
          label: `${o.academicClass.name} · ${o.subject.shortName} (${o.subject.code})`,
        },
      ]),
    ).values(),
  );

  const filteredQueue = context.queueItems.filter((item) => {
    if (
      offeringFilter !== "all" &&
      item.submission.subjectOfferingId !== offeringFilter
    ) {
      return false;
    }
    if (statusFilter === "pending") {
      return (
        item.submission.status === "submitted" ||
        item.submission.status === "resubmitted"
      );
    }
    if (statusFilter === "needs_correction") {
      return item.submission.status === "needs_correction";
    }
    if (statusFilter === "completed") {
      return (
        item.submission.status === "completed" && Boolean(item.activeApproval)
      );
    }
    return true;
  });

  const activeIndex =
    context.practicalIndexes.find(
      (idx) => `${idx.subjectOfferingId}:${idx.studentId}` === selectedIndexKey,
    ) ?? context.practicalIndexes[0];

  async function submitEvaluation(params: {
    submissionId: string;
    revisionId: string;
    decision: "completed" | "needs_correction";
    feedback?: string;
    marks?: string;
    labVerified?: boolean;
  }) {
    setBusyKey(params.submissionId);
    setBanner(null);
    try {
      const res = await fetch("/api/teacher/evaluations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId: params.submissionId,
          revisionId: params.revisionId,
          decision: params.decision,
          feedback: params.feedback,
          marks: params.marks && params.marks.trim() !== "" ? params.marks : null,
          labVerified: params.labVerified,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        approvalDate?: string;
        decision?: string;
      };
      if (!res.ok) {
        setBanner({
          type: "error",
          text: json.error ?? "Could not update evaluation.",
        });
        return;
      }

      setBanner({
        type: "success",
        text:
          params.decision === "completed"
            ? `Submission approved as Completed${json.approvalDate ? ` (Approval Date: ${json.approvalDate})` : ""}.`
            : "Correction feedback sent to the student.",
      });
      router.refresh();
    } catch {
      setBanner({
        type: "error",
        text: "Network error while saving evaluation.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleApproveIndexRow(
    row: PracticalIndexRow,
    labVerified: boolean,
  ) {
    if (!row.submission || !row.latestRevision) return;
    await submitEvaluation({
      submissionId: row.submission.id,
      revisionId: row.latestRevision.id,
      decision: "completed",
      labVerified,
    });
  }

  return (
    <div className="space-y-5">
      {/* Signature Readiness Banner */}
      {hasPracticalAllocation ? (
        hasSignature && context.signatureProfile ? (
          <div className="bento-card flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-24 items-center justify-center rounded-xl border border-[#e2e5ec] bg-white p-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={context.signatureProfile.previewUrl}
                  alt={`Signature of ${context.signatureProfile.label}`}
                  className="max-h-9 w-auto object-contain"
                />
              </div>
              <div className="text-xs">
                <p className="font-medium text-[#111318]">
                  Active Signature: {context.signatureProfile.label} (v
                  {context.signatureProfile.version})
                </p>
                <p className="text-[#6b7280]">
                  Applied automatically with today&apos;s approval date whenever
                  you click Approve on a practical.
                </p>
              </div>
            </div>
            <Link
              href="/teacher/settings"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e2e5ec] bg-white px-4 text-xs font-medium text-[#111318] hover:bg-[#f7f8fa]"
            >
              <PenTool className="h-3.5 w-3.5" />
              Manage My Signature
            </Link>
          </div>
        ) : (
          <Alert variant="info">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                You have practical allocations, so register{" "}
                <strong>My Signature</strong> once before clicking{" "}
                <strong>Approve</strong> on student practicals.
              </span>
              <Link
                href="/teacher/settings"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1a1b1e] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2d2f34]"
              >
                <PenTool className="h-3.5 w-3.5" />
                Set Up My Signature
              </Link>
            </div>
          </Alert>
        )
      ) : null}

      {/* Top View Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setView("queue")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-all ${
              view === "queue"
                ? "bg-[#1a1b1e] text-white"
                : "bg-white text-[#4b5563] ring-1 ring-black/[0.05] hover:bg-[#f0f1f5]"
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Evaluation Queue ({context.queueItems.length})
          </button>
          <button
            type="button"
            onClick={() => setView("index")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-all ${
              view === "index"
                ? "bg-[#1a1b1e] text-white"
                : "bg-white text-[#4b5563] ring-1 ring-black/[0.05] hover:bg-[#f0f1f5]"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Student Practical Indexes ({context.practicalIndexes.length})
          </button>
        </div>

        {view === "queue" ? (
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: "pending", label: "Pending Review" },
                { key: "needs_correction", label: "Needs Correction" },
                { key: "completed", label: "Completed" },
                { key: "all", label: "All" },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setStatusFilter(f.key)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                  statusFilter === f.key
                    ? "bg-[#146ef5] text-white"
                    : "bg-white text-[#4b5563] ring-1 ring-black/[0.05] hover:bg-[#f0f1f5]"
                }`}
              >
                {f.label}
              </button>
            ))}

            {uniqueOfferings.length > 1 ? (
              <select
                aria-label="Filter by subject offering"
                value={offeringFilter}
                onChange={(e) => setOfferingFilter(e.target.value)}
                className="h-8 rounded-full border border-[#e2e5ec] bg-white px-3 text-xs text-[#111318]"
              >
                <option value="all">All Subjects</option>
                {uniqueOfferings.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        ) : null}
      </div>

      {banner ? (
        <Alert variant={banner.type === "error" ? "error" : "success"}>
          {banner.text}
        </Alert>
      ) : null}

      {/* View 1: Evaluation Queue */}
      {view === "queue" ? (
        filteredQueue.length === 0 ? (
          <EmptyState
            title="No submissions in this queue filter"
            description="Only submissions belonging to your allocated subjects and batches appear here."
          />
        ) : (
          <div className="space-y-4">
            {filteredQueue.map((item) => {
              const subId = item.submission.id;
              const feedbackVal =
                feedbackDrafts[subId] ??
                item.submission.latestEvaluationFeedback ??
                "";
              const marksVal =
                marksDrafts[subId] ??
                (item.submission.latestEvaluationMarks !== null &&
                item.submission.latestEvaluationMarks !== undefined
                  ? String(item.submission.latestEvaluationMarks)
                  : "");
              const labVal =
                labChecks[subId] ?? Boolean(item.submission.latestLabVerified);
              const needsLab =
                item.activity.type === "practical" &&
                Boolean(item.activity.requiresLabVerification);

              return (
                <div key={subId} className="bento-card p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            item.activity.type === "theory"
                              ? "indigo"
                              : "success"
                          }
                        >
                          {item.activity.type === "theory"
                            ? "Theory"
                            : `Practical #${item.activity.practicalNumber ?? 1}`}
                        </Badge>
                        {item.batchName ? (
                          <Badge variant="pink">{item.batchName}</Badge>
                        ) : null}
                        {statusBadge(item)}
                        <span className="text-xs font-medium text-[#6b7280]">
                          {item.className} · {item.subjectShortName} (
                          {item.subjectCode})
                        </span>
                      </div>

                      <h3 className="text-lg font-medium text-[#111318]">
                        {item.activity.title}
                      </h3>
                      <p className="text-sm text-[#374151]">
                        Student:{" "}
                        <strong className="text-[#111318]">
                          {item.studentName}
                        </strong>{" "}
                        · Roll No:{" "}
                        <span className="font-mono text-xs text-[#111318]">
                          {item.rollNo || "—"}
                        </span>{" "}
                        · Due: {item.distribution.dueAt}
                      </p>
                    </div>

                    {item.latestRevision ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={`/api/files/revision/${item.latestRevision.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#1a1b1e] px-4 text-xs font-medium text-white hover:bg-[#2d2f34]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open PDF (Rev #{item.latestRevision.revisionNumber})
                        </a>
                        <a
                          href={`/api/files/revision/${item.latestRevision.id}?download=1`}
                          className="inline-flex h-9 items-center rounded-full border border-[#e2e5ec] bg-white px-3.5 text-xs font-medium text-[#111318] hover:bg-[#f2f3f6]"
                        >
                          Download
                        </a>
                      </div>
                    ) : null}
                  </div>

                  {item.priorApprovalInvalidated ? (
                    <Alert variant="info">
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        Student uploaded Revision #
                        {item.submission.latestRevisionNumber} after an earlier
                        approval. Prior approval was automatically superseded —
                        review this revision and click Approve if satisfactory.
                      </span>
                    </Alert>
                  ) : null}

                  {/* Active Approval Summary */}
                  {item.activeApproval &&
                  item.submission.status === "completed" ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-[#f2fbf5] p-4 ring-1 ring-[#16b33e]/20">
                      <div className="text-xs text-[#14532d] space-y-0.5">
                        <p className="font-semibold">
                          Approved on Revision #
                          {item.activeApproval.revisionNumber} · Approval Date:{" "}
                          {item.activeApproval.approvalDate}
                        </p>
                        <p>
                          Evaluator: {item.activeApproval.approvedByName}
                          {item.activeApproval.remarks
                            ? ` · Note: ${item.activeApproval.remarks}`
                            : ""}
                          {item.activity.type === "theory" &&
                          item.activeApproval.marks !== null &&
                          item.activeApproval.marks !== undefined
                            ? ` · Marks: ${item.activeApproval.marks}`
                            : ""}
                        </p>
                      </div>
                      {item.activeApproval.signatureUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={item.activeApproval.signatureUrl}
                          alt={`Signature of ${item.activeApproval.approvedByName}`}
                          className="h-10 w-28 rounded-lg border border-[#bbf7d0] bg-white object-contain p-1"
                        />
                      ) : null}
                    </div>
                  ) : null}

                  {/* Evaluation Controls */}
                  {item.latestRevision ? (
                    <div className="rounded-[16px] bg-[#f7f8fa] p-4 ring-1 ring-black/[0.04] space-y-3">
                      <div className="grid gap-3 md:grid-cols-12">
                        <div
                          className={
                            item.activity.type === "theory"
                              ? "md:col-span-9 space-y-1.5"
                              : "md:col-span-12 space-y-1.5"
                          }
                        >
                          <Label htmlFor={`fb-${subId}`}>
                            Evaluation / Correction Feedback
                          </Label>
                          <Input
                            id={`fb-${subId}`}
                            value={feedbackVal}
                            onChange={(e) =>
                              setFeedbackDrafts((prev) => ({
                                ...prev,
                                [subId]: e.target.value,
                              }))
                            }
                            placeholder="Optional approval remarks, or required explanation when requesting corrections..."
                          />
                        </div>

                        {item.activity.type === "theory" ? (
                          <div className="md:col-span-3 space-y-1.5">
                            <Label htmlFor={`marks-${subId}`}>
                              Marks (Optional)
                            </Label>
                            <Input
                              id={`marks-${subId}`}
                              type="number"
                              min={0}
                              max={1000}
                              step="0.5"
                              value={marksVal}
                              onChange={(e) =>
                                setMarksDrafts((prev) => ({
                                  ...prev,
                                  [subId]: e.target.value,
                                }))
                              }
                              placeholder="Optional"
                            />
                          </div>
                        ) : null}
                      </div>

                      {needsLab ? (
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#111318]">
                          <input
                            type="checkbox"
                            checked={labVal}
                            onChange={(e) =>
                              setLabChecks((prev) => ({
                                ...prev,
                                [subId]: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border-[#d1d5db]"
                          />
                          <span>
                            Lab verification completed (required for this
                            practical)
                          </span>
                        </label>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-[#6b7280]">
                          Evaluating Rev #{item.latestRevision.revisionNumber} ·{" "}
                          {item.latestRevision.fileName}
                        </span>

                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busyKey === subId}
                            onClick={() =>
                              submitEvaluation({
                                submissionId: subId,
                                revisionId: item.latestRevision!.id,
                                decision: "needs_correction",
                                feedback: feedbackVal,
                                marks: marksVal,
                                labVerified: labVal,
                              })
                            }
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Request Corrections
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            disabled={
                              busyKey === subId ||
                              (item.activity.type === "practical" &&
                                !hasSignature)
                            }
                            onClick={() =>
                              submitEvaluation({
                                submissionId: subId,
                                revisionId: item.latestRevision!.id,
                                decision: "completed",
                                feedback: feedbackVal,
                                marks: marksVal,
                                labVerified: labVal,
                              })
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {busyKey === subId
                              ? "Saving..."
                              : item.activeApproval
                                ? "Re-approve Revision"
                                : "Approve (Completed)"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )
      ) : context.practicalIndexes.length === 0 ? (
        <EmptyState
          title="No practical indexes available yet"
          description="Student practical indexes appear once you have practical offerings with published practicals and enrolled students in your allocated batch."
        />
      ) : (
        <div className="space-y-4">
          <div className="bento-card flex flex-wrap items-center justify-between gap-3 p-4">
            <Label htmlFor="student-index-select" className="text-xs">
              Select Student Practical Index
            </Label>
            <select
              id="student-index-select"
              value={
                activeIndex
                  ? `${activeIndex.subjectOfferingId}:${activeIndex.studentId}`
                  : ""
              }
              onChange={(e) => setSelectedIndexKey(e.target.value)}
              className="h-10 min-w-[280px] rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3 text-sm text-[#111318]"
            >
              {context.practicalIndexes.map((idx) => {
                const key = `${idx.subjectOfferingId}:${idx.studentId}`;
                return (
                  <option key={key} value={key}>
                    {idx.rollNo} · {idx.studentName} ({idx.batchName}) —{" "}
                    {idx.subjectShortName}
                  </option>
                );
              })}
            </select>
          </div>

          {activeIndex ? (
            <PracticalIndexTable
              index={activeIndex}
              mode="teacher"
              hasTeacherSignature={hasSignature}
              busyRowKey={busyKey}
              onApproveRow={handleApproveIndexRow}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
