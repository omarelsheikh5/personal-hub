import Link from "next/link";
import { ArrowRight, Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-20">
      <div className="fixed right-6 top-6">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-xl rounded-2xl border border-border bg-card p-8 text-center shadow-xl">
        <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-400">
          <Sparkles className="h-3.5 w-3.5" />
          Personal Educational Hub &amp; AI Portfolio
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          Developer-Scholar Platform
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Public portfolio surface ready for Phase 2 showcase assembly. Sign in
          as the owner to access Portfolio Manager, Project Architect, and
          LearnHub.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button asChild className="gap-2">
            <Link href="/dashboard">
              Open Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="gap-2">
            <Link href="/login">
              <Lock className="h-4 w-4" />
              Owner Sign In
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
