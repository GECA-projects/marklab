import { Suspense } from "react";
import { LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { CertificationConsole } from "@/components/certification/certification-console";
import { requireServerRole } from "@/lib/auth/session";
import { loadCertificationWorkspaceContext } from "@/lib/data/certification-store";

async function PaPortalContent() {
  const session = await requireServerRole(["pa"]);
  const context = await loadCertificationWorkspaceContext(session);

  return (
    <AppShell session={session} activePortal="pa">
      <div className="space-y-5">
        <div>
          <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
            Final Practical Index Certification
          </h1>
          <p className="mt-0.5 text-sm text-[#6b7280]">
            Delegated HOD final certification workspace — verify 100%
            completed practical indexes or flag incomplete student work back to
            the batch teacher.
          </p>
        </div>

        <CertificationConsole context={context} mode="pa" />
      </div>
    </AppShell>
  );
}

export default function PaPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl p-6">
          <LoadingState label="Loading PA certification workspace..." />
        </div>
      }
    >
      <PaPortalContent />
    </Suspense>
  );
}
