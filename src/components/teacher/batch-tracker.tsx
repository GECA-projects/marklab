"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Filter,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { TeacherBatchTrackerContext } from "@/lib/data/tracker-store";
import { EmptyState } from "@/components/feedback/state-views";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const selectCls =
  "flex h-10 w-full rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3 py-1.5 text-sm text-[#111318] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#146ef5]/25 focus-visible:border-[#146ef5]";

export function BatchTracker({
  context,
}: {
  context: TeacherBatchTrackerContext;
}) {
  const router = useRouter();
  const departments = Array.from(
    new Map(
      context.groups.map((g) => [
        g.departmentId,
        { id: g.departmentId, name: g.departmentName },
      ]),
    ).values(),
  );

  const [deptId, setDeptId] = React.useState(departments[0]?.id ?? "");
  const classesInDept = Array.from(
    new Map(
      context.groups
        .filter((g) => !deptId || g.departmentId === deptId)
        .map((g) => [
          g.classId,
          {
            id: g.classId,
            name: `${g.className} (${g.semesterLabel})`,
          },
        ]),
    ).values(),
  );

  const [classId, setClassId] = React.useState(classesInDept[0]?.id ?? "");
  const groupsInClass = context.groups.filter(
    (g) =>
      (!deptId || g.departmentId === deptId) &&
      (!classId || g.classId === classId),
  );

  const [selectedGroupKey, setSelectedGroupKey] = React.useState(
    groupsInClass[0]
      ? `${groupsInClass[0].subjectOfferingId}:${groupsInClass[0].component}:${groupsInClass[0].batchId}`
      : "",
  );
  const [selectedActivityId, setSelectedActivityId] = React.useState("all");
  const [onlyNotSubmitted, setOnlyNotSubmitted] = React.useState(false);
  const [resolvingFlagId, setResolvingFlagId] = React.useState<string | null>(
    null,
  );
  const [banner, setBanner] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const activeGroup =
    groupsInClass.find(
      (g) =>
        `${g.subjectOfferingId}:${g.component}:${g.batchId}` ===
        selectedGroupKey,
    ) ?? groupsInClass[0];

  function handleDeptChange(nextDeptId: string) {
    setDeptId(nextDeptId);
    const nextClasses = context.groups.filter(
      (g) => g.departmentId === nextDeptId,
    );
    const firstClassId = nextClasses[0]?.classId ?? "";
    setClassId(firstClassId);
    const firstGroup = nextClasses.find((g) => g.classId === firstClassId);
    setSelectedGroupKey(
      firstGroup
        ? `${firstGroup.subjectOfferingId}:${firstGroup.component}:${firstGroup.batchId}`
        : "",
    );
    setSelectedActivityId("all");
  }

  function handleClassChange(nextClassId: string) {
    setClassId(nextClassId);
    const firstGroup = context.groups.find(
      (g) => g.departmentId === deptId && g.classId === nextClassId,
    );
    setSelectedGroupKey(
      firstGroup
        ? `${firstGroup.subjectOfferingId}:${firstGroup.component}:${firstGroup.batchId}`
        : "",
    );
    setSelectedActivityId("all");
  }

  async function resolveFlag(flagId: string) {
    setResolvingFlagId(flagId);
    setBanner(null);
    try {
      const res = await fetch("/api/teacher/tracker", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flagId }),
      });
      if (!res.ok) {
        setBanner({ type: "error", text: "Could not resolve flag notice." });
        return;
      }
      setBanner({ type: "success", text: "Escalation alert resolved." });
      router.refresh();
    } finally {
      setResolvingFlagId(null);
    }
  }

  if (context.groups.length === 0) {
    return (
      <EmptyState
        title="No allocated batches available"
        description="Once you have active subject and batch allocations in Admin, your per-batch student completion tracker appears here."
      />
    );
  }

  const targetActivity =
    selectedActivityId === "all"
      ? null
      : activeGroup?.activities.find(
          (a) => a.activityId === selectedActivityId,
        ) ?? null;

  const visibleStudents = (activeGroup?.students ?? []).filter((stu) => {
    if (!onlyNotSubmitted) return true;
    if (targetActivity) {
      const st = stu.statuses.find(
        (s) => s.activityId === targetActivity.activityId,
      );
      return !st || !st.hasSubmission;
    }
    return stu.completedCount < stu.totalCount || stu.submittedCount < stu.totalCount;
  });

  return (
    <div className="space-y-5">
      {/* Escalation Flags from HOD / PA */}
      {context.flags.length > 0 ? (
        <div className="bento-card p-5 space-y-3 ring-1 ring-[#f59e0b]/30 bg-[#fffbeb]/70">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#92400e]">
            <AlertTriangle className="h-4 w-4" />
            <span>
              Incomplete Index Alerts from HOD Office ({context.flags.length})
            </span>
          </div>
          <div className="space-y-2.5">
            {context.flags.map((flag) => (
              <div
                key={flag.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-white p-3.5 ring-1 ring-black/[0.05]"
              >
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold text-[#111318]">
                    {flag.studentName} ({flag.rollNo}) · {flag.className} ·{" "}
                    {flag.batchName} · {flag.subjectName}
                  </p>
                  <p className="text-[#92400e]">
                    Incomplete practical(s):{" "}
                    {flag.missingPracticalTitles.join(", ")}
                  </p>
                  <p className="text-[#4b5563]">{flag.message}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/teacher/evaluations?view=index&key=${encodeURIComponent(`${flag.subjectOfferingId}:${flag.studentId}`)}`}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-[#1a1b1e] px-3.5 text-xs font-medium text-white hover:bg-[#2d2f34]"
                  >
                    Open Journal / Index
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={resolvingFlagId === flag.id}
                    onClick={() => resolveFlag(flag.id)}
                  >
                    Mark Resolved
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {banner ? (
        <Alert variant={banner.type === "error" ? "error" : "success"}>
          {banner.text}
        </Alert>
      ) : null}

      {/* Cascading Department -> Semester/Class -> Subject & Batch Filter Bar */}
      <div className="bento-card p-5 space-y-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="trk-dept">Department</Label>
            <select
              id="trk-dept"
              value={deptId}
              onChange={(e) => handleDeptChange(e.target.value)}
              className={selectCls}
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="trk-class">Semester / Class</Label>
            <select
              id="trk-class"
              value={classId}
              onChange={(e) => handleClassChange(e.target.value)}
              className={selectCls}
            >
              {classesInDept.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="trk-batch">Allocated Subject &amp; Batch</Label>
            <select
              id="trk-batch"
              value={
                activeGroup
                  ? `${activeGroup.subjectOfferingId}:${activeGroup.component}:${activeGroup.batchId}`
                  : ""
              }
              onChange={(e) => {
                setSelectedGroupKey(e.target.value);
                setSelectedActivityId("all");
              }}
              className={selectCls}
            >
              {groupsInClass.map((g) => {
                const key = `${g.subjectOfferingId}:${g.component}:${g.batchId}`;
                return (
                  <option key={key} value={key}>
                    {g.subjectShortName} ({g.component}) · {g.batchName} (
                    {g.students.length} students)
                  </option>
                );
              })}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="trk-act">Check Specific Deadline</Label>
            <select
              id="trk-act"
              value={selectedActivityId}
              onChange={(e) => setSelectedActivityId(e.target.value)}
              className={selectCls}
            >
              <option value="all">
                All Published ({activeGroup?.activities.length ?? 0})
              </option>
              {(activeGroup?.activities ?? []).map((act) => (
                <option key={act.activityId} value={act.activityId}>
                  {act.type === "practical"
                    ? `P${act.practicalNumber ?? 1}: `
                    : "Theory: "}
                  {act.title} (Due: {act.dueAt})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0f1f5] pt-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#4b5563]">
            <Users className="h-4 w-4 text-[#146ef5]" />
            <span>
              Showing{" "}
              <strong className="text-[#111318]">{visibleStudents.length}</strong>{" "}
              of{" "}
              <strong className="text-[#111318]">
                {activeGroup?.students.length ?? 0}
              </strong>{" "}
              students in {activeGroup?.batchName}
            </span>
            {targetActivity ? (
              <Badge variant={targetActivity.isPastDue ? "pink" : "indigo"}>
                {targetActivity.isPastDue ? "Deadline Passed: " : "Deadline: "}
                {targetActivity.dueAt}
              </Badge>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={onlyNotSubmitted ? "default" : "outline"}
              onClick={() => setOnlyNotSubmitted((prev) => !prev)}
            >
              <Filter className="h-3.5 w-3.5" />
              {onlyNotSubmitted
                ? "Showing Not Submitted / Incomplete"
                : "Show Not Submitted Only"}
            </Button>
          </div>
        </div>
      </div>

      {/* Student Completion Table for Selected Batch */}
      {activeGroup ? (
        <div className="bento-card p-6">
          {visibleStudents.length === 0 ? (
            <EmptyState
              title={
                onlyNotSubmitted
                  ? "All students in this batch have submitted!"
                  : "No active students in this batch"
              }
              description={
                onlyNotSubmitted
                  ? "Every student in the selected scope has submitted work for the chosen deadline filter."
                  : "Upload your batch student roster in Student Roster so enrolled students appear here."
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e6e8ee] text-[11px] font-medium uppercase tracking-wider text-[#6b7280]">
                    <th className="py-3 pr-3">Roll No</th>
                    <th className="py-3 px-3">Student</th>
                    <th className="py-3 px-3">Completion Progress</th>
                    <th className="py-3 px-3">Submission Status Details</th>
                    <th className="py-3 pl-3 text-right">Verify Journal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f1f5]">
                  {visibleStudents.map((stu) => {
                    const targetStatus = targetActivity
                      ? stu.statuses.find(
                          (s) => s.activityId === targetActivity.activityId,
                        )
                      : null;
                    const indexHref =
                      activeGroup.component === "practical"
                        ? `/teacher/evaluations?view=index&key=${encodeURIComponent(`${activeGroup.subjectOfferingId}:${stu.studentId}`)}`
                        : `/teacher/evaluations`;

                    return (
                      <tr key={stu.studentId} className="align-top">
                        <td className="py-4 pr-3 font-mono text-xs font-semibold text-[#111318]">
                          {stu.rollNo}
                        </td>
                        <td className="py-4 px-3">
                          <p className="font-medium text-[#111318]">
                            {stu.studentName}
                          </p>
                          <p className="text-xs text-[#6b7280]">
                            {stu.studentEmail}
                          </p>
                        </td>
                        <td className="py-4 px-3 space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-[#111318]">
                              {stu.completedCount}/{stu.totalCount} Approved
                            </span>
                            {stu.isCertified ? (
                              <Badge variant="success">
                                <ShieldCheck className="mr-1 h-3 w-3" />
                                HOD Certified
                              </Badge>
                            ) : stu.totalCount > 0 &&
                              stu.completedCount === stu.totalCount ? (
                              <Badge variant="indigo">Ready for HOD</Badge>
                            ) : null}
                          </div>
                          <p className="text-xs text-[#6b7280]">
                            {stu.submittedCount} of {stu.totalCount} PDFs
                            uploaded
                          </p>
                        </td>
                        <td className="py-4 px-3 space-y-1.5">
                          {targetStatus ? (
                            <div className="flex flex-wrap items-center gap-2">
                              {targetStatus.submissionStatus === "completed" ? (
                                <Badge variant="success">
                                  Completed ({targetStatus.approvalDate})
                                </Badge>
                              ) : targetStatus.hasSubmission ? (
                                <Badge variant="indigo">
                                  {targetStatus.submissionStatus.replace(
                                    "_",
                                    " ",
                                  )}
                                </Badge>
                              ) : (
                                <Badge
                                  variant={
                                    targetStatus.isPastDue
                                      ? "destructive"
                                      : "warning"
                                  }
                                >
                                  <Clock className="mr-1 h-3 w-3" />
                                  {targetStatus.isPastDue
                                    ? "Not Submitted (Overdue)"
                                    : "Not Submitted"}
                                </Badge>
                              )}
                              {targetStatus.revisionId ? (
                                <a
                                  href={`/api/files/revision/${targetStatus.revisionId}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[#146ef5] hover:underline"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  PDF (Rev #{targetStatus.revisionNumber})
                                </a>
                              ) : null}
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {stu.statuses.length === 0 ? (
                                <span className="text-xs text-[#9ca3af]">
                                  No items published yet
                                </span>
                              ) : (
                                stu.statuses.map((st) => (
                                  <span
                                    key={st.distributionId}
                                    title={`${st.title} (${st.submissionStatus})`}
                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                      st.submissionStatus === "completed"
                                        ? "bg-[#16b33e]/10 text-[#128a30]"
                                        : st.hasSubmission
                                          ? "bg-[#146ef5]/10 text-[#146ef5]"
                                          : st.isPastDue
                                            ? "bg-red-50 text-red-700"
                                            : "bg-[#f2f3f6] text-[#4b5563]"
                                    }`}
                                  >
                                    {st.submissionStatus === "completed" ? (
                                      <CheckCircle2 className="h-3 w-3" />
                                    ) : null}
                                    {st.type === "practical"
                                      ? `P${st.practicalNumber ?? 1}`
                                      : "T"}
                                    :{" "}
                                    {st.submissionStatus === "not_submitted"
                                      ? "Missing"
                                      : st.submissionStatus === "completed"
                                        ? "Done"
                                        : "Pending"}
                                  </span>
                                ))
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-4 pl-3 text-right">
                          <Link
                            href={indexHref}
                            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#1a1b1e] px-3.5 text-xs font-medium text-white hover:bg-[#2d2f34]"
                          >
                            <span>Open Journal / Index</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
