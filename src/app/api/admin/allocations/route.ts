import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth/session";
import { invalidateDataCaches } from "@/lib/cache/server-cache";
import { slugifyId } from "@/lib/auth/teacher-scope";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  createAllocationSchema,
  createEnrollmentSchema,
  updateAllocationSchema,
  updateEnrollmentSchema,
} from "@/lib/validation/phase2";
import type {
  AcademicClass,
  Batch,
  Membership,
  StudentEnrollment,
  Subject,
  SubjectOffering,
  TeachingAllocation,
} from "@/types/domain";

const postEnvelopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("allocation"), data: createAllocationSchema }),
  z.object({ kind: z.literal("enrollment"), data: createEnrollmentSchema }),
]);

const patchEnvelopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("allocation"), data: updateAllocationSchema }),
  z.object({ kind: z.literal("enrollment"), data: updateEnrollmentSchema }),
]);

export async function GET() {
  const auth = await requireApiAuth(["admin"]);
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  const [allocationsSnap, enrollmentsSnap] = await Promise.all([
    db.collection("teachingAllocations").get(),
    db.collection("studentEnrollments").get(),
  ]);

  return NextResponse.json({
    teachingAllocations: allocationsSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as TeachingAllocation,
    ),
    studentEnrollments: enrollmentsSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as StudentEnrollment,
    ),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["admin"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = postEnvelopeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request data." },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const now = new Date().toISOString();

    if (parsed.data.kind === "allocation") {
      const { subjectOfferingId, teacherId, component, batchIds } =
        parsed.data.data;

      const [offeringSnap, userSnap, teacherMembershipsSnap] = await Promise.all([
        db.collection("subjectOfferings").doc(subjectOfferingId).get(),
        db.collection("users").doc(teacherId).get(),
        db
          .collection("memberships")
          .where("userId", "==", teacherId)
          .where("status", "==", "active")
          .get(),
      ]);

      if (!offeringSnap.exists) {
        return NextResponse.json(
          { error: "Subject offering does not exist." },
          { status: 404 },
        );
      }
      if (!userSnap.exists) {
        return NextResponse.json(
          { error: "Teacher account does not exist." },
          { status: 404 },
        );
      }

      const teacherMemberships = teacherMembershipsSnap.docs.map(
        (d) => d.data() as Membership,
      );
      const hasFacultyRole = teacherMemberships.some(
        (m) => m.roles.includes("teacher") || m.roles.includes("hod"),
      );
      if (!hasFacultyRole) {
        return NextResponse.json(
          {
            error:
              "Selected user must hold an active teacher or HOD membership.",
          },
          { status: 400 },
        );
      }

      const offering = {
        id: offeringSnap.id,
        ...offeringSnap.data(),
      } as SubjectOffering;

      const subjectSnap = await db
        .collection("subjects")
        .doc(offering.subjectId)
        .get();
      if (!subjectSnap.exists) {
        return NextResponse.json(
          { error: "Subject definition missing for this offering." },
          { status: 400 },
        );
      }
      const subject = subjectSnap.data() as Subject;
      if (component === "theory" && !subject.hasTheory) {
        return NextResponse.json(
          { error: `${subject.name} does not have a theory component.` },
          { status: 400 },
        );
      }
      if (component === "practical" && !subject.hasPractical) {
        return NextResponse.json(
          { error: `${subject.name} does not have a practical component.` },
          { status: 400 },
        );
      }

      const uniqueBatchIds = Array.from(new Set(batchIds));
      if (uniqueBatchIds.length > 0) {
        const batchSnaps = await Promise.all(
          uniqueBatchIds.map((id) => db.collection("batches").doc(id).get()),
        );
        for (const snap of batchSnaps) {
          if (!snap.exists) {
            return NextResponse.json(
              { error: `Batch (${snap.id}) does not exist.` },
              { status: 400 },
            );
          }
          const batch = snap.data() as Batch;
          if (batch.classId !== offering.classId) {
            return NextResponse.json(
              {
                error: `Batch "${batch.name}" does not belong to the offering's class.`,
              },
              { status: 400 },
            );
          }
        }
      }

      const id = slugifyId(subjectOfferingId, component, teacherId);
      const allocation: TeachingAllocation = {
        id,
        tenantId: offering.tenantId,
        departmentId: offering.departmentId,
        academicSessionId: offering.academicSessionId,
        subjectOfferingId,
        teacherId,
        component,
        classId: offering.classId,
        batchIds: uniqueBatchIds,
        status: "active",
        createdAt: now,
        updatedAt: now,
      };

      await db
        .collection("teachingAllocations")
        .doc(id)
        .set(allocation, { merge: true });
      invalidateDataCaches();
      return NextResponse.json(
        { ok: true, item: allocation },
        { status: 201 },
      );
    }

    // Student enrollment
    const { studentId, classId, batchId, rollNo } = parsed.data.data;
    const [studentSnap, studentMembershipsSnap, classSnap, batchSnap] =
      await Promise.all([
        db.collection("users").doc(studentId).get(),
        db
          .collection("memberships")
          .where("userId", "==", studentId)
          .where("status", "==", "active")
          .get(),
        db.collection("classes").doc(classId).get(),
        db.collection("batches").doc(batchId).get(),
      ]);

    if (!studentSnap.exists) {
      return NextResponse.json(
        { error: "Student account not found." },
        { status: 404 },
      );
    }
    const studentMemberships = studentMembershipsSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as Membership,
    );
    const primaryStudentMembership = studentMemberships.find((m) =>
      m.roles.includes("student"),
    );
    if (!primaryStudentMembership) {
      return NextResponse.json(
        { error: "Selected user does not hold an active student membership." },
        { status: 400 },
      );
    }
    if (!classSnap.exists || !batchSnap.exists) {
      return NextResponse.json(
        { error: "Selected class or batch does not exist." },
        { status: 400 },
      );
    }
    const academicClass = {
      id: classSnap.id,
      ...classSnap.data(),
    } as AcademicClass;
    const batch = { id: batchSnap.id, ...batchSnap.data() } as Batch;
    if (batch.classId !== academicClass.id) {
      return NextResponse.json(
        { error: "Selected batch does not belong to the chosen class." },
        { status: 400 },
      );
    }

    const enrollmentId = slugifyId(academicClass.id, studentId);
    const enrollment: StudentEnrollment = {
      id: enrollmentId,
      tenantId: academicClass.tenantId,
      departmentId: academicClass.departmentId,
      academicSessionId: academicClass.academicSessionId,
      studentId,
      classId: academicClass.id,
      batchId: batch.id,
      rollNo,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    await Promise.all([
      db
        .collection("studentEnrollments")
        .doc(enrollmentId)
        .set(enrollment, { merge: true }),
      db.collection("memberships").doc(primaryStudentMembership.id).update({
        classLabel: academicClass.name,
        semesterLabel: academicClass.semesterLabel,
        batchLabel: batch.name,
        rollNo,
        updatedAt: now,
      }),
    ]);

    invalidateDataCaches();
    return NextResponse.json({ ok: true, item: enrollment }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save allocation.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(["admin"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = patchEnvelopeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid update data." },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const now = new Date().toISOString();

    if (parsed.data.kind === "allocation") {
      const { id, ...rest } = parsed.data.data;
      const ref = db.collection("teachingAllocations").doc(id);
      const snap = await ref.get();
      if (!snap.exists) {
        return NextResponse.json(
          { error: "Allocation not found." },
          { status: 404 },
        );
      }
      await ref.update({
        ...Object.fromEntries(
          Object.entries(rest).filter(([, v]) => v !== undefined),
        ),
        updatedAt: now,
      });
      invalidateDataCaches();
      return NextResponse.json({ ok: true, id });
    }

    const { id, ...rest } = parsed.data.data;
    const ref = db.collection("studentEnrollments").doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { error: "Enrollment not found." },
        { status: 404 },
      );
    }
    await ref.update({
      ...Object.fromEntries(
        Object.entries(rest).filter(([, v]) => v !== undefined),
      ),
      updatedAt: now,
    });
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update allocation.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
