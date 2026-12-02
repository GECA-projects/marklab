import { Suspense } from "react";
import { FileCheck2, GraduationCap } from "lucide-react";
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

async function StudentWorkspaceContent() {
  const session = await requireServerRole(["student"]);
  const studentMemberships = session.memberships.filter((m) =>
    m.roles.includes("student"),
  );

  return (
    <AppShell session={session} activePortal="student">
      <div className="space-y-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Student Workspace
            </h1>
            <p className="text-sm text-slate-600">
              View your verified class, batch, theory assignments, and practical index.
            </p>
          </div>
          <Badge variant="navy">Phase 1 · Role Shell</Badge>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[#1e3a5f]" />
              <CardTitle>Academic Enrollment</CardTitle>
            </div>
            <CardDescription>
              Your work and deadlines are scoped strictly to your enrolled class and batch.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {studentMemberships.length === 0 ? (
              <EmptyState
                title="No active student enrollment"
                description="Contact your department administrator to verify your class and batch assignment."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {studentMemberships.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {m.classLabel ?? "Assigned Class"}
                      </p>
                      {m.batchLabel ? (
                        <Badge variant="indigo">{m.batchLabel}</Badge>
                      ) : null}
                    </div>
                    <dl className="mt-3 space-y-1 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <dt>Department</dt>
                        <dd className="font-medium text-slate-800">
                          {m.departmentName ?? m.departmentId}
                        </dd>
                      </div>
                      {m.semesterLabel ? (
                        <div className="flex justify-between">
                          <dt>Semester</dt>
                          <dd className="font-medium text-slate-800">
                            {m.semesterLabel}
                          </dd>
                        </div>
                      ) : null}
                      {m.rollNo ? (
                        <div className="flex justify-between">
                          <dt>Roll ID</dt>
                          <dd className="font-mono font-medium text-slate-800">
                            {m.rollNo}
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
              <FileCheck2 className="h-4 w-4 text-[#1e3a5f]" />
              <CardTitle>Assigned Work &amp; Practical Index</CardTitle>
            </div>
            <CardDescription>
              PDF-only submissions and digital practical index tracking arrive in Phases 3 and 4.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              title="No assignments or practicals published yet"
              description="Once faculty publish theory assignments and batch practicals in Phase 3, they will appear here with your batch deadlines."
            />
          </CardContent>
        </Card>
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
