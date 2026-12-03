import { Suspense } from "react";
import { LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { PracticalIndexBoard } from "@/components/student/practical-index-board";
import { requireServerRole } from "@/lib/auth/session";
import { loadStudentPracticalIndexContext } from "@/lib/data/evaluation-store";

async function StudentIndexContent() {
  const session = await requireServerRole(["student"]);
  const context = await loadStudentPracticalIndexContext(session.uid);

  return (
    <AppShell session={session} activePortal="student">
      <div className="space-y-5">
        <div>
          <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
            Digital Practical Index
          </h1>
          <p className="mt-0.5 text-sm text-[#6b7280]">
            Automatically compiled from teacher-approved practical submissions
            for your enrolled subjects and batch.
          </p>
        </div>

        <PracticalIndexBoard indexes={context.indexes} />
      </div>
    </AppShell>
  );
}

export default function StudentIndexPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl p-6">
          <LoadingState label="Loading practical index..." />
        </div>
      }
    >
      <StudentIndexContent />
    </Suspense>
  );
}
