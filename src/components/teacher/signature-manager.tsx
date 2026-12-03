"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eraser,
  PenTool,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface SignatureProfileView {
  id: string;
  teacherId: string;
  label: string;
  mode: "draw" | "upload";
  mimeType: "image/png" | "image/jpeg";
  fileName: string;
  fileSizeBytes: number;
  version: number;
  isPrototypeDemo: boolean;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
  previewUrl: string;
}

export function SignatureManager({
  initialProfile,
  teacherName,
}: {
  initialProfile: SignatureProfileView | null;
  teacherName: string;
}) {
  const router = useRouter();
  const [profile, setProfile] = React.useState<SignatureProfileView | null>(
    initialProfile,
  );
  const [mode, setMode] = React.useState<"draw" | "upload">("draw");
  const [label, setLabel] = React.useState(
    initialProfile?.label ?? teacherName,
  );
  const [confirmReplace, setConfirmReplace] = React.useState(false);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = React.useState<string | null>(
    null,
  );
  const [hasDrawn, setHasDrawn] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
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
  }, [mode]);

  function handleFileChange(file: File | null) {
    setSelectedFile(file);
    if (!file) {
      setUploadPreviewUrl(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setUploadPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function getPoint(
    canvas: HTMLCanvasElement,
    e: React.PointerEvent<HTMLCanvasElement>,
  ) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getPoint(canvas, e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    drawingRef.current = true;
    setHasDrawn(true);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPoint(canvas, e);
    ctx.lineTo(x, y);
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
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (profile && !confirmReplace) {
      setFeedback({
        type: "error",
        text: "Tick the deliberate replacement confirmation box before overwriting your saved signature.",
      });
      return;
    }

    const formData = new FormData();
    formData.append("mode", mode);
    formData.append("label", label.trim() || teacherName);
    formData.append("confirmReplace", profile ? String(confirmReplace) : "true");

    if (mode === "draw") {
      const canvas = canvasRef.current;
      if (!canvas || !hasDrawn) {
        setFeedback({
          type: "error",
          text: "Draw your signature on the pad before saving, or switch to Upload Image.",
        });
        return;
      }
      formData.append("dataUrl", canvas.toDataURL("image/png"));
    } else {
      if (!selectedFile) {
        setFeedback({
          type: "error",
          text: "Choose a PNG or JPEG signature image to upload.",
        });
        return;
      }
      if (selectedFile.size > 1024 * 1024) {
        setFeedback({
          type: "error",
          text: "Signature image exceeds the 1 MB limit.",
        });
        return;
      }
      formData.append("file", selectedFile);
    }

    setSaving(true);
    try {
      const res = await fetch("/api/teacher/signature", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        error?: string;
        profile?: SignatureProfileView;
      };
      if (!res.ok || !json.profile) {
        setFeedback({
          type: "error",
          text: json.error ?? "Could not save signature.",
        });
        return;
      }

      setProfile(json.profile);
      setConfirmReplace(false);
      handleFileChange(null);
      clearCanvas();
      setFeedback({
        type: "success",
        text: `Signature saved cleanly (v${json.profile.version}). It will now appear on practical index rows when you click Approve.`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error saving signature." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="bento-card p-5 ring-1 ring-[#146ef5]/15 bg-[#f4f7ff]/60">
        <div className="flex flex-wrap items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#146ef5]" />
          <div className="space-y-1 text-xs text-[#374151]">
            <p className="font-semibold text-[#111318]">
              Authenticated Electronic Approval Notice (MVP Demo)
            </p>
            <p>
              Register your signature once here (drawn or PNG/JPEG upload). It
              is stored privately — never in a public bucket — and is applied to
              a student&apos;s practical index strictly when{" "}
              <strong>you</strong> authenticate and click{" "}
              <strong>Approve</strong> on a specific submission revision.
              Prototype signatures are for demonstration only and are not
              legally binding PKI/DSC certificates.
            </p>
          </div>
        </div>
      </div>

      {feedback ? (
        <Alert variant={feedback.type === "error" ? "error" : "success"}>
          {feedback.text}
        </Alert>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Current Saved Signature Preview */}
        <div className="bento-card lg:col-span-5 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-medium text-[#111318]">
              Saved Signature Profile
            </h2>
            {profile ? (
              <Badge variant="success">Active · v{profile.version}</Badge>
            ) : (
              <Badge variant="default">Not Registered</Badge>
            )}
          </div>

          {profile ? (
            <div className="space-y-3">
              <div className="flex min-h-[140px] items-center justify-center rounded-[18px] border border-[#e2e5ec] bg-white p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={profile.previewUrl}
                  alt={`Saved signature for ${profile.label}`}
                  className="max-h-24 w-auto object-contain"
                />
              </div>

              <div className="rounded-[14px] bg-[#f7f8fa] p-3.5 text-xs text-[#4b5563] space-y-1">
                <div className="flex items-center justify-between">
                  <span>Label</span>
                  <span className="font-medium text-[#111318]">
                    {profile.label}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Method</span>
                  <span className="capitalize font-medium text-[#111318]">
                    {profile.mode}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Last Updated</span>
                  <span className="font-medium text-[#111318]">
                    {new Date(profile.updatedAt).toLocaleString()}
                  </span>
                </div>
              </div>

              <p className="flex items-center gap-1.5 text-xs text-[#16b33e] font-medium">
                <CheckCircle2 className="h-4 w-4" />
                Ready for practical index approvals.
              </p>
            </div>
          ) : (
            <div className="flex min-h-[160px] flex-col items-center justify-center rounded-[18px] border border-dashed border-[#d7dbe4] bg-[#f7f8fa] p-5 text-center">
              <PenTool className="mb-2 h-6 w-6 text-[#9ca3af]" />
              <p className="text-sm font-medium text-[#111318]">
                No signature saved yet
              </p>
              <p className="mt-1 text-xs text-[#6b7280]">
                Draw or upload your signature once on the right before marking
                practicals Completed.
              </p>
            </div>
          )}
        </div>

        {/* Register / Deliberate Replace Form */}
        <form
          onSubmit={handleSave}
          className="bento-card lg:col-span-7 p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-[#111318]">
                {profile ? "Replace Saved Signature" : "Register My Signature"}
              </h2>
              <p className="text-xs text-[#6b7280]">
                {profile
                  ? "Historical index approvals keep their original snapshot."
                  : "Set up once; used whenever you approve a practical."}
              </p>
            </div>

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setMode("draw")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  mode === "draw"
                    ? "bg-[#1a1b1e] text-white"
                    : "bg-[#f2f3f6] text-[#4b5563] hover:bg-[#e7e9ef]"
                }`}
              >
                <PenTool className="h-3.5 w-3.5" />
                Draw Signature
              </button>
              <button
                type="button"
                onClick={() => setMode("upload")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  mode === "upload"
                    ? "bg-[#1a1b1e] text-white"
                    : "bg-[#f2f3f6] text-[#4b5563] hover:bg-[#e7e9ef]"
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                Upload PNG / JPEG
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sig-label">Signer Display Label</Label>
            <Input
              id="sig-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Prof. Jagruti Kulkarni (Prototype)"
              required
            />
          </div>

          {mode === "draw" ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="sig-canvas">Signature Pad</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearCanvas}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Clear Pad
                </Button>
              </div>
              <div className="overflow-hidden rounded-[18px] border border-[#d7dbe4] bg-white">
                <canvas
                  id="sig-canvas"
                  ref={canvasRef}
                  width={540}
                  height={160}
                  aria-label="Draw your signature canvas"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="h-[160px] w-full touch-none cursor-crosshair bg-white"
                />
              </div>
              <p className="text-[11px] text-[#6b7280]">
                Sign cleanly inside the box using mouse, trackpad, or touch.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="sig-file">
                  Upload Signature Image (PNG or JPEG, max 1 MB)
                </Label>
                <input
                  id="sig-file"
                  type="file"
                  accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                  onChange={(e) =>
                    handleFileChange(e.target.files?.[0] ?? null)
                  }
                  className="block w-full cursor-pointer rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3 py-2 text-xs text-[#374151] file:mr-3 file:rounded-full file:border-0 file:bg-[#1a1b1e] file:px-3 file:py-1 file:text-xs file:font-medium file:text-white"
                />
              </div>

              {uploadPreviewUrl ? (
                <div className="flex min-h-[110px] items-center justify-center rounded-[16px] border border-[#e2e5ec] bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={uploadPreviewUrl}
                    alt="Selected signature preview"
                    className="max-h-20 w-auto object-contain"
                  />
                </div>
              ) : null}
            </div>
          )}

          {profile ? (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-[14px] bg-[#fffbeb] p-3.5 text-xs text-[#78350f] ring-1 ring-[#f59e0b]/25">
              <input
                type="checkbox"
                checked={confirmReplace}
                onChange={(e) => setConfirmReplace(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#d1d5db]"
              />
              <span>
                <strong>Confirm replacement:</strong> Replace my current active
                signature for <strong>future</strong> practical approvals
                (past approved rows remain locked to their original snapshot).
              </span>
            </label>
          ) : null}

          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              {saving
                ? "Saving..."
                : profile
                  ? "Replace Saved Signature"
                  : "Save My Signature"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
