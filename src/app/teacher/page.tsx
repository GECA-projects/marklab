import { Suspense } from "react";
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

async function TeacherWorkspaceContent() {
  const session = await requireServerRole(["teacher", "hod"]);
  const teacherMemberships = session.memberships.filter(
    (m) => m.roles.includes("teacher") || m.roles.includes("hod"),
  );

  const primary = teacherMemberships[0];
  const years = Array.from(
    new Set(teacherMemberships.flatMap((m) => m.yearLevels ?? [])),
  );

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
              Scoped strictly to your assigned department, year groups, and batches.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[#1a1b1e] px-5 py-2.5 text-xs font-medium text-white shadow-xs">
            Phase 1 · Faculty Scope
          </span>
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
                  Department
                  <br />
                  Scope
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
                {primary?.departmentShortCode ?? "IT"}
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">
                {primary?.departmentName ?? "Information Technology"}
              </p>
            </div>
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
                {years.length > 0 ? years.join(", ") : "Pending"}
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">
                {primary?.classLabel ?? "Configured in Phase 2 allocations"}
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
                  Batch
                  <br />
                  Coverage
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
                {primary?.batchLabel ?? "All Assigned"}
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">
                Subject-wise theory &amp; practical split in Phase 2
              </p>
            </div>
          </div>
        </div>

        {/* Detail Cards */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="bento-card p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-medium text-[#111318]">
                  Verified Faculty Memberships
                </h2>
                <p className="text-xs text-[#6b7280]">
                  Active institutional roles attached to your account
                </p>
              </div>
            </div>
            {teacherMemberships.length === 0 ? (
              <EmptyState
                title="No faculty membership active"
                description="Ask your department administrator to assign your faculty membership."
              />
            ) : (
              <div className="space-y-3">
                {teacherMemberships.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-[16px] bg-[#f7f8fa] p-4 ring-1 ring-black/[0.04]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-[#111318]">
                        {m.tenantShortCode ?? m.tenantId} ·{" "}
                        {m.departmentName ?? m.departmentId}
                      </p>
                      <div className="flex gap-1.5">
                        {m.roles.map((role) => (
                          <Badge key={role} variant="indigo">
                            {role.toUpperCase()}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-[#6b7280]">
                      {m.yearLevels?.length ? (
                        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-black/[0.05]">
                          Years: {m.yearLevels.join(", ")}
                        </span>
                      ) : null}
                      {m.classLabel ? (
                        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-black/[0.05]">
                          Classes: {m.classLabel}
                        </span>
                      ) : null}
                      {m.batchLabel ? (
                        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-black/[0.05]">
                          Batches: {m.batchLabel}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bento-card p-6">
            <div className="mb-4 flex items-center gap-2.5">
              <CalendarClock className="h-4 w-4 text-[#146ef5]" />
              <div>
                <h2 className="text-base font-medium text-[#111318]">
                  Theory Assignments &amp; Practical Journals
                </h2>
                <p className="text-xs text-[#6b7280]">
                  Publishing, PDF review, and My Signature unlock in Phases 3–4
                </p>
              </div>
            </div>
            <EmptyState
              title="Ready for Phase 2 & 3 setup"
              description="Once subject offerings and allocations are configured in Phase 2, your assigned classes and batch practicals will appear here."
            />
          </div>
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
