import { Suspense } from "react";
import { UsersManager } from "@/components/admin/users-manager";
import { LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { requireServerRole } from "@/lib/auth/session";
import { loadAcademicSnapshot } from "@/lib/data/academic-store";

async function AdminUsersContent() {
  const session = await requireServerRole(["admin"]);
  const snapshot = await loadAcademicSnapshot();

  return (
    <AppShell session={session} activePortal="admin">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
              Users &amp; Roster
            </h1>
            <p className="mt-0.5 text-sm text-[#6b7280]">
              Create or assign faculty, HOD, student, and PA accounts with department and year scopes.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[#1a1b1e] px-5 py-2.5 text-xs font-medium text-white shadow-xs">
            {snapshot.users.length} Provisioned Users
          </span>
        </div>

        <UsersManager snapshot={snapshot} />
      </div>
    </AppShell>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading user roster..." />}>
      <AdminUsersContent />
    </Suspense>
  );
}
