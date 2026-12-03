"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Download,
  ExternalLink,
  PenTool,
  ShieldCheck,
} from "lucide-react";
import type {
  PracticalIndexRow,
  SubjectPracticalIndexView,
} from "@/lib/data/evaluation-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function getRowStatusBadge(row: PracticalIndexRow) {
  if (!row.submission) {
    return <Badge variant="default">Not Submitted</Badge>;
  }
  if (row.activeApproval && row.submission.status === "completed") {
    return <Badge variant="success">Completed</Badge>;
  }
  if (row.submission.status === "needs_correction") {
    return <Badge variant="warning">Needs Correction</Badge>;
  }
  if (row.priorApprovalInvalidated) {
    return <Badge variant="pink">Resubmitted · Re-approval Required</Badge>;
  }
  if (row.submission.status === "resubmitted") {
    return <Badge variant="indigo">Resubmitted · Pending Review</Badge>;
  }
  return <Badge variant="indigo">Pending Review</Badge>;
}

export function PracticalIndexTable({
  index,
  mode,
  hasTeacherSignature = false,
  busyRowKey = null,
  onApproveRow,
}: {
  index: SubjectPracticalIndexView;
  mode: "student" | "teacher";
  hasTeacherSignature?: boolean;
  busyRowKey?: string | null;
  onApproveRow?: (row: PracticalIndexRow, labVerified: boolean) => void;
}) {
  const [labChecks, setLabChecks] = React.useState<Record<string, boolean>>({});

  return (
    <div className="bento-card overflow-hidden p-6 space-y-5">
      {/* Subject & Student Index Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#f0f1f5] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="indigo">{index.subjectCode}</Badge>
            <Badge variant="pink">{index.batchName}</Badge>
            <span className="text-xs font-medium text-[#6b7280]">
              {index.departmentName} · {index.academicSessionName}
            </span>
          </div>
          <h2 className="text-xl font-medium tracking-[-0.02em] text-[#111318]">
            {index.subjectName} — Practical Index
          </h2>
          <p className="text-xs text-[#4b5563]">
            Student: <strong className="text-[#111318]">{index.studentName}</strong>{" "}
            · Roll No:{" "}
            <span className="font-mono text-[#111318]">{index.rollNo}</span> ·{" "}
            {index.className} ({index.semesterLabel})
          </p>
        </div>

        <div className="flex flex-col items-end gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-full bg-[#1a1b1e] px-4 py-1.5 text-xs font-medium text-white tabular-nums">
              {index.completedCount} / {index.totalPracticals} Completed
            </div>
            <a
              href={`/api/files/index-pdf?offeringId=${encodeURIComponent(index.subjectOfferingId)}&studentId=${encodeURIComponent(index.studentId)}&download=1`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#e2e5ec] bg-white px-3.5 py-1.5 text-xs font-medium text-[#111318] hover:bg-[#f2f3f6]"
            >
              <Download className="h-3.5 w-3.5 text-[#146ef5]" />
              Export Index PDF
            </a>
          </div>
          {index.activeCertification ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#16b33e]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {index.activeCertification.certifiedDisplayLabel} ·{" "}
              {index.activeCertification.certificationDate}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#6b7280]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#146ef5]" />
              Awaiting 100% practical completion &amp; HOD certification
            </span>
          )}
        </div>
      </div>

      {/* Index Table */}
      {index.rows.length === 0 ? (
        <p className="rounded-[16px] bg-[#f7f8fa] p-5 text-sm text-[#6b7280]">
          No practicals have been published for your batch in this subject yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#e6e8ee] text-[11px] font-medium uppercase tracking-wider text-[#6b7280]">
                <th className="py-3 pr-3">Prac #</th>
                <th className="py-3 px-3">Experiment / Aim</th>
                <th className="py-3 px-3">Lab &amp; Due Date</th>
                <th className="py-3 px-3">Submission Status</th>
                <th className="py-3 pl-3">Signature &amp; Approval Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f5]">
              {index.rows.map((row) => {
                const rowKey = row.submission?.id ?? row.distribution.id;
                const needsLab = Boolean(row.activity.requiresLabVerification);
                const labVerified = Boolean(labChecks[rowKey]);
                return (
                  <tr key={row.distribution.id} className="align-top">
                    <td className="py-4 pr-3 font-mono text-xs font-semibold text-[#111318]">
                      P{String(row.activity.practicalNumber ?? 1).padStart(2, "0")}
                    </td>

                    <td className="py-4 px-3 space-y-1.5 max-w-[260px]">
                      <p className="font-medium text-[#111318]">
                        {row.activity.title}
                      </p>
                      {row.latestRevision ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#6b7280]">
                          <span>
                            Rev #{row.latestRevision.revisionNumber} ·{" "}
                            {row.latestRevision.fileName}
                          </span>
                          <a
                            href={`/api/files/revision/${row.latestRevision.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#146ef5] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            PDF
                          </a>
                        </div>
                      ) : (
                        <p className="text-xs text-[#9ca3af]">
                          No PDF uploaded yet
                        </p>
                      )}
                      {row.submission?.latestEvaluationFeedback ? (
                        <p className="rounded-lg bg-[#f7f8fa] px-2.5 py-1.5 text-xs text-[#4b5563]">
                          Note: {row.submission.latestEvaluationFeedback}
                        </p>
                      ) : null}
                    </td>

                    <td className="py-4 px-3 text-xs text-[#4b5563] whitespace-nowrap space-y-1">
                      <div>Lab: {row.distribution.labDate ?? "—"}</div>
                      <div className="text-[#6b7280]">
                        Due: {row.distribution.dueAt}
                      </div>
                      {needsLab ? (
                        <Badge variant="default">Lab Check Required</Badge>
                      ) : null}
                    </td>

                    <td className="py-4 px-3 space-y-1.5">
                      {getRowStatusBadge(row)}
                      {row.activeApproval?.labVerified ? (
                        <div className="text-[11px] font-medium text-[#16b33e]">
                          Lab work verified
                        </div>
                      ) : null}
                      {row.priorApprovalInvalidated ? (
                        <div className="flex items-start gap-1 text-[11px] text-[#be185d]">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>
                            Prior approval no longer covers Rev #
                            {row.latestRevision?.revisionNumber}.
                          </span>
                        </div>
                      ) : null}
                    </td>

                    <td className="py-4 pl-3">
                      {row.activeApproval && row.submission?.status === "completed" ? (
                        <div className="inline-flex flex-col gap-1.5 rounded-[14px] border border-[#e2e5ec] bg-white px-3 py-2">
                          {row.activeApproval.signatureUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={row.activeApproval.signatureUrl}
                              alt={`Signature of ${row.activeApproval.approvedByName}`}
                              className="h-10 w-28 object-contain object-left"
                            />
                          ) : null}
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#16b33e]">
                            <CalendarCheck2 className="h-3.5 w-3.5" />
                            <span>
                              Approved: {row.activeApproval.approvalDate}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#6b7280]">
                            {row.activeApproval.approvedByName}
                          </span>
                        </div>
                      ) : mode === "teacher" &&
                        row.canApproveInRow &&
                        onApproveRow ? (
                        <div className="space-y-2 rounded-[14px] bg-[#f7f8fa] p-2.5 ring-1 ring-black/[0.04]">
                          {needsLab ? (
                            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#374151]">
                              <input
                                type="checkbox"
                                checked={labVerified}
                                onChange={(e) =>
                                  setLabChecks((prev) => ({
                                    ...prev,
                                    [rowKey]: e.target.checked,
                                  }))
                                }
                              />
                              <span>Lab verified</span>
                            </label>
                          ) : null}
                          <Button
                            type="button"
                            size="sm"
                            disabled={
                              busyRowKey === rowKey ||
                              !hasTeacherSignature ||
                              (needsLab && !labVerified)
                            }
                            onClick={() => onApproveRow(row, labVerified)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {busyRowKey === rowKey ? "Approving..." : "Approve"}
                          </Button>
                          {!hasTeacherSignature ? (
                            <p className="flex items-center gap-1 text-[11px] text-[#b45309]">
                              <PenTool className="h-3 w-3 shrink-0" />
                              Save My Signature first
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-[#9ca3af]">
                          {row.priorApprovalInvalidated
                            ? "Prior approval superseded — awaiting re-approval"
                            : row.submission?.status === "needs_correction"
                              ? "Awaiting student resubmission"
                              : row.submission
                                ? "Pending teacher approval"
                                : "—"}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Final HOD Electronic Certification Footer */}
      {index.activeCertification ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[18px] bg-[#f2fbf5] p-4 ring-1 ring-[#16b33e]/25">
          <div className="space-y-1 text-xs text-[#14532d]">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="h-4 w-4 text-[#16b33e]" />
              <span>{index.activeCertification.certifiedDisplayLabel}</span>
            </div>
            <p>
              Certification Date: {index.activeCertification.certificationDate}{" "}
              · Verification ID:{" "}
              <Link
                href={`/verify/${encodeURIComponent(index.activeCertification.verificationId)}`}
                className="font-mono font-semibold underline"
              >
                {index.activeCertification.verificationId}
              </Link>
            </p>
            <p className="text-[11px] text-[#3f6212]">
              Authenticated electronic HOD certification (MarkLab MVP prototype;
              non-PKI).
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={index.activeCertification.hodSignatureUrl}
              alt="HOD certification signature"
              className="h-12 w-32 rounded-lg border border-[#bbf7d0] bg-white object-contain p-1"
            />
            <span className="text-[11px] font-medium text-[#14532d]">
              Head of Department
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
