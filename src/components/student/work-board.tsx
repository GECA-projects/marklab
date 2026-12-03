"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  ExternalLink,
  FileText,
  History,
  Upload,
} from "lucide-react";
import type { StudentAssignedActivityItem } from "@/lib/data/activity-store";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/feedback/state-views";

export function WorkBoard({
  items,
}: {
  items: StudentAssignedActivityItem[];
}) {
  const router = useRouter();
  const [filter, setFilter] = React.useState<"all" | "theory" | "practical">(
    "all",
  );
  const [selectedFiles, setSelectedFiles] = React.useState<
    Record<string, File | null>
  >({});
  const [uploadingId, setUploadingId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const visible = items.filter(
    (item) => filter === "all" || item.activity.type === filter,
  );

  async function handleUpload(distributionId: string) {
    const file = selectedFiles[distributionId];
    if (!file) {
      setFeedback({
        type: "error",
        text: "Choose a PDF file (.pdf) before uploading.",
      });
      return;
    }
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setFeedback({
        type: "error",
        text: "Only PDF files (.pdf) are accepted.",
      });
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setFeedback({
        type: "error",
        text: "PDF exceeds the 4 MB upload limit.",
      });
      return;
    }

    setUploadingId(distributionId);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("distributionId", distributionId);
      formData.append("file", file);

      const res = await fetch("/api/student/submissions", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        error?: string;
        revision?: { revisionNumber: number };
      };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "PDF upload failed.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: `Uploaded PDF successfully (Revision #${json.revision?.revisionNumber ?? 1}).`,
      });
      setSelectedFiles((prev) => ({ ...prev, [distributionId]: null }));
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error uploading PDF." });
    } finally {
      setUploadingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "all", label: `All (${items.length})` },
            {
              key: "theory",
              label: `Theory (${items.filter((i) => i.activity.type === "theory").length})`,
            },
            {
              key: "practical",
              label: `Practicals (${items.filter((i) => i.activity.type === "practical").length})`,
            },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilter(t.key)}
            className={`cursor-pointer rounded-full px-4 py-2 text-xs font-medium transition-all ${
              filter === t.key
                ? "bg-[#1a1b1e] text-white"
                : "bg-white text-[#4b5563] ring-1 ring-black/[0.05] hover:bg-[#f0f1f5]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback ? (
        <Alert variant={feedback.type === "error" ? "error" : "success"}>
          {feedback.text}
        </Alert>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          title="No work assigned yet"
          description="Published theory assignments and batch-specific practical journals for your enrolled subjects will appear here."
        />
      ) : (
        <div className="space-y-4">
          {visible.map((item) => {
            const latestRev = item.revisions[0];
            return (
              <div
                key={item.distribution.id}
                className="bento-card p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          item.activity.type === "theory" ? "indigo" : "success"
                        }
                      >
                        {item.activity.type === "theory"
                          ? "Theory"
                          : `Practical #${item.activity.practicalNumber ?? 1}`}
                      </Badge>
                      {item.activity.purpose ? (
                        <Badge variant="default">{item.activity.purpose}</Badge>
                      ) : null}
                      {item.batchName ? (
                        <Badge variant="pink">{item.batchName}</Badge>
                      ) : null}
                      <span className="text-xs font-medium text-[#6b7280]">
                        {item.subjectName} ({item.subjectCode})
                      </span>
                    </div>

                    <h2 className="text-lg font-medium text-[#111318]">
                      {item.activity.title}
                    </h2>
                    <p className="text-sm text-[#4b5563]">
                      {item.activity.instructions}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 text-xs">
                    {item.distribution.labDate ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f7f8fa] px-3 py-1 text-[#374151] ring-1 ring-black/[0.04]">
                        <Calendar className="h-3.5 w-3.5 text-[#146ef5]" />
                        Lab Date: {item.distribution.labDate}
                      </span>
                    ) : null}
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1a1b1e] px-3 py-1 font-medium text-white">
                      Deadline: {item.distribution.dueAt}
                    </span>
                  </div>
                </div>

                {item.activity.attachmentPathname ? (
                  <div>
                    <a
                      href={`/api/files/activity/${item.activity.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#e2e5ec] bg-white px-3.5 py-1.5 text-xs font-medium text-[#111318] hover:bg-[#f7f8fa]"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#146ef5]" />
                      View Attached Question Sheet (PDF)
                    </a>
                  </div>
                ) : null}

                {/* PDF Submission Bar */}
                <div className="rounded-[16px] bg-[#f7f8fa] p-4 ring-1 ring-black/[0.04]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex-1 min-w-[240px]">
                      <label
                        htmlFor={`pdf-${item.distribution.id}`}
                        className="mb-1.5 block text-xs font-medium text-[#111318]"
                      >
                        {latestRev
                          ? "Resubmit Updated PDF (PDF only, max 4 MB)"
                          : "Upload Completed Work (PDF only, max 4 MB)"}
                      </label>
                      <input
                        id={`pdf-${item.distribution.id}`}
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={(e) =>
                          setSelectedFiles((prev) => ({
                            ...prev,
                            [item.distribution.id]: e.target.files?.[0] ?? null,
                          }))
                        }
                        className="block w-full cursor-pointer rounded-xl border border-[#e2e5ec] bg-white px-3 py-2 text-xs text-[#374151] file:mr-3 file:rounded-full file:border-0 file:bg-[#1a1b1e] file:px-3 file:py-1 file:text-xs file:font-medium file:text-white"
                      />
                    </div>

                    <Button
                      type="button"
                      disabled={uploadingId === item.distribution.id}
                      onClick={() => handleUpload(item.distribution.id)}
                    >
                      <Upload className="h-4 w-4" />
                      {uploadingId === item.distribution.id
                        ? "Uploading..."
                        : latestRev
                          ? "Resubmit PDF"
                          : "Upload PDF"}
                    </Button>
                  </div>

                  {/* Revision History & Evaluation Feedback */}
                  {item.revisions.length > 0 ? (
                    <div className="mt-3 space-y-2 border-t border-[#e6e8ee] pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#374151]">
                        <div className="flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5 text-[#16b33e]" />
                          <span>Submission Status:</span>
                          <Badge
                            variant={
                              item.submission?.status === "completed"
                                ? "success"
                                : item.submission?.status === "needs_correction"
                                  ? "warning"
                                  : item.submission?.priorApprovalInvalidatedAt
                                    ? "pink"
                                    : "indigo"
                            }
                          >
                            {item.submission?.status.replace("_", " ")}
                          </Badge>
                          {item.submission?.latestEvaluationMarks !== null &&
                          item.submission?.latestEvaluationMarks !== undefined &&
                          item.activity.type === "theory" ? (
                            <Badge variant="default">
                              Marks: {item.submission.latestEvaluationMarks}
                            </Badge>
                          ) : null}
                        </div>

                        {item.submission?.status === "completed" &&
                        item.submission?.approvalDate ? (
                          <span className="text-[11px] font-medium text-[#16b33e]">
                            Approved on {item.submission.approvalDate} by{" "}
                            {item.submission.latestEvaluatedByName ?? "Faculty"}
                          </span>
                        ) : null}
                      </div>

                      {item.submission?.priorApprovalInvalidatedAt &&
                      item.submission?.status !== "completed" ? (
                        <div className="rounded-xl bg-[#fdf2f8] px-3 py-2 text-xs text-[#9d174d] ring-1 ring-[#f62a7c]/20">
                          A new revision was uploaded after your earlier
                          approval. Your prior approval no longer applies until
                          faculty reviews and approves Revision #
                          {item.submission.latestRevisionNumber}.
                        </div>
                      ) : null}

                      {item.submission?.latestEvaluationFeedback ? (
                        <div
                          className={`rounded-xl px-3 py-2 text-xs ring-1 ${
                            item.submission.status === "needs_correction"
                              ? "bg-[#fffbeb] text-[#92400e] ring-[#f59e0b]/25"
                              : "bg-white text-[#374151] ring-black/[0.05]"
                          }`}
                        >
                          <strong>
                            {item.submission.status === "needs_correction"
                              ? "Correction Requested: "
                              : "Faculty Remarks: "}
                          </strong>
                          {item.submission.latestEvaluationFeedback}
                        </div>
                      ) : null}

                      {item.revisions.map((rev) => (
                        <div
                          key={rev.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6b7280]"
                        >
                          <span>
                            Revision #{rev.revisionNumber} · {rev.fileName} ·{" "}
                            {new Date(rev.uploadedAt).toLocaleString()}
                          </span>
                          <a
                            href={`/api/files/revision/${rev.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#146ef5] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Open PDF
                          </a>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
