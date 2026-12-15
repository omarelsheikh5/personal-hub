"use client";

import * as React from "react";
import {
  CheckCircle2,
  Clock,
  Cpu,
  Layers,
  Loader2,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  DIFFICULTY_OPTIONS,
  STARTER_DOMAINS,
  TIMELINE_PRESETS,
} from "@/components/projects/helpers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ProjectDifficulty } from "@/types/database";

export interface IdeationFormValues {
  domain: string;
  skillLevel?: ProjectDifficulty;
  preferredTechStack?: string;
  targetTimeline?: string;
  count: number;
}

interface IdeationFormProps {
  onSubmit: (values: IdeationFormValues) => Promise<void>;
  isLoading: boolean;
}

const LOADING_STAGES = [
  "Scanning competitive landscape & incumbent weaknesses...",
  "Formulating differentiated product wedges & portfolio angles...",
  "Drafting MVP requirements, database schemas & API flows...",
  "Compiling Mermaid architecture diagrams & ranking impact scores...",
] as const;

export function IdeationLoadingSkeleton({ domain }: { domain: string }) {
  const [stageIndex, setStageIndex] = React.useState(0);

  React.useEffect(() => {
    const interval = window.setInterval(() => {
      setStageIndex((prev) =>
        prev < LOADING_STAGES.length - 1 ? prev + 1 : prev
      );
    }, 3400);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div className="space-y-6">
      <Card className="border-indigo-500/35 bg-gradient-to-br from-indigo-500/10 via-card to-emerald-500/5">
        <CardContent className="p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-500/40 bg-indigo-500/15">
                <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
              </div>
              <div>
                <p className="font-mono text-xs uppercase tracking-wider text-indigo-400">
                  Gemini 2.5 Pro Architect Active
                </p>
                <h3 dir="auto" className="mt-1 text-base font-semibold">
                  Architecting high-impact blueprints for {domain}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Deep competitive analysis and system design usually take 15–30
                  seconds.
                </p>
              </div>
            </div>
            <Badge variant="default" className="self-start font-mono text-xs">
              Stage {stageIndex + 1} / {LOADING_STAGES.length}
            </Badge>
          </div>

          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            {LOADING_STAGES.map((stage, idx) => {
              const isDone = idx < stageIndex;
              const isCurrent = idx === stageIndex;
              return (
                <div
                  key={stage}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors",
                    isDone
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : isCurrent
                        ? "border-indigo-500/40 bg-indigo-500/10 text-foreground"
                        : "border-border/60 bg-background/40 text-muted-foreground"
                  )}
                >
                  {isDone ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : isCurrent ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-400" />
                  ) : (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-muted-foreground/40" />
                  )}
                  <span>{stage}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {[0, 1].map((cardIdx) => (
        <Card key={cardIdx} className="overflow-hidden border-border/70">
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 w-20" />
            </div>
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-4 w-full" />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
            <Skeleton className="h-44 w-full" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function IdeationForm({ onSubmit, isLoading }: IdeationFormProps) {
  const [domain, setDomain] = React.useState("");
  const [skillLevel, setSkillLevel] = React.useState<string>("any");
  const [preferredTechStack, setPreferredTechStack] = React.useState("");
  const [targetTimeline, setTargetTimeline] = React.useState("");
  const [count, setCount] = React.useState<number>(4);
  const [validationError, setValidationError] = React.useState<string | null>(
    null
  );

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedDomain = domain.trim();
    if (trimmedDomain.length < 2) {
      setValidationError(
        "Please enter a target domain or choose one of the starter domains below."
      );
      return;
    }

    setValidationError(null);
    await onSubmit({
      domain: trimmedDomain,
      skillLevel:
        skillLevel !== "any" ? (skillLevel as ProjectDifficulty) : undefined,
      preferredTechStack: preferredTechStack.trim() || undefined,
      targetTimeline: targetTimeline.trim() || undefined,
      count,
    });
  };

  return (
    <Card className="border-border/80 bg-card/90 shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Wand2 className="h-5 w-5 text-indigo-400" />
              Project Ideation Engine
            </CardTitle>
            <CardDescription className="mt-1">
              Specify your target domain and engineering constraints. Gemini 2.5
              Pro will research real competitors, pinpoint market gaps, design
              architectures, and pick your #1 Best Starting Project.
            </CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-[11px]">
            gemini-2.5-pro
          </Badge>
        </div>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2.5">
            <Label htmlFor="ideation-domain">
              Target Field / Domain <span className="text-destructive">*</span>
            </Label>
            <Input
              id="ideation-domain"
              dir="auto"
              value={domain}
              onChange={(e) => {
                setDomain(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="e.g., AI Developer Tools, EdTech & Study Tech, FinTech Analytics, Climate Tech..."
              disabled={isLoading}
              maxLength={160}
              required
            />
            {validationError && (
              <p className="text-xs font-medium text-destructive">
                {validationError}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="mr-1 text-xs text-muted-foreground">
                Quick starters:
              </span>
              {STARTER_DOMAINS.map((starter) => {
                const isSelected =
                  domain.trim().toLowerCase() === starter.toLowerCase();
                return (
                  <button
                    key={starter}
                    type="button"
                    disabled={isLoading}
                    onClick={() => {
                      setDomain(starter);
                      setValidationError(null);
                    }}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50",
                      isSelected
                        ? "border-indigo-500/60 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                        : "border-border bg-muted/40 text-muted-foreground hover:border-indigo-500/40 hover:text-foreground"
                    )}
                  >
                    {starter}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label
                htmlFor="ideation-skill"
                className="flex items-center gap-1.5"
              >
                <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                Skill Level (Optional)
              </Label>
              <Select
                value={skillLevel}
                onValueChange={setSkillLevel}
                disabled={isLoading}
              >
                <SelectTrigger id="ideation-skill">
                  <SelectValue placeholder="Any skill level" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any / Balanced Mix</SelectItem>
                  {DIFFICULTY_OPTIONS.map((level) => (
                    <SelectItem key={level} value={level}>
                      {level}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="ideation-stack"
                className="flex items-center gap-1.5"
              >
                <Cpu className="h-3.5 w-3.5 text-muted-foreground" />
                Preferred Tech Stack (Optional)
              </Label>
              <Input
                id="ideation-stack"
                dir="ltr"
                value={preferredTechStack}
                onChange={(e) => setPreferredTechStack(e.target.value)}
                placeholder="Next.js, TypeScript, Postgres, Go..."
                disabled={isLoading}
                maxLength={400}
              />
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="ideation-timeline"
                className="flex items-center gap-1.5"
              >
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                Target Timeline (Optional)
              </Label>
              <Input
                id="ideation-timeline"
                dir="auto"
                value={targetTimeline}
                onChange={(e) => setTargetTimeline(e.target.value)}
                placeholder="e.g., 2–4 weeks"
                disabled={isLoading}
                maxLength={100}
              />
              <div className="flex flex-wrap gap-1 pt-0.5">
                {TIMELINE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isLoading}
                    onClick={() => setTargetTimeline(preset)}
                    className={cn(
                      "rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors disabled:opacity-50",
                      targetTimeline === preset
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                        : "border-border/70 bg-muted/30 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-medium text-foreground">
                Idea Count:
              </span>
              <div className="inline-flex rounded-lg border border-border bg-muted/50 p-1">
                {[3, 4, 5].map((num) => (
                  <button
                    key={num}
                    type="button"
                    disabled={isLoading}
                    onClick={() => setCount(num)}
                    className={cn(
                      "rounded-md px-3 py-1 font-mono text-xs font-semibold transition-all disabled:opacity-50",
                      count === num
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {num} Ideas
                  </button>
                ))}
              </div>
              <span className="text-xs text-muted-foreground">
                Includes full specs, competitor gaps & Mermaid diagrams
              </span>
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={isLoading || domain.trim().length < 2}
              className="gap-2 sm:min-w-[220px]"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Architecting...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate {count} Blueprints
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
