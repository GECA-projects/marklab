import { Suspense } from "react";
import { LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import { CertificationConsole } from "@/components/certification/certification-console";
import { requireServerRole } from "@/lib/auth/session";
import { loadCertificationWorkspaceContext } from "@/lib/data/certification-store";

async function AdminCertificationsContent() {
  const session = await requireServerRole(["admin"]);
  const context = await loadCertificationWorkspaceContext(session);

  return (
    <AppShell session={session} activePortal="admin">
      <div className="space-y-5">
        <div>
          <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
            Practical Index Certifications
          </h1>
          <p className="mt-0.5 text-sm text-[#6b7280]">
            Super-Admin overview of department HOD signatures, PA
            delegations, certified practical indexes, and internal audit logs.
          </p>
        </div>

        <CertificationConsole context={context} mode="admin" />
      </div>
    </AppShell>
  );
}

export default function AdminCertificationsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl p-6">
          <LoadingState label="Loading admin certifications..." />
        </div>
      }
    >
      <AdminCertificationsContent />
    </Suspense>
  );
}
