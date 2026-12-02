import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { canTeacherAccessOfferingComponent } from "@/lib/auth/teacher-scope";
import { loadTeacherScopedOfferings } from "@/lib/data/academic-store";
import type { TeachingComponent } from "@/types/domain";

export async function GET(
  request: Request,
  context: { params: Promise<{ offeringId: string }> },
) {
  const auth = await requireApiAuth(["teacher", "hod"]);
  if (!auth.ok) {
    return auth.response;
  }

  const { offeringId } = await context.params;
  const { searchParams } = new URL(request.url);
  const componentParam = searchParams.get("component");

  if (
    componentParam &&
    componentParam !== "theory" &&
    componentParam !== "practical"
  ) {
    return NextResponse.json(
      { error: "Invalid component filter; expected theory or practical." },
      { status: 400 },
    );
  }

  const scopedOfferings = await loadTeacherScopedOfferings(auth.session.uid);
  const allocations = scopedOfferings.map((item) => item.allocation);

  if (componentParam) {
    const allowed = canTeacherAccessOfferingComponent(
      allocations,
      auth.session.uid,
      offeringId,
      componentParam as TeachingComponent,
    );
    if (!allowed) {
      return NextResponse.json(
        {
          error: `Forbidden: you are not allocated to ${componentParam} for this subject offering.`,
        },
        { status: 403 },
      );
    }
  }

  const matching = scopedOfferings.filter(
    (item) =>
      item.offering.id === offeringId &&
      (!componentParam || item.allocation.component === componentParam),
  );

  if (matching.length === 0) {
    return NextResponse.json(
      {
        error:
          "Forbidden: you do not have an active teaching allocation for this subject offering.",
      },
      { status: 403 },
    );
  }

  return NextResponse.json({
    offeringId,
    allocations: matching,
  });
}
