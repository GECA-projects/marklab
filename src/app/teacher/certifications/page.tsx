import { Suspense } from "react";
import { LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { CertificationConsole } from "@/components/certification/certification-console";
import { requireServerRole } from "@/lib/auth/session";
import { loadCertificationWorkspaceContext } from "@/lib/data/certification-store";

async function HodCertificationsContent() {
  const session = await requireServerRole(["hod"]);
  const context = await loadCertificationWorkspaceContext(session);

  return (
    <AppShell session={session} activePortal="teacher">
      <div className="space-y-5">
        <div>
          <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
            HOD Practical Index Certification &amp; Delegation
          </h1>
          <p className="mt-0.5 text-sm text-[#6b7280]">
            Manage your department HOD certification signature, delegate final
            signing to a PA, verify 100% completion, and issue certified index
            PDFs.
          </p>
        </div>

        <CertificationConsole context={context} mode="hod" />
      </div>
    </AppShell>
  );
}

export default function HodCertificationsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl p-6">
          <LoadingState label="Loading certification console..." />
        </div>
      }
    >
      <HodCertificationsContent />
    </Suspense>
  );
}
