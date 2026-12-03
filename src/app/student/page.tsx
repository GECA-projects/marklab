import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  FileCheck2,
  GraduationCap,
  Hash,
  Layers,
} from "lucide-react";
import { EmptyState, LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { IconBadge } from "@/components/ui/icon-badge";
import { requireServerRole } from "@/lib/auth/session";
import { loadStudentScopedEnrollments } from "@/lib/data/academic-store";

async function StudentWorkspaceContent() {
  const session = await requireServerRole(["student"]);
  const studentMemberships = session.memberships.filter((m) =>
    m.roles.includes("student"),
  );
  const enrollments = await loadStudentScopedEnrollments(session.uid);

  const primaryEnrollment = enrollments[0];
  const primaryMembership = studentMemberships[0];

  const classDisplay =
    primaryEnrollment?.academicClass.name ??
    primaryMembership?.classLabel ??
    "Unassigned";
  const semesterDisplay =
    primaryEnrollment?.academicClass.semesterLabel ??
    primaryMembership?.semesterLabel ??
    "Pending enrollment";
  const batchDisplay =
    primaryEnrollment?.batch.name ??
    primaryMembership?.batchLabel ??
    "Pending";
  const rollDisplay =
    primaryEnrollment?.enrollment.rollNo ??
    primaryMembership?.rollNo ??
    "—";
  const offerings = primaryEnrollment?.offerings ?? [];

  return (
    <AppShell session={session} activePortal="student">
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
              Student Workspace
            </h1>
            <p className="mt-0.5 text-sm text-[#6b7280]">
              Your verified class, batch deadlines, and enrolled subjects.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[#1a1b1e] px-5 py-2.5 text-xs font-medium text-white shadow-xs">
            {classDisplay}
          </span>
        </div>

        {/* 3 KPI Enrollment Cards */}
        <div className="grid gap-4 md:grid-cols-3">
          <div className="bento-card flex flex-col justify-between p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge tone="blue">
                  <GraduationCap className="h-4 w-4" />
                </IconBadge>
                <div className="text-sm font-medium leading-tight text-[#111318]">
                  Class &amp;
                  <br />
                  Semester
                </div>
              </div>
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f2f3f6] text-[#374151]"
              >
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-5">
              <p className="text-2xl font-medium tracking-[-0.02em] text-[#111318]">
                {classDisplay}
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">{semesterDisplay}</p>
            </div>
          </div>

          <div className="bento-card flex flex-col justify-between p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge tone="green">
                  <Layers className="h-4 w-4" />
                </IconBadge>
                <div className="text-sm font-medium leading-tight text-[#111318]">
                  Practical
                  <br />
                  Batch
                </div>
              </div>
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f2f3f6] text-[#374151]"
              >
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-5">
              <p className="text-2xl font-medium tracking-[-0.02em] text-[#111318]">
                {batchDisplay}
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">
                {primaryEnrollment?.department.name ??
                  primaryMembership?.departmentName ??
                  "Information Technology"}
              </p>
            </div>
          </div>

          <div className="bento-card flex flex-col justify-between p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge tone="pink">
                  <Hash className="h-4 w-4" />
                </IconBadge>
                <div className="text-sm font-medium leading-tight text-[#111318]">
                  Roll
                  <br />
                  Identifier
                </div>
              </div>
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f2f3f6] text-[#374151]"
              >
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-5">
              <p className="font-mono text-xl font-medium tracking-[-0.02em] text-[#111318]">
                {rollDisplay}
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">{session.email}</p>
            </div>
          </div>
        </div>

        {/* Enrolled Subjects & Phase 3 Notice */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="bento-card p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BookOpen className="h-4 w-4 text-[#146ef5]" />
                <div>
                  <h2 className="text-base font-medium text-[#111318]">
                    Enrolled Subjects
                  </h2>
                  <p className="text-xs text-[#6b7280]">
                    Offerings active for {classDisplay}
                  </p>
                </div>
              </div>
              <Badge variant="indigo">{offerings.length} Subjects</Badge>
            </div>

            {offerings.length === 0 ? (
              <EmptyState
                title="No subject offerings enrolled yet"
                description="Once your class offerings are configured in Admin, your subjects will appear here."
              />
            ) : (
              <div className="space-y-2.5">
                {offerings.map(({ offering, subject }) => (
                  <div
                    key={offering.id}
                    className="flex items-center justify-between rounded-[16px] bg-[#f7f8fa] px-4 py-3 ring-1 ring-black/[0.04]"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#111318]">
                        {subject.name}
                      </p>
                      <p className="font-mono text-xs text-[#6b7280]">
                        {subject.code} · {subject.shortName}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      {subject.hasTheory ? (
                        <Badge variant="indigo">Theory</Badge>
                      ) : null}
                      {subject.hasPractical ? (
                        <Badge variant="success">Practical</Badge>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bento-card p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <FileCheck2 className="h-4 w-4 text-[#16b33e]" />
                <div>
                  <h2 className="text-base font-medium text-[#111318]">
                    Assigned Work &amp; Practical Index
                  </h2>
                  <p className="text-xs text-[#6b7280]">
                    Submit PDFs and track batch deadlines in My Work &amp; PDFs
                  </p>
                </div>
              </div>
              <Badge variant="success">Active</Badge>
            </div>
            <div className="rounded-[18px] bg-[#f7f8fa] p-5 ring-1 ring-black/[0.04]">
              <p className="text-sm font-medium text-[#111318]">
                Ready to view and upload PDF submissions
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">
                Open your coursework board to view published theory assignments and batch-specific practical journals.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href="/student/work"
                  className="inline-flex items-center gap-2 rounded-full bg-[#1a1b1e] px-4 py-2 text-xs font-medium text-white hover:bg-[#2d2f34]"
                >
                  Open My Work &amp; PDFs
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/student/index"
                  className="inline-flex items-center gap-2 rounded-full border border-[#e2e5ec] bg-white px-4 py-2 text-xs font-medium text-[#111318] hover:bg-[#f2f3f6]"
                >
                  View Practical Index
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function StudentWorkspacePage() {
  return (
    <Suspense fallback={<LoadingState label="Loading student workspace..." />}>
      <StudentWorkspaceContent />
    </Suspense>
  );
}
