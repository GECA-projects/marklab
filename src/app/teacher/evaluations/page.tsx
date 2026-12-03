import { Suspense } from "react";
import { LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { EvaluationsManager } from "@/components/teacher/evaluations-manager";
import { requireServerRole } from "@/lib/auth/session";
import { loadTeacherEvaluationContext } from "@/lib/data/evaluation-store";

async function TeacherEvaluationsContent({
  initialView,
  initialIndexKey,
}: {
  initialView: "queue" | "index";
  initialIndexKey: string;
}) {
  const session = await requireServerRole(["teacher", "hod"]);
  const context = await loadTeacherEvaluationContext(session.uid);

  return (
    <AppShell session={session} activePortal="teacher">
      <div className="space-y-5">
        <div>
          <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
            Evaluate Submissions &amp; Practical Index
          </h1>
          <p className="mt-0.5 text-sm text-[#6b7280]">
            Review student PDFs within your assigned subjects and batches,
            request corrections, or approve practicals with your saved
            signature.
          </p>
        </div>

        <EvaluationsManager
          context={context}
          initialView={initialView}
          initialIndexKey={initialIndexKey}
        />
      </div>
    </AppShell>
  );
}

export default async function TeacherEvaluationsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; key?: string }>;
}) {
  const params = await searchParams;
  const initialView = params.view === "index" ? "index" : "queue";
  const initialIndexKey = params.key ?? "";

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl p-6">
          <LoadingState label="Loading evaluation queue..." />
        </div>
      }
    >
      <TeacherEvaluationsContent
        initialView={initialView}
        initialIndexKey={initialIndexKey}
      />
    </Suspense>
  );
}
