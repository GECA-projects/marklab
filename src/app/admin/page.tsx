import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  ClipboardCheck,
  FileCheck2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { MembershipDonut } from "@/components/dashboard/membership-donut";
import { EmptyState, LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { IconBadge } from "@/components/ui/icon-badge";
import { requireServerRole } from "@/lib/auth/session";
import { loadAdminOverviewMetrics } from "@/lib/data/certification-store";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

async function AdminOverviewContent() {
  const session = await requireServerRole(["admin"]);
  const { tenants, departments, users, memberships, counts } =
    await loadAdminOverviewMetrics();

  const usersMap = new Map(users.map((u) => [u.uid, u]));
  const facultyCount = counts.facultyCount;
  const studentCount = counts.studentCount;
  const paCount = counts.paCount;
  const activeUsersCount = counts.activeUsers;

  const avatarUsers = users.slice(0, 3);

  return (
    <AppShell session={session} activePortal="admin">
      <div className="space-y-5">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
              Platform Administration
            </h1>
            <p className="mt-0.5 text-sm text-[#6b7280]">
              Real-time overview across GECA IT accounts, coursework submissions,
              and certified practical indexes.
            </p>
          </div>
          <Link
            href="/admin/certifications"
            className="inline-flex items-center gap-2 rounded-full bg-[#1a1b1e] px-5 py-2.5 text-xs font-medium text-white shadow-xs hover:bg-[#2d2f34]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#16b33e]" />
            <span>{counts.certifiedIndexes} Certified Indexes</span>
          </Link>
        </div>

        {/* Top 3 KPI Bento Row */}
        <div className="grid gap-4 md:grid-cols-3">
          {/* Card 1: Green */}
          <div className="bento-card flex flex-col justify-between p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge tone="green">
                  <Building2 className="h-4 w-4" />
                </IconBadge>
                <div className="text-sm font-medium leading-tight text-[#111318]">
                  Active
                  <br />
                  Institutions
                </div>
              </div>
              <Link
                href="/admin/structure"
                aria-label="Open Academic Setup"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f2f3f6] text-[#374151] transition-colors hover:bg-[#e5e7ec]"
              >
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-5 flex items-baseline gap-2">
              <span className="text-[38px] font-medium leading-none tracking-[-0.03em] tabular-nums text-[#111318]">
                {tenants.length}
              </span>
              <span className="text-xs font-medium text-[#16b33e]">
                {departments.length} dept · {counts.publishedActivities} activities
              </span>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#f0f1f5] pt-3.5 text-xs text-[#6b7280]">
              <span>Data-driven tenant scope</span>
              <span className="rounded-full border border-[#e6e8ee] bg-white px-3 py-1 font-medium text-[#111318]">
                {tenants[0]?.shortCode ?? "GECA"}
              </span>
            </div>
          </div>

          {/* Card 2: Blue */}
          <div className="bento-card flex flex-col justify-between p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge tone="blue">
                  <ClipboardCheck className="h-4 w-4" />
                </IconBadge>
                <div className="text-sm font-medium leading-tight text-[#111318]">
                  Submissions &amp;
                  <br />
                  Approvals
                </div>
              </div>
              <Link
                href="/admin/certifications"
                aria-label="Open Certifications"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f2f3f6] text-[#374151] transition-colors hover:bg-[#e5e7ec]"
              >
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-5 flex items-baseline gap-2">
              <span className="text-[38px] font-medium leading-none tracking-[-0.03em] tabular-nums text-[#111318]">
                {counts.completedSubmissions}
              </span>
              <span className="text-xs font-medium text-[#146ef5]">
                Completed · {counts.pendingSubmissions} pending
              </span>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#f0f1f5] pt-3.5 text-xs text-[#6b7280]">
              <span>
                {counts.totalSubmissions} total ·{" "}
                {counts.needsCorrectionSubmissions} corrections
              </span>
              <span className="rounded-full border border-[#e6e8ee] bg-white px-3 py-1 font-medium text-[#111318]">
                {counts.activeDelegations} PA del
              </span>
            </div>
          </div>

          {/* Card 3: Pink */}
          <div className="bento-card flex flex-col justify-between p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge tone="pink">
                  <Users className="h-4 w-4" />
                </IconBadge>
                <div className="text-sm font-medium leading-tight text-[#111318]">
                  Students &amp;
                  <br />
                  Faculty
                </div>
              </div>
              <Link
                href="/admin/users"
                aria-label="Open Users & Roster"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f2f3f6] text-[#374151] transition-colors hover:bg-[#e5e7ec]"
              >
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-5 flex items-baseline gap-2">
              <span className="text-[38px] font-medium leading-none tracking-[-0.03em] tabular-nums text-[#111318]">
                {activeUsersCount}
              </span>
              <span className="text-xs font-medium text-[#f62a7c]">
                {studentCount} students · {facultyCount} faculty
              </span>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#f0f1f5] pt-3.5 text-xs text-[#6b7280]">
              <span>
                {counts.pendingFacultyRequests} pending faculty onboarding
              </span>
              <div className="flex -space-x-2">
                {avatarUsers.map((u, idx) => (
                  <span
                    key={u.uid}
                    title={u.displayName}
                    className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-[10px] font-semibold text-white ${
                      idx === 0
                        ? "bg-[#1a1b1e]"
                        : idx === 1
                          ? "bg-[#146ef5]"
                          : "bg-[#f62a7c]"
                    }`}
                  >
                    {getInitials(u.displayName)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Live Database Coursework Breakdown Bar */}
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            {
              label: "Pending Review",
              value: counts.pendingSubmissions,
              tone: "text-[#146ef5]",
            },
            {
              label: "Corrections Requested",
              value: counts.needsCorrectionSubmissions,
              tone: "text-amber-700",
            },
            {
              label: "Completed Approvals",
              value: counts.completedSubmissions,
              tone: "text-[#16b33e]",
            },
            {
              label: "HOD Certified Indexes",
              value: counts.certifiedIndexes,
              tone: "text-[#111318]",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="bento-card flex items-center justify-between px-5 py-4"
            >
              <div>
                <p className="text-xs text-[#6b7280]">{stat.label}</p>
                <p
                  className={`mt-1 text-2xl font-medium tabular-nums ${stat.tone}`}
                >
                  {stat.value}
                </p>
              </div>
              <FileCheck2 className="h-4 w-4 text-[#9ca3af]" />
            </div>
          ))}
        </div>

        {/* Bottom Bento Row */}
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Membership Distribution Donut (4 cols) */}
          <div className="bento-card p-6 lg:col-span-5">
            <div className="flex items-center justify-between pb-4">
              <div>
                <h2 className="text-base font-medium tracking-[-0.015em] text-[#111318]">
                  Role Distribution
                </h2>
                <p className="text-xs text-[#6b7280]">
                  Computed from live Firestore memberships
                </p>
              </div>
              <span className="inline-flex h-8 items-center rounded-full bg-[#f2f3f6] px-3 text-xs font-medium text-[#374151]">
                {departments[0]?.shortCode ?? "IT"}
              </span>
            </div>

            <MembershipDonut
              total={memberships.length}
              centerLabel="memberships"
              segments={[
                {
                  label: "Faculty & HOD",
                  count: facultyCount,
                  color: "#16b33e",
                  hatchClass: "hatch-green",
                },
                {
                  label: "Students",
                  count: studentCount,
                  color: "#146ef5",
                  hatchClass: "hatch-blue",
                },
                {
                  label: "Delegated PA",
                  count: paCount,
                  color: "#f62a7c",
                  hatchClass: "hatch-pink",
                },
              ]}
            />
          </div>

          {/* Seeded Directory & Tenant Structure (7 cols) */}
          <div className="bento-card flex flex-col justify-between p-6 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
                <div>
                  <h2 className="text-base font-medium tracking-[-0.015em] text-[#111318]">
                    Institution &amp; Account Roster
                  </h2>
                  <p className="text-xs text-[#6b7280]">
                    Phase 2 adds no-code creation for classes, batches, and allocations.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16b33e]/10 px-3 py-1 text-xs font-medium text-[#128a30]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Firestore Rules Active
                </span>
              </div>

              {/* Tenant Card Strip */}
              {tenants.length === 0 ? (
                <EmptyState
                  title="No tenants found"
                  description="Run npm run seed to initialize GECA and the IT department."
                />
              ) : (
                <div className="mb-4 space-y-2.5">
                  {tenants.map((tenant) => (
                    <div
                      key={tenant.id}
                      className="rounded-[16px] bg-[#f7f8fa] p-4 ring-1 ring-black/[0.04]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-[#111318]">
                            {tenant.name}
                          </p>
                          <p className="text-xs text-[#6b7280]">
                            Tenant ID: <span className="font-mono">{tenant.id}</span> · Code:{" "}
                            {tenant.shortCode}
                          </p>
                        </div>
                        <Badge variant="success">{tenant.status}</Badge>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2 border-t border-[#e6e8ee] pt-3">
                        {departments
                          .filter((d) => d.tenantId === tenant.id)
                          .map((dept) => (
                            <span
                              key={dept.id}
                              className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-medium text-[#111318] ring-1 ring-black/[0.06]"
                            >
                              <span className="h-2 w-2 rounded-full bg-[#146ef5]" />
                              {dept.name} ({dept.shortCode})
                              {dept.emailDeptCode ? (
                                <span className="font-mono text-[#6b7280]">
                                  · {dept.emailDeptCode}
                                </span>
                              ) : null}
                            </span>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Roster List */}
              {memberships.length === 0 ? (
                <EmptyState
                  title="No memberships found"
                  description="Run npm run seed to provision demo admin, faculty, and student accounts."
                />
              ) : (
                <div className="divide-y divide-[#f0f1f5]">
                  {memberships.map((m) => {
                    const user = usersMap.get(m.userId);
                    return (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f2f3f6] text-xs font-semibold text-[#111318]">
                            {getInitials(user?.displayName ?? m.userId)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#111318]">
                              {user?.displayName ?? m.userId}
                            </p>
                            <p className="truncate text-xs text-[#6b7280]">
                              {user?.email ?? "—"}
                              {m.classLabel ? ` · ${m.classLabel}` : ""}
                              {m.batchLabel ? ` · ${m.batchLabel}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap gap-1.5">
                          {user?.isSuperAdmin ? (
                            <Badge variant="navy">super-admin</Badge>
                          ) : null}
                          {m.roles.map((r) => (
                            <Badge
                              key={r}
                              variant={
                                r === "student"
                                  ? "indigo"
                                  : r === "teacher" || r === "hod"
                                    ? "success"
                                    : "pink"
                              }
                            >
                              {r}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading admin workspace..." />}>
      <AdminOverviewContent />
    </Suspense>
  );
}
