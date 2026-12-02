"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpenCheck,
  Building2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";
import { signOut } from "firebase/auth";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AuthSession, PrimaryPortalRole } from "@/types/domain";

interface NavItem {
  href: string;
  label: string;
  icon: "dashboard" | "teacher" | "student";
}

function getNavItems(activePortal: PrimaryPortalRole): NavItem[] {
  if (activePortal === "admin") {
    return [{ href: "/admin", label: "Overview", icon: "dashboard" }];
  }
  if (activePortal === "teacher") {
    return [{ href: "/teacher", label: "Faculty Workspace", icon: "teacher" }];
  }
  if (activePortal === "student") {
    return [{ href: "/student", label: "Student Workspace", icon: "student" }];
  }
  return [];
}

function NavIcon({ icon }: { icon: NavItem["icon"] }) {
  if (icon === "teacher") return <BookOpenCheck className="h-4 w-4" />;
  if (icon === "student") return <GraduationCap className="h-4 w-4" />;
  return <LayoutDashboard className="h-4 w-4" />;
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

  const navItems = getNavItems(activePortal);

  const availablePortals: { role: PrimaryPortalRole; href: string; label: string }[] =
    [];
  if (session.roles.includes("admin")) {
    availablePortals.push({ role: "admin", href: "/admin", label: "Admin" });
  }
  if (session.roles.includes("teacher") || session.roles.includes("hod")) {
    availablePortals.push({
      role: "teacher",
      href: "/teacher",
      label: "Faculty",
    });
  }
  if (session.roles.includes("student")) {
    availablePortals.push({
      role: "student",
      href: "/student",
      label: "Student",
    });
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
      try {
        await signOut(getFirebaseClientAuth());
      } catch {
        // Ignore if client Firebase auth state is already cleared.
      }
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const roleBadgeLabel =
    activePortal === "admin"
      ? "Super-Admin"
      : session.roles.includes("hod") && activePortal === "teacher"
        ? "HOD / Faculty"
        : activePortal === "teacher"
          ? "Faculty"
          : activePortal === "student"
            ? "Student"
            : "Certifier";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1e3a5f] text-white font-semibold text-sm">
            ML
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-slate-900">
              MarkLab
            </p>
            <p className="truncate text-xs text-slate-500">
              Assignments &amp; practicals
            </p>
          </div>
        </div>

        <div className="px-3 pt-4">
          <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-[#eef2ff] text-[#1e3a5f]"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                  )}
                >
                  <NavIcon icon={item.icon} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {availablePortals.length > 1 ? (
          <div className="px-3 pt-6">
            <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Switch Role View
            </p>
            <div className="flex flex-wrap gap-1.5 px-2">
              {availablePortals.map((portal) => (
                <Link
                  key={portal.role}
                  href={portal.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                    portal.role === activePortal
                      ? "border-[#1e3a5f] bg-[#1e3a5f] text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                  )}
                >
                  {portal.label}
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="border-t border-slate-200 p-4">
        <div className="mb-3 rounded-lg bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-medium text-slate-900">
              {session.displayName}
            </p>
            <Badge variant="navy">{roleBadgeLabel}</Badge>
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {session.email}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full justify-center"
          onClick={handleSignOut}
          disabled={signingOut}
        >
          <LogOut className="h-3.5 w-3.5" />
          {signingOut ? "Signing out..." : "Sign out"}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--background)] lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:border-r lg:border-slate-200 lg:bg-white">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white shadow-xl">
            <div className="absolute right-3 top-3">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close navigation"
                onClick={() => setMobileOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="flex items-center gap-2 min-w-0">
              <Building2 className="h-4 w-4 shrink-0 text-[#1e3a5f]" />
              <span className="truncate text-sm font-medium text-slate-800">
                {session.activeContextLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              Verified session
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
