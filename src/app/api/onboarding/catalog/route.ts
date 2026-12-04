import { NextResponse } from "next/server";
import { cachedAsync } from "@/lib/cache/server-cache";
import { getAdminDb } from "@/lib/firebase/admin";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import type {
  AcademicClass,
  AcademicSession,
  Department,
  Subject,
  SubjectOffering,
  Tenant,
} from "@/types/domain";

export async function GET(request: Request) {
  const limited = enforceRateLimit({ request, tier: "public" });
  if (limited) return limited;

  const payload = await cachedAsync("onboarding-catalog", 60_000, async () => {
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
  });

  return NextResponse.json(payload);
}
