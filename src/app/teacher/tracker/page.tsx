import { Suspense } from "react";
import { LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { BatchTracker } from "@/components/teacher/batch-tracker";
import { requireServerRole } from "@/lib/auth/session";
import { loadTeacherBatchTrackerContext } from "@/lib/data/tracker-store";

async function TeacherTrackerContent() {
  const session = await requireServerRole(["teacher", "hod"]);
  const context = await loadTeacherBatchTrackerContext(session.uid);

  return (
    <AppShell session={session} activePortal="teacher">
      <div className="space-y-5">
        <div>
          <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
            Batch Completion Tracker
          </h1>
          <p className="mt-0.5 text-sm text-[#6b7280]">
            Check completion per department, semester, subject, and batch,
            filter missing submissions against deadlines, and jump directly to a
            student&apos;s journal.
          </p>
        </div>

        <BatchTracker context={context} />
      </div>
    </AppShell>
  );
}

export default function TeacherTrackerPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl p-6">
          <LoadingState label="Loading batch tracker..." />
        </div>
      }
    >
      <TeacherTrackerContent />
    </Suspense>
  );
}
