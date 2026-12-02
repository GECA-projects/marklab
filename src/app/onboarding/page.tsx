import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  OnboardingTabs,
  type OnboardingCatalog,
} from "@/components/auth/onboarding-tabs";
import { LoadingState } from "@/components/feedback/state-views";
import { getRoleHomePath } from "@/lib/auth/rbac";
import { getServerSession } from "@/lib/auth/session";
import { getAdminDb } from "@/lib/firebase/admin";
import type {
  AcademicClass,
  AcademicSession,
  Department,
  Subject,
  SubjectOffering,
  Tenant,
} from "@/types/domain";

async function loadPublicCatalog(): Promise<OnboardingCatalog> {
  const db = getAdminDb();
  const [
    tenantsSnap,
    deptsSnap,
    sessionsSnap,
    classesSnap,
    subjectsSnap,
    offeringsSnap,
  ] = await Promise.all([
    db.collection("tenants").where("status", "==", "active").get(),
    db.collection("departments").where("status", "==", "active").get(),
    db.collection("academicSessions").where("status", "==", "active").get(),
    db.collection("classes").where("status", "==", "active").get(),
    db.collection("subjects").where("status", "==", "active").get(),
    db.collection("subjectOfferings").where("status", "==", "active").get(),
  ]);

  const tenants = tenantsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as Tenant,
  );
  const departments = deptsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as Department,
  );
  const sessions = new Map(
    sessionsSnap.docs.map((d) => [
      d.id,
      { id: d.id, ...d.data() } as AcademicSession,
    ]),
  );
  const classes = new Map(
    classesSnap.docs.map((d) => [
      d.id,
      { id: d.id, ...d.data() } as AcademicClass,
    ]),
  );
  const subjects = new Map(
    subjectsSnap.docs.map((d) => [d.id, { id: d.id, ...d.data() } as Subject]),
  );

  const offerings = offeringsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as SubjectOffering)
    .map((o) => {
      const cls = classes.get(o.classId);
      const subj = subjects.get(o.subjectId);
      const sess = sessions.get(o.academicSessionId);
      if (!cls || !subj || !sess) return null;
      return {
        id: o.id,
        tenantId: o.tenantId,
        departmentId: o.departmentId,
        className: cls.name,
        semesterLabel: cls.semesterLabel,
        sessionName: sess.name,
        subjectCode: subj.code,
        subjectName: subj.name,
        subjectShortName: subj.shortName,
        hasTheory: subj.hasTheory,
        hasPractical: subj.hasPractical,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return {
    tenants: tenants.map((t) => ({
      id: t.id,
      name: t.name,
      shortCode: t.shortCode,
    })),
    departments: departments.map((d) => ({
      id: d.id,
      tenantId: d.tenantId,
      name: d.name,
      shortCode: d.shortCode,
    })),
    offerings,
  };
}

async function OnboardingContent() {
  const session = await getServerSession();
  if (session) {
    redirect(getRoleHomePath(session.primaryRole));
  }
  const catalog = await loadPublicCatalog();
  return <OnboardingTabs catalog={catalog} />;
}

export default function OnboardingPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--canvas)] px-4 py-10">
      <div className="flex w-full max-w-[960px] flex-col items-center justify-center rounded-[28px] bg-[var(--surface)] px-5 py-10 shadow-[0_12px_40px_rgba(17,19,24,0.06)] ring-1 ring-black/[0.04]">
        <Suspense fallback={<LoadingState label="Loading onboarding..." />}>
          <OnboardingContent />
        </Suspense>
      </div>
    </div>
  );
}
