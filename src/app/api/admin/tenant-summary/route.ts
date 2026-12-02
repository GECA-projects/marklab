import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { getAdminDb } from "@/lib/firebase/admin";

export async function GET() {
  const auth = await requireApiAuth(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const db = getAdminDb();
  const [tenantsSnap, departmentsSnap, membershipsSnap] = await Promise.all([
    db.collection("tenants").get(),
    db.collection("departments").get(),
    db.collection("memberships").where("status", "==", "active").get(),
  ]);

  return NextResponse.json({
    scope: "super_admin",
    tenants: tenantsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    departments: departmentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    activeMembershipsCount: membershipsSnap.size,
  });
}
