"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  BookOpenCheck,
  ExternalLink,
  FlaskConical,
  Pencil,
  Plus,
} from "lucide-react";
import type {
  TeacherActivityView,
  TeacherPublishingContext,
} from "@/lib/data/activity-store";
import type { AssignmentPurpose } from "@/types/domain";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/feedback/state-views";

const PURPOSES: AssignmentPurpose[] = [
  "Regular",
  "TA-related",
  "Attendance-related",
  "Detention-related",
  "Other",
];

const selectCls =
  "flex h-11 w-full rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3.5 py-2 text-sm text-[#111318] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#146ef5]/25 focus-visible:border-[#146ef5]";

const textareaCls =
  "flex min-h-[96px] w-full rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3.5 py-2.5 text-sm text-[#111318] placeholder:text-[#9ca3af] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#146ef5]/25 focus-visible:border-[#146ef5]";

function defaultFutureDate(daysAhead: number): string {
  return new Date(Date.now() + daysAhead * 86400_000)
    .toISOString()
    .slice(0, 10);
}

function buildBatchScheduleMap(
  offering: TeacherPublishingContext["offerings"][number] | undefined,
): Record<string, { included: boolean; labDate: string; dueAt: string }> {
  if (!offering) return {};
  const map: Record<
    string,
    { included: boolean; labDate: string; dueAt: string }
  > = {};
  offering.batches.forEach((b, idx) => {
    map[b.id] = {
      included: true,
      labDate: defaultFutureDate(idx + 1),
      dueAt: defaultFutureDate(idx + 8),
    };
  });
  return map;
}

export function ActivitiesManager({
  context,
}: {
  context: TeacherPublishingContext;
}) {
  const router = useRouter();
  const theoryOfferings = context.offerings.filter(
    (o) => o.allocation.component === "theory",
  );
  const practicalOfferings = context.offerings.filter(
    (o) => o.allocation.component === "practical",
  );

  const [tab, setTab] = React.useState<"theory" | "practical">(
    theoryOfferings.length > 0 ? "theory" : "practical",
  );
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Theory creation state
  const [theoryOfferingId, setTheoryOfferingId] = React.useState(
    theoryOfferings[0]?.offering.id ?? "",
  );
  const [purpose, setPurpose] = React.useState<AssignmentPurpose>("Regular");
  const [theoryTitle, setTheoryTitle] = React.useState("");
  const [theoryInstructions, setTheoryInstructions] = React.useState("");
  const [audienceType, setAudienceType] = React.useState<"class" | "students">(
    "class",
  );
  const [targetStudentIds, setTargetStudentIds] = React.useState<string[]>([]);
  const [theoryDueAt, setTheoryDueAt] = React.useState(() =>
    defaultFutureDate(7),
  );
  const [theoryAttachment, setTheoryAttachment] = React.useState<File | null>(
    null,
  );

  // Practical creation state
  const [pracOfferingId, setPracOfferingId] = React.useState(
    practicalOfferings[0]?.offering.id ?? "",
  );
  const [practicalNumber, setPracticalNumber] = React.useState("1");
  const [pracTitle, setPracTitle] = React.useState("");
  const [pracInstructions, setPracInstructions] = React.useState("");
  const [requiresLabVerification, setRequiresLabVerification] =
    React.useState(false);
  const [pracAttachment, setPracAttachment] = React.useState<File | null>(null);
  const [batchSchedule, setBatchSchedule] = React.useState(() =>
    buildBatchScheduleMap(practicalOfferings[0]),
  );

  // Inline edit state
  const [editing, setEditing] = React.useState<TeacherActivityView | null>(
    null,
  );
  const [editTitle, setEditTitle] = React.useState("");
  const [editInstructions, setEditInstructions] = React.useState("");

  const activeTheoryOffering = theoryOfferings.find(
    (o) => o.offering.id === theoryOfferingId,
  );
  const classStudents = activeTheoryOffering
    ? (context.studentsByClass[activeTheoryOffering.academicClass.id] ?? [])
    : [];

  const activePracOffering = practicalOfferings.find(
    (o) => o.offering.id === pracOfferingId,
  );

  function handlePracOfferingChange(nextId: string) {
    setPracOfferingId(nextId);
    const nextOff = practicalOfferings.find((o) => o.offering.id === nextId);
    setBatchSchedule(buildBatchScheduleMap(nextOff));
  }

  function handleTheoryOfferingChange(nextId: string) {
    setTheoryOfferingId(nextId);
    setTargetStudentIds([]);
  }

  function toggleTargetStudent(uid: string) {
    setTargetStudentIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  }

  async function publishActivity(
    payload: Record<string, unknown>,
    attachment: File | null,
    onSuccess: () => void,
  ) {
    setBusy(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("payload", JSON.stringify(payload));
      if (attachment) {
        formData.append("attachment", attachment);
      }
      const res = await fetch("/api/teacher/activities", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Failed to publish.",
        });
        return;
      }
      setFeedback({ type: "success", text: "Published successfully." });
      onSuccess();
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error while publishing." });
    } finally {
      setBusy(false);
    }
  }

  async function handleTheorySubmit(e: React.FormEvent) {
    e.preventDefault();
    await publishActivity(
      {
        type: "theory",
        subjectOfferingId: theoryOfferingId,
        purpose,
        title: theoryTitle,
        instructions: theoryInstructions,
        audienceType,
        targetStudentIds: audienceType === "students" ? targetStudentIds : [],
        dueAt: theoryDueAt,
      },
      theoryAttachment,
      () => {
        setTheoryTitle("");
        setTheoryInstructions("");
        setTargetStudentIds([]);
        setTheoryAttachment(null);
      },
    );
  }

  async function handlePracticalSubmit(e: React.FormEvent) {
    e.preventDefault();
    const batches = (activePracOffering?.batches ?? [])
      .map((b) => {
        const entry = batchSchedule[b.id];
        if (!entry || !entry.included) return null;
        return {
          batchId: b.id,
          labDate: entry.labDate,
          dueAt: entry.dueAt,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (batches.length === 0) {
      setFeedback({
        type: "error",
        text: "Select at least one batch for this practical.",
      });
      return;
    }

    await publishActivity(
      {
        type: "practical",
        subjectOfferingId: pracOfferingId,
        practicalNumber: Number(practicalNumber),
        title: pracTitle,
        instructions: pracInstructions,
        requiresLabVerification,
        batches,
      },
      pracAttachment,
      () => {
        setPracTitle("");
        setPracInstructions("");
        setPracAttachment(null);
      },
    );
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/teacher/activities", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editing.activity.id,
          title: editTitle,
          instructions: editInstructions,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Update failed." });
        return;
      }
      setEditing(null);
      setFeedback({ type: "success", text: "Updated activity." });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleArchive(activityId: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/teacher/activities", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: activityId, status: "inactive" }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Archive failed." });
        return;
      }
      setFeedback({ type: "success", text: "Activity archived." });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {feedback ? (
        <Alert variant={feedback.type === "error" ? "error" : "success"}>
          {feedback.text}
        </Alert>
      ) : null}

      {/* Creation Flows (Strictly 2: Theory Assignment OR Master Practical) */}
      <div className="bento-card p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-medium text-[#111318]">
              Publish Coursework
            </h2>
            <p className="text-xs text-[#6b7280]">
              Only offerings allocated to your account for that component are enabled.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab("theory")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-all ${
                tab === "theory"
                  ? "bg-[#1a1b1e] text-white"
                  : "bg-[#f2f3f6] text-[#4b5563] hover:bg-[#e5e7ec]"
              }`}
            >
              <BookOpenCheck className="h-3.5 w-3.5" />
              Theory Assignment
            </button>
            <button
              type="button"
              onClick={() => setTab("practical")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-all ${
                tab === "practical"
                  ? "bg-[#1a1b1e] text-white"
                  : "bg-[#f2f3f6] text-[#4b5563] hover:bg-[#e5e7ec]"
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Master Practical
            </button>
          </div>
        </div>

        {tab === "theory" ? (
          theoryOfferings.length === 0 ? (
            <EmptyState
              title="No theory offerings allocated"
              description="Your account is currently allocated only to practicals (or no offerings yet). Practical-only faculty cannot publish theory assignments."
            />
          ) : (
            <form onSubmit={handleTheorySubmit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Subject Offering</Label>
                  <select
                    className={selectCls}
                    value={theoryOfferingId}
                    onChange={(e) => handleTheoryOfferingChange(e.target.value)}
                  >
                    {theoryOfferings.map((o) => (
                      <option key={o.offering.id} value={o.offering.id}>
                        {o.academicClass.name} · {o.subject.shortName} (
                        {o.subject.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Purpose</Label>
                  <select
                    className={selectCls}
                    value={purpose}
                    onChange={(e) =>
                      setPurpose(e.target.value as AssignmentPurpose)
                    }
                  >
                    {PURPOSES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="theory-due">Due Date</Label>
                  <Input
                    id="theory-due"
                    type="date"
                    required
                    value={theoryDueAt}
                    onChange={(e) => setTheoryDueAt(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="theory-title">Assignment Title</Label>
                <Input
                  id="theory-title"
                  required
                  placeholder="e.g., Unit 2 — Inheritance & Polymorphism Problems"
                  value={theoryTitle}
                  onChange={(e) => setTheoryTitle(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="theory-inst">Instructions</Label>
                <textarea
                  id="theory-inst"
                  required
                  className={textareaCls}
                  placeholder="Write assignment questions or instructions. Students will upload PDF answers."
                  value={theoryInstructions}
                  onChange={(e) => setTheoryInstructions(e.target.value)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Target Audience</Label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setAudienceType("class")}
                      className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium ${
                        audienceType === "class"
                          ? "bg-[#1a1b1e] text-white"
                          : "bg-[#f2f3f6] text-[#4b5563]"
                      }`}
                    >
                      Entire Class
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudienceType("students")}
                      className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium ${
                        audienceType === "students"
                          ? "bg-[#1a1b1e] text-white"
                          : "bg-[#f2f3f6] text-[#4b5563]"
                      }`}
                    >
                      Specific Student(s)
                    </button>
                  </div>

                  {audienceType === "students" ? (
                    <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl bg-[#f7f8fa] p-3 ring-1 ring-black/[0.04]">
                      {classStudents.length === 0 ? (
                        <p className="text-xs text-[#6b7280]">
                          No enrolled students in this class yet.
                        </p>
                      ) : (
                        classStudents.map((s) => (
                          <label
                            key={s.uid}
                            className="flex cursor-pointer items-center justify-between text-xs text-[#111318]"
                          >
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={targetStudentIds.includes(s.uid)}
                                onChange={() => toggleTargetStudent(s.uid)}
                              />
                              {s.displayName} ({s.rollNo})
                            </span>
                            <span className="text-[#6b7280]">
                              {s.batchName}
                            </span>
                          </label>
                        ))
                      )}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="theory-pdf">
                    Optional Question PDF (max 4 MB)
                  </Label>
                  <input
                    id="theory-pdf"
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) =>
                      setTheoryAttachment(e.target.files?.[0] ?? null)
                    }
                    className="block w-full cursor-pointer rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3.5 py-2.5 text-xs text-[#374151] file:mr-3 file:rounded-full file:border-0 file:bg-[#1a1b1e] file:px-3 file:py-1 file:text-xs file:font-medium file:text-white"
                  />
                </div>
              </div>

              <Button type="submit" disabled={busy}>
                <Plus className="h-4 w-4" />
                {busy ? "Publishing..." : "Publish Theory Assignment"}
              </Button>
            </form>
          )
        ) : practicalOfferings.length === 0 ? (
          <EmptyState
            title="No practical offerings allocated"
            description="Your account is currently allocated only to theory (or no offerings yet). Theory-only faculty cannot publish practical journals."
          />
        ) : (
          <form onSubmit={handlePracticalSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1 sm:col-span-2">
                <Label>Practical Offering</Label>
                <select
                  className={selectCls}
                  value={pracOfferingId}
                  onChange={(e) => handlePracOfferingChange(e.target.value)}
                >
                  {practicalOfferings.map((o) => (
                    <option key={o.offering.id} value={o.offering.id}>
                      {o.academicClass.name} · {o.subject.shortName} (
                      {o.subject.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="prac-num">Practical No.</Label>
                <Input
                  id="prac-num"
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={practicalNumber}
                  onChange={(e) => setPracticalNumber(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="prac-title">Practical Aim / Title</Label>
              <Input
                id="prac-title"
                required
                placeholder="e.g., Implement Constructor Overloading & Friend Functions"
                value={pracTitle}
                onChange={(e) => setPracTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="prac-inst">Master Instructions</Label>
              <textarea
                id="prac-inst"
                required
                className={textareaCls}
                placeholder="Shared instructions across all batches. Students will upload their completed PDF practical record."
                value={pracInstructions}
                onChange={(e) => setPracInstructions(e.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="prac-pdf">
                  Optional Practical Sheet PDF (max 4 MB)
                </Label>
                <input
                  id="prac-pdf"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) =>
                    setPracAttachment(e.target.files?.[0] ?? null)
                  }
                  className="block w-full cursor-pointer rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3.5 py-2.5 text-xs text-[#374151] file:mr-3 file:rounded-full file:border-0 file:bg-[#1a1b1e] file:px-3 file:py-1 file:text-xs file:font-medium file:text-white"
                />
              </div>
              <label className="flex items-center gap-2 self-end rounded-xl bg-[#f7f8fa] px-3.5 py-3 text-xs font-medium text-[#111318] ring-1 ring-black/[0.04]">
                <input
                  type="checkbox"
                  checked={requiresLabVerification}
                  onChange={(e) =>
                    setRequiresLabVerification(e.target.checked)
                  }
                />
                Require optional in-lab code verification checkpoint
              </label>
            </div>

            <div className="space-y-2">
              <Label>Batch Schedule &amp; Deadlines</Label>
              <div className="space-y-2 rounded-[16px] bg-[#f7f8fa] p-3.5 ring-1 ring-black/[0.04]">
                {(activePracOffering?.batches ?? []).map((b) => {
                  const row = batchSchedule[b.id] ?? {
                    included: true,
                    labDate: "",
                    dueAt: "",
                  };
                  return (
                    <div
                      key={b.id}
                      className="grid items-center gap-2 rounded-xl bg-white p-3 ring-1 ring-black/[0.04] sm:grid-cols-4"
                    >
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#111318]">
                        <input
                          type="checkbox"
                          checked={row.included}
                          onChange={(e) =>
                            setBatchSchedule((prev) => ({
                              ...prev,
                              [b.id]: { ...row, included: e.target.checked },
                            }))
                          }
                        />
                        {b.name}
                      </label>
                      <div className="space-y-0.5">
                        <span className="text-[10px] font-medium text-[#6b7280]">
                          Lab Date
                        </span>
                        <Input
                          type="date"
                          aria-label={`${b.name} Lab Date`}
                          value={row.labDate}
                          disabled={!row.included}
                          onChange={(e) =>
                            setBatchSchedule((prev) => ({
                              ...prev,
                              [b.id]: { ...row, labDate: e.target.value },
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-0.5 sm:col-span-2">
                        <span className="text-[10px] font-medium text-[#6b7280]">
                          Submission Deadline
                        </span>
                        <Input
                          type="date"
                          aria-label={`${b.name} Deadline`}
                          value={row.dueAt}
                          disabled={!row.included}
                          onChange={(e) =>
                            setBatchSchedule((prev) => ({
                              ...prev,
                              [b.id]: { ...row, dueAt: e.target.value },
                            }))
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <Button type="submit" disabled={busy}>
              <Plus className="h-4 w-4" />
              {busy ? "Publishing..." : "Publish Master Practical"}
            </Button>
          </form>
        )}
      </div>

      {/* Inline Edit Drawer */}
      {editing ? (
        <div className="bento-card border-[#146ef5]/30 p-6">
          <h3 className="mb-3 text-base font-medium text-[#111318]">
            Edit: {editing.activity.title}
          </h3>
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div className="space-y-1">
              <Label>Title</Label>
              <Input
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Instructions</Label>
              <textarea
                required
                className={textareaCls}
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={busy}>
                Save Changes
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Published List & Student PDF Submissions */}
      <div className="space-y-4">
        <h2 className="text-base font-medium text-[#111318]">
          Published Activities &amp; Student PDF Submissions (
          {context.activities.length})
        </h2>

        {context.activities.length === 0 ? (
          <EmptyState
            title="Nothing published yet"
            description="Publish a theory assignment or master practical above; student PDF uploads will appear right beneath each item."
          />
        ) : (
          context.activities.map((item) => (
            <div key={item.activity.id} className="bento-card p-6 space-y-4">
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
                    <span className="text-xs font-medium text-[#6b7280]">
                      {item.className} · {item.subjectShortName} (
                      {item.subjectCode})
                    </span>
                  </div>
                  <h3 className="text-lg font-medium text-[#111318]">
                    {item.activity.title}
                  </h3>
                  <p className="text-sm text-[#4b5563]">
                    {item.activity.instructions}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {item.activity.attachmentPathname ? (
                    <a
                      href={`/api/files/activity/${item.activity.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e2e5ec] bg-white px-3 text-xs font-medium text-[#111318] hover:bg-[#f7f8fa]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Attachment PDF
                    </a>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditing(item);
                      setEditTitle(item.activity.title);
                      setEditInstructions(item.activity.instructions);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => handleArchive(item.activity.id)}
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Archive
                  </Button>
                </div>
              </div>

              {/* Distributions */}
              <div className="flex flex-wrap gap-2">
                {item.distributions.map(({ distribution, batchName }) => (
                  <span
                    key={distribution.id}
                    className="rounded-full bg-[#f7f8fa] px-3 py-1 text-xs text-[#374151] ring-1 ring-black/[0.04]"
                  >
                    {distribution.audienceType === "batch"
                      ? `${batchName ?? distribution.batchId} · Lab: ${distribution.labDate ?? "—"} · Due: ${distribution.dueAt}`
                      : distribution.audienceType === "students"
                        ? `Targeted (${distribution.targetStudentIds?.length ?? 0} student(s)) · Due: ${distribution.dueAt}`
                        : `Entire Class · Due: ${distribution.dueAt}`}
                  </span>
                ))}
              </div>

              {/* Submitted PDFs */}
              <div className="border-t border-[#f0f1f5] pt-3">
                <p className="mb-2 text-xs font-medium text-[#6b7280]">
                  Student Submissions ({item.submissions.length})
                </p>
                {item.submissions.length === 0 ? (
                  <p className="text-xs text-[#9ca3af]">
                    No PDF submissions uploaded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#f0f1f5] rounded-[14px] bg-[#f7f8fa] px-4">
                    {item.submissions.map((sub) => (
                      <div
                        key={sub.submission.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#111318]">
                            {sub.studentName}{" "}
                            <span className="font-mono text-xs text-[#6b7280]">
                              {sub.rollNo}
                            </span>
                          </p>
                          <p className="text-xs text-[#6b7280]">
                            {sub.batchName ? `${sub.batchName} · ` : ""}
                            Rev #{sub.submission.latestRevisionNumber} ·{" "}
                            {sub.latestRevision?.fileName ?? "submission.pdf"} ·{" "}
                            {new Date(sub.submission.submittedAt).toLocaleString()}
                          </p>
                        </div>

                        {sub.latestRevision ? (
                          <div className="flex items-center gap-2">
                            <Badge variant="success">
                              {sub.submission.status}
                            </Badge>
                            <a
                              href={`/api/files/revision/${sub.latestRevision.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-8 items-center gap-1 rounded-full bg-[#1a1b1e] px-3.5 text-xs font-medium text-white hover:bg-[#2d2f34]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Open PDF
                            </a>
                            <a
                              href={`/api/files/revision/${sub.latestRevision.id}?download=1`}
                              className="inline-flex h-8 items-center rounded-full border border-[#e2e5ec] bg-white px-3 text-xs font-medium text-[#111318] hover:bg-[#f2f3f6]"
                            >
                              Download
                            </a>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
