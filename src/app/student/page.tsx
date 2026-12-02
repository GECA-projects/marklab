import { Suspense } from "react";
import {
  ArrowUpRight,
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

async function StudentWorkspaceContent() {
  const session = await requireServerRole(["student"]);
  const studentMemberships = session.memberships.filter((m) =>
    m.roles.includes("student"),
  );
  const primary = studentMemberships[0];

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
              Your verified class, batch deadlines, and practical journal index.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[#1a1b1e] px-5 py-2.5 text-xs font-medium text-white shadow-xs">
            {primary?.classLabel ?? "GECA IT"}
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
                {primary?.classLabel ?? "Unassigned"}
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">
                {primary?.semesterLabel ?? "Semester configured in Phase 2"}
              </p>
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
                {primary?.batchLabel ?? "Pending"}
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">
                {primary?.departmentName ?? "Information Technology"}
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
                {primary?.rollNo ?? "—"}
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">
                {session.email}
              </p>
            </div>
          </div>
        </div>

        {/* Lower Bento Card */}
        <div className="bento-card p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <FileCheck2 className="h-4 w-4 text-[#16b33e]" />
              <div>
                <h2 className="text-base font-medium text-[#111318]">
                  Assigned Work &amp; Practical Index
                </h2>
                <p className="text-xs text-[#6b7280]">
                  PDF-only submissions and digital practical index tracking arrive in Phases 3–4
                </p>
              </div>
            </div>
            <Badge variant="success">Active Enrollment</Badge>
          </div>
          <EmptyState
            title="No assignments or practicals published yet"
            description="Once faculty publish theory assignments and batch practicals in Phase 3, they will appear here with your batch deadlines."
          />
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
