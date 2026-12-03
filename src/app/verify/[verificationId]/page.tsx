import { Suspense } from "react";
import Link from "next/link";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { LoadingState } from "@/components/feedback/state-views";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { getAdminDb } from "@/lib/firebase/admin";
import type { Department, IndexCertification } from "@/types/domain";

async function VerifyContent({ verificationId }: { verificationId: string }) {
  const db = getAdminDb();
  const snap = await db
    .collection("indexCertifications")
    .where("verificationId", "==", verificationId)
    .get();

  const cert = snap.docs[0]
    ? ({ id: snap.docs[0].id, ...snap.docs[0].data() } as IndexCertification)
    : null;

  let deptLabel = cert?.departmentId ?? "";
  if (cert) {
    const deptSnap = await db
      .collection("departments")
      .doc(cert.departmentId)
      .get();
    if (deptSnap.exists) {
      const dept = deptSnap.data() as Department;
      deptLabel = `${dept.name} (${dept.shortCode})`;
    }
  }

  return (
    <div className="bento-card w-full max-w-lg p-7 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <IconBadge tone={cert && cert.state === "active" ? "green" : "pink"}>
            {cert && cert.state === "active" ? (
              <ShieldCheck className="h-4 w-4" />
            ) : (
              <ShieldAlert className="h-4 w-4" />
            )}
          </IconBadge>
          <div>
            <h1 className="text-lg font-medium text-[#111318]">
              MarkLab Certification Verification
            </h1>
            <p className="font-mono text-xs text-[#6b7280]">{verificationId}</p>
          </div>
        </div>
        {cert ? (
          <Badge variant={cert.state === "active" ? "success" : "warning"}>
            {cert.state === "active" ? "Verified" : "Superseded"}
          </Badge>
        ) : (
          <Badge variant="destructive">Not Found</Badge>
        )}
      </div>

      {cert ? (
        <div className="rounded-[16px] bg-[#f7f8fa] p-4 ring-1 ring-black/[0.04] space-y-2 text-xs text-[#374151]">
          <div className="flex justify-between">
            <span>Status</span>
            <strong className="text-[#111318]">
              {cert.certifiedDisplayLabel}
            </strong>
          </div>
          <div className="flex justify-between">
            <span>Department</span>
            <strong className="text-[#111318]">{deptLabel}</strong>
          </div>
          <div className="flex justify-between">
            <span>Certification Date</span>
            <strong className="text-[#111318]">{cert.certificationDate}</strong>
          </div>
          <div className="flex justify-between">
            <span>Completed Practicals</span>
            <strong className="text-[#111318]">
              {cert.completedCount} / {cert.totalPracticals}
            </strong>
          </div>
          <p className="pt-2 border-t border-[#e6e8ee] text-[11px] text-[#6b7280]">
            Private student details (name, roll number, email, and uploaded PDFs)
            are protected and never exposed publicly on verification links.
          </p>
        </div>
      ) : (
        <p className="text-sm text-[#4b5563]">
          No practical index certification matches this verification ID.
        </p>
      )}

      <div className="flex justify-end">
        <Link href="/login">
          <Button type="button" variant="outline" size="sm">
            Sign in to MarkLab
          </Button>
        </Link>
      </div>
    </div>
  );
}

export default async function VerifyCertificationPage({
  params,
}: {
  params: Promise<{ verificationId: string }>;
}) {
  const { verificationId } = await params;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--canvas)] px-4 py-12">
      <Suspense fallback={<LoadingState label="Checking certification..." />}>
        <VerifyContent verificationId={decodeURIComponent(verificationId)} />
      </Suspense>
    </div>
  );
}
