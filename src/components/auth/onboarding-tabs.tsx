"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, BookOpenCheck, GraduationCap } from "lucide-react";
import type { TeachingComponent } from "@/types/domain";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface OnboardingCatalog {
  tenants: Array<{ id: string; name: string; shortCode: string }>;
  departments: Array<{
    id: string;
    tenantId: string;
    name: string;
    shortCode: string;
  }>;
  offerings: Array<{
    id: string;
    tenantId: string;
    departmentId: string;
    className: string;
    semesterLabel: string;
    sessionName: string;
    subjectCode: string;
    subjectName: string;
    subjectShortName: string;
    hasTheory: boolean;
    hasPractical: boolean;
  }>;
}

const selectCls =
  "flex h-11 w-full rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3.5 py-2 text-sm text-[#111318] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#146ef5]/25 focus-visible:border-[#146ef5]";

export function OnboardingTabs({ catalog }: { catalog: OnboardingCatalog }) {
  const [mode, setMode] = React.useState<"student" | "teacher">("student");
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Student activation state
  const [stuEmail, setStuEmail] = React.useState("");
  const [stuName, setStuName] = React.useState("");
  const [stuPassword, setStuPassword] = React.useState("");

  // Teacher request state
  const [tchName, setTchName] = React.useState("");
  const [tchEmail, setTchEmail] = React.useState("");
  const [tchPassword, setTchPassword] = React.useState("");
  const [deptId, setDeptId] = React.useState(
    catalog.departments[0]?.id ?? "",
  );
  const [yearsText, setYearsText] = React.useState("SY, TY");
  const [selections, setSelections] = React.useState<
    Array<{ subjectOfferingId: string; component: TeachingComponent }>
  >([]);

  const dept = catalog.departments.find((d) => d.id === deptId);
  const deptOfferings = catalog.offerings.filter(
    (o) => o.departmentId === deptId,
  );

  function handleDeptChange(nextDeptId: string) {
    setDeptId(nextDeptId);
    setSelections([]);
  }

  function isSelected(offeringId: string, component: TeachingComponent) {
    return selections.some(
      (s) => s.subjectOfferingId === offeringId && s.component === component,
    );
  }

  function toggleSelection(offeringId: string, component: TeachingComponent) {
    setSelections((prev) =>
      prev.some(
        (s) => s.subjectOfferingId === offeringId && s.component === component,
      )
        ? prev.filter(
            (s) =>
              !(
                s.subjectOfferingId === offeringId && s.component === component
              ),
          )
        : [...prev, { subjectOfferingId: offeringId, component }],
    );
  }

  async function handleStudentActivate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/onboarding/student-activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: stuEmail,
          password: stuPassword,
          ...(stuName.trim() ? { displayName: stuName.trim() } : {}),
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Student activation failed.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: json.message ?? "Student account activated. You can now sign in.",
      });
      setStuPassword("");
    } catch {
      setFeedback({ type: "error", text: "Network error during activation." });
    } finally {
      setBusy(false);
    }
  }

  async function handleTeacherRequest(e: React.FormEvent) {
    e.preventDefault();
    if (selections.length === 0) {
      setFeedback({
        type: "error",
        text: "Select at least one subject offering and component (Theory or Practical).",
      });
      return;
    }

    const yearLevels = yearsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (yearLevels.length === 0) {
      setFeedback({
        type: "error",
        text: "Enter at least one year group (e.g., FY, SY).",
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/onboarding/teacher-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: tchName,
          email: tchEmail,
          password: tchPassword,
          tenantId: dept?.tenantId ?? catalog.tenants[0]?.id ?? "geca",
          departmentId: deptId,
          yearLevels,
          selections,
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Unable to submit onboarding request.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text:
          json.message ??
          "Request submitted and awaiting HOD approval before sign-in.",
      });
      setTchName("");
      setTchEmail("");
      setTchPassword("");
      setSelections([]);
    } catch {
      setFeedback({ type: "error", text: "Network error submitting request." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bento-card w-full max-w-[600px] p-7 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#f2f3f6] px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#e5e7ec]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sign in
        </Link>

        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => {
              setMode("student");
              setFeedback(null);
            }}
            className={`cursor-pointer rounded-full px-4 py-2 text-xs font-medium transition-all ${
              mode === "student"
                ? "bg-[#1a1b1e] text-white"
                : "bg-[#f2f3f6] text-[#4b5563] hover:bg-[#e5e7ec]"
            }`}
          >
            Student Activation
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("teacher");
              setFeedback(null);
            }}
            className={`cursor-pointer rounded-full px-4 py-2 text-xs font-medium transition-all ${
              mode === "teacher"
                ? "bg-[#1a1b1e] text-white"
                : "bg-[#f2f3f6] text-[#4b5563] hover:bg-[#e5e7ec]"
            }`}
          >
            Faculty Request
          </button>
        </div>
      </div>

      {feedback ? (
        <div className="mt-5">
          <Alert variant={feedback.type === "error" ? "error" : "success"}>
            {feedback.text}
          </Alert>
        </div>
      ) : null}

      {mode === "student" ? (
        <form onSubmit={handleStudentActivate} className="mt-6 space-y-4">
          <div className="flex items-center gap-3">
            <IconBadge tone="blue">
              <GraduationCap className="h-4 w-4" />
            </IconBadge>
            <div>
              <h1 className="text-xl font-medium tracking-[-0.02em] text-[#111318]">
                First-Time Student Activation
              </h1>
              <p className="text-xs text-[#6b7280]">
                Verified automatically against your teacher&apos;s approved Excel/CSV student roster.
              </p>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="stu-email">College Email</Label>
            <Input
              id="stu-email"
              type="email"
              required
              placeholder="bt25f06f003@geca.ac.in"
              value={stuEmail}
              onChange={(e) => setStuEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="stu-name">Full Name (optional — uses roster name if blank)</Label>
            <Input
              id="stu-name"
              placeholder="e.g., Rohan Kulkarni"
              value={stuName}
              onChange={(e) => setStuName(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="stu-password">Set Password (min 8 characters)</Label>
            <Input
              id="stu-password"
              type="password"
              required
              minLength={8}
              placeholder="Create a secure password"
              value={stuPassword}
              onChange={(e) => setStuPassword(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Verifying roster..." : "Activate Student Account"}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleTeacherRequest} className="mt-6 space-y-4">
          <div className="flex items-center gap-3">
            <IconBadge tone="green">
              <BookOpenCheck className="h-4 w-4" />
            </IconBadge>
            <div>
              <h1 className="text-xl font-medium tracking-[-0.02em] text-[#111318]">
                Request Faculty Onboarding
              </h1>
              <p className="text-xs text-[#6b7280]">
                Requests remain pending until your Department HOD or Super-Admin approves them.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="tch-name">Full Name</Label>
              <Input
                id="tch-name"
                required
                placeholder="e.g., Prof. M. Bhade"
                value={tchName}
                onChange={(e) => setTchName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tch-email">Email</Label>
              <Input
                id="tch-email"
                type="email"
                required
                placeholder="faculty@geca.ac.in"
                value={tchEmail}
                onChange={(e) => setTchEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="tch-password">Password (min 8 chars)</Label>
              <Input
                id="tch-password"
                type="password"
                required
                minLength={8}
                value={tchPassword}
                onChange={(e) => setTchPassword(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tch-dept">Department</Label>
              <select
                id="tch-dept"
                className={selectCls}
                value={deptId}
                onChange={(e) => handleDeptChange(e.target.value)}
              >
                {catalog.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.shortCode} — {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="tch-years">Years Taught (comma-separated)</Label>
            <Input
              id="tch-years"
              required
              placeholder="e.g., FY, SY, TY, Fourth Year"
              value={yearsText}
              onChange={(e) => setYearsText(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Requested Subjects &amp; Components</Label>
            {deptOfferings.length === 0 ? (
              <p className="rounded-xl bg-[#f7f8fa] p-3 text-xs text-[#6b7280]">
                No subject offerings configured in this department yet.
              </p>
            ) : (
              <div className="max-h-52 space-y-2 overflow-y-auto rounded-[16px] bg-[#f7f8fa] p-3 ring-1 ring-black/[0.04]">
                {deptOfferings.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2.5 ring-1 ring-black/[0.04]"
                  >
                    <div>
                      <p className="text-xs font-medium text-[#111318]">
                        {o.className} · {o.subjectName} ({o.subjectShortName})
                      </p>
                      <p className="font-mono text-[11px] text-[#6b7280]">
                        {o.subjectCode} · {o.sessionName}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {o.hasTheory ? (
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#f2f3f6] px-2.5 py-1 text-xs font-medium text-[#111318]">
                          <input
                            type="checkbox"
                            checked={isSelected(o.id, "theory")}
                            onChange={() => toggleSelection(o.id, "theory")}
                          />
                          Theory
                        </label>
                      ) : null}
                      {o.hasPractical ? (
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#f2f3f6] px-2.5 py-1 text-xs font-medium text-[#111318]">
                          <input
                            type="checkbox"
                            checked={isSelected(o.id, "practical")}
                            onChange={() => toggleSelection(o.id, "practical")}
                          />
                          Practical
                        </label>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Submitting request..." : "Submit Faculty Onboarding Request"}
          </Button>
        </form>
      )}
    </div>
  );
}
