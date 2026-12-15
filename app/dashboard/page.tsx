import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Compass,
  Globe,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const MODULES = [
  {
    title: "Portfolio Manager",
    description:
      "Update your developer identity, AI Twin persona, achievements, and automated GitHub repository sync.",
    href: "/dashboard/portfolio",
    icon: Briefcase,
    accent: "text-indigo-400 bg-indigo-500/15 border-indigo-500/30",
  },
  {
    title: "Project Architect",
    description:
      "Generate competitive-researched project ideas, critique custom pitches, design Mermaid architectures, and export builder prompts.",
    href: "/dashboard/projects",
    icon: Compass,
    accent: "text-emerald-400 bg-emerald-500/15 border-emerald-500/30",
  },
  {
    title: "LearnHub Studio",
    description:
      "Ingest PDFs, DOCX, PPTX slides, or YouTube lectures into structured notes, flashcards, and an interactive AI tutor.",
    href: "/dashboard/learnhub",
    icon: BookOpen,
    accent: "text-sky-400 bg-sky-500/15 border-sky-500/30",
  },
] as const;

export default function DashboardOverviewPage() {
  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">
            Command Center
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            Workspace Overview
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your public portfolio, architect new software systems, and
            accelerate study sessions from one private hub.
          </p>
        </div>
        <Button asChild variant="outline" className="gap-2 self-start">
          <Link href="/" target="_blank" rel="noopener noreferrer">
            <Globe className="h-4 w-4 text-emerald-400" />
            View Public Portfolio
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {MODULES.map((mod) => {
          const Icon = mod.icon;
          return (
            <Card
              key={mod.href}
              className="flex flex-col justify-between border-border/80 bg-card/80 transition-colors hover:border-indigo-500/40"
            >
              <CardHeader className="space-y-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-lg border ${mod.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <CardTitle className="text-lg">{mod.title}</CardTitle>
                <CardDescription className="leading-relaxed">
                  {mod.description}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild variant="secondary" className="w-full gap-2">
                  <Link href={mod.href}>
                    Open {mod.title}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
