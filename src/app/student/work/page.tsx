import { Suspense } from "react";
import { LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { WorkBoard } from "@/components/student/work-board";
import { requireServerRole } from "@/lib/auth/session";
import { loadStudentWorkContext } from "@/lib/data/activity-store";

async function StudentWorkContent() {
  const session = await requireServerRole(["student"]);
  const context = await loadStudentWorkContext(session.uid);

  return (
    <AppShell session={session} activePortal="student">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
              My Work &amp; Submissions
            </h1>
            <p className="mt-0.5 text-sm text-[#6b7280]">
              Assigned theory work and batch-specific practicals (PDF uploads only).
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[#1a1b1e] px-5 py-2.5 text-xs font-medium text-white shadow-xs">
            {context.items.length} Assigned
          </span>
        </div>

        <WorkBoard items={context.items} />
      </div>
    </AppShell>
  );
}

export default function StudentWorkPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading assigned coursework..." />}>
      <StudentWorkContent />
    </Suspense>
  );
}
