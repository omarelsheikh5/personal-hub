"use client";

import * as React from "react";
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Cpu,
  Database,
  ExternalLink,
  GitBranch,
  Lightbulb,
  Loader2,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  TerminalSquare,
  Trash2,
  Trophy,
  Users,
  Workflow,
} from "lucide-react";
import { toast } from "sonner";
import { BuilderPromptDialog } from "@/components/projects/builder-prompt-dialog";
import {
  copyTextToClipboard,
  extractApiError,
  getDifficultyBadgeClasses,
  getImpactScoreMeta,
} from "@/components/projects/helpers";
import { MermaidDiagram } from "@/components/shared/mermaid-diagram";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { cn, formatDate, isSafeHttpUrl } from "@/lib/utils";
import type { ProjectIdeaPayload } from "@/types/database";

interface IdeaCardProps {
  idea: ProjectIdeaPayload;
  domain: string;
  savedId?: string | null;
  createdAt?: string;
  defaultExpanded?: boolean;
  supabaseConfigured?: boolean;
  onSave?: (
    idea: ProjectIdeaPayload,
    domain: string
  ) => Promise<string | null>;
  onBuilderPromptSaved?: (ideaId: string, prompt: string) => void;
  onBuilderPromptGenerated?: (prompt: string) => void;
  onToggleRecommended?: (id: string, nextValue: boolean) => Promise<void>;
  onDeleteRequest?: (id: string) => void;
  badgeLabel?: string;
}

export function IdeaCard({
  idea,
  domain,
  savedId = null,
  createdAt,
  defaultExpanded = true,
  supabaseConfigured = true,
  onSave,
  onBuilderPromptSaved,
  onBuilderPromptGenerated,
  onToggleRecommended,
  onDeleteRequest,
  badgeLabel,
}: IdeaCardProps) {
  const [expanded, setExpanded] = React.useState(defaultExpanded);
  const [saving, setSaving] = React.useState(false);
  const [togglingRec, setTogglingRec] = React.useState(false);
  const [localSavedId, setLocalSavedId] = React.useState<string | null>(
    savedId
  );

  // Sync savedId prop changes (e.g. from parent Saved Library state).
  React.useEffect(() => {
    setLocalSavedId(savedId);
  }, [savedId]);

  // Builder Prompt state
  const [builderPrompt, setBuilderPrompt] = React.useState<string | null>(
    idea.builder_prompt ?? null
  );
  const [promptDialogOpen, setPromptDialogOpen] = React.useState(false);
  const [promptLoading, setPromptLoading] = React.useState(false);
  const [promptError, setPromptError] = React.useState<string | null>(null);
  const [promptPersisted, setPromptPersisted] = React.useState<boolean>(
    Boolean(savedId && idea.builder_prompt)
  );
  const [quickCopied, setQuickCopied] = React.useState(false);

  React.useEffect(() => {
    setBuilderPrompt(idea.builder_prompt ?? null);
    setPromptPersisted(Boolean(savedId && idea.builder_prompt));
  }, [idea.builder_prompt, savedId]);

  const activeSavedId = localSavedId ?? savedId;
  const impactMeta = getImpactScoreMeta(idea.portfolio_impact_score);

  const problemStatement =
    idea.problem_statement ||
    idea.requirements.problem_statement ||
    "Addresses a high-friction engineering gap in this domain.";
  const targetAudience =
    idea.target_audience ||
    idea.requirements.target_audience ||
    `Builders and teams in ${domain}`;

  const runGeneratePrompt = React.useCallback(async () => {
    setPromptLoading(true);
    setPromptError(null);

    try {
      const response = await fetch("/api/projects/builder-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ideaId: activeSavedId ?? undefined,
          domain,
          idea: {
            ...idea,
            problem_statement: problemStatement,
            target_audience: targetAudience,
            builder_prompt: builderPrompt,
          },
        }),
      });

      if (!response.ok) {
        const message = await extractApiError(
          response,
          "Failed to generate AI builder prompt"
        );
        setPromptError(message);
        toast.error(message);
        return;
      }

      const data = (await response.json()) as {
        builder_prompt: string;
        saved?: boolean;
        warning?: string;
      };

      setBuilderPrompt(data.builder_prompt);
      setPromptPersisted(Boolean(data.saved));
      onBuilderPromptGenerated?.(data.builder_prompt);

      if (activeSavedId && data.saved) {
        onBuilderPromptSaved?.(activeSavedId, data.builder_prompt);
        toast.success("AI Builder Prompt generated and saved to library");
      } else if (data.warning) {
        toast.warning(data.warning);
      } else {
        toast.success("AI Builder Prompt ready to copy");
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Network error while generating builder prompt.";
      setPromptError(message);
      toast.error(message);
    } finally {
      setPromptLoading(false);
    }
  }, [
    activeSavedId,
    builderPrompt,
    domain,
    idea,
    onBuilderPromptGenerated,
    onBuilderPromptSaved,
    problemStatement,
    targetAudience,
  ]);

  const handleOpenBuilderPrompt = () => {
    setPromptDialogOpen(true);
    if (!builderPrompt && !promptLoading) {
      void runGeneratePrompt();
    }
  };

  const handleQuickCopyPrompt = async () => {
    if (!builderPrompt) return;
    const ok = await copyTextToClipboard(builderPrompt);
    if (ok) {
      setQuickCopied(true);
      toast.success("Builder prompt copied to clipboard");
      window.setTimeout(() => setQuickCopied(false), 1800);
    } else {
      toast.error("Failed to copy prompt. Open the dialog to copy manually.");
    }
  };

  const handleSave = async () => {
    if (!onSave || activeSavedId || saving) return;
    setSaving(true);
    try {
      const createdId = await onSave(
        {
          ...idea,
          problem_statement: problemStatement,
          target_audience: targetAudience,
          builder_prompt: builderPrompt,
        },
        domain
      );
      if (createdId) {
        setLocalSavedId(createdId);
        if (builderPrompt) {
          setPromptPersisted(true);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRecommended = async () => {
    if (!onToggleRecommended || !activeSavedId || togglingRec) return;
    setTogglingRec(true);
    try {
      await onToggleRecommended(activeSavedId, !idea.is_recommended);
    } finally {
      setTogglingRec(false);
    }
  };

  return (
    <>
      <Card
        className={cn(
          "relative overflow-hidden transition-all",
          idea.is_recommended
            ? "border-emerald-500/50 bg-card shadow-[0_0_45px_-14px_rgba(16,185,129,0.35)] ring-1 ring-indigo-500/30"
            : "border-border/80 bg-card/90 hover:border-indigo-500/35"
        )}
      >
        {idea.is_recommended && (
          <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-indigo-500 to-emerald-400" />
        )}

        <CardHeader className="space-y-4 pb-5">
          {/* Top badges & metadata row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {idea.is_recommended && (
                <Badge
                  variant="success"
                  className="gap-1.5 border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold shadow-sm"
                >
                  <Trophy className="h-3.5 w-3.5" />
                  {badgeLabel ?? "Best Starting Pick"}
                </Badge>
              )}
              <Badge variant="secondary" dir="auto">
                {domain}
              </Badge>
              <Badge
                variant="outline"
                className={cn(
                  "font-medium",
                  getDifficultyBadgeClasses(idea.difficulty)
                )}
              >
                {idea.difficulty}
              </Badge>
              <Badge variant="outline" className="gap-1 font-mono text-[11px]">
                <Clock className="h-3 w-3 text-muted-foreground" />
                {idea.estimated_build_time}
              </Badge>
              {createdAt && (
                <span className="font-mono text-[11px] text-muted-foreground">
                  Saved {formatDate(createdAt)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {onToggleRecommended && activeSavedId && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleToggleRecommended}
                  disabled={togglingRec}
                  className="h-8 gap-1.5 text-xs"
                  title={
                    idea.is_recommended
                      ? "Remove Best Pick highlight"
                      : "Mark as Best Pick"
                  }
                >
                  <Star
                    className={cn(
                      "h-3.5 w-3.5",
                      idea.is_recommended
                        ? "fill-emerald-400 text-emerald-400"
                        : "text-muted-foreground"
                    )}
                  />
                  <span className="hidden sm:inline">
                    {idea.is_recommended ? "Best Pick" : "Mark Pick"}
                  </span>
                </Button>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setExpanded((prev) => !prev)}
                className="h-8 gap-1 text-xs text-muted-foreground hover:text-foreground"
                aria-expanded={expanded}
              >
                {expanded ? (
                  <>
                    Collapse
                    <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Expand Blueprint
                    <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Title, Pitch & Portfolio Impact Meter */}
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1 space-y-2">
              <h3
                dir="auto"
                className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl"
              >
                {idea.title}
              </h3>
              <p
                dir="auto"
                className="text-sm leading-relaxed text-muted-foreground sm:text-[15px]"
              >
                {idea.pitch}
              </p>
            </div>

            {/* Portfolio Impact Score Visual Meter */}
            <div className="w-full shrink-0 rounded-xl border border-border/80 bg-muted/35 p-3.5 lg:w-60">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Portfolio Impact
                </span>
                <span
                  className={cn(
                    "font-mono text-lg font-bold leading-none",
                    impactMeta.textClass
                  )}
                >
                  {impactMeta.clamped}
                  <span className="text-xs font-normal text-muted-foreground">
                    {" "}
                    / 10
                  </span>
                </span>
              </div>
              <div
                className="mt-2.5 grid grid-cols-10 gap-1"
                role="meter"
                aria-label="Portfolio impact score"
                aria-valuemin={1}
                aria-valuemax={10}
                aria-valuenow={impactMeta.clamped}
              >
                {Array.from({ length: 10 }, (_, idx) => (
                  <span
                    key={idx}
                    className={cn(
                      "h-2 rounded-sm transition-colors",
                      idx < impactMeta.clamped
                        ? impactMeta.fillClass
                        : "bg-muted-foreground/20"
                    )}
                  />
                ))}
              </div>
              <p
                className={cn(
                  "mt-2 text-[11px] font-medium",
                  impactMeta.textClass
                )}
              >
                {impactMeta.label}
              </p>
            </div>
          </div>

          {/* Recommendation Reason Callout */}
          {idea.is_recommended ? (
            <div className="rounded-xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/12 via-indigo-500/10 to-transparent p-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-500 dark:text-emerald-300">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="space-y-1">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                    Why This Is Your Best Starting Pick
                  </p>
                  <p
                    dir="auto"
                    className="text-sm leading-relaxed text-foreground"
                  >
                    {idea.recommendation_reason}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-border/70 bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">
                Best fit when:{" "}
              </span>
              <span dir="auto">{idea.recommendation_reason}</span>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button
              type="button"
              onClick={handleOpenBuilderPrompt}
              className="gap-2"
            >
              <TerminalSquare className="h-4 w-4" />
              {builderPrompt
                ? "View AI Builder Prompt"
                : "Generate AI Builder Prompt"}
            </Button>

            {builderPrompt && (
              <Button
                type="button"
                variant="outline"
                onClick={handleQuickCopyPrompt}
                className="gap-2"
              >
                {quickCopied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    Copied Prompt
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy Prompt
                  </>
                )}
              </Button>
            )}

            {onSave && (
              <Button
                type="button"
                variant={activeSavedId ? "secondary" : "outline"}
                onClick={handleSave}
                disabled={
                  Boolean(activeSavedId) || saving || !supabaseConfigured
                }
                className={cn(
                  "gap-2",
                  activeSavedId &&
                    "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                )}
                title={
                  !supabaseConfigured
                    ? "Configure Supabase environment variables to bookmark ideas"
                    : undefined
                }
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : activeSavedId ? (
                  <>
                    <BookmarkCheck className="h-4 w-4" />
                    Saved to Library
                  </>
                ) : (
                  <>
                    <Bookmark className="h-4 w-4" />
                    Save / Bookmark
                  </>
                )}
              </Button>
            )}

            {onDeleteRequest && activeSavedId && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onDeleteRequest(activeSavedId)}
                className="ml-auto gap-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
            )}
          </div>
        </CardHeader>

        {expanded && (
          <CardContent className="space-y-7 border-t border-border/70 pt-6">
            {/* 1. Problem Statement & Target Audience */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-border/80 bg-muted/25 p-4">
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <AlertCircle className="h-4 w-4 text-amber-400" />
                  Problem Statement
                </div>
                <p
                  dir="auto"
                  className="text-sm leading-relaxed text-foreground/95"
                >
                  {problemStatement}
                </p>
              </div>

              <div className="rounded-xl border border-border/80 bg-muted/25 p-4">
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Users className="h-4 w-4 text-sky-400" />
                  Target Audience
                </div>
                <p
                  dir="auto"
                  className="text-sm leading-relaxed text-foreground/95"
                >
                  {targetAudience}
                </p>
              </div>
            </div>

            {/* 2. How to Be Different Spotlight */}
            <div className="rounded-xl border border-indigo-500/35 bg-indigo-500/[0.07] p-4 sm:p-5">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                <Lightbulb className="h-4 w-4" />
                How to Be Different — Strategic Wedge
              </div>
              <p
                dir="auto"
                className="text-sm leading-relaxed text-foreground sm:text-[15px]"
              >
                {idea.differentiation}
              </p>
            </div>

            {/* 3. Competitive Analysis */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  <Target className="h-4 w-4 text-indigo-400" />
                  Competitive Analysis ({idea.competitive_analysis.length})
                </h4>
              </div>

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {idea.competitive_analysis.map((comp, index) => {
                  const hasSafeUrl = isSafeHttpUrl(comp.url);
                  return (
                    <div
                      key={`${comp.name}-${index}`}
                      className="flex flex-col justify-between rounded-xl border border-border/80 bg-background/60 p-4"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <h5
                            dir="auto"
                            className="font-semibold text-foreground"
                          >
                            {comp.name}
                          </h5>
                          {hasSafeUrl && comp.url && (
                            <a
                              href={comp.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${comp.name}`}
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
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

                        {comp.strengths && comp.strengths.length > 0 && (
                          <div className="space-y-1 pt-1">
                            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-500">
                              Strengths
                            </p>
                            <ul className="space-y-1">
                              {comp.strengths.map((strength, sIdx) => (
                                <li
                                  key={sIdx}
                                  dir="auto"
                                  className="flex items-start gap-1.5 text-xs text-foreground/85"
                                >
                                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                                  <span>{strength}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      <div className="mt-3 space-y-1.5 border-t border-border/60 pt-3">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-500 dark:text-amber-400">
                          Weaknesses / Gaps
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
                  );
                })}
              </div>
            </section>

            <Separator />

            {/* 4. Requirements */}
            <section className="space-y-3">
              <h4 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Product Requirements
              </h4>

              <div className="grid gap-4 lg:grid-cols-3">
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-4">
                  <p className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                    MVP Features ({idea.requirements.mvp_features.length})
                  </p>
                  <ul className="space-y-2">
                    {idea.requirements.mvp_features.map((feat, idx) => (
                      <li
                        key={idx}
                        dir="auto"
                        className="flex items-start gap-2 text-xs leading-relaxed text-foreground/95"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/[0.04] p-4">
                  <p className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                    Nice-to-Have ({idea.requirements.nice_to_have.length})
                  </p>
                  {idea.requirements.nice_to_have.length > 0 ? (
                    <ul className="space-y-2">
                      {idea.requirements.nice_to_have.map((feat, idx) => (
                        <li
                          key={idx}
                          dir="auto"
                          className="flex items-start gap-2 text-xs leading-relaxed text-foreground/90"
                        >
                          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-400" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Focused tightly on core MVP scope.
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-sky-500/25 bg-sky-500/[0.04] p-4">
                  <p className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-300">
                    Non-Functional ({idea.requirements.non_functional.length})
                  </p>
                  <ul className="space-y-2">
                    {idea.requirements.non_functional.map((nfr, idx) => (
                      <li
                        key={idx}
                        dir="auto"
                        className="flex items-start gap-2 text-xs leading-relaxed text-foreground/90"
                      >
                        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                        <span>{nfr}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            <Separator />

            {/* 5. System Design & Live Mermaid Diagram */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  <GitBranch className="h-4 w-4 text-indigo-400" />
                  System Design & Architecture
                </h4>
              </div>

              {/* Tech Stack Chips */}
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Cpu className="h-3.5 w-3.5" />
                  Recommended Tech Stack
                </p>
                <div dir="ltr" className="flex flex-wrap gap-1.5">
                  {idea.system_design.tech_stack.map((tech, idx) => (
                    <span
                      key={`${tech}-${idx}`}
                      className="rounded-md border border-border bg-muted/60 px-2.5 py-1 font-mono text-xs font-medium text-foreground"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </div>

              {/* Database Overview & API Flow */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-border/80 bg-background/60 p-4">
                  <p className="mb-2 flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-indigo-500 dark:text-indigo-300">
                    <Database className="h-3.5 w-3.5" />
                    Database Overview
                  </p>
                  <p
                    dir="auto"
                    className="text-xs leading-relaxed text-foreground/90 sm:text-sm"
                  >
                    {idea.system_design.database_overview}
                  </p>
                </div>

                <div className="rounded-xl border border-border/80 bg-background/60 p-4">
                  <p className="mb-2 flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                    <Workflow className="h-3.5 w-3.5" />
                    API & Data Flow
                  </p>
                  <p
                    dir="auto"
                    className="text-xs leading-relaxed text-foreground/90 sm:text-sm"
                  >
                    {idea.system_design.api_flow}
                  </p>
                </div>
              </div>

              {/* Scaling & Security Notes */}
              {idea.system_design.scaling_and_security &&
                idea.system_design.scaling_and_security.length > 0 && (
                  <div className="rounded-xl border border-border/80 bg-muted/25 p-4">
                    <p className="mb-2.5 flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                      Scaling & Security Considerations
                    </p>
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {idea.system_design.scaling_and_security.map(
                        (note, idx) => (
                          <li
                            key={idx}
                            dir="auto"
                            className="flex items-start gap-2 text-xs leading-relaxed text-foreground/90"
                          >
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                            <span>{note}</span>
                          </li>
                        )
                      )}
                    </ul>
                  </div>
                )}

              {/* Live Mermaid Architecture Diagram */}
              <MermaidDiagram
                chart={idea.mermaid_diagram}
                title={`${idea.title} — System Architecture`}
              />
            </section>
          </CardContent>
        )}
      </Card>

      <BuilderPromptDialog
        open={promptDialogOpen}
        onOpenChange={setPromptDialogOpen}
        projectTitle={idea.title}
        domain={domain}
        promptText={builderPrompt}
        isLoading={promptLoading}
        error={promptError}
        isPersisted={promptPersisted}
        onRegenerate={() => void runGeneratePrompt()}
      />
    </>
  );
}
