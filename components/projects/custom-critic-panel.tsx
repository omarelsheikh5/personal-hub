"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  ExternalLink,
  FlaskConical,
  Gauge,
  Lightbulb,
  Loader2,
  ShieldAlert,
  Sparkles,
  Target,
  Users,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import {
  STARTER_DOMAINS,
  extractApiError,
  getVerdictStyles,
} from "@/components/projects/helpers";
import { IdeaCard } from "@/components/projects/idea-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn, isSafeHttpUrl } from "@/lib/utils";
import type {
  CustomIdeaCritiquePayload,
  ProjectIdeaPayload,
} from "@/types/database";

interface CustomCriticPanelProps {
  supabaseConfigured: boolean;
  onSaveIdea: (
    idea: ProjectIdeaPayload,
    domain: string
  ) => Promise<string | null>;
  onBuilderPromptSaved: (ideaId: string, prompt: string) => void;
}

const CRITIQUE_STAGES = [
  "Stress-testing market assumptions & saturation risk...",
  "Benchmarking against real existing tools & open-source alternatives...",
  "Exposing technical, UX & scope blind spots...",
  "Designing upgraded architecture, Mermaid diagram & differentiation wedge...",
] as const;

function CritiqueLoadingState({ domain }: { domain: string }) {
  const [stageIdx, setStageIdx] = React.useState(0);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setStageIdx((prev) =>
        prev < CRITIQUE_STAGES.length - 1 ? prev + 1 : prev
      );
    }, 3200);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="space-y-6">
      <Card className="border-indigo-500/35 bg-gradient-to-br from-indigo-500/10 via-card to-amber-500/5">
        <CardContent className="p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-500/40 bg-indigo-500/15">
                <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
              </div>
              <div>
                <p className="font-mono text-xs uppercase tracking-wider text-indigo-400">
                  Principal Architect Critique
                </p>
                <h3 dir="auto" className="mt-1 text-base font-semibold">
                  Auditing your {domain} concept & drafting an upgraded spec
                </h3>
              </div>
            </div>
            <Badge variant="default" className="self-start font-mono text-xs">
              Stage {stageIdx + 1} / {CRITIQUE_STAGES.length}
            </Badge>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {CRITIQUE_STAGES.map((stage, idx) => {
              const done = idx < stageIdx;
              const current = idx === stageIdx;
              return (
                <div
                  key={stage}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-3 py-2 text-xs",
                    done
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : current
                        ? "border-indigo-500/40 bg-indigo-500/10 text-foreground"
                        : "border-border/60 bg-background/40 text-muted-foreground"
                  )}
                >
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : current ? (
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

      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

export function CustomCriticPanel({
  supabaseConfigured,
  onSaveIdea,
  onBuilderPromptSaved,
}: CustomCriticPanelProps) {
  const [domain, setDomain] = React.useState("");
  const [ideaPitch, setIdeaPitch] = React.useState("");
  const [targetAudience, setTargetAudience] = React.useState("");
  const [constraints, setConstraints] = React.useState("");

  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [critique, setCritique] =
    React.useState<CustomIdeaCritiquePayload | null>(null);
  const [submittedDomain, setSubmittedDomain] = React.useState("");
  const [savedRefinedId, setSavedRefinedId] = React.useState<string | null>(
    null
  );

  const pitchLength = ideaPitch.trim().length;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanDomain = domain.trim();
    const cleanPitch = ideaPitch.trim();

    if (cleanDomain.length < 2) {
      setError("Specify the domain for your idea (at least 2 characters).");
      return;
    }
    if (cleanPitch.length < 20) {
      setError(
        "Describe your project idea in at least 20 characters so the critic can give a substantive review."
      );
      return;
    }

    setError(null);
    setIsLoading(true);
    setSubmittedDomain(cleanDomain);

    try {
      const response = await fetch("/api/projects/critique", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain: cleanDomain,
          ideaPitch: cleanPitch,
          targetAudience: targetAudience.trim() || undefined,
          constraints: constraints.trim() || undefined,
        }),
      });

      if (!response.ok) {
        const message = await extractApiError(
          response,
          "Failed to critique your project idea"
        );
        setError(message);
        toast.error(message);
        return;
      }

      const data = (await response.json()) as CustomIdeaCritiquePayload;
      setCritique(data);
      setSavedRefinedId(null);
      toast.success("Candid critique and upgraded blueprint ready");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Network error while critiquing your idea.";
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveRefined = async (
    idea: ProjectIdeaPayload,
    ideaDomain: string
  ): Promise<string | null> => {
    const createdId = await onSaveIdea(idea, ideaDomain);
    if (createdId) {
      setSavedRefinedId(createdId);
    }
    return createdId;
  };

  const handleRefinedPromptGenerated = (prompt: string) => {
    setCritique((prev) =>
      prev
        ? {
            ...prev,
            refinedIdea: {
              ...prev.refinedIdea,
              builder_prompt: prompt,
            },
          }
        : prev
    );
  };

  return (
    <div className="space-y-6">
      <Card className="border-border/80 bg-card/90 shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <FlaskConical className="h-5 w-5 text-emerald-400" />
                Custom Idea Critic & Enhancer
              </CardTitle>
              <CardDescription className="mt-1">
                Pitch your rough project idea for a candid staff-engineer review
                — viability score, blind spots, real competitors, pivot advice,
                and an upgraded architectural blueprint.
              </CardDescription>
            </div>
            <Badge variant="outline" className="font-mono text-[11px]">
              gemini-2.5-pro
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="critic-domain">
                Domain / Category <span className="text-destructive">*</span>
              </Label>
              <Input
                id="critic-domain"
                dir="auto"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="e.g., AI Developer Tools, FinTech, EdTech, DevSecOps..."
                disabled={isLoading}
                maxLength={160}
                required
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {STARTER_DOMAINS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    disabled={isLoading}
                    onClick={() => setDomain(starter)}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-xs transition-colors disabled:opacity-50",
                      domain.trim().toLowerCase() === starter.toLowerCase()
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                        : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="critic-pitch">
                  Your Rough Project Idea{" "}
                  <span className="text-destructive">*</span>
                </Label>
                <span
                  className={cn(
                    "font-mono text-[11px]",
                    pitchLength >= 20
                      ? "text-emerald-500 dark:text-emerald-400"
                      : "text-muted-foreground"
                  )}
                >
                  {pitchLength} / 5000 chars (min 20)
                </span>
              </div>
              <Textarea
                id="critic-pitch"
                dir="auto"
                rows={5}
                value={ideaPitch}
                onChange={(e) => setIdeaPitch(e.target.value)}
                placeholder="Describe what you want to build, the pain point it solves, how users interact with it, and any unique technical angle you have in mind..."
                disabled={isLoading}
                maxLength={5000}
                required
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label
                  htmlFor="critic-audience"
                  className="flex items-center gap-1.5"
                >
                  <Users className="h-3.5 w-3.5 text-muted-foreground" />
                  Target Audience (Optional)
                </Label>
                <Input
                  id="critic-audience"
                  dir="auto"
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  placeholder="e.g., CS undergrads, indie SaaS founders, backend teams..."
                  disabled={isLoading}
                  maxLength={300}
                />
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="critic-constraints"
                  className="flex items-center gap-1.5"
                >
                  <Wrench className="h-3.5 w-3.5 text-muted-foreground" />
                  Constraints (Optional)
                </Label>
                <Input
                  id="critic-constraints"
                  dir="auto"
                  value={constraints}
                  onChange={(e) => setConstraints(e.target.value)}
                  placeholder="e.g., Solo dev, 3-week timeline, free-tier hosting, TypeScript..."
                  disabled={isLoading}
                  maxLength={500}
                />
              </div>
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" />
                  Critique Failed
                </AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="flex justify-end border-t border-border/70 pt-4">
              <Button
                type="submit"
                size="lg"
                disabled={
                  isLoading || domain.trim().length < 2 || pitchLength < 20
                }
                className="gap-2 sm:min-w-[230px]"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Auditing Idea...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Critique & Upgrade Idea
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {isLoading && (
        <CritiqueLoadingState domain={submittedDomain || domain} />
      )}

      {!isLoading && critique && (
        <div className="space-y-6">
          {/* Verdict & Viability Dashboard */}
          {(() => {
            const verdictStyle = getVerdictStyles(critique.verdict);
            const clampedScore = Math.min(
              100,
              Math.max(1, Math.round(critique.viabilityScore))
            );
            return (
              <Card
                className={cn(
                  "overflow-hidden border shadow-sm",
                  verdictStyle.ringClass
                )}
              >
                <CardContent className="p-6">
                  <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Badge
                          variant="outline"
                          className={cn(
                            "px-3 py-1 text-xs font-semibold",
                            verdictStyle.badgeClass
                          )}
                        >
                          Verdict: {critique.verdict}
                        </Badge>
                        <Badge variant="secondary" dir="auto">
                          {submittedDomain}
                        </Badge>
                      </div>
                      <p className="text-xs font-medium text-muted-foreground">
                        {verdictStyle.summary}
                      </p>
                      <div className="rounded-lg border border-border/70 bg-background/60 p-3.5">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Evaluated Concept
                        </p>
                        <p
                          dir="auto"
                          className="mt-1 text-sm leading-relaxed text-foreground"
                        >
                          {critique.originalIdea}
                        </p>
                      </div>
                    </div>

                    <div className="w-full shrink-0 rounded-xl border border-border bg-card p-5 lg:w-64">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          <Gauge className="h-3.5 w-3.5" />
                          Viability Score
                        </span>
                        <span className="font-mono text-2xl font-bold text-foreground">
                          {clampedScore}
                          <span className="text-xs font-normal text-muted-foreground">
                            /100
                          </span>
                        </span>
                      </div>
                      <div
                        className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-secondary"
                        role="meter"
                        aria-label="Idea viability score"
                        aria-valuemin={1}
                        aria-valuemax={100}
                        aria-valuenow={clampedScore}
                      >
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-500",
                            verdictStyle.barClass
                          )}
                          style={{ width: `${clampedScore}%` }}
                        />
                      </div>
                      <p className="mt-2.5 text-[11px] text-muted-foreground">
                        Benchmarked for originality, execution feasibility, and
                        portfolio differentiation.
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })()}

          {/* Strengths vs Blind Spots & Risks */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="border-emerald-500/30 bg-emerald-500/[0.04]">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Strengths ({critique.strengths.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  {critique.strengths.map((item, idx) => (
                    <li
                      key={idx}
                      dir="auto"
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground/95"
                    >
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card className="border-amber-500/30 bg-amber-500/[0.04]">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base text-amber-700 dark:text-amber-300">
                  <ShieldAlert className="h-4 w-4" />
                  Blind Spots & Risks ({critique.blindSpotsAndRisks.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  {critique.blindSpotsAndRisks.map((risk, idx) => (
                    <li
                      key={idx}
                      dir="auto"
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground/95"
                    >
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                      <span>{risk}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>

          {/* Differentiation Strategy */}
          <Card className="border-indigo-500/35 bg-indigo-500/[0.06]">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base text-indigo-700 dark:text-indigo-300">
                <Lightbulb className="h-4 w-4" />
                Recommended Differentiation Strategy
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p
                dir="auto"
                className="text-sm leading-relaxed text-foreground sm:text-[15px]"
              >
                {critique.differentiationStrategy}
              </p>
            </CardContent>
          </Card>

          {/* Competitive Landscape Snapshot */}
          {critique.competitiveAnalysis.length > 0 && (
            <Card className="border-border/80">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Target className="h-4 w-4 text-indigo-400" />
                  Competitive Landscape Benchmark (
                  {critique.competitiveAnalysis.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {critique.competitiveAnalysis.map((comp, idx) => (
                    <div
                      key={`${comp.name}-${idx}`}
                      className="flex flex-col justify-between rounded-xl border border-border/80 bg-background/60 p-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h5 dir="auto" className="font-semibold">
                            {comp.name}
                          </h5>
                          {isSafeHttpUrl(comp.url) && comp.url && (
                            <a
                              href={comp.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${comp.name}`}
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                        <p
                          dir="auto"
                          className="text-xs leading-relaxed text-muted-foreground"
                        >
                          {comp.summary}
                        </p>
                      </div>
                      <div className="mt-3 border-t border-border/60 pt-2.5">
                        <p className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-500">
                          Weaknesses
                        </p>
                        <ul className="space-y-1">
                          {comp.weaknesses.map((weakness, wIdx) => (
                            <li
                              key={wIdx}
                              dir="auto"
                              className="flex items-start gap-1.5 text-xs text-foreground/90"
                            >
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                              <span>{weakness}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Upgraded Architectural Blueprint */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-2">
              <Compass className="h-5 w-5 text-emerald-400" />
              <h3 className="text-lg font-semibold tracking-tight">
                Upgraded Project Blueprint
              </h3>
            </div>
            <IdeaCard
              idea={critique.refinedIdea}
              domain={submittedDomain}
              savedId={savedRefinedId}
              supabaseConfigured={supabaseConfigured}
              defaultExpanded
              badgeLabel="Upgraded Architecture"
              onSave={handleSaveRefined}
              onBuilderPromptSaved={onBuilderPromptSaved}
              onBuilderPromptGenerated={handleRefinedPromptGenerated}
            />
          </div>
        </div>
      )}
    </div>
  );
}
