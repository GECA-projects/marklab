import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth/session";
import { slugifyId } from "@/lib/auth/teacher-scope";
import { invalidateDataCaches } from "@/lib/cache/server-cache";
import { loadAcademicSnapshot } from "@/lib/data/academic-store";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  createBatchSchema,
  createClassSchema,
  createDepartmentSchema,
  createOfferingSchema,
  createProgramSchema,
  createSessionSchema,
  createSubjectSchema,
  createTenantSchema,
  updateBatchSchema,
  updateClassSchema,
  updateDepartmentSchema,
  updateOfferingSchema,
  updateProgramSchema,
  updateSessionSchema,
  updateSubjectSchema,
  updateTenantSchema,
} from "@/lib/validation/phase2";

const ENTITY_COLLECTION = {
  tenant: "tenants",
  department: "departments",
  program: "programs",
  session: "academicSessions",
  class: "classes",
  batch: "batches",
  subject: "subjects",
  offering: "subjectOfferings",
} as const;

type StructureEntity = keyof typeof ENTITY_COLLECTION;

const entityEnvelopeSchema = z.object({
  entityType: z.enum([
    "tenant",
    "department",
    "program",
    "session",
    "class",
    "batch",
    "subject",
    "offering",
  ]),
  data: z.record(z.string(), z.unknown()),
});

async function assertDocExists(
  db: FirebaseFirestore.Firestore,
  collection: string,
  id: string,
  label: string,
) {
  const snap = await db.collection(collection).doc(id).get();
  if (!snap.exists) {
    throw new Error(`${label} (${id}) was not found.`);
  }
  return snap.data()!;
}

export async function GET() {
  const auth = await requireApiAuth(["admin"]);
  if (!auth.ok) return auth.response;

  const snapshot = await loadAcademicSnapshot();
  return NextResponse.json(snapshot);
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["admin"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const envelope = entityEnvelopeSchema.safeParse(body);
    if (!envelope.success) {
      return NextResponse.json(
        { error: "Invalid request structure." },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const now = new Date().toISOString();
    const { entityType, data } = envelope.data;

    let id = "";
    let record: Record<string, unknown> = {};

    if (entityType === "tenant") {
      const parsed = createTenantSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid college data." },
          { status: 400 },
        );
      }
      id = slugifyId(parsed.data.shortCode);
      record = { ...parsed.data, id, status: "active", createdAt: now, updatedAt: now };
    } else if (entityType === "department") {
      const parsed = createDepartmentSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid department data." },
          { status: 400 },
        );
      }
      await assertDocExists(db, "tenants", parsed.data.tenantId, "College");
      id = slugifyId(parsed.data.tenantId, parsed.data.shortCode);
      record = { ...parsed.data, id, status: "active", createdAt: now, updatedAt: now };
    } else if (entityType === "program") {
      const parsed = createProgramSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid program data." },
          { status: 400 },
        );
      }
      await assertDocExists(db, "tenants", parsed.data.tenantId, "College");
      await assertDocExists(db, "departments", parsed.data.departmentId, "Department");
      id = slugifyId(parsed.data.departmentId, parsed.data.shortCode);
      record = { ...parsed.data, id, status: "active", createdAt: now, updatedAt: now };
    } else if (entityType === "session") {
      const parsed = createSessionSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid session data." },
          { status: 400 },
        );
      }
      await assertDocExists(db, "tenants", parsed.data.tenantId, "College");
      id = slugifyId(parsed.data.tenantId, parsed.data.name);
      record = { ...parsed.data, id, status: "active", createdAt: now, updatedAt: now };
    } else if (entityType === "class") {
      const parsed = createClassSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid class data." },
          { status: 400 },
        );
      }
      await Promise.all([
        assertDocExists(db, "tenants", parsed.data.tenantId, "College"),
        assertDocExists(db, "departments", parsed.data.departmentId, "Department"),
        assertDocExists(db, "programs", parsed.data.programId, "Program"),
        assertDocExists(db, "academicSessions", parsed.data.academicSessionId, "Session"),
      ]);
      id = slugifyId(
        parsed.data.departmentId,
        parsed.data.academicSessionId,
        parsed.data.name,
      );
      record = { ...parsed.data, id, status: "active", createdAt: now, updatedAt: now };
    } else if (entityType === "batch") {
      const parsed = createBatchSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid batch data." },
          { status: 400 },
        );
      }
      await assertDocExists(db, "classes", parsed.data.classId, "Class");
      id = slugifyId(parsed.data.classId, parsed.data.name);
      record = { ...parsed.data, id, status: "active", createdAt: now, updatedAt: now };
    } else if (entityType === "subject") {
      const parsed = createSubjectSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid subject data." },
          { status: 400 },
        );
      }
      await assertDocExists(db, "departments", parsed.data.departmentId, "Department");
      id = slugifyId(parsed.data.departmentId, parsed.data.code);
      record = { ...parsed.data, id, status: "active", createdAt: now, updatedAt: now };
    } else if (entityType === "offering") {
      const parsed = createOfferingSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid offering data." },
          { status: 400 },
        );
      }
      await Promise.all([
        assertDocExists(db, "classes", parsed.data.classId, "Class"),
        assertDocExists(db, "subjects", parsed.data.subjectId, "Subject"),
        assertDocExists(db, "academicSessions", parsed.data.academicSessionId, "Session"),
      ]);
      id = slugifyId(parsed.data.classId, parsed.data.subjectId);
      record = { ...parsed.data, id, status: "active", createdAt: now, updatedAt: now };
    }

    const collectionName = ENTITY_COLLECTION[entityType as StructureEntity];
    const ref = db.collection(collectionName).doc(id);
    const existing = await ref.get();
    if (existing.exists) {
      return NextResponse.json(
        { error: `A ${entityType} with ID "${id}" already exists.` },
        { status: 409 },
      );
    }

    await ref.set(record);
    invalidateDataCaches();
    return NextResponse.json({ ok: true, item: record }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save academic entity.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(["admin"], { request, rateLimitTier: "write" });
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const envelope = entityEnvelopeSchema.safeParse(body);
    if (!envelope.success) {
      return NextResponse.json(
        { error: "Invalid update payload." },
        { status: 400 },
      );
    }

    const { entityType, data } = envelope.data;
    const schemaMap = {
      tenant: updateTenantSchema,
      department: updateDepartmentSchema,
      program: updateProgramSchema,
      session: updateSessionSchema,
      class: updateClassSchema,
      batch: updateBatchSchema,
      subject: updateSubjectSchema,
      offering: updateOfferingSchema,
    };

    const parsed = schemaMap[entityType].safeParse(data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid update fields." },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const { id, ...rest } = parsed.data;
    const ref = db.collection(ENTITY_COLLECTION[entityType]).doc(id);
    const existing = await ref.get();
    if (!existing.exists) {
      return NextResponse.json(
        { error: `${entityType} (${id}) not found.` },
        { status: 404 },
      );
    }

    const updates = {
      ...Object.fromEntries(
        Object.entries(rest).filter(([, value]) => value !== undefined),
      ),
      updatedAt: new Date().toISOString(),
    };

    await ref.update(updates);
    invalidateDataCaches();
    return NextResponse.json({ ok: true, id, updates });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update entity.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
