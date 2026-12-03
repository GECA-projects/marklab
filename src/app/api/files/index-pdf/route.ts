import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import {
  canTeacherAccessBatch,
  canTeacherAccessOfferingComponent,
} from "@/lib/auth/teacher-scope";
import { authorizeIndexCertificationActor } from "@/lib/certification/eligibility";
import { loadTeacherScopedOfferings } from "@/lib/data/academic-store";
import { loadStudentOfferingIndexDetail } from "@/lib/data/certification-store";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  generatePracticalIndexPdf,
  type EmbeddedImageInput,
} from "@/lib/pdf/index-pdf-generator";
import { getPrivateAssetStream } from "@/lib/storage/pdf-storage";
import type { CertificationDelegation } from "@/types/domain";

async function streamToUint8Array(
  stream: ReadableStream<Uint8Array>,
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

export async function GET(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const offeringId = String(searchParams.get("offeringId") ?? "").trim();
  const studentId =
    String(searchParams.get("studentId") ?? "").trim() || auth.session.uid;

  if (!offeringId) {
    return NextResponse.json(
      { error: "Missing offeringId query parameter." },
      { status: 400 },
    );
  }

  const detail = await loadStudentOfferingIndexDetail(offeringId, studentId);
  if (!detail) {
    return NextResponse.json(
      { error: "Practical index not found." },
      { status: 404 },
    );
  }

  let authorized = false;
  if (auth.session.isSuperAdmin || studentId === auth.session.uid) {
    authorized = true;
  } else {
    const db = getAdminDb();
    const delegationsSnap = await db
      .collection("certificationDelegations")
      .where("departmentId", "==", detail.department.id)
      .where("status", "==", "active")
      .get();
    const activeDelegations = delegationsSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as CertificationDelegation,
    );
    const certAuth = authorizeIndexCertificationActor({
      session: auth.session,
      departmentId: detail.department.id,
      activeDelegations,
    });
    if (certAuth.ok) {
      authorized = true;
    } else if (auth.session.roles.includes("teacher")) {
      const scoped = await loadTeacherScopedOfferings(auth.session.uid);
      const allocations = scoped.map((o) => o.allocation);
      if (
        canTeacherAccessOfferingComponent(
          allocations,
          auth.session.uid,
          offeringId,
          "practical",
        )
      ) {
        const matching = allocations.filter(
          (a) =>
            a.subjectOfferingId === offeringId &&
            a.component === "practical",
        );
        authorized = matching.some((a) =>
          canTeacherAccessBatch(a, detail.batch.id),
        );
      }
    }
  }

  if (!authorized) {
    return NextResponse.json(
      { error: "Forbidden: you cannot export another student's practical index." },
      { status: 403 },
    );
  }

  const signatureAssetsByApprovalId: Record<string, EmbeddedImageInput> = {};
  await Promise.all(
    detail.rawActiveApprovals.map(async (app) => {
      if (!app.signatureBlobPathname) return;
      const asset = await getPrivateAssetStream(
        app.signatureBlobPathname,
        app.signatureMimeType ?? "image/png",
      );
      if (!asset) return;
      signatureAssetsByApprovalId[app.id] = {
        bytes: await streamToUint8Array(asset.stream),
        mimeType: app.signatureMimeType ?? "image/png",
      };
    }),
  );

  let hodSignatureAsset: EmbeddedImageInput | undefined;
  if (detail.activeCert) {
    const hodAsset = await getPrivateAssetStream(
      detail.activeCert.hodSignatureBlobPathname,
      detail.activeCert.hodSignatureMimeType,
    );
    if (hodAsset) {
      hodSignatureAsset = {
        bytes: await streamToUint8Array(hodAsset.stream),
        mimeType: detail.activeCert.hodSignatureMimeType,
      };
    }
  }

  const pdfBytes = await generatePracticalIndexPdf({
    meta: {
      tenantName: detail.tenant.name,
      departmentName: `${detail.department.name} (${detail.department.shortCode})`,
      academicSessionName: detail.academicSession.name,
      className: detail.academicClass.name,
      semesterLabel: detail.academicClass.semesterLabel,
      batchName: detail.batch.name,
      subjectName: detail.subject.name,
      subjectCode: detail.subject.code,
      studentName: detail.student.displayName,
      rollNo: detail.enrollment.rollNo,
    },
    rows: detail.rows,
    signatureAssetsByApprovalId,
    activeCertification: detail.activeCert,
    hodSignatureAsset,
  });

  const safeRoll = detail.enrollment.rollNo.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeSub = detail.subject.code.replace(/[^a-zA-Z0-9_-]/g, "");
  const disposition =
    searchParams.get("download") === "1" ? "attachment" : "inline";

  return new Response(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="MarkLab-Index-${safeRoll}-${safeSub}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
