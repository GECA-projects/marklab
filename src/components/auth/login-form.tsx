"use client";

import * as React from "react";
import Link from "next/link";
import { signInWithEmailAndPassword } from "firebase/auth";
import { ArrowUpRight, Lock, Mail } from "lucide-react";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code: unknown }).code)
      : "";

  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password. Check your college credentials and try again.";
    case "auth/too-many-requests":
      return "Too many failed attempts. Please wait a moment before trying again.";
    case "auth/network-request-failed":
      return "Network error while contacting authentication service.";
    default:
      return error instanceof Error
        ? error.message
        : "Sign-in failed. Please try again.";
  }
}

export function LoginForm() {
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const auth = getFirebaseClientAuth();
      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password,
      );
      const idToken = await credential.user.getIdToken();

      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });

      const payload = (await response.json()) as {
        error?: string;
        redirectTo?: string;
      };

      if (!response.ok) {
        setError(payload.error ?? "Unable to establish verified session.");
        setSubmitting(false);
        return;
      }

      // Full navigation ensures the newly-set HttpOnly session cookie is sent
      // on the next document request without hitting stale Next.js router cache.
      window.location.assign(payload.redirectTo ?? "/");
    } catch (err) {
      setError(mapFirebaseAuthError(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="bento-card w-full max-w-[440px] p-7 sm:p-8">
      <div className="flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5 rounded-full bg-[#f2f3f6] px-3.5 py-1.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1a1b1e] text-[11px] font-semibold text-white">
            M
          </span>
          <span className="text-sm font-semibold tracking-[-0.02em] text-[#111318]">
            MarkLab
          </span>
        </div>

        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-[#16b33e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#146ef5]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#f62a7c]" />
        </div>
      </div>

      <div className="mt-6 space-y-1.5">
        <h1 className="text-[26px] font-medium tracking-[-0.025em] text-[#111318]">
          Sign in to MarkLab
        </h1>
        <p className="text-sm text-[#6b7280]">
          Assignments and practicals, checked online.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        {error ? (
          <Alert variant="error" title="Sign-in unsuccessful">
            {error}
          </Alert>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-xs font-medium text-[#374151]">
            Institutional Email
          </Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#9ca3af]" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              placeholder="bt25f06f001@geca.ac.in"
              className="pl-10"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="password"
            className="text-xs font-medium text-[#374151]"
          >
            Password
          </Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#9ca3af]" />
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              placeholder="Enter your password"
              className="pl-10"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>

        <Button
          type="submit"
          size="lg"
          className="mt-2 w-full justify-between px-6"
          disabled={submitting}
        >
          <span>{submitting ? "Verifying session..." : "Sign in"}</span>
          <ArrowUpRight className="h-4 w-4" />
        </Button>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#e6e8ee] pt-4 text-xs text-[#6b7280]">
        <span>GECA · IT Department</span>
        <Link
          href="/onboarding"
          className="font-medium text-[#146ef5] hover:underline"
        >
          Activate Student / Request Faculty Access →
        </Link>
      </div>
    </div>
  );
}
