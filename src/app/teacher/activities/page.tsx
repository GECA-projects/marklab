import { Suspense } from "react";
import { LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { ActivitiesManager } from "@/components/teacher/activities-manager";
import { requireServerRole } from "@/lib/auth/session";
import { loadTeacherPublishingContext } from "@/lib/data/activity-store";

async function TeacherActivitiesContent() {
  const session = await requireServerRole(["teacher", "hod"]);
  const context = await loadTeacherPublishingContext(session.uid);

  return (
    <AppShell session={session} activePortal="teacher">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
              Assignments &amp; Practicals
            </h1>
            <p className="mt-0.5 text-sm text-[#6b7280]">
              Publish theory assignments or master practicals with per-batch dates, and open submitted PDFs.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[#1a1b1e] px-5 py-2.5 text-xs font-medium text-white shadow-xs">
            {context.activities.length} Active Item
            {context.activities.length === 1 ? "" : "s"}
          </span>
        </div>

        <ActivitiesManager context={context} />
      </div>
    </AppShell>
  );
}

export default function TeacherActivitiesPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading coursework publisher..." />}>
      <TeacherActivitiesContent />
    </Suspense>
  );
}
