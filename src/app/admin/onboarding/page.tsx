import { Suspense } from "react";
import { LoadingState } from "@/components/feedback/state-views";
import {
  OnboardingQueue,
  type EnrichedOnboardingRequest,
} from "@/components/hod/onboarding-queue";
import { AppShell } from "@/components/layout/app-shell";
import { requireServerRole } from "@/lib/auth/session";
import { cachedAsync } from "@/lib/cache/server-cache";
import { loadAcademicSnapshot } from "@/lib/data/academic-store";
import { getAdminDb } from "@/lib/firebase/admin";
import type { TeacherOnboardingRequest } from "@/types/domain";

async function AdminOnboardingContent() {
  const session = await requireServerRole(["admin"]);
  const [snapshot, reqDocs] = await Promise.all([
    loadAcademicSnapshot(),
    cachedAsync("onboarding-requests", 30_000, async () => {
      const snap = await getAdminDb().collection("teacherOnboardingRequests").get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as TeacherOnboardingRequest);
    }),
  ]);

  const deptMap = new Map(snapshot.departments.map((d) => [d.id, d]));
  const offMap = new Map(snapshot.subjectOfferings.map((o) => [o.id, o]));
  const clsMap = new Map(snapshot.classes.map((c) => [c.id, c]));
  const subjMap = new Map(snapshot.subjects.map((s) => [s.id, s]));

  const requests: EnrichedOnboardingRequest[] = [...reqDocs]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((r) => {
      const dept = deptMap.get(r.departmentId);
      const selectionLabels = r.selections.map((sel) => {
        const off = offMap.get(sel.subjectOfferingId);
        const cls = off ? clsMap.get(off.classId) : undefined;
        const subj = off ? subjMap.get(off.subjectId) : undefined;
        return `${cls?.name ?? "Class"} · ${subj?.shortName ?? sel.subjectOfferingId} (${sel.component})`;
      });
      return {
        ...r,
        departmentName: dept ? `${dept.name} (${dept.shortCode})` : r.departmentId,
        selectionLabels,
      };
    });

  return (
    <AppShell session={session} activePortal="admin">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
              Faculty Onboarding Queue
            </h1>
            <p className="mt-0.5 text-sm text-[#6b7280]">
              Super-Admin oversight across all department faculty requests.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[#1a1b1e] px-5 py-2.5 text-xs font-medium text-white shadow-xs">
            {requests.filter((r) => r.status === "pending").length} Pending
          </span>
        </div>

        <OnboardingQueue requests={requests} />
      </div>
    </AppShell>
  );
}

export default function AdminOnboardingPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading faculty requests..." />}>
      <AdminOnboardingContent />
    </Suspense>
  );
}
