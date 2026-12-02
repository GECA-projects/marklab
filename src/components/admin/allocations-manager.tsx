"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { GitBranch, GraduationCap, Power } from "lucide-react";
import type { AcademicSnapshot } from "@/lib/data/academic-store";
import type { TeachingComponent } from "@/types/domain";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectCls =
  "flex h-11 w-full rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3.5 py-2 text-sm text-[#111318] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#146ef5]/25 focus-visible:border-[#146ef5]";

export function AllocationsManager({
  snapshot,
}: {
  snapshot: AcademicSnapshot;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const facultyUsers = snapshot.users.filter((u) => {
    if (u.status !== "active") return false;
    return snapshot.memberships.some(
      (m) =>
        m.userId === u.uid &&
        m.status === "active" &&
        (m.roles.includes("teacher") || m.roles.includes("hod")),
    );
  });

  const studentUsers = snapshot.users.filter((u) => {
    if (u.status !== "active") return false;
    return snapshot.memberships.some(
      (m) =>
        m.userId === u.uid &&
        m.status === "active" &&
        m.roles.includes("student"),
    );
  });

  const [offeringId, setOfferingId] = React.useState(
    snapshot.subjectOfferings[0]?.id ?? "",
  );
  const [teacherId, setTeacherId] = React.useState(facultyUsers[0]?.uid ?? "");
  const [component, setComponent] = React.useState<TeachingComponent>("theory");
  const [selectedBatchIds, setSelectedBatchIds] = React.useState<string[]>([]);

  const selectedOffering = snapshot.subjectOfferings.find(
    (o) => o.id === offeringId,
  );
  const offeringBatches = snapshot.batches.filter(
    (b) => b.classId === selectedOffering?.classId && b.status === "active",
  );

  // Enrollment state
  const [enrollStudentId, setEnrollStudentId] = React.useState(
    studentUsers[0]?.uid ?? "",
  );
  const [enrollClassId, setEnrollClassId] = React.useState(
    snapshot.classes[0]?.id ?? "",
  );
  const enrollBatches = snapshot.batches.filter(
    (b) => b.classId === enrollClassId && b.status === "active",
  );
  const [enrollBatchId, setEnrollBatchId] = React.useState(
    enrollBatches[0]?.id ?? "",
  );
  const [enrollRollNo, setEnrollRollNo] = React.useState("");

  function handleOfferingChange(nextOfferingId: string) {
    setOfferingId(nextOfferingId);
    setSelectedBatchIds([]);
  }

  function handleEnrollClassChange(nextClassId: string) {
    setEnrollClassId(nextClassId);
    const first = snapshot.batches.find(
      (b) => b.classId === nextClassId && b.status === "active",
    );
    setEnrollBatchId(first?.id ?? "");
  }

  function toggleBatch(id: string) {
    setSelectedBatchIds((prev) =>
      prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id],
    );
  }

  async function handleCreateAllocation(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/allocations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "allocation",
          data: {
            subjectOfferingId: offeringId,
            teacherId,
            component,
            batchIds: selectedBatchIds,
          },
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMessage({
          type: "error",
          text: json.error ?? "Unable to save teaching allocation.",
        });
        return;
      }
      setMessage({
        type: "success",
        text: "Saved teaching allocation.",
      });
      setSelectedBatchIds([]);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateEnrollment(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/allocations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "enrollment",
          data: {
            studentId: enrollStudentId,
            classId: enrollClassId,
            batchId: enrollBatchId,
            rollNo: enrollRollNo,
          },
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMessage({
          type: "error",
          text: json.error ?? "Unable to save enrollment.",
        });
        return;
      }
      setMessage({ type: "success", text: "Saved student enrollment." });
      setEnrollRollNo("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleAllocationStatus(
    kind: "allocation" | "enrollment",
    id: string,
    currentStatus: "active" | "inactive",
  ) {
    setBusy(true);
    setMessage(null);
    const nextStatus = currentStatus === "active" ? "inactive" : "active";
    try {
      const res = await fetch("/api/admin/allocations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, data: { id, status: nextStatus } }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMessage({
          type: "error",
          text: json.error ?? "Failed to update status.",
        });
        return;
      }
      setMessage({
        type: "success",
        text: `Updated ${kind} status to ${nextStatus}.`,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {message ? (
        <Alert variant={message.type === "error" ? "error" : "success"}>
          {message.text}
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Teaching Allocation Form */}
        <div className="bento-card p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <GitBranch className="h-4 w-4 text-[#16b33e]" />
            <div>
              <h2 className="text-base font-medium text-[#111318]">
                Allocate Faculty to Subject Offering
              </h2>
              <p className="text-xs text-[#6b7280]">
                Theory and practical components can be assigned to different teachers and batches.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateAllocation} className="space-y-3.5">
            <div className="space-y-1">
              <Label>Subject Offering</Label>
              <select
                className={selectCls}
                value={offeringId}
                onChange={(e) => handleOfferingChange(e.target.value)}
              >
                {snapshot.subjectOfferings.map((o) => {
                  const cls = snapshot.classes.find((c) => c.id === o.classId);
                  const subj = snapshot.subjects.find(
                    (s) => s.id === o.subjectId,
                  );
                  return (
                    <option key={o.id} value={o.id}>
                      {cls?.name ?? o.classId} · {subj?.shortName ?? o.subjectId} ({subj?.code ?? ""})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Faculty Member</Label>
                <select
                  className={selectCls}
                  value={teacherId}
                  onChange={(e) => setTeacherId(e.target.value)}
                >
                  {facultyUsers.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Component</Label>
                <select
                  className={selectCls}
                  value={component}
                  onChange={(e) =>
                    setComponent(e.target.value as TeachingComponent)
                  }
                >
                  <option value="theory">Theory</option>
                  <option value="practical">Practical</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Batch Scope (leave unchecked for entire class)</Label>
              <div className="flex flex-wrap gap-2">
                {offeringBatches.map((b) => (
                  <label
                    key={b.id}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#f7f8fa] px-3 py-1.5 text-xs font-medium text-[#111318] ring-1 ring-black/[0.06]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedBatchIds.includes(b.id)}
                      onChange={() => toggleBatch(b.id)}
                    />
                    {b.name}
                  </label>
                ))}
              </div>
            </div>

            <Button type="submit" disabled={busy || !offeringId || !teacherId}>
              Save Allocation
            </Button>
          </form>
        </div>

        {/* Student Enrollment Form */}
        <div className="bento-card p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <GraduationCap className="h-4 w-4 text-[#146ef5]" />
            <div>
              <h2 className="text-base font-medium text-[#111318]">
                Enroll Student into Class &amp; Batch
              </h2>
              <p className="text-xs text-[#6b7280]">
                Enrollment records preserve year/session history separately from user profile.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateEnrollment} className="space-y-3.5">
            <div className="space-y-1">
              <Label>Student</Label>
              <select
                className={selectCls}
                value={enrollStudentId}
                onChange={(e) => setEnrollStudentId(e.target.value)}
              >
                {studentUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} ({u.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Class</Label>
                <select
                  className={selectCls}
                  value={enrollClassId}
                  onChange={(e) => handleEnrollClassChange(e.target.value)}
                >
                  {snapshot.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.semesterLabel})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Batch</Label>
                <select
                  className={selectCls}
                  value={enrollBatchId}
                  onChange={(e) => setEnrollBatchId(e.target.value)}
                >
                  {enrollBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Roll Number</Label>
              <Input
                required
                placeholder="e.g., bt25f06f001"
                value={enrollRollNo}
                onChange={(e) => setEnrollRollNo(e.target.value)}
              />
            </div>

            <Button
              type="submit"
              disabled={busy || !enrollStudentId || !enrollBatchId}
            >
              Save Enrollment
            </Button>
          </form>
        </div>
      </div>

      {/* Existing Allocations & Enrollments Tables */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="bento-card p-6">
          <h3 className="mb-3 text-base font-medium text-[#111318]">
            Teaching Allocations ({snapshot.teachingAllocations.length})
          </h3>
          <div className="divide-y divide-[#f0f1f5]">
            {snapshot.teachingAllocations.map((a) => {
              const teacher = snapshot.users.find((u) => u.uid === a.teacherId);
              const offering = snapshot.subjectOfferings.find(
                (o) => o.id === a.subjectOfferingId,
              );
              const subject = snapshot.subjects.find(
                (s) => s.id === offering?.subjectId,
              );
              const cls = snapshot.classes.find((c) => c.id === a.classId);
              const batchNames = a.batchIds
                .map((id) => snapshot.batches.find((b) => b.id === id)?.name)
                .filter(Boolean);

              return (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="text-sm font-medium text-[#111318]">
                      {teacher?.displayName ?? a.teacherId}
                    </p>
                    <p className="text-xs text-[#6b7280]">
                      {cls?.name ?? a.classId} · {subject?.shortName ?? a.subjectOfferingId} ·{" "}
                      {batchNames.length > 0
                        ? batchNames.join(", ")
                        : "Entire Class"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant={a.component === "theory" ? "indigo" : "success"}
                    >
                      {a.component}
                    </Badge>
                    <Badge variant={a.status === "active" ? "success" : "default"}>
                      {a.status}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        toggleAllocationStatus("allocation", a.id, a.status)
                      }
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bento-card p-6">
          <h3 className="mb-3 text-base font-medium text-[#111318]">
            Student Enrollments ({snapshot.studentEnrollments.length})
          </h3>
          <div className="divide-y divide-[#f0f1f5]">
            {snapshot.studentEnrollments.map((e) => {
              const student = snapshot.users.find((u) => u.uid === e.studentId);
              const cls = snapshot.classes.find((c) => c.id === e.classId);
              const batch = snapshot.batches.find((b) => b.id === e.batchId);
              return (
                <div
                  key={e.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="text-sm font-medium text-[#111318]">
                      {student?.displayName ?? e.studentId}
                    </p>
                    <p className="text-xs text-[#6b7280]">
                      <span className="font-mono">{e.rollNo}</span> ·{" "}
                      {cls?.name ?? e.classId} · {batch?.name ?? e.batchId}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={e.status === "active" ? "success" : "default"}>
                      {e.status}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        toggleAllocationStatus("enrollment", e.id, e.status)
                      }
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
