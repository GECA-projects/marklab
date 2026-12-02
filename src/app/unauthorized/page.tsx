import { Suspense } from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { LoadingState } from "@/components/feedback/state-views";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getRoleHomePath } from "@/lib/auth/rbac";
import { getServerSession } from "@/lib/auth/session";

async function UnauthorizedContent() {
  const session = await getServerSession();
  const homeHref = session ? getRoleHomePath(session.primaryRole) : "/login";

  return (
    <Card className="w-full max-w-md border-red-200">
      <CardHeader>
        <div className="flex items-center gap-2.5 text-red-700">
          <ShieldAlert className="h-5 w-5" />
          <CardTitle>Access restricted</CardTitle>
        </div>
        <CardDescription>
          Your verified account does not have permission to open this route.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-3">
        <Link href={homeHref}>
          <Button type="button">
            {session ? "Return to my workspace" : "Go to sign in"}
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}

export default function UnauthorizedPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--background)] px-4 py-12">
      <Suspense fallback={<LoadingState label="Checking permissions..." />}>
        <UnauthorizedContent />
      </Suspense>
    </div>
  );
}
