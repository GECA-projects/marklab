import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpenCheck,
  Building2,
  CalendarClock,
  Layers,
} from "lucide-react";
import { EmptyState, LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { IconBadge } from "@/components/ui/icon-badge";
import { requireServerRole } from "@/lib/auth/session";
import { loadTeacherScopedOfferings } from "@/lib/data/academic-store";

async function TeacherWorkspaceContent() {
  const session = await requireServerRole(["teacher", "hod"]);
  const teacherMemberships = session.memberships.filter(
    (m) => m.roles.includes("teacher") || m.roles.includes("hod"),
  );
  const scopedOfferings = await loadTeacherScopedOfferings(session.uid);

  const primary = teacherMemberships[0];
  const years = Array.from(
    new Set(teacherMemberships.flatMap((m) => m.yearLevels ?? [])),
  );

  const theoryCount = scopedOfferings.filter(
    (o) => o.allocation.component === "theory",
  ).length;
  const practicalCount = scopedOfferings.filter(
    (o) => o.allocation.component === "practical",
  ).length;

  return (
    <AppShell session={session} activePortal="teacher">
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
              Faculty Workspace
            </h1>
            <p className="mt-0.5 text-sm text-[#6b7280]">
              Only subject offerings and batch scopes allocated to you appear here.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/teacher/tracker"
              className="inline-flex items-center gap-2 rounded-full border border-[#e2e5ec] bg-white px-4 py-2.5 text-xs font-medium text-[#111318] transition-colors hover:bg-[#f2f3f6]"
            >
              <span>Batch Tracker</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/teacher/evaluations"
              className="inline-flex items-center gap-2 rounded-full border border-[#e2e5ec] bg-white px-4 py-2.5 text-xs font-medium text-[#111318] transition-colors hover:bg-[#f2f3f6]"
            >
              <span>Evaluate &amp; Approve Index</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/teacher/activities"
              className="inline-flex items-center gap-2 rounded-full bg-[#1a1b1e] px-5 py-2.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#2d2f34]"
            >
              <span>
                {scopedOfferings.length} Assigned Offering
                {scopedOfferings.length === 1 ? "" : "s"} · Publish Work
              </span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* 3 KPI Scope Cards */}
        <div className="grid gap-4 md:grid-cols-3">
          <div className="bento-card flex flex-col justify-between p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge tone="green">
                  <Building2 className="h-4 w-4" />
                </IconBadge>
                <div className="text-sm font-medium leading-tight text-[#111318]">
                  Assigned
                  <br />
                  Offerings
                </div>
              </div>
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f2f3f6] text-[#374151]"
              >
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-5 flex items-baseline gap-2">
              <span className="text-[36px] font-medium leading-none tracking-[-0.03em] tabular-nums text-[#111318]">
                {scopedOfferings.length}
              </span>
              <span className="text-xs font-medium text-[#16b33e]">
                {theoryCount} theory · {practicalCount} practical
              </span>
            </div>
            <p className="mt-4 border-t border-[#f0f1f5] pt-3 text-xs text-[#6b7280]">
              {primary?.departmentName ?? "Information Technology"}
            </p>
          </div>

          <div className="bento-card flex flex-col justify-between p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge tone="blue">
                  <Layers className="h-4 w-4" />
                </IconBadge>
                <div className="text-sm font-medium leading-tight text-[#111318]">
                  Assigned
                  <br />
                  Year Groups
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
                {years.length > 0 ? years.join(", ") : "All Years"}
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">
                {primary?.classLabel ?? "Configured via Admin Allocations"}
              </p>
            </div>
          </div>

          <div className="bento-card flex flex-col justify-between p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge tone="pink">
                  <BookOpenCheck className="h-4 w-4" />
                </IconBadge>
                <div className="text-sm font-medium leading-tight text-[#111318]">
                  Strict
                  <br />
                  Access Scope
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
                {practicalCount > 0 && theoryCount === 0
                  ? "Practical Only"
                  : theoryCount > 0 && practicalCount === 0
                    ? "Theory Only"
                    : "Theory & Practical"}
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">
                Theory and practical permissions are isolated
              </p>
            </div>
          </div>
        </div>

        {/* Allocated Subject Offerings */}
        <div className="bento-card p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <CalendarClock className="h-4 w-4 text-[#146ef5]" />
              <div>
                <h2 className="text-base font-medium text-[#111318]">
                  My Teaching Allocations
                </h2>
                <p className="text-xs text-[#6b7280]">
                  Subject offerings, class/batch scopes, and enrolled student counts
                </p>
              </div>
            </div>
            <Badge variant="indigo">Phase 2 · Live Allocations</Badge>
          </div>

          {scopedOfferings.length === 0 ? (
            <EmptyState
              title="No subject offerings allocated yet"
              description="Ask an administrator to allocate your subject offerings and batches in Admin → Allocations."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {scopedOfferings.map((item) => (
                <div
                  key={item.allocation.id}
                  className="rounded-[18px] bg-[#f7f8fa] p-4 ring-1 ring-black/[0.04]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono text-[#6b7280]">
                        {item.subject.code} · {item.academicSession.name}
                      </p>
                      <h3 className="mt-0.5 text-base font-medium text-[#111318]">
                        {item.subject.name}
                      </h3>
                    </div>
                    <Badge
                      variant={
                        item.allocation.component === "theory"
                          ? "indigo"
                          : "success"
                      }
                    >
                      {item.allocation.component}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-[#4b5563]">
                    <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-black/[0.05]">
                      {item.academicClass.name} ({item.academicClass.semesterLabel})
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-black/[0.05]">
                      {item.allocation.batchIds.length > 0
                        ? item.batches.map((b) => b.name).join(", ")
                        : "Entire Class"}
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-black/[0.05]">
                      {item.enrolledStudentCount} enrolled student
                      {item.enrolledStudentCount === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export default function TeacherWorkspacePage() {
  return (
    <Suspense fallback={<LoadingState label="Loading faculty workspace..." />}>
      <TeacherWorkspaceContent />
    </Suspense>
  );
}
