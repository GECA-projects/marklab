import { Suspense } from "react";
import { LoadingState } from "@/components/feedback/state-views";
import { AppShell } from "@/components/layout/app-shell";
import {
  RosterManager,
  type EnrichedRosterEntry,
  type OfferingOption,
} from "@/components/teacher/roster-manager";
import { requireServerRole } from "@/lib/auth/session";
import { cachedAsync } from "@/lib/cache/server-cache";
import {
  loadAcademicSnapshot,
  loadTeacherScopedOfferings,
} from "@/lib/data/academic-store";
import { getAdminDb } from "@/lib/firebase/admin";
import type { ApprovedStudentRosterEntry } from "@/types/domain";

async function TeacherRosterContent() {
  const session = await requireServerRole(["teacher", "hod"]);
  const [scoped, snapshot, rosterDocs] = await Promise.all([
    loadTeacherScopedOfferings(session.uid),
    loadAcademicSnapshot(),
    cachedAsync("roster-entries", 30_000, async () => {
      const snap = await getAdminDb().collection("approvedStudentRoster").get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ApprovedStudentRosterEntry);
    }),
  ]);

  const clsMap = new Map(snapshot.classes.map((c) => [c.id, c]));
  const subjMap = new Map(snapshot.subjects.map((s) => [s.id, s]));
  const batchMap = new Map(snapshot.batches.map((b) => [b.id, b]));
  const offMap = new Map(snapshot.subjectOfferings.map((o) => [o.id, o]));

  const hodDepts = new Set(
    session.memberships
      .filter((m) => m.status === "active" && m.roles.includes("hod"))
      .map((m) => m.departmentId),
  );

  // Offerings this teacher/HOD is allowed to manage rosters for
  const offeringOptionMap = new Map<string, OfferingOption>();
  for (const item of scoped) {
    offeringOptionMap.set(item.offering.id, {
      id: item.offering.id,
      label: `${item.academicClass.name} · ${item.subject.name} (${item.subject.shortName})`,
    });
  }
  for (const off of snapshot.subjectOfferings) {
    if (off.status === "active" && hodDepts.has(off.departmentId)) {
      const cls = clsMap.get(off.classId);
      const subj = subjMap.get(off.subjectId);
      if (cls && subj && !offeringOptionMap.has(off.id)) {
        offeringOptionMap.set(off.id, {
          id: off.id,
          label: `${cls.name} · ${subj.name} (${subj.shortName})`,
        });
      }
    }
  }

  const allowedOfferingIds = new Set(offeringOptionMap.keys());
  const entries: EnrichedRosterEntry[] = rosterDocs
    .filter((e) => allowedOfferingIds.has(e.subjectOfferingId))
    .map((e) => {
      const batch = batchMap.get(e.batchId);
      const off = offMap.get(e.subjectOfferingId);
      const cls = off ? clsMap.get(off.classId) : undefined;
      const subj = off ? subjMap.get(off.subjectId) : undefined;
      return {
        ...e,
        batchName: batch?.name ?? e.batchId,
        offeringLabel: `${cls?.name ?? "Class"} · ${subj?.shortName ?? e.subjectOfferingId}`,
      };
    });

  return (
    <AppShell session={session} activePortal="teacher">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-medium tracking-[-0.025em] text-[#111318] sm:text-[32px]">
              Approved Student Roster
            </h1>
            <p className="mt-0.5 text-sm text-[#6b7280]">
              Upload an Excel or CSV sheet of approved students per subject so they auto-activate via college email.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[#1a1b1e] px-5 py-2.5 text-xs font-medium text-white shadow-xs">
            {entries.filter((e) => e.status === "active").length} Approved
          </span>
        </div>

        <RosterManager
          offerings={Array.from(offeringOptionMap.values())}
          entries={entries}
        />
      </div>
    </AppShell>
  );
}

export default function TeacherRosterPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading student roster..." />}>
      <TeacherRosterContent />
    </Suspense>
  );
}
