"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, Layers, Plus, Power, Sparkles } from "lucide-react";
import type { AcademicSnapshot } from "@/lib/data/academic-store";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type TabKey = "org" | "programs" | "classes" | "subjects";

const selectCls =
  "flex h-11 w-full rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3.5 py-2 text-sm text-[#111318] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#146ef5]/25 focus-visible:border-[#146ef5]";

export function StructureManager({
  snapshot,
}: {
  snapshot: AcademicSnapshot;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<TabKey>("org");
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Forms state
  const defaultTenantId = snapshot.tenants[0]?.id ?? "geca";
  const defaultDeptId = snapshot.departments[0]?.id ?? "geca-it";
  const defaultProgramId = snapshot.programs[0]?.id ?? "";
  const defaultSessionId = snapshot.academicSessions[0]?.id ?? "";
  const defaultClassId = snapshot.classes[0]?.id ?? "";
  const defaultSubjectId = snapshot.subjects[0]?.id ?? "";

  const [collegeName, setCollegeName] = React.useState("");
  const [collegeCode, setCollegeCode] = React.useState("");

  const [deptTenantId, setDeptTenantId] = React.useState(defaultTenantId);
  const [deptName, setDeptName] = React.useState("");
  const [deptCode, setDeptCode] = React.useState("");
  const [deptEmailCode, setDeptEmailCode] = React.useState("");

  const [progTenantId, setProgTenantId] = React.useState(defaultTenantId);
  const [progDeptId, setProgDeptId] = React.useState(defaultDeptId);
  const [progName, setProgName] = React.useState("");
  const [progCode, setProgCode] = React.useState("");
  const [progYears, setProgYears] = React.useState("4");

  const [sessTenantId, setSessTenantId] = React.useState(defaultTenantId);
  const [sessName, setSessName] = React.useState("");

  const [clsDeptId, setClsDeptId] = React.useState(defaultDeptId);
  const [clsProgramId, setClsProgramId] = React.useState(defaultProgramId);
  const [clsSessionId, setClsSessionId] = React.useState(defaultSessionId);
  const [clsYearLabel, setClsYearLabel] = React.useState("Second Year");
  const [clsSemLabel, setClsSemLabel] = React.useState("Semester 3");
  const [clsName, setClsName] = React.useState("");

  const [batchClassId, setBatchClassId] = React.useState(defaultClassId);
  const [batchName, setBatchName] = React.useState("");

  const [subjDeptId, setSubjDeptId] = React.useState(defaultDeptId);
  const [subjCode, setSubjCode] = React.useState("");
  const [subjName, setSubjName] = React.useState("");
  const [subjShort, setSubjShort] = React.useState("");
  const [subjTheory, setSubjTheory] = React.useState(true);
  const [subjPractical, setSubjPractical] = React.useState(true);

  const [offClassId, setOffClassId] = React.useState(defaultClassId);
  const [offSubjectId, setOffSubjectId] = React.useState(defaultSubjectId);
  const [offSessionId, setOffSessionId] = React.useState(defaultSessionId);

  async function submitEntity(
    entityType: string,
    data: Record<string, unknown>,
    successMsg: string,
    onDone?: () => void,
  ) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/structure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entityType, data }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMessage({
          type: "error",
          text: json.error ?? "Unable to create record.",
        });
        return;
      }
      setMessage({ type: "success", text: successMsg });
      onDone?.();
      router.refresh();
    } catch {
      setMessage({ type: "error", text: "Network error while saving." });
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(
    entityType: string,
    id: string,
    currentStatus: "active" | "inactive",
  ) {
    setBusy(true);
    setMessage(null);
    const nextStatus = currentStatus === "active" ? "inactive" : "active";
    try {
      const res = await fetch("/api/admin/structure", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType,
          data: { id, status: nextStatus },
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMessage({
          type: "error",
          text: json.error ?? "Unable to update status.",
        });
        return;
      }
      setMessage({
        type: "success",
        text: `Updated ${entityType} status to ${nextStatus}.`,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "org", label: "Colleges & Departments" },
    { key: "programs", label: "Programs & Sessions" },
    { key: "classes", label: "Classes & Batches" },
    { key: "subjects", label: "Subjects & Offerings" },
  ];

  return (
    <div className="space-y-5">
      {/* Segmented Tab Pills */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`cursor-pointer rounded-full px-5 py-2.5 text-xs font-medium transition-all ${
              tab === t.key
                ? "bg-[#1a1b1e] text-white shadow-xs"
                : "bg-white text-[#4b5563] ring-1 ring-black/[0.05] hover:bg-[#f0f1f5]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {message ? (
        <Alert variant={message.type === "error" ? "error" : "success"}>
          {message.text}
        </Alert>
      ) : null}

      {/* TAB 1: COLLEGES & DEPARTMENTS */}
      {tab === "org" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="bento-card p-6">
            <div className="mb-4 flex items-center gap-2.5">
              <Building2 className="h-4 w-4 text-[#16b33e]" />
              <h2 className="text-base font-medium text-[#111318]">
                Add College
              </h2>
            </div>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                submitEntity(
                  "tenant",
                  { name: collegeName, shortCode: collegeCode },
                  `Added college ${collegeCode.toUpperCase()}.`,
                  () => {
                    setCollegeName("");
                    setCollegeCode("");
                  },
                );
              }}
            >
              <div className="space-y-1">
                <Label>College Name</Label>
                <Input
                  required
                  placeholder="e.g., Government College of Engineering, Aurangabad"
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Short Code</Label>
                <Input
                  required
                  placeholder="e.g., GECA"
                  value={collegeCode}
                  onChange={(e) => setCollegeCode(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={busy}>
                <Plus className="h-4 w-4" />
                Create College
              </Button>
            </form>

            <div className="mt-5 space-y-2 border-t border-[#f0f1f5] pt-4">
              {snapshot.tenants.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-[14px] bg-[#f7f8fa] px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium text-[#111318]">
                      {t.name}
                    </p>
                    <p className="font-mono text-xs text-[#6b7280]">
                      {t.shortCode} · {t.id}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={t.status === "active" ? "success" : "default"}>
                      {t.status}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => toggleStatus("tenant", t.id, t.status)}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bento-card p-6">
            <div className="mb-4 flex items-center gap-2.5">
              <Layers className="h-4 w-4 text-[#146ef5]" />
              <h2 className="text-base font-medium text-[#111318]">
                Add Department (e.g. CSE, MCA)
              </h2>
            </div>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                submitEntity(
                  "department",
                  {
                    tenantId: deptTenantId,
                    name: deptName,
                    shortCode: deptCode,
                    emailDeptCode: deptEmailCode,
                  },
                  `Added department ${deptCode.toUpperCase()}.`,
                  () => {
                    setDeptName("");
                    setDeptCode("");
                    setDeptEmailCode("");
                  },
                );
              }}
            >
              <div className="space-y-1">
                <Label>College</Label>
                <select
                  className={selectCls}
                  value={deptTenantId}
                  onChange={(e) => setDeptTenantId(e.target.value)}
                >
                  {snapshot.tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.shortCode} — {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Department Name</Label>
                  <Input
                    required
                    placeholder="e.g., Computer Science & Engineering"
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Short Code</Label>
                  <Input
                    required
                    placeholder="e.g., CSE"
                    value={deptCode}
                    onChange={(e) => setDeptCode(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Email Roll Code (Optional)</Label>
                <Input
                  placeholder="e.g., f05 for CSE, f06 for IT"
                  value={deptEmailCode}
                  onChange={(e) => setDeptEmailCode(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={busy}>
                <Plus className="h-4 w-4" />
                Create Department
              </Button>
            </form>

            <div className="mt-5 space-y-2 border-t border-[#f0f1f5] pt-4">
              {snapshot.departments.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-[14px] bg-[#f7f8fa] px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium text-[#111318]">
                      {d.name} ({d.shortCode})
                    </p>
                    <p className="font-mono text-xs text-[#6b7280]">
                      {d.id}
                      {d.emailDeptCode ? ` · roll code: ${d.emailDeptCode}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={d.status === "active" ? "success" : "default"}>
                      {d.status}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => toggleStatus("department", d.id, d.status)}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 2: PROGRAMS & SESSIONS */}
      {tab === "programs" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="bento-card p-6">
            <h2 className="mb-4 text-base font-medium text-[#111318]">
              Add Program
            </h2>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                submitEntity(
                  "program",
                  {
                    tenantId: progTenantId,
                    departmentId: progDeptId,
                    name: progName,
                    shortCode: progCode,
                    durationYears: Number(progYears),
                  },
                  `Added program ${progCode}.`,
                  () => {
                    setProgName("");
                    setProgCode("");
                  },
                );
              }}
            >
              <div className="space-y-1">
                <Label>Department</Label>
                <select
                  className={selectCls}
                  value={progDeptId}
                  onChange={(e) => {
                    const dept = snapshot.departments.find(
                      (d) => d.id === e.target.value,
                    );
                    setProgDeptId(e.target.value);
                    if (dept) setProgTenantId(dept.tenantId);
                  }}
                >
                  {snapshot.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.shortCode} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Program Name</Label>
                <Input
                  required
                  placeholder="e.g., Bachelor of Technology (IT)"
                  value={progName}
                  onChange={(e) => setProgName(e.target.value)}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Short Code</Label>
                  <Input
                    required
                    placeholder="e.g., B.Tech IT or MCA"
                    value={progCode}
                    onChange={(e) => setProgCode(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Duration (Years)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={6}
                    required
                    value={progYears}
                    onChange={(e) => setProgYears(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" disabled={busy}>
                <Plus className="h-4 w-4" />
                Create Program
              </Button>
            </form>

            <div className="mt-5 space-y-2 border-t border-[#f0f1f5] pt-4">
              {snapshot.programs.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-[14px] bg-[#f7f8fa] px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium text-[#111318]">
                      {p.name} ({p.shortCode})
                    </p>
                    <p className="text-xs text-[#6b7280]">
                      {p.durationYears} year{p.durationYears === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={p.status === "active" ? "success" : "default"}>
                      {p.status}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => toggleStatus("program", p.id, p.status)}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bento-card p-6">
            <h2 className="mb-4 text-base font-medium text-[#111318]">
              Add Academic Session
            </h2>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                submitEntity(
                  "session",
                  { tenantId: sessTenantId, name: sessName, isCurrent: true },
                  `Added session ${sessName}.`,
                  () => setSessName(""),
                );
              }}
            >
              <div className="space-y-1">
                <Label>College</Label>
                <select
                  className={selectCls}
                  value={sessTenantId}
                  onChange={(e) => setSessTenantId(e.target.value)}
                >
                  {snapshot.tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.shortCode} — {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Session Label</Label>
                <Input
                  required
                  placeholder="e.g., 2026-27"
                  value={sessName}
                  onChange={(e) => setSessName(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={busy}>
                <Plus className="h-4 w-4" />
                Create Session
              </Button>
            </form>

            <div className="mt-5 space-y-2 border-t border-[#f0f1f5] pt-4">
              {snapshot.academicSessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-[14px] bg-[#f7f8fa] px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium text-[#111318]">
                      {s.name}
                    </p>
                    <p className="font-mono text-xs text-[#6b7280]">{s.id}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={s.status === "active" ? "success" : "default"}>
                      {s.status}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => toggleStatus("session", s.id, s.status)}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 3: CLASSES & BATCHES */}
      {tab === "classes" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="bento-card p-6">
            <h2 className="mb-1 text-base font-medium text-[#111318]">
              Add Class (Year + Semester, No Divisions)
            </h2>
            <p className="mb-4 text-xs text-[#6b7280]">
              Example: SY IT (Second Year, Semester 3) or FY CSE (First Year, Semester 1).
            </p>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                const dept = snapshot.departments.find((d) => d.id === clsDeptId);
                submitEntity(
                  "class",
                  {
                    tenantId: dept?.tenantId ?? defaultTenantId,
                    departmentId: clsDeptId,
                    programId: clsProgramId,
                    academicSessionId: clsSessionId,
                    yearLabel: clsYearLabel,
                    semesterLabel: clsSemLabel,
                    name: clsName,
                  },
                  `Added class ${clsName}.`,
                  () => setClsName(""),
                );
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Department</Label>
                  <select
                    className={selectCls}
                    value={clsDeptId}
                    onChange={(e) => setClsDeptId(e.target.value)}
                  >
                    {snapshot.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.shortCode} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Program</Label>
                  <select
                    className={selectCls}
                    value={clsProgramId}
                    onChange={(e) => setClsProgramId(e.target.value)}
                  >
                    {snapshot.programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.shortCode}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Academic Session</Label>
                  <select
                    className={selectCls}
                    value={clsSessionId}
                    onChange={(e) => setClsSessionId(e.target.value)}
                  >
                    {snapshot.academicSessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Class Name</Label>
                  <Input
                    required
                    placeholder="e.g., TY IT or FY CSE"
                    value={clsName}
                    onChange={(e) => setClsName(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Year</Label>
                  <Input
                    required
                    placeholder="First Year / Second Year / Third Year / Fourth Year"
                    value={clsYearLabel}
                    onChange={(e) => setClsYearLabel(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Semester</Label>
                  <Input
                    required
                    placeholder="e.g., Semester 3"
                    value={clsSemLabel}
                    onChange={(e) => setClsSemLabel(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" disabled={busy}>
                <Plus className="h-4 w-4" />
                Create Class
              </Button>
            </form>

            <div className="mt-5 space-y-2 border-t border-[#f0f1f5] pt-4">
              {snapshot.classes.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-[14px] bg-[#f7f8fa] px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium text-[#111318]">
                      {c.name}
                    </p>
                    <p className="text-xs text-[#6b7280]">
                      {c.yearLabel} · {c.semesterLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={c.status === "active" ? "success" : "default"}>
                      {c.status}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => toggleStatus("class", c.id, c.status)}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bento-card p-6">
            <h2 className="mb-1 text-base font-medium text-[#111318]">
              Add Practical Batch under Class
            </h2>
            <p className="mb-4 text-xs text-[#6b7280]">
              Batches are configurable per class (e.g., Batch A, Batch B, Batch C, Batch D).
            </p>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                const cls = snapshot.classes.find((c) => c.id === batchClassId);
                submitEntity(
                  "batch",
                  {
                    tenantId: cls?.tenantId ?? defaultTenantId,
                    departmentId: cls?.departmentId ?? defaultDeptId,
                    classId: batchClassId,
                    name: batchName,
                  },
                  `Added ${batchName}.`,
                  () => setBatchName(""),
                );
              }}
            >
              <div className="space-y-1">
                <Label>Class</Label>
                <select
                  className={selectCls}
                  value={batchClassId}
                  onChange={(e) => setBatchClassId(e.target.value)}
                >
                  {snapshot.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.semesterLabel})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Batch Name</Label>
                <Input
                  required
                  placeholder="e.g., Batch C"
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={busy}>
                <Plus className="h-4 w-4" />
                Create Batch
              </Button>
            </form>

            <div className="mt-5 space-y-2 border-t border-[#f0f1f5] pt-4">
              {snapshot.batches.map((b) => {
                const cls = snapshot.classes.find((c) => c.id === b.classId);
                return (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded-[14px] bg-[#f7f8fa] px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#111318]">
                        {b.name}
                      </p>
                      <p className="text-xs text-[#6b7280]">
                        Class: {cls?.name ?? b.classId}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={b.status === "active" ? "success" : "default"}>
                        {b.status}
                      </Badge>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => toggleStatus("batch", b.id, b.status)}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 4: SUBJECTS & OFFERINGS */}
      {tab === "subjects" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="bento-card p-6">
            <div className="mb-4 flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 text-[#f62a7c]" />
              <h2 className="text-base font-medium text-[#111318]">
                Add Subject Catalog Definition
              </h2>
            </div>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                const dept = snapshot.departments.find((d) => d.id === subjDeptId);
                submitEntity(
                  "subject",
                  {
                    tenantId: dept?.tenantId ?? defaultTenantId,
                    departmentId: subjDeptId,
                    code: subjCode,
                    name: subjName,
                    shortName: subjShort,
                    hasTheory: subjTheory,
                    hasPractical: subjPractical,
                  },
                  `Added subject ${subjShort}.`,
                  () => {
                    setSubjCode("");
                    setSubjName("");
                    setSubjShort("");
                  },
                );
              }}
            >
              <div className="space-y-1">
                <Label>Department</Label>
                <select
                  className={selectCls}
                  value={subjDeptId}
                  onChange={(e) => setSubjDeptId(e.target.value)}
                >
                  {snapshot.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.shortCode} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Subject Code</Label>
                  <Input
                    required
                    placeholder="e.g., IT203"
                    value={subjCode}
                    onChange={(e) => setSubjCode(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Short Name</Label>
                  <Input
                    required
                    placeholder="e.g., CN"
                    value={subjShort}
                    onChange={(e) => setSubjShort(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Subject Name</Label>
                <Input
                  required
                  placeholder="e.g., Computer Networks"
                  value={subjName}
                  onChange={(e) => setSubjName(e.target.value)}
                />
              </div>
              <div className="flex gap-4 pt-1 text-sm text-[#111318]">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={subjTheory}
                    onChange={(e) => setSubjTheory(e.target.checked)}
                  />
                  Theory component
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={subjPractical}
                    onChange={(e) => setSubjPractical(e.target.checked)}
                  />
                  Practical component
                </label>
              </div>
              <Button type="submit" disabled={busy}>
                <Plus className="h-4 w-4" />
                Create Subject
              </Button>
            </form>

            <div className="mt-5 space-y-2 border-t border-[#f0f1f5] pt-4">
              {snapshot.subjects.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-[14px] bg-[#f7f8fa] px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium text-[#111318]">
                      {s.name} ({s.shortName})
                    </p>
                    <p className="font-mono text-xs text-[#6b7280]">{s.code}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={s.status === "active" ? "success" : "default"}>
                      {s.status}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => toggleStatus("subject", s.id, s.status)}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bento-card p-6">
            <h2 className="mb-1 text-base font-medium text-[#111318]">
              Create Subject Offering
            </h2>
            <p className="mb-4 text-xs text-[#6b7280]">
              Connects a subject to a class and academic session for teaching allocations.
            </p>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                const cls = snapshot.classes.find((c) => c.id === offClassId);
                submitEntity(
                  "offering",
                  {
                    tenantId: cls?.tenantId ?? defaultTenantId,
                    departmentId: cls?.departmentId ?? defaultDeptId,
                    academicSessionId: offSessionId,
                    classId: offClassId,
                    subjectId: offSubjectId,
                  },
                  "Created subject offering.",
                );
              }}
            >
              <div className="space-y-1">
                <Label>Class</Label>
                <select
                  className={selectCls}
                  value={offClassId}
                  onChange={(e) => setOffClassId(e.target.value)}
                >
                  {snapshot.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.semesterLabel})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Subject</Label>
                <select
                  className={selectCls}
                  value={offSubjectId}
                  onChange={(e) => setOffSubjectId(e.target.value)}
                >
                  {snapshot.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Academic Session</Label>
                <select
                  className={selectCls}
                  value={offSessionId}
                  onChange={(e) => setOffSessionId(e.target.value)}
                >
                  {snapshot.academicSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <Button type="submit" disabled={busy}>
                <Plus className="h-4 w-4" />
                Create Offering
              </Button>
            </form>

            <div className="mt-5 space-y-2 border-t border-[#f0f1f5] pt-4">
              {snapshot.subjectOfferings.map((o) => {
                const subj = snapshot.subjects.find((s) => s.id === o.subjectId);
                const cls = snapshot.classes.find((c) => c.id === o.classId);
                const sess = snapshot.academicSessions.find(
                  (s) => s.id === o.academicSessionId,
                );
                return (
                  <div
                    key={o.id}
                    className="flex items-center justify-between rounded-[14px] bg-[#f7f8fa] px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#111318]">
                        {cls?.name ?? o.classId} · {subj?.shortName ?? o.subjectId}
                      </p>
                      <p className="text-xs text-[#6b7280]">
                        {subj?.name ?? o.subjectId} ({sess?.name ?? o.academicSessionId})
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={o.status === "active" ? "success" : "default"}>
                        {o.status}
                      </Badge>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => toggleStatus("offering", o.id, o.status)}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
