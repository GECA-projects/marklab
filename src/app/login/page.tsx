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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--canvas)] px-4 py-12">
      <div className="flex w-full max-w-[960px] flex-col items-center justify-center rounded-[28px] bg-[var(--surface)] px-5 py-12 shadow-[0_12px_40px_rgba(17,19,24,0.06)] ring-1 ring-black/[0.04] sm:py-16">
        <Suspense fallback={<LoadingState label="Preparing sign-in..." />}>
          <LoginContent />
        </Suspense>
      </div>
    </div>
  );
}
