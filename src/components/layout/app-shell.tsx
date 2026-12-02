"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";
import { signOut } from "firebase/auth";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { AuthSession, PrimaryPortalRole } from "@/types/domain";

interface TopTab {
  href: string;
  label: string;
  active: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ML";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

export function AppShell({
  session,
  activePortal,
  children,
}: {
  session: AuthSession;
  activePortal: PrimaryPortalRole;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const tabs: TopTab[] = [];
  if (session.roles.includes("admin")) {
    tabs.push({
      href: "/admin",
      label: "Admin Overview",
      active: pathname.startsWith("/admin"),
    });
  }
  if (session.roles.includes("teacher") || session.roles.includes("hod")) {
    tabs.push({
      href: "/teacher",
      label: "Faculty",
      active: pathname.startsWith("/teacher"),
    });
  }
  if (session.roles.includes("student")) {
    tabs.push({
      href: "/student",
      label: "Student",
      active: pathname.startsWith("/student"),
    });
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
      try {
        await signOut(getFirebaseClientAuth());
      } catch {
        // Ignore if Firebase client state is already cleared.
      }
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const roleLabel =
    activePortal === "admin"
      ? "Super-Admin"
      : session.roles.includes("hod") && activePortal === "teacher"
        ? "HOD / Faculty"
        : activePortal === "teacher"
          ? "Faculty"
          : activePortal === "student"
            ? "Student"
            : "Certifier";

  const initials = getInitials(session.displayName);

  return (
    <div className="min-h-screen bg-[var(--canvas)] px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-[1260px] flex-col rounded-[28px] bg-[var(--surface)] p-4 shadow-[0_12px_40px_rgba(17,19,24,0.06)] ring-1 ring-black/[0.04] sm:p-7">
        {/* Top Floating Pill Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-6">
          {/* Left: Brand Pill */}
          <div className="flex items-center gap-2.5">
            <Link
              href={
                activePortal === "admin"
                  ? "/admin"
                  : activePortal === "teacher"
                    ? "/teacher"
                    : "/student"
              }
              className="inline-flex items-center gap-2.5 rounded-full bg-[#f0f1f5] px-4 py-2 transition-colors hover:bg-[#e7e9ef]"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1a1b1e] text-[11px] font-semibold text-white">
                M
              </span>
              <span className="text-sm font-semibold tracking-[-0.02em] text-[#111318]">
                MarkLab
              </span>
            </Link>

            <span className="hidden items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#4b5563] shadow-2xs ring-1 ring-black/[0.05] xl:inline-flex">
              <Building2 className="h-3.5 w-3.5 text-[#146ef5]" />
              {session.activeContextLabel}
            </span>
          </div>

          {/* Center: Pill Navigation */}
          <nav
            aria-label="Workspace navigation"
            className="hidden items-center gap-1.5 md:flex"
          >
            {tabs.map((tab) => (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  "rounded-full px-5 py-2.5 text-sm font-medium transition-all",
                  tab.active
                    ? "bg-[#1a1b1e] text-white shadow-xs"
                    : "bg-[#f0f1f5] text-[#4b5563] hover:bg-[#e6e8ee] hover:text-[#111318]",
                )}
              >
                {tab.label}
              </Link>
            ))}
          </nav>

          {/* Right: Status + User Pill + Sign Out */}
          <div className="flex items-center gap-2">
            <span
              title="Server-verified session"
              className="hidden h-10 items-center gap-1.5 rounded-full bg-[#f0f1f5] px-3.5 text-xs font-medium text-[#374151] sm:inline-flex"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#16b33e]" />
              <span>{roleLabel}</span>
            </span>

            <div className="hidden items-center gap-2.5 rounded-full bg-white py-1 pl-1.5 pr-3 shadow-2xs ring-1 ring-black/[0.05] sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1a1b1e] text-xs font-semibold text-white">
                {initials}
              </span>
              <div className="max-w-[140px] leading-tight">
                <p className="truncate text-xs font-medium text-[#111318]">
                  {session.displayName}
                </p>
                <p className="truncate text-[10px] text-[#6b7280]">
                  {session.email}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-10 rounded-full px-4 text-xs font-medium"
              onClick={handleSignOut}
              disabled={signingOut}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{signingOut ? "Signing out..." : "Sign out"}</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="md:hidden"
              aria-label="Open navigation"
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </Button>
          </div>
        </header>

        {/* Mobile Drawer Pills */}
        {mobileOpen ? (
          <div className="mb-5 rounded-[20px] bg-white p-4 shadow-xs ring-1 ring-black/[0.05] md:hidden">
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#e6e8ee] pb-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#111318]">
                  {session.displayName}
                </p>
                <p className="truncate text-xs text-[#6b7280]">
                  {session.activeContextLabel}
                </p>
              </div>
              <span className="rounded-full bg-[#f2f3f6] px-2.5 py-1 text-xs font-medium text-[#111318]">
                {roleLabel}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {tabs.map((tab) => (
                <Link
                  key={tab.href}
                  href={tab.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-full px-4 py-2 text-xs font-medium transition-colors",
                    tab.active
                      ? "bg-[#1a1b1e] text-white"
                      : "bg-[#f2f3f6] text-[#4b5563]",
                  )}
                >
                  {tab.label}
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        {/* Page Content */}
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
