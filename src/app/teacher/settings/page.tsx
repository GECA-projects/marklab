import { Suspense } from "react";
import { LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import {
  SignatureManager,
  type SignatureProfileView,
} from "@/components/teacher/signature-manager";
import { requireServerRole } from "@/lib/auth/session";
import { getAdminDb } from "@/lib/firebase/admin";
import type { TeacherSignatureProfile } from "@/types/domain";

async function TeacherSettingsContent() {
  const session = await requireServerRole(["teacher", "hod"]);
  const db = getAdminDb();
  const snap = await db
    .collection("teacherSignatureProfiles")
    .doc(session.uid)
    .get();

  let initialProfile: SignatureProfileView | null = null;
  if (snap.exists && snap.data()?.status === "active") {
    const raw = { id: snap.id, ...snap.data() } as TeacherSignatureProfile;
    initialProfile = {
      id: raw.id,
      teacherId: raw.teacherId,
      label: raw.label,
      mode: raw.mode,
      mimeType: raw.mimeType,
      fileName: raw.fileName,
      fileSizeBytes: raw.fileSizeBytes,
      version: raw.version,
      isPrototypeDemo: raw.isPrototypeDemo,
      status: raw.status,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      previewUrl: `/api/files/signature?v=${raw.version}`,
    };
  }

  return (
    <AppShell session={session} activePortal="teacher">
      <div className="space-y-5">
        <div>
          <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
            Teacher Settings · My Signature
          </h1>
          <p className="mt-0.5 text-sm text-[#6b7280]">
            Register and preview your electronic signature once for practical
            index approvals.
          </p>
        </div>

        <SignatureManager
          initialProfile={initialProfile}
          teacherName={session.displayName}
        />
      </div>
    </AppShell>
  );
}

export default function TeacherSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl p-6">
          <LoadingState label="Loading signature settings..." />
        </div>
      }
    >
      <TeacherSettingsContent />
    </Suspense>
  );
}
