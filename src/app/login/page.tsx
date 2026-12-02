import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { LoadingState } from "@/components/feedback/state-views";
import { getRoleHomePath } from "@/lib/auth/rbac";
import { getServerSession } from "@/lib/auth/session";

async function LoginContent() {
  const session = await getServerSession();
  if (session) {
    redirect(getRoleHomePath(session.primaryRole));
  }
  return <LoginForm />;
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--background)] px-4 py-12">
      <div className="mb-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#1e3a5f]">
          GECA · Academic Portal
        </p>
      </div>
      <Suspense fallback={<LoadingState label="Preparing sign-in..." />}>
        <LoginContent />
      </Suspense>
    </div>
  );
}
