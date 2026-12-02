import { Suspense } from "react";
import { AllocationsManager } from "@/components/admin/allocations-manager";
import { LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { requireServerRole } from "@/lib/auth/session";
import { loadAcademicSnapshot } from "@/lib/data/academic-store";

async function AdminAllocationsContent() {
  const session = await requireServerRole(["admin"]);
  const snapshot = await loadAcademicSnapshot();

  return (
    <AppShell session={session} activePortal="admin">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
              Teaching Allocations &amp; Enrollments
            </h1>
            <p className="mt-0.5 text-sm text-[#6b7280]">
              Assign faculty by offering, theory/practical component, and batch scope, and enroll students.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[#1a1b1e] px-5 py-2.5 text-xs font-medium text-white shadow-xs">
            {snapshot.teachingAllocations.length} Allocations
          </span>
        </div>

        <AllocationsManager snapshot={snapshot} />
      </div>
    </AppShell>
  );
}

export default function AdminAllocationsPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading allocations..." />}>
      <AdminAllocationsContent />
    </Suspense>
  );
}
