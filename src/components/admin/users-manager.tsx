"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Power, UserPlus } from "lucide-react";
import type { AcademicSnapshot } from "@/lib/data/academic-store";
import type { MembershipRole } from "@/types/domain";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const selectCls =
  "flex h-11 w-full rounded-xl border border-[#e2e5ec] bg-[#f7f8fa] px-3.5 py-2 text-sm text-[#111318] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#146ef5]/25 focus-visible:border-[#146ef5]";

const ALL_ROLES: Array<{ key: MembershipRole; label: string }> = [
  { key: "teacher", label: "Teacher" },
  { key: "hod", label: "HOD" },
  { key: "student", label: "Student" },
  { key: "pa", label: "PA (Certifier)" },
];

export function UsersManager({ snapshot }: { snapshot: AcademicSnapshot }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [displayName, setDisplayName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState(
    snapshot.departments[0]?.id ?? "geca-it",
  );
  const [roles, setRoles] = React.useState<MembershipRole[]>(["teacher"]);
  const [isSuperAdmin, setIsSuperAdmin] = React.useState(false);
  const [yearLevelsText, setYearLevelsText] = React.useState("SY, TY");
  const [rollNo, setRollNo] = React.useState("");
  const [classId, setClassId] = React.useState(snapshot.classes[0]?.id ?? "");
  const availableBatches = snapshot.batches.filter(
    (b) => b.classId === classId && b.status === "active",
  );
  const [batchId, setBatchId] = React.useState(availableBatches[0]?.id ?? "");

  function handleClassChange(nextClassId: string) {
    setClassId(nextClassId);
    const firstBatch = snapshot.batches.find(
      (b) => b.classId === nextClassId && b.status === "active",
    );
    setBatchId(firstBatch?.id ?? "");
  }

  function toggleRole(role: MembershipRole) {
    setRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (roles.length === 0) {
      setMessage({ type: "error", text: "Select at least one role." });
      return;
    }

    setBusy(true);
    setMessage(null);
    const dept = snapshot.departments.find((d) => d.id === departmentId);
    const yearLevels = yearLevelsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          email,
          ...(password ? { password } : {}),
          isSuperAdmin,
          tenantId: dept?.tenantId ?? snapshot.tenants[0]?.id ?? "geca",
          departmentId,
          roles,
          yearLevels:
            roles.includes("teacher") || roles.includes("hod")
              ? yearLevels
              : [],
          ...(roles.includes("student")
            ? { rollNo, classId, batchId }
            : {}),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMessage({
          type: "error",
          text: json.error ?? "Unable to provision user.",
        });
        return;
      }
      setMessage({
        type: "success",
        text: `Saved account & membership for ${email}.`,
      });
      setDisplayName("");
      setEmail("");
      setPassword("");
      setRollNo("");
      router.refresh();
    } catch {
      setMessage({ type: "error", text: "Network error while saving user." });
    } finally {
      setBusy(false);
    }
  }

  async function toggleUserStatus(
    uid: string,
    membershipId: string | undefined,
    currentStatus: "active" | "inactive",
  ) {
    setBusy(true);
    setMessage(null);
    const nextStatus = currentStatus === "active" ? "inactive" : "active";
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, membershipId, status: nextStatus }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMessage({
          type: "error",
          text: json.error ?? "Unable to update user status.",
        });
        return;
      }
      setMessage({
        type: "success",
        text: `Account status changed to ${nextStatus}.`,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="bento-card p-6 lg:col-span-5">
        <div className="mb-4 flex items-center gap-2.5">
          <UserPlus className="h-4 w-4 text-[#146ef5]" />
          <div>
            <h2 className="text-base font-medium text-[#111318]">
              Create or Assign User
            </h2>
            <p className="text-xs text-[#6b7280]">
              Supports HOD+Teacher dual roles and automatic student enrollment.
            </p>
          </div>
        </div>

        {message ? (
          <div className="mb-4">
            <Alert variant={message.type === "error" ? "error" : "success"}>
              {message.text}
            </Alert>
          </div>
        ) : null}

        <form onSubmit={handleCreateUser} className="space-y-3.5">
          <div className="space-y-1">
            <Label>Full Name</Label>
            <Input
              required
              placeholder="e.g., Prof. M. Bhade"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label>Institutional Email</Label>
            <Input
              type="email"
              required
              placeholder="e.g., bt25f06f003@geca.ac.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label>Initial Password (for new accounts, min 8 chars)</Label>
            <Input
              type="password"
              placeholder="Leave blank only if email already exists"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label>Department</Label>
            <select
              className={selectCls}
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              {snapshot.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.shortCode} — {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label>Roles</Label>
            <div className="flex flex-wrap gap-2">
              {ALL_ROLES.map((r) => (
                <label
                  key={r.key}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#f7f8fa] px-3 py-1.5 text-xs font-medium text-[#111318] ring-1 ring-black/[0.06]"
                >
                  <input
                    type="checkbox"
                    checked={roles.includes(r.key)}
                    onChange={() => toggleRole(r.key)}
                  />
                  {r.label}
                </label>
              ))}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#f7f8fa] px-3 py-1.5 text-xs font-medium text-[#111318] ring-1 ring-black/[0.06]">
                <input
                  type="checkbox"
                  checked={isSuperAdmin}
                  onChange={(e) => setIsSuperAdmin(e.target.checked)}
                />
                Super-Admin
              </label>
            </div>
          </div>

          {roles.includes("teacher") || roles.includes("hod") ? (
            <div className="space-y-1">
              <Label>Teaches Years (comma-separated)</Label>
              <Input
                placeholder="e.g., FY, SY, TY, Fourth Year"
                value={yearLevelsText}
                onChange={(e) => setYearLevelsText(e.target.value)}
              />
            </div>
          ) : null}

          {roles.includes("student") ? (
            <div className="space-y-3 rounded-[16px] bg-[#f7f8fa] p-3.5 ring-1 ring-black/[0.04]">
              <p className="text-xs font-medium text-[#111318]">
                Student Enrollment
              </p>
              <div className="space-y-1">
                <Label>Roll Number</Label>
                <Input
                  placeholder="e.g., bt25f06f003"
                  value={rollNo}
                  onChange={(e) => setRollNo(e.target.value)}
                />
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Class</Label>
                  <select
                    className={selectCls}
                    value={classId}
                    onChange={(e) => handleClassChange(e.target.value)}
                  >
                    {snapshot.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Batch</Label>
                  <select
                    className={selectCls}
                    value={batchId}
                    onChange={(e) => setBatchId(e.target.value)}
                  >
                    {availableBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ) : null}

          <Button type="submit" className="w-full" disabled={busy}>
            Save User &amp; Membership
          </Button>
        </form>
      </div>

      <div className="bento-card p-6 lg:col-span-7">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-medium text-[#111318]">
              User Accounts &amp; Memberships
            </h2>
            <p className="text-xs text-[#6b7280]">
              Deactivating an account preserves history and immediately revokes login access.
            </p>
          </div>
          <Badge variant="default">{snapshot.users.length} Total</Badge>
        </div>

        <div className="divide-y divide-[#f0f1f5]">
          {snapshot.users.map((u) => {
            const m = snapshot.memberships.find((x) => x.userId === u.uid);
            const dept = snapshot.departments.find(
              (d) => d.id === m?.departmentId,
            );
            return (
              <div
                key={u.uid}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#111318]">
                    {u.displayName}
                  </p>
                  <p className="truncate text-xs text-[#6b7280]">
                    {u.email}
                    {dept ? ` · ${dept.shortCode}` : ""}
                    {m?.yearLevels?.length
                      ? ` · Years: ${m.yearLevels.join(", ")}`
                      : ""}
                    {m?.classLabel ? ` · ${m.classLabel}` : ""}
                    {m?.batchLabel ? ` · ${m.batchLabel}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {u.isSuperAdmin ? (
                    <Badge variant="navy">super-admin</Badge>
                  ) : null}
                  {m?.roles.map((r) => (
                    <Badge
                      key={r}
                      variant={
                        r === "student"
                          ? "indigo"
                          : r === "teacher" || r === "hod"
                            ? "success"
                            : "pink"
                      }
                    >
                      {r}
                    </Badge>
                  ))}
                  <Badge variant={u.status === "active" ? "success" : "destructive"}>
                    {u.status}
                  </Badge>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    title={u.status === "active" ? "Deactivate" : "Reactivate"}
                    onClick={() => toggleUserStatus(u.uid, m?.id, u.status)}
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
  );
}
