import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/env";
import { LoginForm } from "@/app/login/login-form";

export const metadata: Metadata = {
  title: "Owner Sign In",
  description: "Single-owner authentication for the Personal Hub dashboard.",
};

function resolveErrorMessage(errorParam: string | undefined): string | null {
  switch (errorParam) {
    case "unauthorized":
      return "This account is not authorized. Only the configured OWNER_EMAIL may access the dashboard.";
    case "auth_failed":
      return "Authentication callback failed. Please try signing in again.";
    case "config":
      return "Supabase environment variables are missing. Configure .env.local first.";
    default:
      return null;
  }
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: { error?: string; next?: string };
}) {
  const isConfigured = isSupabaseConfigured();
  const initialError = resolveErrorMessage(searchParams.error);
  const nextPath =
    searchParams.next &&
    searchParams.next.startsWith("/") &&
    !searchParams.next.startsWith("//")
      ? searchParams.next
      : "/dashboard";

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background px-4 py-12">
      {/* Subtle Developer-Scholar ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.12),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(16,185,129,0.08),transparent_50%)]"
      />

      <div className="fixed left-4 top-4 z-10 sm:left-6 sm:top-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-card/80 px-3 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Public Portfolio
        </Link>
      </div>

      <div className="fixed right-4 top-4 z-10 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>

      <Card className="relative z-10 w-full max-w-md border-border/80 bg-card/90 shadow-2xl backdrop-blur-md">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <CardTitle className="text-2xl font-semibold tracking-tight">
              Owner Workspace
            </CardTitle>
            <CardDescription>
              Private single-owner sign-in for Portfolio Manager, Project
              Architect, and LearnHub.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <LoginForm
            nextPath={nextPath}
            initialError={initialError}
            isConfigured={isConfigured}
          />
          <p className="mt-6 text-center font-mono text-[11px] text-muted-foreground">
            Protected by Supabase Auth, RLS &amp; OWNER_EMAIL guard.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
