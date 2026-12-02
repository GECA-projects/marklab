import { Suspense } from "react";
import { Building2, Layers, Users } from "lucide-react";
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
import { getAdminDb } from "@/lib/firebase/admin";
import type { Department, Membership, Tenant, UserProfile } from "@/types/domain";

async function AdminOverviewContent() {
  const session = await requireServerRole(["admin"]);
  const db = getAdminDb();

  const [tenantsSnap, departmentsSnap, usersSnap, membershipsSnap] =
    await Promise.all([
      db.collection("tenants").get(),
      db.collection("departments").get(),
      db.collection("users").get(),
      db.collection("memberships").get(),
    ]);

  const tenants = tenantsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as Tenant,
  );
  const departments = departmentsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as Department,
  );
  const usersMap = new Map(
    usersSnap.docs.map((d) => [d.id, d.data() as UserProfile]),
  );
  const memberships = membershipsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as Membership,
  );

  return (
    <AppShell session={session} activePortal="admin">
      <div className="space-y-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Platform Administration
            </h1>
            <p className="text-sm text-slate-600">
              Phase 1 tenant skeleton and verified membership roster.
            </p>
          </div>
          <Badge variant="indigo">Phase 1 · Tenant Foundation</Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-600">
                Institutions
              </CardTitle>
              <Building2 className="h-4 w-4 text-[#1e3a5f]" />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold text-slate-900">
                {tenants.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Seeded active tenant records
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-600">
                Departments
              </CardTitle>
              <Layers className="h-4 w-4 text-[#1e3a5f]" />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold text-slate-900">
                {departments.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Data-driven department scopes
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-600">
                Active Users
              </CardTitle>
              <Users className="h-4 w-4 text-[#1e3a5f]" />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold text-slate-900">
                {usersSnap.size}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Provisioned Firebase + Firestore accounts
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Seeded Tenant &amp; Department</CardTitle>
              <CardDescription>
                College and department management UI will be added in Phase 2.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {tenants.length === 0 ? (
                <EmptyState
                  title="No tenants found"
                  description="Run the Phase 1 seed script to initialize the GECA tenant."
                />
              ) : (
                tenants.map((tenant) => (
                  <div
                    key={tenant.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {tenant.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          Code: {tenant.shortCode} · ID: {tenant.id}
                        </p>
                      </div>
                      <Badge variant="success">{tenant.status}</Badge>
                    </div>
                    <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-2.5">
                      {departments
                        .filter((d) => d.tenantId === tenant.id)
                        .map((dept) => (
                          <div
                            key={dept.id}
                            className="flex items-center justify-between text-xs text-slate-700"
                          >
                            <span>
                              {dept.name} ({dept.shortCode})
                            </span>
                            {dept.emailDeptCode ? (
                              <span className="font-mono text-slate-500">
                                roll code: {dept.emailDeptCode}
                              </span>
                            ) : null}
                          </div>
                        ))}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Active Memberships</CardTitle>
              <CardDescription>
                Server-verified role assignments enforced on every request.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {memberships.length === 0 ? (
                <EmptyState
                  title="No memberships found"
                  description="Run npm run seed after configuring Firebase Admin credentials."
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {memberships.map((m) => {
                    const user = usersMap.get(m.userId);
                    return (
                      <div
                        key={m.id}
                        className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {user?.displayName ?? m.userId}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {user?.email ?? "—"}
                            {m.classLabel ? ` · ${m.classLabel}` : ""}
                            {m.batchLabel ? ` · ${m.batchLabel}` : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-1">
                          {user?.isSuperAdmin ? (
                            <Badge variant="navy">super-admin</Badge>
                          ) : null}
                          {m.roles.map((r) => (
                            <Badge key={r} variant="default">
                              {r}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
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
