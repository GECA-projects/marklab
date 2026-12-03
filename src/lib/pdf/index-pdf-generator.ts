import { PDFDocument, StandardFonts, rgb, type PDFImage } from "pdf-lib";
import type { PracticalIndexRow } from "@/lib/data/evaluation-store";
import type { IndexCertification, SignatureImageMimeType } from "@/types/domain";

export interface EmbeddedImageInput {
  bytes: Uint8Array;
  mimeType: SignatureImageMimeType;
}

export interface PdfIndexMeta {
  tenantName: string;
  departmentName: string;
  academicSessionName: string;
  className: string;
  semesterLabel: string;
  batchName: string;
  subjectName: string;
  subjectCode: string;
  studentName: string;
  rollNo: string;
}

function asciiSafe(text: string): string {
  // Standard pdf-lib Helvetica uses WinAnsi encoding; normalize non-WinAnsi chars safely.
  return text.replace(/[^\x20-\x7E]/g, "-");
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = asciiSafe(text).trim();
  if (!clean) return [""];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function embedSignature(
  doc: PDFDocument,
  asset: EmbeddedImageInput | undefined,
): Promise<PDFImage | null> {
  if (!asset || asset.bytes.length === 0) return null;
  try {
    return asset.mimeType === "image/png"
      ? await doc.embedPng(asset.bytes)
      : await doc.embedJpg(asset.bytes);
  } catch {
    return null;
  }
}

export async function generatePracticalIndexPdf(params: {
  meta: PdfIndexMeta;
  rows: readonly PracticalIndexRow[];
  signatureAssetsByApprovalId: Record<string, EmbeddedImageInput>;
  activeCertification: IndexCertification | null;
  hodSignatureAsset?: EmbeddedImageInput;
}): Promise<Uint8Array> {
  const {
    meta,
    rows,
    signatureAssetsByApprovalId,
    activeCertification,
    hodSignatureAsset,
  } = params;

  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 40;
  const tableWidth = pageWidth - margin * 2;

  const colWidths = [42, 185, 72, 82, tableWidth - (42 + 185 + 72 + 82)];

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const drawHeader = () => {
    page.drawRectangle({
      x: margin,
      y: y - 56,
      width: tableWidth,
      height: 56,
      color: rgb(0.1, 0.11, 0.12),
    });
    page.drawText(asciiSafe(meta.tenantName), {
      x: margin + 14,
      y: y - 20,
      size: 11,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(
      asciiSafe(
        `${meta.departmentName} | DIGITAL PRACTICAL INDEX (${meta.academicSessionName})`,
      ),
      {
        x: margin + 14,
        y: y - 38,
        size: 9,
        font: fontRegular,
        color: rgb(0.84, 0.87, 0.92),
      },
    );
    y -= 72;

    const completedCount = rows.filter(
      (r) => r.activeApproval && r.submission?.status === "completed",
    ).length;

    page.drawRectangle({
      x: margin,
      y: y - 54,
      width: tableWidth,
      height: 54,
      color: rgb(0.97, 0.97, 0.98),
      borderColor: rgb(0.87, 0.89, 0.92),
      borderWidth: 0.75,
    });

    page.drawText(
      asciiSafe(`Subject: ${meta.subjectCode} - ${meta.subjectName}`),
      {
        x: margin + 12,
        y: y - 18,
        size: 10,
        font: fontBold,
        color: rgb(0.07, 0.08, 0.1),
      },
    );
    page.drawText(
      asciiSafe(
        `Student: ${meta.studentName} | Roll No: ${meta.rollNo}`,
      ),
      {
        x: margin + 12,
        y: y - 33,
        size: 9,
        font: fontRegular,
        color: rgb(0.22, 0.25, 0.3),
      },
    );
    page.drawText(
      asciiSafe(
        `Class: ${meta.className} (${meta.semesterLabel}) | Batch: ${meta.batchName} | Progress: ${completedCount}/${rows.length} Completed`,
      ),
      {
        x: margin + 12,
        y: y - 46,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.35, 0.39, 0.45),
      },
    );
    y -= 70;
  };

  const drawTableHeader = () => {
    const headerHeight = 24;
    page.drawRectangle({
      x: margin,
      y: y - headerHeight,
      width: tableWidth,
      height: headerHeight,
      color: rgb(0.93, 0.94, 0.96),
      borderColor: rgb(0.82, 0.84, 0.88),
      borderWidth: 0.75,
    });
    const labels = [
      "Prac #",
      "Practical Title / Aim",
      "Lab Date",
      "Status",
      "Teacher Signature & Approval Date",
    ];
    let x = margin;
    labels.forEach((lbl, idx) => {
      page.drawText(lbl, {
        x: x + 6,
        y: y - 15,
        size: 8,
        font: fontBold,
        color: rgb(0.15, 0.17, 0.21),
      });
      x += colWidths[idx]!;
    });
    y -= headerHeight;
  };

  drawHeader();
  drawTableHeader();

  for (const row of rows) {
    const titleLines = wrapText(row.activity.title, 34).slice(0, 3);
    const rowHeight = Math.max(46, titleLines.length * 11 + 16);

    if (y - rowHeight < margin + 110) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
      drawTableHeader();
    }

    page.drawRectangle({
      x: margin,
      y: y - rowHeight,
      width: tableWidth,
      height: rowHeight,
      borderColor: rgb(0.86, 0.88, 0.91),
      borderWidth: 0.6,
    });

    // Vertical column dividers
    let colX = margin;
    for (let i = 0; i < colWidths.length - 1; i++) {
      colX += colWidths[i]!;
      page.drawLine({
        start: { x: colX, y },
        end: { x: colX, y: y - rowHeight },
        thickness: 0.5,
        color: rgb(0.88, 0.9, 0.93),
      });
    }

    // Col 1: Prac #
    page.drawText(
      `P${String(row.activity.practicalNumber ?? 1).padStart(2, "0")}`,
      {
        x: margin + 8,
        y: y - 18,
        size: 8.5,
        font: fontBold,
        color: rgb(0.1, 0.11, 0.14),
      },
    );

    // Col 2: Title
    let lineY = y - 15;
    for (const line of titleLines) {
      page.drawText(line, {
        x: margin + colWidths[0]! + 6,
        y: lineY,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.1, 0.11, 0.14),
      });
      lineY -= 11;
    }

    // Col 3: Lab date
    const col3X = margin + colWidths[0]! + colWidths[1]!;
    page.drawText(asciiSafe(row.distribution.labDate ?? "-"), {
      x: col3X + 6,
      y: y - 18,
      size: 8,
      font: fontRegular,
      color: rgb(0.28, 0.31, 0.36),
    });

    // Col 4: Status
    const col4X = col3X + colWidths[2]!;
    const isCompleted =
      Boolean(row.activeApproval) && row.submission?.status === "completed";
    const statusLabel = isCompleted
      ? "Completed"
      : row.priorApprovalInvalidated
        ? "Re-approval"
        : row.submission?.status === "needs_correction"
          ? "Correction"
          : row.submission
            ? "Pending"
            : "Missing";
    page.drawText(statusLabel, {
      x: col4X + 6,
      y: y - 18,
      size: 8,
      font: fontBold,
      color: isCompleted ? rgb(0.07, 0.54, 0.22) : rgb(0.42, 0.45, 0.5),
    });

    // Col 5: Teacher Signature + Approval Date
    const col5X = col4X + colWidths[3]!;
    if (isCompleted && row.activeApproval) {
      const sigImg = await embedSignature(
        pdfDoc,
        signatureAssetsByApprovalId[row.activeApproval.id],
      );
      if (sigImg) {
        const dims = sigImg.scaleToFit(72, 20);
        page.drawImage(sigImg, {
          x: col5X + 6,
          y: y - 24,
          width: dims.width,
          height: dims.height,
        });
      }
      page.drawText(
        asciiSafe(`Approved: ${row.activeApproval.approvalDate}`),
        {
          x: col5X + 6,
          y: y - 34,
          size: 7.5,
          font: fontBold,
          color: rgb(0.07, 0.54, 0.22),
        },
      );
      page.drawText(asciiSafe(row.activeApproval.approvedByName), {
        x: col5X + 6,
        y: y - 43,
        size: 7,
        font: fontRegular,
        color: rgb(0.35, 0.39, 0.45),
      });
    } else {
      page.drawText(
        row.priorApprovalInvalidated ? "Prior approval superseded" : "-",
        {
          x: col5X + 6,
          y: y - 20,
          size: 7.5,
          font: fontRegular,
          color: rgb(0.55, 0.58, 0.63),
        },
      );
    }

    y -= rowHeight;
  }

  // HOD Certification Block
  if (y < margin + 100) {
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    y = pageHeight - margin;
  }

  y -= 16;
  const certBoxHeight = 84;
  page.drawRectangle({
    x: margin,
    y: y - certBoxHeight,
    width: tableWidth,
    height: certBoxHeight,
    color: activeCertification ? rgb(0.95, 0.99, 0.96) : rgb(0.98, 0.98, 0.99),
    borderColor: activeCertification
      ? rgb(0.45, 0.78, 0.55)
      : rgb(0.84, 0.86, 0.9),
    borderWidth: 0.9,
  });

  if (activeCertification) {
    page.drawText("FINAL INDEX CERTIFICATION (HOD)", {
      x: margin + 12,
      y: y - 18,
      size: 9.5,
      font: fontBold,
      color: rgb(0.07, 0.45, 0.2),
    });
    page.drawText(
      asciiSafe(
        `${activeCertification.certifiedDisplayLabel} | Date: ${activeCertification.certificationDate}`,
      ),
      {
        x: margin + 12,
        y: y - 33,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.15, 0.22, 0.18),
      },
    );
    page.drawText(
      asciiSafe(
        `Verification ID: ${activeCertification.verificationId} | ${activeCertification.completedCount}/${activeCertification.totalPracticals} Practicals Approved`,
      ),
      {
        x: margin + 12,
        y: y - 47,
        size: 8,
        font: fontRegular,
        color: rgb(0.32, 0.36, 0.4),
      },
    );
    page.drawText(
      "Authenticated electronic approval & HOD certification (MarkLab MVP prototype; non-PKI).",
      {
        x: margin + 12,
        y: y - 70,
        size: 7.2,
        font: fontRegular,
        color: rgb(0.45, 0.49, 0.55),
      },
    );

    const hodImg = await embedSignature(pdfDoc, hodSignatureAsset);
    if (hodImg) {
      const dims = hodImg.scaleToFit(110, 36);
      page.drawImage(hodImg, {
        x: margin + tableWidth - dims.width - 16,
        y: y - 48,
        width: dims.width,
        height: dims.height,
      });
    }
    page.drawText("Head of Department", {
      x: margin + tableWidth - 110,
      y: y - 62,
      size: 7.5,
      font: fontBold,
      color: rgb(0.15, 0.2, 0.22),
    });
  } else {
    page.drawText("FINAL INDEX CERTIFICATION: PENDING", {
      x: margin + 12,
      y: y - 22,
      size: 9.5,
      font: fontBold,
      color: rgb(0.28, 0.31, 0.36),
    });
    page.drawText(
      "Requires 100% completed practical approvals and HOD electronic certification.",
      {
        x: margin + 12,
        y: y - 40,
        size: 8.2,
        font: fontRegular,
        color: rgb(0.42, 0.45, 0.5),
      },
    );
  }

  return pdfDoc.save();
}
