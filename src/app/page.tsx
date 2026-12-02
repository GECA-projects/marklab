import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoadingState } from "@/components/feedback/state-views";
import { getRoleHomePath } from "@/lib/auth/rbac";
import { getServerSession } from "@/lib/auth/session";

async function HomeRedirector(): Promise<React.ReactNode> {
  const session = await getServerSession();
  if (session) {
    redirect(getRoleHomePath(session.primaryRole));
  }
  redirect("/login");
}

export default function HomePage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Suspense fallback={<LoadingState label="Checking session..." />}>
        <HomeRedirector />
      </Suspense>
    </div>
  );
}
