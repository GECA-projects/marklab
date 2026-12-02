import { describe, expect, it } from "vitest";
import {
  canTeacherAccessBatch,
  canTeacherAccessOfferingComponent,
  filterTeacherAllocations,
} from "@/lib/auth/teacher-scope";
import {
  createAllocationSchema,
  createDepartmentSchema,
  createUserSchema,
} from "@/lib/validation/phase2";
import type { TeachingAllocation } from "@/types/domain";

const SAMPLE_ALLOCATIONS: TeachingAllocation[] = [
  {
    id: "alloc-1",
    tenantId: "geca",
    departmentId: "geca-it",
    academicSessionId: "geca-2026-27",
    subjectOfferingId: "off-oop",
    teacherId: "teacher-theory",
    component: "theory",
    classId: "class-sy-it",
    batchIds: [],
    status: "active",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "alloc-2",
    tenantId: "geca",
    departmentId: "geca-it",
    academicSessionId: "geca-2026-27",
    subjectOfferingId: "off-dbms",
    teacherId: "teacher-theory",
    component: "theory",
    classId: "class-sy-it",
    batchIds: [],
    status: "active",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "alloc-3",
    tenantId: "geca",
    departmentId: "geca-it",
    academicSessionId: "geca-2026-27",
    subjectOfferingId: "off-oop",
    teacherId: "teacher-practical",
    component: "practical",
    classId: "class-sy-it",
    batchIds: ["batch-a"],
    status: "active",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "alloc-4",
    tenantId: "geca",
    departmentId: "geca-it",
    academicSessionId: "geca-2026-27",
    subjectOfferingId: "off-cn",
    teacherId: "teacher-practical",
    component: "theory",
    classId: "class-sy-it",
    batchIds: [],
    status: "inactive",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
];

describe("Phase 2 teaching allocation scope isolation", () => {
  it("returns only offerings allocated to the teacher", () => {
    const visible = filterTeacherAllocations(SAMPLE_ALLOCATIONS, "teacher-theory");
    expect(visible.map((a) => a.subjectOfferingId)).toEqual([
      "off-oop",
      "off-dbms",
    ]);
  });

  it("blocks practical-only teacher from accessing theory resources on same offering", () => {
    expect(
      canTeacherAccessOfferingComponent(
        SAMPLE_ALLOCATIONS,
        "teacher-practical",
        "off-oop",
        "practical",
      ),
    ).toBe(true);

    expect(
      canTeacherAccessOfferingComponent(
        SAMPLE_ALLOCATIONS,
        "teacher-practical",
        "off-oop",
        "theory",
      ),
    ).toBe(false);
  });

  it("ignores inactive allocations", () => {
    expect(
      canTeacherAccessOfferingComponent(
        SAMPLE_ALLOCATIONS,
        "teacher-practical",
        "off-cn",
        "theory",
      ),
    ).toBe(false);
  });

  it("restricts batch access to authorized batches", () => {
    const pracAlloc = SAMPLE_ALLOCATIONS[2]!;
    expect(canTeacherAccessBatch(pracAlloc, "batch-a")).toBe(true);
    expect(canTeacherAccessBatch(pracAlloc, "batch-b")).toBe(false);

    const theoryAlloc = SAMPLE_ALLOCATIONS[0]!;
    expect(canTeacherAccessBatch(theoryAlloc, "batch-b")).toBe(true);
  });
});

describe("Phase 2 validation schemas", () => {
  it("normalizes department shortCode to uppercase", () => {
    const parsed = createDepartmentSchema.parse({
      tenantId: "geca",
      name: "Computer Science",
      shortCode: "cse",
      emailDeptCode: "f05",
    });
    expect(parsed.shortCode).toBe("CSE");
  });

  it("rejects allocation with invalid component", () => {
    const res = createAllocationSchema.safeParse({
      subjectOfferingId: "off-oop",
      teacherId: "u1",
      component: "viva",
    });
    expect(res.success).toBe(false);
  });

  it("requires at least one role when provisioning user", () => {
    const res = createUserSchema.safeParse({
      email: "test@geca.ac.in",
      displayName: "Test User",
      tenantId: "geca",
      departmentId: "geca-it",
      roles: [],
    });
    expect(res.success).toBe(false);
  });
});
