"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Briefcase,
  Compass,
  ExternalLink,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Sparkles,
} from "lucide-react";
import { signOutAction } from "@/app/login/actions";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  exact?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Overview",
    href: "/dashboard",
    icon: LayoutDashboard,
    description: "Hub metrics & recent activity",
    exact: true,
  },
  {
    label: "Portfolio Manager",
    href: "/dashboard/portfolio",
    icon: Briefcase,
    description: "Profile, achievements & GitHub sync",
  },
  {
    label: "Project Architect",
    href: "/dashboard/projects",
    icon: Compass,
    description: "Ideation, critique & system design",
  },
  {
    label: "LearnHub",
    href: "/dashboard/learnhub",
    icon: BookOpen,
    description: "Multimodal notes, flashcards & tutor",
  },
];

interface DashboardSidebarProps {
  ownerEmail: string;
}

function SidebarNavContent({
  ownerEmail,
  onNavigate,
}: {
  ownerEmail: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div className="flex items-center gap-3 px-4 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
          <Sparkles className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight text-foreground">
            Personal Hub
          </p>
          <p className="truncate font-mono text-[11px] text-emerald-400">
            Developer-Scholar
          </p>
        </div>
      </div>

      <Separator />

      {/* Main Navigation */}
      <nav aria-label="Dashboard Navigation" className="flex-1 space-y-1 p-3">
        <p className="px-3 pb-1.5 pt-1 font-mono text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
          Workspace
        </p>
        {NAV_ITEMS.map((item) => {
          const isActive = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/25 dark:text-indigo-300"
                  : "text-muted-foreground hover:bg-accent/70 hover:text-foreground"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  isActive
                    ? "text-indigo-400"
                    : "text-muted-foreground group-hover:text-foreground"
                )}
              />
              <div className="min-w-0 flex-1">
                <span className="block truncate">{item.label}</span>
              </div>
            </Link>
          );
        })}

        <div className="pt-4">
          <p className="px-3 pb-1.5 font-mono text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
            Public Surface
          </p>
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            onClick={onNavigate}
            className="group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground"
          >
            <Globe className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="flex-1 truncate">Public Portfolio</span>
            <ExternalLink className="h-3.5 w-3.5 opacity-60 transition-opacity group-hover:opacity-100" />
          </Link>
        </div>
      </nav>

      {/* Footer Controls */}
      <div className="border-t border-border p-3 space-y-2">
        <ThemeToggle showLabel />

        <div className="rounded-lg border border-border/70 bg-background/60 px-3 py-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Signed in as owner
          </p>
          <p
            dir="ltr"
            title={ownerEmail}
            className="mt-0.5 truncate font-mono text-xs text-foreground"
          >
            {ownerEmail || "owner"}
          </p>
        </div>

        <form action={signOutAction}>
          <Button
            type="submit"
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2.5 px-3 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </form>
      </div>
    </div>
  );
}

export function DashboardSidebar({ ownerEmail }: DashboardSidebarProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <>
      {/* Mobile Top Bar + Slide-out Drawer */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur-md lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">
            Personal Hub
          </span>
        </Link>

        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <SheetHeader className="sr-only">
                <SheetTitle>Dashboard Navigation</SheetTitle>
                <SheetDescription>
                  Navigate between Personal Hub modules.
                </SheetDescription>
              </SheetHeader>
              <SidebarNavContent
                ownerEmail={ownerEmail}
                onNavigate={() => setMobileOpen(false)}
              />
            </SheetContent>
          </Sheet>
        </div>
      </header>

      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 lg:border-r lg:border-border lg:bg-card/70 lg:backdrop-blur-md">
        <SidebarNavContent ownerEmail={ownerEmail} />
      </aside>
    </>
  );
}
