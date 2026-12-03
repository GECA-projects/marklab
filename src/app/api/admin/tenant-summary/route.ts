import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { loadAdminOverviewMetrics } from "@/lib/data/certification-store";

export async function GET() {
  const auth = await requireApiAuth(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const metrics = await loadAdminOverviewMetrics();

  return NextResponse.json({
    scope: "super_admin",
    tenants: metrics.tenants,
    departments: metrics.departments,
    activeMembershipsCount: metrics.memberships.filter(
      (m) => m.status === "active",
    ).length,
    counts: metrics.counts,
  });
}
