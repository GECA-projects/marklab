"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpenCheck,
  Building2,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  GitBranch,
  GraduationCap,
  Layers,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  PenTool,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { signOut } from "firebase/auth";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { AuthSession, PrimaryPortalRole } from "@/types/domain";

type NavIconType =
  | "admin"
  | "structure"
  | "users"
  | "allocations"
  | "onboarding"
  | "roster"
  | "activities"
  | "evaluations"
  | "tracker"
  | "certifications"
  | "settings"
  | "index"
  | "work"
  | "teacher"
  | "student";

interface NavItem {
  href: string;
  label: string;
  icon: NavIconType;
  dotColor: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ML";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

function NavIcon({ icon }: { icon: NavIconType }) {
  switch (icon) {
    case "structure":
      return <Layers className="h-4 w-4" />;
    case "users":
      return <Users className="h-4 w-4" />;
    case "allocations":
      return <GitBranch className="h-4 w-4" />;
    case "onboarding":
      return <ClipboardCheck className="h-4 w-4" />;
    case "roster":
      return <FileSpreadsheet className="h-4 w-4" />;
    case "activities":
      return <ClipboardCheck className="h-4 w-4" />;
    case "evaluations":
      return <FileCheck2 className="h-4 w-4" />;
    case "tracker":
      return <ListChecks className="h-4 w-4" />;
    case "certifications":
      return <ShieldCheck className="h-4 w-4" />;
    case "settings":
      return <PenTool className="h-4 w-4" />;
    case "index":
      return <ListChecks className="h-4 w-4" />;
    case "work":
      return <FileCheck2 className="h-4 w-4" />;
    case "teacher":
      return <BookOpenCheck className="h-4 w-4" />;
    case "student":
      return <GraduationCap className="h-4 w-4" />;
    default:
      return <LayoutDashboard className="h-4 w-4" />;
  }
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

  const navItems: NavItem[] = [];
  if (activePortal === "admin") {
    navItems.push(
      {
        href: "/admin",
        label: "Overview",
        icon: "admin",
        dotColor: "#16b33e",
      },
      {
        href: "/admin/structure",
        label: "Academic Setup",
        icon: "structure",
        dotColor: "#146ef5",
      },
      {
        href: "/admin/users",
        label: "Users & Roster",
        icon: "users",
        dotColor: "#f62a7c",
      },
      {
        href: "/admin/allocations",
        label: "Allocations",
        icon: "allocations",
        dotColor: "#16b33e",
      },
      {
        href: "/admin/onboarding",
        label: "Faculty Requests",
        icon: "onboarding",
        dotColor: "#146ef5",
      },
      {
        href: "/admin/certifications",
        label: "Certifications",
        icon: "certifications",
        dotColor: "#f62a7c",
      },
    );
  } else if (activePortal === "teacher") {
    navItems.push(
      {
        href: "/teacher",
        label: "Faculty Workspace",
        icon: "teacher",
        dotColor: "#146ef5",
      },
      {
        href: "/teacher/activities",
        label: "Assignments & Practicals",
        icon: "activities",
        dotColor: "#f62a7c",
      },
      {
        href: "/teacher/evaluations",
        label: "Evaluate & Index",
        icon: "evaluations",
        dotColor: "#16b33e",
      },
      {
        href: "/teacher/tracker",
        label: "Batch Tracker",
        icon: "tracker",
        dotColor: "#f62a7c",
      },
      {
        href: "/teacher/settings",
        label: "My Signature",
        icon: "settings",
        dotColor: "#146ef5",
      },
      {
        href: "/teacher/roster",
        label: "Student Roster",
        icon: "roster",
        dotColor: "#16b33e",
      },
    );
    if (session.roles.includes("hod")) {
      navItems.push(
        {
          href: "/teacher/onboarding",
          label: "Faculty Approvals",
          icon: "onboarding",
          dotColor: "#f62a7c",
        },
        {
          href: "/teacher/certifications",
          label: "Certifications",
          icon: "certifications",
          dotColor: "#16b33e",
        },
      );
    }
  } else if (activePortal === "student") {
    navItems.push(
      {
        href: "/student",
        label: "Student Workspace",
        icon: "student",
        dotColor: "#f62a7c",
      },
      {
        href: "/student/work",
        label: "My Work & PDFs",
        icon: "work",
        dotColor: "#16b33e",
      },
      {
        href: "/student/index",
        label: "Practical Index",
        icon: "index",
        dotColor: "#146ef5",
      },
    );
  } else if (activePortal === "pa") {
    navItems.push({
      href: "/pa",
      label: "Index Certification",
      icon: "certifications",
      dotColor: "#16b33e",
    });
  }

  const portalTabs: Array<{
    href: string;
    label: string;
    active: boolean;
    icon: NavIconType;
    dotColor: string;
  }> = [];

  if (session.roles.includes("admin")) {
    portalTabs.push({
      href: "/admin",
      label: "Admin",
      active: pathname.startsWith("/admin"),
      icon: "admin",
      dotColor: "#16b33e",
    });
  }
  if (session.roles.includes("teacher") || session.roles.includes("hod")) {
    portalTabs.push({
      href: "/teacher",
      label: "Faculty",
      active: pathname.startsWith("/teacher"),
      icon: "teacher",
      dotColor: "#146ef5",
    });
  }
  if (session.roles.includes("student")) {
    portalTabs.push({
      href: "/student",
      label: "Student",
      active: pathname.startsWith("/student"),
      icon: "student",
      dotColor: "#f62a7c",
    });
  }

  if (session.roles.includes("pa")) {
    portalTabs.push({
      href: "/pa",
      label: "PA Certifier",
      active: pathname.startsWith("/pa"),
      icon: "certifications",
      dotColor: "#16b33e",
    });
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      try {
        await signOut(getFirebaseClientAuth());
      } catch {
        // Ignore if Firebase client state is already cleared.
      }
      await fetch("/api/auth/session", { method: "DELETE" });
      router.replace("/login");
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

  const sidebarBody = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        {/* Brand Pill */}
        <Link
          prefetch={false}
          href={
            activePortal === "admin"
              ? "/admin"
              : activePortal === "teacher"
                ? "/teacher"
                : activePortal === "pa"
                  ? "/pa"
                  : "/student"
          }
          onClick={() => setMobileOpen(false)}
          className="flex items-center justify-between rounded-full bg-[#f2f3f6] px-3.5 py-2.5 transition-colors hover:bg-[#e7e9ef]"
        >
          <span className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1a1b1e] text-xs font-semibold text-white">
              M
            </span>
            <span className="text-sm font-semibold tracking-[-0.02em] text-[#111318]">
              MarkLab
            </span>
          </span>
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="h-2 w-2 rounded-full bg-[#16b33e]" />
            <span className="h-2 w-2 rounded-full bg-[#146ef5]" />
            <span className="h-2 w-2 rounded-full bg-[#f62a7c]" />
          </span>
        </Link>

        {/* Primary Navigation */}
        <div>
          <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#9ca3af]">
            Workspace
          </p>
          <nav aria-label="Sidebar navigation" className="space-y-1.5">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center justify-between rounded-full px-4 py-2.5 text-sm font-medium transition-all",
                    isActive
                      ? "bg-[#1a1b1e] text-white shadow-xs"
                      : "bg-[#f7f8fa] text-[#4b5563] hover:bg-[#eef0f4] hover:text-[#111318]",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <NavIcon icon={item.icon} />
                    <span>{item.label}</span>
                  </span>
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: item.dotColor }}
                  />
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Role Portal Switcher */}
        {portalTabs.length > 1 ? (
          <div>
            <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#9ca3af]">
              Role Portals
            </p>
            <div className="space-y-1.5">
              {portalTabs.map((tab) => (
                <Link
                  key={tab.href}
                  href={tab.href}
                  prefetch={false}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center justify-between rounded-full px-4 py-2 text-xs font-medium transition-all",
                    tab.active
                      ? "bg-[#f2f3f6] text-[#111318] ring-1 ring-black/[0.06]"
                      : "text-[#6b7280] hover:bg-[#f7f8fa] hover:text-[#111318]",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <NavIcon icon={tab.icon} />
                    <span>{tab.label}</span>
                  </span>
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: tab.dotColor }}
                  />
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Bottom Tenant & User Card */}
      <div className="space-y-2.5 pt-4">
        <div className="rounded-[18px] bg-[#f7f8fa] p-3.5 ring-1 ring-black/[0.04]">
          <div className="flex items-center gap-2 text-xs font-medium text-[#111318]">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-[#146ef5]" />
            <span className="truncate">{session.activeContextLabel}</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[#6b7280]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#16b33e]" />
            <span>Verified · {roleLabel}</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 rounded-[18px] bg-[#f7f8fa] p-3 ring-1 ring-black/[0.04]">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1a1b1e] text-xs font-semibold text-white">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[#111318]">
              {session.displayName}
            </p>
            <p className="truncate text-[11px] text-[#6b7280]">
              {session.email}
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--canvas)] px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-[1340px] gap-5 rounded-[28px] bg-[var(--surface)] p-4 shadow-[0_12px_40px_rgba(17,19,24,0.06)] ring-1 ring-black/[0.04] sm:p-6">
        {/* Left Bento Sidebar (Desktop) */}
        <aside className="bento-card hidden w-64 shrink-0 lg:block">
          {sidebarBody}
        </aside>

        {/* Mobile Slide-Over Sidebar */}
        {mobileOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-[#111318]/25 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="relative z-10 m-3 w-72 max-w-[85vw] rounded-[24px] bg-white shadow-xl">
              <div className="flex justify-end px-4 pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Close navigation"
                  onClick={() => setMobileOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="h-[calc(100%-3rem)]">{sidebarBody}</div>
            </aside>
          </div>
        ) : null}

        {/* Right Column: Top Pill Bar + Main Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex flex-wrap items-center justify-between gap-3 pb-5">
            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="lg:hidden"
                aria-label="Open navigation"
                onClick={() => setMobileOpen(true)}
              >
                <Menu className="h-4 w-4" />
              </Button>

              <nav
                aria-label="Top workspace navigation"
                className="hidden flex-wrap items-center gap-1.5 sm:flex"
              >
                {navItems.map((item) => {
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={false}
                      className={cn(
                        "rounded-full px-4 py-2 text-xs font-medium transition-all",
                        isActive
                          ? "bg-[#1a1b1e] text-white shadow-xs"
                          : "bg-white text-[#4b5563] ring-1 ring-black/[0.05] hover:bg-[#f0f1f5] hover:text-[#111318]",
                      )}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-medium text-[#374151] ring-1 ring-black/[0.05] md:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5 text-[#16b33e]" />
                <span>{roleLabel}</span>
              </span>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-9 rounded-full bg-white px-4 text-xs font-medium ring-1 ring-black/[0.05] hover:bg-[#f0f1f5]"
                onClick={handleSignOut}
                disabled={signingOut}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{signingOut ? "Signing out..." : "Sign out"}</span>
              </Button>
            </div>
          </header>

          <main className="flex-1">
            {signingOut ? (
              <div className="bento-card p-6 text-sm text-[#6b7280]">
                Signing out securely...
              </div>
            ) : (
              children
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
