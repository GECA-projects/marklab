import type { TeachingAllocation, TeachingComponent } from "@/types/domain";

export function filterTeacherAllocations(
  allocations: readonly TeachingAllocation[],
  teacherId: string,
  options?: {
    offeringId?: string;
    component?: TeachingComponent;
  },
): TeachingAllocation[] {
  return allocations.filter((allocation) => {
    if (allocation.status !== "active") return false;
    if (allocation.teacherId !== teacherId) return false;
    if (
      options?.offeringId &&
      allocation.subjectOfferingId !== options.offeringId
    ) {
      return false;
    }
    if (options?.component && allocation.component !== options.component) {
      return false;
    }
    return true;
  });
}

export function canTeacherAccessOfferingComponent(
  allocations: readonly TeachingAllocation[],
  teacherId: string,
  offeringId: string,
  component: TeachingComponent,
): boolean {
  return (
    filterTeacherAllocations(allocations, teacherId, {
      offeringId,
      component,
    }).length > 0
  );
}

export function canTeacherAccessBatch(
  allocation: Pick<TeachingAllocation, "status" | "batchIds">,
  batchId: string,
): boolean {
  if (allocation.status !== "active") return false;
  if (allocation.batchIds.length === 0) return true;
  return allocation.batchIds.includes(batchId);
}

export function slugifyId(...parts: string[]): string {
  return parts
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 160);
}
