"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, Power, Upload } from "lucide-react";
import { buildSampleRosterCsv } from "@/lib/roster/excel-parser";
import type { ApprovedStudentRosterEntry } from "@/types/domain";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/feedback/state-views";

export interface OfferingOption {
  id: string;
  label: string;
}

export interface EnrichedRosterEntry extends ApprovedStudentRosterEntry {
  batchName: string;
  offeringLabel: string;
}

const selectCls =
  "flex h-11 w-full rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3.5 py-2 text-sm text-[#111318] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#146ef5]/25 focus-visible:border-[#146ef5]";

export function RosterManager({
  offerings,
  entries,
}: {
  offerings: OfferingOption[];
  entries: EnrichedRosterEntry[];
}) {
  const router = useRouter();
  const [offeringId, setOfferingId] = React.useState(offerings[0]?.id ?? "");
  const [file, setFile] = React.useState<File | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  function handleDownloadTemplate() {
    const csv = buildSampleRosterCsv();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "marklab-student-roster-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!offeringId) {
      setFeedback({ type: "error", text: "Select a subject offering." });
      return;
    }
    if (!file) {
      setFeedback({
        type: "error",
        text: "Choose an Excel (.xlsx/.xls) or CSV file first.",
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("subjectOfferingId", offeringId);
      formData.append("file", file);

      const res = await fetch("/api/teacher/roster", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Roster import failed.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: json.message ?? "Student roster imported.",
      });
      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error uploading roster." });
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(id: string, current: "active" | "inactive") {
    setBusy(true);
    setFeedback(null);
    const nextStatus = current === "active" ? "inactive" : "active";
    try {
      const res = await fetch("/api/teacher/roster", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: nextStatus }),
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: "Failed to update roster entry." });
        return;
      }
      setFeedback({
        type: "success",
        text: `Roster entry marked ${nextStatus}.`,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const filteredEntries = offeringId
    ? entries.filter((e) => e.subjectOfferingId === offeringId)
    : entries;

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="bento-card p-6 lg:col-span-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-4 w-4 text-[#16b33e]" />
            <div>
              <h2 className="text-base font-medium text-[#111318]">
                Upload Approved Student Roster
              </h2>
              <p className="text-xs text-[#6b7280]">
                Columns: Roll No, Name, Email, Batch
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadTemplate}
          >
            <Download className="h-3.5 w-3.5" />
            Template
          </Button>
        </div>

        {feedback ? (
          <div className="mb-4">
            <Alert variant={feedback.type === "error" ? "error" : "success"}>
              {feedback.text}
            </Alert>
          </div>
        ) : null}

        {offerings.length === 0 ? (
          <EmptyState
            title="No allocated subject offerings"
            description="Once you have an active teaching allocation, you can upload approved student Excel/CSV sheets for your subjects."
          />
        ) : (
          <form onSubmit={handleUpload} className="space-y-4">
            <div className="space-y-1">
              <Label>Subject Offering</Label>
              <select
                className={selectCls}
                value={offeringId}
                onChange={(e) => setOfferingId(e.target.value)}
              >
                {offerings.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="roster-file">Excel (.xlsx / .xls) or CSV File</Label>
              <input
                ref={fileInputRef}
                id="roster-file"
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="block w-full cursor-pointer rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3.5 py-2.5 text-xs text-[#374151] file:mr-3 file:rounded-full file:border-0 file:bg-[#1a1b1e] file:px-3.5 file:py-1.5 file:text-xs file:font-medium file:text-white"
              />
            </div>

            <Button type="submit" className="w-full" disabled={busy}>
              <Upload className="h-4 w-4" />
              {busy ? "Importing roster..." : "Import Approved Students"}
            </Button>
          </form>
        )}
      </div>

      <div className="bento-card p-6 lg:col-span-7">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-medium text-[#111318]">
              Approved Student Allowlist
            </h2>
            <p className="text-xs text-[#6b7280]">
              Students listed here are auto-approved when activating with their college email.
            </p>
          </div>
          <Badge variant="indigo">{filteredEntries.length} Students</Badge>
        </div>

        {filteredEntries.length === 0 ? (
          <EmptyState
            title="No roster entries for this offering yet"
            description="Download the CSV template, fill in student Roll No, Name, Email, and Batch, and upload it on the left."
          />
        ) : (
          <div className="divide-y divide-[#f0f1f5]">
            {filteredEntries.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#111318]">
                    {entry.studentName}
                  </p>
                  <p className="truncate text-xs text-[#6b7280]">
                    <span className="font-mono">{entry.rollNo}</span> ·{" "}
                    {entry.email} · {entry.batchName}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant={entry.status === "active" ? "success" : "default"}>
                    {entry.status}
                  </Badge>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => toggleStatus(entry.id, entry.status)}
                  >
                    <Power className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
