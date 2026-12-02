import { Suspense } from "react";
import { BookOpenCheck, CalendarClock } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { EmptyState, LoadingState } from "@/components/feedback/state-views";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireServerRole } from "@/lib/auth/session";

async function TeacherWorkspaceContent() {
  const session = await requireServerRole(["teacher", "hod"]);
  const teacherMemberships = session.memberships.filter(
    (m) => m.roles.includes("teacher") || m.roles.includes("hod"),
  );

  return (
    <AppShell session={session} activePortal="teacher">
      <div className="space-y-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Faculty Workspace
            </h1>
            <p className="text-sm text-slate-600">
              Scoped to your verified department, year groups, and batch allocations.
            </p>
          </div>
          <Badge variant="navy">Phase 1 · Role Shell</Badge>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <BookOpenCheck className="h-4 w-4 text-[#1e3a5f]" />
              <CardTitle>Your Department &amp; Year Scope</CardTitle>
            </div>
            <CardDescription>
              Teaching allocations and subject offerings will be configured in Phase 2.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {teacherMemberships.length === 0 ? (
              <EmptyState
                title="No faculty membership active"
                description="Ask your department administrator to assign your faculty membership."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {teacherMemberships.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {m.departmentName ?? m.departmentId}
                      </p>
                      <div className="flex gap-1">
                        {m.roles.map((role) => (
                          <Badge key={role} variant="indigo">
                            {role.toUpperCase()}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <dl className="mt-3 space-y-1 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <dt>Institution</dt>
                        <dd className="font-medium text-slate-800">
                          {m.tenantShortCode ?? m.tenantId}
                        </dd>
                      </div>
                      {m.yearLevels && m.yearLevels.length > 0 ? (
                        <div className="flex justify-between">
                          <dt>Assigned Years</dt>
                          <dd className="font-medium text-slate-800">
                            {m.yearLevels.join(", ")}
                          </dd>
                        </div>
                      ) : null}
                      {m.classLabel ? (
                        <div className="flex justify-between">
                          <dt>Class Scope</dt>
                          <dd className="font-medium text-slate-800">
                            {m.classLabel}
                          </dd>
                        </div>
                      ) : null}
                      {m.batchLabel ? (
                        <div className="flex justify-between">
                          <dt>Batch Scope</dt>
                          <dd className="font-medium text-slate-800">
                            {m.batchLabel}
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-[#1e3a5f]" />
              <CardTitle>Theory Assignments &amp; Practical Journals</CardTitle>
            </div>
            <CardDescription>
              Publishing, PDF review, and signature setup arrive in Phases 3 and 4.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              title="Ready for Phase 2 & 3 setup"
              description="Once subject offerings and allocations are configured in Phase 2, your assigned classes and batch practicals will appear here."
            />
          </CardContent>
        </Card>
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
