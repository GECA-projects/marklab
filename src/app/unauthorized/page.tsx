import { Suspense } from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { LoadingState } from "@/components/feedback/state-views";
import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { getRoleHomePath } from "@/lib/auth/rbac";
import { getServerSession } from "@/lib/auth/session";

async function UnauthorizedContent() {
  const session = await getServerSession();
  const homeHref = session ? getRoleHomePath(session.primaryRole) : "/login";

  return (
    <div className="bento-card w-full max-w-md p-7">
      <div className="flex items-center gap-3.5">
        <IconBadge tone="pink">
          <ShieldAlert className="h-4 w-4" />
        </IconBadge>
        <div>
          <h1 className="text-lg font-medium tracking-[-0.02em] text-[#111318]">
            Access restricted
          </h1>
          <p className="text-sm text-[#6b7280]">
            Your verified role cannot open this workspace route.
          </p>
        </div>
      </div>
      <div className="mt-6 flex items-center justify-end">
        <Link href={homeHref}>
          <Button type="button">
            {session ? "Return to my workspace" : "Go to sign in"}
          </Button>
        </Link>
      </div>
    </div>
  );
}

export default function UnauthorizedPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--canvas)] px-4 py-12">
      <Suspense fallback={<LoadingState label="Checking permissions..." />}>
        <UnauthorizedContent />
      </Suspense>
    </div>
  );
}
