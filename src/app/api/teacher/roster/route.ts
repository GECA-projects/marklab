import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth/session";
import { invalidateDataCaches } from "@/lib/cache/server-cache";
import { slugifyId } from "@/lib/auth/teacher-scope";
import { getAdminDb } from "@/lib/firebase/admin";
import { parseRosterSpreadsheet } from "@/lib/roster/excel-parser";
import type {
  AcademicClass,
  ApprovedStudentRosterEntry,
  AuthSession,
  Batch,
  Membership,
  StudentEnrollment,
  SubjectOffering,
  TeachingAllocation,
  UserProfile,
} from "@/types/domain";

async function canManageOfferingRoster(
  session: AuthSession,
  offering: SubjectOffering,
): Promise<boolean> {
  if (session.isSuperAdmin) return true;

  const isDeptHod = session.memberships.some(
    (m) =>
      m.status === "active" &&
      m.departmentId === offering.departmentId &&
      m.roles.includes("hod"),
  );
  if (isDeptHod) return true;

  const db = getAdminDb();
  const allocSnap = await db
    .collection("teachingAllocations")
    .where("teacherId", "==", session.uid)
    .where("subjectOfferingId", "==", offering.id)
    .where("status", "==", "active")
    .get();

  return !allocSnap.empty;
}

export async function GET(request: Request) {
  const auth = await requireApiAuth(["teacher", "hod", "admin"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const offeringId = searchParams.get("offeringId");

  const db = getAdminDb();
  const [rosterSnap, allocSnap] = await Promise.all([
    offeringId
      ? db
          .collection("approvedStudentRoster")
          .where("subjectOfferingId", "==", offeringId)
          .get()
      : db.collection("approvedStudentRoster").get(),
    db
      .collection("teachingAllocations")
      .where("teacherId", "==", auth.session.uid)
      .where("status", "==", "active")
      .get(),
  ]);

  const allowedOfferings = new Set(
    allocSnap.docs.map((d) => (d.data() as TeachingAllocation).subjectOfferingId),
  );
  const hodDepts = new Set(
    auth.session.memberships
      .filter((m) => m.status === "active" && m.roles.includes("hod"))
      .map((m) => m.departmentId),
  );

  const entries = rosterSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as ApprovedStudentRosterEntry)
    .filter((entry) => {
      if (auth.session.isSuperAdmin) return true;
      if (hodDepts.has(entry.departmentId)) return true;
      return allowedOfferings.has(entry.subjectOfferingId);
    });

  return NextResponse.json({ entries });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["teacher", "hod", "admin"], { request, rateLimitTier: "upload" });
  if (!auth.ok) return auth.response;

  try {
    const formData = await request.formData();
    const subjectOfferingId = String(
      formData.get("subjectOfferingId") ?? "",
    ).trim();
    const file = formData.get("file");

    if (!subjectOfferingId) {
      return NextResponse.json(
        { error: "Please select a subject offering." },
        { status: 400 },
      );
    }
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach an Excel (.xlsx/.xls) or CSV file." },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const offeringSnap = await db
      .collection("subjectOfferings")
      .doc(subjectOfferingId)
      .get();
    if (!offeringSnap.exists) {
      return NextResponse.json(
        { error: "Subject offering not found." },
        { status: 404 },
      );
    }

    const offering = {
      id: offeringSnap.id,
      ...offeringSnap.data(),
    } as SubjectOffering;

    const authorized = await canManageOfferingRoster(auth.session, offering);
    if (!authorized) {
      return NextResponse.json(
        {
          error:
            "Forbidden: you can only upload student rosters for your own allocated subjects or department.",
        },
        { status: 403 },
      );
    }

    const buffer = await file.arrayBuffer();
    const { rows, errors } = parseRosterSpreadsheet(buffer);
    if (errors.length > 0) {
      return NextResponse.json(
        { error: errors[0], allErrors: errors },
        { status: 400 },
      );
    }
    if (rows.length === 0) {
      return NextResponse.json(
        { error: "No valid student rows found in file." },
        { status: 400 },
      );
    }

    const [classSnap, batchesSnap, usersSnap] = await Promise.all([
      db.collection("classes").doc(offering.classId).get(),
      db
        .collection("batches")
        .where("classId", "==", offering.classId)
        .where("status", "==", "active")
        .get(),
      db.collection("users").where("status", "==", "active").get(),
    ]);

    const academicClass = classSnap.exists
      ? (classSnap.data() as AcademicClass)
      : null;
    const batches = batchesSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as Batch,
    );
    const activeUsersByEmail = new Map(
      usersSnap.docs.map((d) => {
        const u = d.data() as UserProfile;
        return [u.email.toLowerCase(), u];
      }),
    );

    const resolveBatch = (rawBatchName: string): Batch | undefined => {
      const normalized = rawBatchName.trim().toLowerCase();
      return batches.find((b) => {
        const bNorm = b.name.trim().toLowerCase();
        return (
          bNorm === normalized ||
          bNorm === `batch ${normalized}` ||
          bNorm.replace(/^batch\s+/, "") === normalized
        );
      });
    };

    const batchErrors: string[] = [];
    const matchedRows: Array<{
      row: (typeof rows)[number];
      batch: Batch;
    }> = [];

    for (const row of rows) {
      const matched = resolveBatch(row.batchName);
      if (!matched) {
        batchErrors.push(
          `Batch "${row.batchName}" for ${row.email} does not exist under ${academicClass?.name ?? offering.classId}.`,
        );
      } else {
        matchedRows.push({ row, batch: matched });
      }
    }

    if (batchErrors.length > 0) {
      return NextResponse.json(
        { error: batchErrors[0], allErrors: batchErrors },
        { status: 400 },
      );
    }

    const now = new Date().toISOString();
    let autoEnrolledExisting = 0;

    await Promise.all(
      matchedRows.map(async ({ row, batch }) => {
        const entryId = slugifyId(offering.id, row.email);
        const entry: ApprovedStudentRosterEntry = {
          id: entryId,
          tenantId: offering.tenantId,
          departmentId: offering.departmentId,
          academicSessionId: offering.academicSessionId,
          classId: offering.classId,
          batchId: batch.id,
          subjectOfferingId: offering.id,
          rollNo: row.rollNo,
          studentName: row.name,
          email: row.email,
          uploadedByUid: auth.session.uid,
          status: "active",
          createdAt: now,
          updatedAt: now,
        };

        await db
          .collection("approvedStudentRoster")
          .doc(entryId)
          .set(entry, { merge: true });

        // If this student already has an active user account, sync their enrollment right away
        const existingUser = activeUsersByEmail.get(row.email);
        if (existingUser) {
          const enrollmentId = slugifyId(offering.classId, existingUser.uid);
          const enrollRef = db
            .collection("studentEnrollments")
            .doc(enrollmentId);
          const enrollSnap = await enrollRef.get();
          const existingOfferings = enrollSnap.exists
            ? ((enrollSnap.data() as StudentEnrollment).subjectOfferingIds ?? [])
            : [];
          const nextOfferings = Array.from(
            new Set([...existingOfferings, offering.id]),
          );

          const enrollmentDoc: StudentEnrollment = {
            id: enrollmentId,
            tenantId: offering.tenantId,
            departmentId: offering.departmentId,
            academicSessionId: offering.academicSessionId,
            studentId: existingUser.uid,
            classId: offering.classId,
            batchId: batch.id,
            rollNo: row.rollNo,
            subjectOfferingIds: nextOfferings,
            status: "active",
            createdAt: enrollSnap.exists
              ? (enrollSnap.data() as StudentEnrollment).createdAt
              : now,
            updatedAt: now,
          };

          const membershipId = slugifyId(offering.departmentId, existingUser.uid);
          const mRef = db.collection("memberships").doc(membershipId);
          const mSnap = await mRef.get();
          if (mSnap.exists) {
            const m = mSnap.data() as Membership;
            const mergedRoles = Array.from(new Set([...m.roles, "student"]));
            await mRef.update({
              roles: mergedRoles,
              classLabel: academicClass?.name ?? m.classLabel,
              semesterLabel: academicClass?.semesterLabel ?? m.semesterLabel,
              batchLabel: batch.name,
              rollNo: row.rollNo,
              updatedAt: now,
            });
          }

          await enrollRef.set(enrollmentDoc, { merge: true });
          autoEnrolledExisting += 1;
        }
      }),
    );

    invalidateDataCaches();
    return NextResponse.json(
      {
        ok: true,
        importedCount: matchedRows.length,
        autoEnrolledExisting,
        message: `Imported ${matchedRows.length} approved student(s) for this offering.`,
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to import roster.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

const patchRosterSchema = z.object({
  id: z.string().trim().min(1),
  status: z.enum(["active", "inactive"]),
});

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(["teacher", "hod", "admin"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = patchRosterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  }

  const db = getAdminDb();
  const ref = db.collection("approvedStudentRoster").doc(parsed.data.id);
  const snap = await ref.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Roster entry not found." }, { status: 404 });
  }

  const entry = snap.data() as ApprovedStudentRosterEntry;
  const offSnap = await db
    .collection("subjectOfferings")
    .doc(entry.subjectOfferingId)
    .get();
  if (!offSnap.exists) {
    return NextResponse.json({ error: "Offering not found." }, { status: 404 });
  }
  const offering = { id: offSnap.id, ...offSnap.data() } as SubjectOffering;

  const authorized = await canManageOfferingRoster(auth.session, offering);
  if (!authorized) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  await ref.update({
    status: parsed.data.status,
    updatedAt: new Date().toISOString(),
  });
  invalidateDataCaches();
  return NextResponse.json({ ok: true });
}
