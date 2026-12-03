"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  BellRing,
  CheckCircle2,
  Download,
  Eraser,
  PenTool,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from "lucide-react";
import type { CertificationWorkspaceContext } from "@/lib/data/certification-store";
import { EmptyState } from "@/components/feedback/state-views";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CertificationConsole({
  context,
  mode,
}: {
  context: CertificationWorkspaceContext;
  mode: "hod" | "admin" | "pa";
}) {
  const router = useRouter();
  const manageableDepts = context.departments.filter(
    (d) => d.canManageSignatureAndDelegation,
  );
  const canManage = mode !== "pa" && manageableDepts.length > 0;

  const [deptId, setDeptId] = React.useState(
    manageableDepts[0]?.id ?? context.departments[0]?.id ?? "",
  );
  const [sigMode, setSigMode] = React.useState<"draw" | "upload">("draw");
  const [sigLabel, setSigLabel] = React.useState("Head of Department");
  const [sigFile, setSigFile] = React.useState<File | null>(null);
  const [confirmReplace, setConfirmReplace] = React.useState(false);
  const [hasDrawn, setHasDrawn] = React.useState(false);

  const [paEmail, setPaEmail] = React.useState(
    context.paCandidates[0]?.email ?? "",
  );
  const [delegationNote, setDelegationNote] = React.useState("");

  const [filterState, setFilterState] = React.useState<
    "all" | "eligible" | "incomplete" | "certified"
  >("all");
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const drawingRef = React.useRef(false);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#111318";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }, [sigMode, canManage]);

  function getPoint(
    canvas: HTMLCanvasElement,
    e: React.PointerEvent<HTMLCanvasElement>,
  ) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = getPoint(canvas, e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    drawingRef.current = true;
    setHasDrawn(true);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const pt = getPoint(canvas, e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (canvas?.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    drawingRef.current = false;
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  }

  const activeHodSig = deptId ? context.hodSignatures[deptId] : undefined;

  async function handleSaveHodSignature(e: React.FormEvent) {
    e.preventDefault();
    if (!deptId) return;
    setBanner(null);

    if (activeHodSig && !confirmReplace) {
      setBanner({
        type: "error",
        text: "Tick the replacement confirmation box before updating the HOD certification signature.",
      });
      return;
    }

    const formData = new FormData();
    formData.append("departmentId", deptId);
    formData.append("mode", sigMode);
    formData.append("label", sigLabel.trim() || "Head of Department");
    formData.append(
      "confirmReplace",
      activeHodSig ? String(confirmReplace) : "true",
    );

    if (sigMode === "draw") {
      if (!canvasRef.current || !hasDrawn) {
        setBanner({
          type: "error",
          text: "Draw the HOD signature on the pad or switch to PNG/JPEG upload.",
        });
        return;
      }
      formData.append("dataUrl", canvasRef.current.toDataURL("image/png"));
    } else {
      if (!sigFile) {
        setBanner({
          type: "error",
          text: "Choose a PNG or JPEG signature image first.",
        });
        return;
      }
      formData.append("file", sigFile);
    }

    setBusyKey("hod-sig");
    try {
      const res = await fetch("/api/hod/signature", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setBanner({
          type: "error",
          text: json.error ?? "Failed to save HOD certification signature.",
        });
        return;
      }
      setBanner({
        type: "success",
        text: "HOD certification signature saved.",
      });
      setConfirmReplace(false);
      setSigFile(null);
      clearCanvas();
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleGrantDelegation(e: React.FormEvent) {
    e.preventDefault();
    if (!deptId || !paEmail.trim()) return;
    setBusyKey("grant-del");
    setBanner(null);
    try {
      const res = await fetch("/api/hod/delegations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          departmentId: deptId,
          paEmail: paEmail.trim(),
          note: delegationNote.trim() || undefined,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setBanner({
          type: "error",
          text: json.error ?? "Failed to grant certification delegation.",
        });
        return;
      }
      setBanner({
        type: "success",
        text: `Delegated final HOD certification authority to ${paEmail.trim()}.`,
      });
      setDelegationNote("");
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRevokeDelegation(delegationId: string) {
    setBusyKey(delegationId);
    setBanner(null);
    try {
      const res = await fetch("/api/hod/delegations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ delegationId }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setBanner({
          type: "error",
          text: json.error ?? "Failed to revoke delegation.",
        });
        return;
      }
      setBanner({
        type: "success",
        text: "Certification delegation revoked. Future PA certifications are blocked while historical certifications remain preserved.",
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCertify(subjectOfferingId: string, studentId: string) {
    const key = `cert:${subjectOfferingId}:${studentId}`;
    setBusyKey(key);
    setBanner(null);
    try {
      const res = await fetch("/api/certifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectOfferingId, studentId }),
      });
      const json = (await res.json()) as {
        error?: string;
        certification?: {
          verificationId: string;
          certifiedDisplayLabel: string;
        };
      };
      if (!res.ok) {
        setBanner({
          type: "error",
          text: json.error ?? "Certification could not be issued.",
        });
        return;
      }
      setBanner({
        type: "success",
        text: `${json.certification?.certifiedDisplayLabel ?? "Certified as HOD"} · Verification ID: ${json.certification?.verificationId ?? ""}`,
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleFlagTeacher(
    subjectOfferingId: string,
    studentId: string,
  ) {
    const key = `flag:${subjectOfferingId}:${studentId}`;
    setBusyKey(key);
    setBanner(null);
    try {
      const res = await fetch("/api/certifications/flag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectOfferingId, studentId }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setBanner({
          type: "error",
          text: json.error ?? "Failed to flag practical teacher.",
        });
        return;
      }
      setBanner({
        type: "success",
        text: "Incomplete-work alert sent to the allocated practical teacher's Batch Tracker.",
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  const filteredCandidates = context.candidates.filter((c) => {
    if (deptId && c.departmentId !== deptId && mode !== "pa") {
      return false;
    }
    if (filterState === "eligible") {
      return c.eligible && !c.activeCertification;
    }
    if (filterState === "incomplete") {
      return !c.eligible;
    }
    if (filterState === "certified") {
      return Boolean(c.activeCertification);
    }
    return true;
  });

  if (mode === "pa" && context.departments.every((d) => !d.hasActiveCertificationAuthority)) {
    return (
      <div className="space-y-5">
        <Alert variant="info">
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-[#111318]">
              No active HOD certification delegation
            </p>
            <p>
              You currently have no active scoped certification delegation (either
              not yet granted or revoked by the HOD). This PA account does not
              have teacher-approval or super-admin access.
            </p>
          </div>
        </Alert>

        {context.delegations.length > 0 ? (
          <div className="bento-card p-5 space-y-2">
            <h2 className="text-sm font-medium text-[#111318]">
              Delegation History
            </h2>
            {context.delegations.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between rounded-xl bg-[#f7f8fa] px-3.5 py-2.5 text-xs"
              >
                <span>
                  {d.departmentId} · Granted by {d.grantedByName}
                </span>
                <Badge variant={d.status === "active" ? "success" : "default"}>
                  {d.status}
                </Badge>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {banner ? (
        <Alert variant={banner.type === "error" ? "error" : "success"}>
          {banner.text}
        </Alert>
      ) : null}

      {mode === "pa" ? (
        <Alert variant="info">
          <div className="flex items-start gap-2.5 text-xs">
            <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#146ef5]" />
            <span>
              <strong>Delegated HOD Certification Mode:</strong> You are signed
              in with your own PA account with scoped final-certification
              permission. Eligible 100%-complete indexes certify{" "}
              <strong>as HOD only</strong>; teacher practical approval and
              admin management remain restricted.
            </span>
          </div>
        </Alert>
      ) : null}

      {/* HOD Signature + Delegation Management (HOD / Super-Admin only) */}
      {canManage ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* HOD Department Certification Signature */}
          <div className="bento-card lg:col-span-6 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PenTool className="h-4 w-4 text-[#146ef5]" />
                <h2 className="text-base font-medium text-[#111318]">
                  Department HOD Certification Signature
                </h2>
              </div>
              {manageableDepts.length > 1 ? (
                <select
                  aria-label="Select department"
                  value={deptId}
                  onChange={(e) => setDeptId(e.target.value)}
                  className="h-8 rounded-full border border-[#e2e5ec] bg-white px-3 text-xs"
                >
                  {manageableDepts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.shortCode})
                    </option>
                  ))}
                </select>
              ) : (
                <Badge variant="indigo">
                  {manageableDepts[0]?.shortCode ?? "Dept"}
                </Badge>
              )}
            </div>

            {activeHodSig ? (
              <div className="flex items-center justify-between gap-3 rounded-[14px] bg-[#f7f8fa] p-3 ring-1 ring-black/[0.04]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeHodSig.previewUrl}
                  alt="Active HOD signature"
                  className="h-12 w-32 rounded-lg border border-[#e2e5ec] bg-white object-contain p-1"
                />
                <div className="text-right text-xs text-[#4b5563]">
                  <p className="font-medium text-[#111318]">
                    {activeHodSig.label}
                  </p>
                  <p>Active · v{activeHodSig.version}</p>
                </div>
              </div>
            ) : (
              <p className="rounded-xl bg-[#fffbeb] px-3 py-2 text-xs text-[#92400e]">
                No HOD signature registered yet for this department. Save a
                demo/prototype HOD signature once before certifying indexes.
              </p>
            )}

            <form onSubmit={handleSaveHodSignature} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Input
                  value={sigLabel}
                  onChange={(e) => setSigLabel(e.target.value)}
                  placeholder="Head of Department"
                  aria-label="HOD signature label"
                />
                <div className="flex shrink-0 gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={sigMode === "draw" ? "default" : "outline"}
                    onClick={() => setSigMode("draw")}
                  >
                    Draw
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={sigMode === "upload" ? "default" : "outline"}
                    onClick={() => setSigMode("upload")}
                  >
                    Upload
                  </Button>
                </div>
              </div>

              {sigMode === "draw" ? (
                <div className="space-y-1.5">
                  <div className="overflow-hidden rounded-[14px] border border-[#d7dbe4] bg-white">
                    <canvas
                      ref={canvasRef}
                      width={460}
                      height={110}
                      aria-label="HOD signature pad"
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                      className="h-[110px] w-full touch-none cursor-crosshair bg-white"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={clearCanvas}
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    Clear
                  </Button>
                </div>
              ) : (
                <input
                  id="hod-sig-file"
                  type="file"
                  accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                  onChange={(e) => setSigFile(e.target.files?.[0] ?? null)}
                  className="block w-full cursor-pointer rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3 py-2 text-xs"
                />
              )}

              {activeHodSig ? (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#4b5563]">
                  <input
                    type="checkbox"
                    checked={confirmReplace}
                    onChange={(e) => setConfirmReplace(e.target.checked)}
                  />
                  <span>
                    Confirm replacement of active HOD signature for future
                    certifications
                  </span>
                </label>
              ) : null}

              <Button
                type="submit"
                size="sm"
                disabled={busyKey === "hod-sig"}
              >
                {busyKey === "hod-sig"
                  ? "Saving..."
                  : activeHodSig
                    ? "Replace HOD Signature"
                    : "Save HOD Signature"}
              </Button>
            </form>
          </div>

          {/* PA Certification Delegation */}
          <div className="bento-card lg:col-span-6 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-[#16b33e]" />
                <h2 className="text-base font-medium text-[#111318]">
                  PA Certification Delegation
                </h2>
              </div>
              <Badge variant="default">
                {context.delegations.filter((d) => d.status === "active").length}{" "}
                Active
              </Badge>
            </div>

            <p className="text-xs text-[#6b7280]">
              Grant or revoke scoped final-index certification permission to a
              department PA. When delegated, the PA certifies strictly{" "}
              <strong>as HOD</strong> and never gains teacher-approval or
              super-admin rights.
            </p>

            <form onSubmit={handleGrantDelegation} className="space-y-2.5">
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="pa-email-input">PA Account Email</Label>
                  <Input
                    id="pa-email-input"
                    value={paEmail}
                    onChange={(e) => setPaEmail(e.target.value)}
                    placeholder="pa.it@geca.ac.in"
                    list="pa-candidate-list"
                    required
                  />
                  <datalist id="pa-candidate-list">
                    {context.paCandidates
                      .filter((c) => !deptId || c.departmentId === deptId)
                      .map((c) => (
                        <option key={c.uid} value={c.email}>
                          {c.displayName}
                        </option>
                      ))}
                  </datalist>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="del-note">Scope Note (Optional)</Label>
                  <Input
                    id="del-note"
                    value={delegationNote}
                    onChange={(e) => setDelegationNote(e.target.value)}
                    placeholder="e.g. Sem III IT index sign-off"
                  />
                </div>
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={busyKey === "grant-del"}
              >
                <UserCheck className="h-3.5 w-3.5" />
                Grant PA Certification Access
              </Button>
            </form>

            <div className="space-y-2 border-t border-[#f0f1f5] pt-3">
              <p className="text-xs font-medium text-[#374151]">
                Delegation History
              </p>
              {context.delegations.length === 0 ? (
                <p className="text-xs text-[#9ca3af]">
                  No delegations granted yet.
                </p>
              ) : (
                <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                  {context.delegations.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-[#f7f8fa] px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-medium text-[#111318]">
                          {d.paName}{" "}
                          <span className="font-normal text-[#6b7280]">
                            ({d.paEmail})
                          </span>
                        </p>
                        <p className="text-[11px] text-[#6b7280]">
                          Granted by {d.grantedByName} ·{" "}
                          {d.status === "revoked" && d.revokedAt
                            ? `Revoked ${new Date(d.revokedAt).toLocaleDateString()}`
                            : new Date(d.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            d.status === "active" ? "success" : "default"
                          }
                        >
                          {d.status}
                        </Badge>
                        {d.status === "active" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyKey === d.id}
                            onClick={() => handleRevokeDelegation(d.id)}
                          >
                            <Ban className="h-3 w-3" />
                            Revoke
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Practical Index Certification Queue */}
      <div className="bento-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-[#111318]">
              Final Practical Index Certification Queue
            </h2>
            <p className="text-xs text-[#6b7280]">
              Requires 100% completed practical approvals before final HOD
              certification.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: "all", label: `All (${context.candidates.length})` },
                {
                  key: "eligible",
                  label: `Ready (${context.candidates.filter((c) => c.eligible && !c.activeCertification).length})`,
                },
                {
                  key: "incomplete",
                  label: `Incomplete (${context.candidates.filter((c) => !c.eligible).length})`,
                },
                {
                  key: "certified",
                  label: `Certified (${context.candidates.filter((c) => Boolean(c.activeCertification)).length})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilterState(f.key)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                  filterState === f.key
                    ? "bg-[#1a1b1e] text-white"
                    : "bg-[#f7f8fa] text-[#4b5563] hover:bg-[#eef0f4]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredCandidates.length === 0 ? (
          <EmptyState
            title="No student practical indexes match this filter"
            description="Student practical indexes appear automatically once practical subjects and enrolled students exist in your department."
          />
        ) : (
          <div className="space-y-3">
            {filteredCandidates.map((cand) => {
              const certKey = `cert:${cand.subjectOfferingId}:${cand.studentId}`;
              const flagKey = `flag:${cand.subjectOfferingId}:${cand.studentId}`;

              return (
                <div
                  key={`${cand.subjectOfferingId}:${cand.studentId}`}
                  className="rounded-[18px] bg-[#f7f8fa] p-4 ring-1 ring-black/[0.04] space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="indigo">{cand.subjectCode}</Badge>
                        <Badge variant="pink">{cand.batchName}</Badge>
                        {cand.activeCertification ? (
                          <Badge variant="success">
                            {cand.activeCertification.certifiedDisplayLabel}
                          </Badge>
                        ) : cand.eligible ? (
                          <Badge variant="success">100% Complete · Ready</Badge>
                        ) : (
                          <Badge variant="warning">
                            Incomplete ({cand.completedCount}/
                            {cand.totalPracticals})
                          </Badge>
                        )}
                      </div>
                      <h3 className="text-base font-medium text-[#111318]">
                        {cand.studentName}{" "}
                        <span className="font-mono text-xs text-[#6b7280]">
                          ({cand.rollNo})
                        </span>
                      </h3>
                      <p className="text-xs text-[#4b5563]">
                        {cand.subjectName} · {cand.className} (
                        {cand.semesterLabel}) · {cand.academicSessionName}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`/api/files/index-pdf?offeringId=${encodeURIComponent(cand.subjectOfferingId)}&studentId=${encodeURIComponent(cand.studentId)}&download=1`}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-[#e2e5ec] bg-white px-3 text-xs font-medium text-[#111318] hover:bg-[#f2f3f6]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Index PDF
                      </a>

                      {!cand.activeCertification ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            !cand.eligible ||
                            busyKey === certKey ||
                            !context.hodSignatures[cand.departmentId]
                          }
                          onClick={() =>
                            handleCertify(
                              cand.subjectOfferingId,
                              cand.studentId,
                            )
                          }
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {busyKey === certKey
                            ? "Certifying..."
                            : "Certify Index (as HOD)"}
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {!cand.eligible ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#fffbeb] px-3.5 py-2.5 text-xs text-[#92400e] ring-1 ring-[#f59e0b]/25">
                      <div className="space-y-0.5">
                        <p className="flex items-center gap-1.5 font-semibold">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Cannot certify yet — all required practicals must be
                            Completed by the batch teacher first:
                          </span>
                        </p>
                        <p>
                          {cand.missingPracticals.length === 0
                            ? "No practicals published for this offering yet."
                            : cand.missingPracticals
                                .map(
                                  (m) =>
                                    `P${m.practicalNumber}: ${m.title} (${m.reason})`,
                                )
                                .join(" · ")}
                        </p>
                      </div>

                      {cand.missingPracticals.length > 0 ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyKey === flagKey}
                          onClick={() =>
                            handleFlagTeacher(
                              cand.subjectOfferingId,
                              cand.studentId,
                            )
                          }
                        >
                          <BellRing className="h-3.5 w-3.5" />
                          {cand.openFlag
                            ? "Teacher Flagged"
                            : "Flag Teacher to Review"}
                        </Button>
                      ) : null}
                    </div>
                  ) : null}

                  {cand.activeCertification ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f2fbf5] px-3.5 py-2.5 text-xs text-[#14532d] ring-1 ring-[#16b33e]/20">
                      <div className="space-y-0.5">
                        <p className="flex items-center gap-1.5 font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#16b33e]" />
                          <span>
                            {cand.activeCertification.certifiedDisplayLabel} ·
                            Date: {cand.activeCertification.certificationDate}
                          </span>
                        </p>
                        <p>
                          Verification ID:{" "}
                          <Link
                            href={`/verify/${encodeURIComponent(cand.activeCertification.verificationId)}`}
                            className="font-mono font-semibold underline"
                          >
                            {cand.activeCertification.verificationId}
                          </Link>
                        </p>
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={cand.activeCertification.hodSignatureUrl}
                        alt="HOD certification signature"
                        className="h-10 w-28 rounded-lg border border-[#bbf7d0] bg-white object-contain p-1"
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Internal HOD/Admin Certification Audit Log */}
      {canManage && context.auditSummary.length > 0 ? (
        <div className="bento-card p-6 space-y-3">
          <h2 className="text-base font-medium text-[#111318]">
            Internal Certification Audit Log (HOD / Admin Only)
          </h2>
          <div className="divide-y divide-[#f0f1f5] text-xs">
            {context.auditSummary.slice(0, 12).map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <span>
                  <strong className="font-mono">{a.verificationId}</strong> ·{" "}
                  {a.studentName} ({a.rollNo}) · Signed on {a.certificationDate}
                </span>
                <span className="text-[#4b5563]">
                  Actor: <strong>{a.actorName}</strong> (
                  {a.actorRole.toUpperCase()}
                  {a.delegationId ? `, Delegation ${a.delegationId}` : ""})
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
