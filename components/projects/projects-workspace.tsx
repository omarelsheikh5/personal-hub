"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  Bookmark,
  Compass,
  FlaskConical,
  Sparkles,
  TerminalSquare,
  Trophy,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { CustomCriticPanel } from "@/components/projects/custom-critic-panel";
import { extractApiError } from "@/components/projects/helpers";
import { IdeaCard } from "@/components/projects/idea-card";
import {
  IdeationForm,
  IdeationLoadingSkeleton,
  type IdeationFormValues,
} from "@/components/projects/ideation-form";
import { SavedIdeasLibrary } from "@/components/projects/saved-ideas-library";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  ProjectIdeaPayload,
  ProjectIdeaRow,
  ProjectIdeationResponse,
} from "@/types/database";

interface ProjectsWorkspaceProps {
  initialSavedIdeas: ProjectIdeaRow[];
  supabaseConfigured: boolean;
  initialLoadError?: string | null;
}

type WorkspaceTab = "ideate" | "critique" | "saved";

export function ProjectsWorkspace({
  initialSavedIdeas,
  supabaseConfigured,
  initialLoadError = null,
}: ProjectsWorkspaceProps) {
  const [activeTab, setActiveTab] = React.useState<WorkspaceTab>("ideate");
  const [savedIdeas, setSavedIdeas] =
    React.useState<ProjectIdeaRow[]>(initialSavedIdeas);

  // Ideation tab state
  const [ideationLoading, setIdeationLoading] = React.useState(false);
  const [ideationError, setIdeationError] = React.useState<string | null>(null);
  const [activeDomainLabel, setActiveDomainLabel] = React.useState("");
  const [ideationResult, setIdeationResult] =
    React.useState<ProjectIdeationResponse | null>(null);
  const [savedIdsByIndex, setSavedIdsByIndex] = React.useState<
    Record<number, string>
  >({});

  const recommendedIdeaRef = React.useRef<HTMLDivElement | null>(null);

  const recommendedCount = React.useMemo(
    () => savedIdeas.filter((item) => item.is_recommended).length,
    [savedIdeas]
  );

  const promptReadyCount = React.useMemo(
    () => savedIdeas.filter((item) => Boolean(item.builder_prompt)).length,
    [savedIdeas]
  );

  const recommendedGeneratedIdea = React.useMemo(() => {
    if (!ideationResult) return null;
    return (
      ideationResult.ideas.find((idea) => idea.is_recommended) ??
      ideationResult.ideas[0] ??
      null
    );
  }, [ideationResult]);

  const handleIdeateSubmit = async (values: IdeationFormValues) => {
    setIdeationError(null);
    setIdeationLoading(true);
    setActiveDomainLabel(values.domain);

    try {
      const response = await fetch("/api/projects/ideate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (!response.ok) {
        const message = await extractApiError(
          response,
          "Failed to generate project blueprints"
        );
        setIdeationError(message);
        toast.error(message);
        return;
      }

      const data = (await response.json()) as ProjectIdeationResponse;
      setIdeationResult(data);
      setSavedIdsByIndex({});
      toast.success(
        `Architected ${data.ideas.length} project blueprints for ${data.domain}`
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Network error while generating project ideas.";
      setIdeationError(message);
      toast.error(message);
    } finally {
      setIdeationLoading(false);
    }
  };

  const handleSaveIdea = React.useCallback(
    async (
      idea: ProjectIdeaPayload,
      domain: string
    ): Promise<string | null> => {
      try {
        const response = await fetch("/api/projects/saved", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...idea,
            domain,
          }),
        });

        if (!response.ok) {
          const message = await extractApiError(
            response,
            "Failed to save project blueprint"
          );
          toast.error(message);
          return null;
        }

        const data = (await response.json()) as { idea: ProjectIdeaRow };
        setSavedIdeas((prev) => [data.idea, ...prev]);
        toast.success(`Saved "${data.idea.title}" to your library`);
        return data.idea.id;
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Network error while saving project blueprint."
        );
        return null;
      }
    },
    []
  );

  const handleBuilderPromptSaved = React.useCallback(
    (ideaId: string, prompt: string) => {
      setSavedIdeas((prev) =>
        prev.map((row) =>
          row.id === ideaId ? { ...row, builder_prompt: prompt } : row
        )
      );
    },
    []
  );

  const handleIdeaUpdated = React.useCallback((updated: ProjectIdeaRow) => {
    setSavedIdeas((prev) =>
      prev.map((row) => (row.id === updated.id ? updated : row))
    );
  }, []);

  const handleIdeaDeleted = React.useCallback((deletedId: string) => {
    setSavedIdeas((prev) => prev.filter((row) => row.id !== deletedId));
    setSavedIdsByIndex((prev) => {
      const next: Record<number, string> = {};
      for (const [key, val] of Object.entries(prev)) {
        if (val !== deletedId) {
          next[Number(key)] = val;
        }
      }
      return next;
    });
  }, []);

  const handleGeneratedPromptUpdate = React.useCallback(
    (index: number, prompt: string) => {
      setIdeationResult((prev) => {
        if (!prev) return prev;
        const nextIdeas = prev.ideas.map((item, idx) =>
          idx === index ? { ...item, builder_prompt: prompt } : item
        );
        return { ...prev, ideas: nextIdeas };
      });
    },
    []
  );

  return (
    <div className="space-y-6">
      {/* Page Header & Metrics */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-emerald-500 dark:text-emerald-400">
            Module 02 · Engineering Strategy
          </p>
          <h1 className="mt-1 flex items-center gap-2.5 text-2xl font-semibold tracking-tight sm:text-3xl">
            <Compass className="h-7 w-7 text-indigo-400" />
            Project Ideas Generator &amp; Architect
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Research real market gaps, stress-test custom pitches, design
            Mermaid system architectures, and synthesize copy-paste master
            prompts for AI coding agents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
            <Bookmark className="h-3.5 w-3.5 text-indigo-400" />
            <span className="text-muted-foreground">Saved:</span>
            <span className="font-mono font-semibold text-foreground">
              {savedIdeas.length}
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
            <Trophy className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-muted-foreground">Best Picks:</span>
            <span className="font-mono font-semibold text-foreground">
              {recommendedCount}
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
            <TerminalSquare className="h-3.5 w-3.5 text-sky-400" />
            <span className="text-muted-foreground">Prompts:</span>
            <span className="font-mono font-semibold text-foreground">
              {promptReadyCount}
            </span>
          </div>
        </div>
      </div>

      {/* Graceful Status Banners */}
      {!supabaseConfigured && (
        <Alert>
          <AlertTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            Supabase Persistence Not Configured
          </AlertTitle>
          <AlertDescription>
            Configure{" "}
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
            <code className="font-mono">.env.local</code> to bookmark blueprints
            and persist saved AI Builder Prompts.
          </AlertDescription>
        </Alert>
      )}

      {initialLoadError && (
        <Alert variant="destructive">
          <AlertTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" />
            Could Not Load Saved Library
          </AlertTitle>
          <AlertDescription>{initialLoadError}</AlertDescription>
        </Alert>
      )}

      {/* Main 3-Tab Workspace */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as WorkspaceTab)}
        className="w-full"
      >
        <TabsList className="grid h-auto w-full grid-cols-1 gap-1 sm:inline-grid sm:w-auto sm:grid-cols-3">
          <TabsTrigger value="ideate" className="gap-2 px-4 py-2">
            <Wand2 className="h-4 w-4 text-indigo-400" />
            Generate Ideas
          </TabsTrigger>
          <TabsTrigger value="critique" className="gap-2 px-4 py-2">
            <FlaskConical className="h-4 w-4 text-emerald-400" />
            Critique My Idea
          </TabsTrigger>
          <TabsTrigger value="saved" className="gap-2 px-4 py-2">
            <Bookmark className="h-4 w-4 text-sky-400" />
            Saved Library
            <Badge
              variant="secondary"
              className="ml-0.5 h-5 min-w-[20px] justify-center px-1.5 font-mono text-[11px]"
            >
              {savedIdeas.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Generate Ideas */}
        <TabsContent
          value="ideate"
          forceMount
          className="mt-6 space-y-6 data-[state=inactive]:hidden"
        >
          <IdeationForm
            onSubmit={handleIdeateSubmit}
            isLoading={ideationLoading}
          />

          {ideationError && !ideationLoading && (
            <Alert variant="destructive">
              <AlertTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                Ideation Request Failed
              </AlertTitle>
              <AlertDescription>{ideationError}</AlertDescription>
            </Alert>
          )}

          {ideationLoading && (
            <IdeationLoadingSkeleton
              domain={activeDomainLabel || "your domain"}
            />
          )}

          {!ideationLoading && ideationResult && (
            <div className="space-y-6">
              {/* Strategic Recommendation Banner */}
              <Card className="overflow-hidden border-emerald-500/40 bg-gradient-to-br from-emerald-500/12 via-card to-indigo-500/10 shadow-sm">
                <CardContent className="p-5 sm:p-6">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="success"
                          className="gap-1.5 font-semibold"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Strategic Domain Brief
                        </Badge>
                        <Badge variant="secondary" dir="auto">
                          {ideationResult.domain}
                        </Badge>
                        <Badge variant="outline" className="font-mono text-xs">
                          {ideationResult.ideas.length} Blueprints Generated
                        </Badge>
                      </div>

                      <p
                        dir="auto"
                        className="text-sm leading-relaxed text-foreground/95 sm:text-[15px]"
                      >
                        {ideationResult.executiveSummary}
                      </p>

                      {recommendedGeneratedIdea && (
                        <div className="mt-3 flex flex-wrap items-start gap-3 rounded-xl border border-emerald-500/35 bg-background/70 p-3.5">
                          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-500 dark:text-emerald-300">
                            <Trophy className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                                Recommended Best Starting Pick
                              </span>
                              <Badge
                                variant="success"
                                className="font-mono text-[11px]"
                              >
                                Impact{" "}
                                {recommendedGeneratedIdea.portfolio_impact_score}
                                /10
                              </Badge>
                            </div>
                            <p
                              dir="auto"
                              className="text-sm font-semibold text-foreground"
                            >
                              {recommendedGeneratedIdea.title}
                            </p>
                            <p
                              dir="auto"
                              className="text-xs leading-relaxed text-muted-foreground"
                            >
                              {recommendedGeneratedIdea.recommendation_reason}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              recommendedIdeaRef.current?.scrollIntoView({
                                behavior: "smooth",
                                block: "start",
                              })
                            }
                            className="gap-1.5 self-center border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                          >
                            Inspect Top Pick
                            <ArrowDownRight className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Generated Blueprint Cards */}
              <div className="space-y-6">
                {ideationResult.ideas.map((idea, index) => (
                  <div
                    key={`${idea.title}-${index}`}
                    ref={idea.is_recommended ? recommendedIdeaRef : undefined}
                    className="scroll-mt-6"
                  >
                    <IdeaCard
                      idea={idea}
                      domain={ideationResult.domain}
                      savedId={savedIdsByIndex[index] ?? null}
                      supabaseConfigured={supabaseConfigured}
                      defaultExpanded
                      onSave={async (payload, domain) => {
                        const createdId = await handleSaveIdea(payload, domain);
                        if (createdId) {
                          setSavedIdsByIndex((prev) => ({
                            ...prev,
                            [index]: createdId,
                          }));
                        }
                        return createdId;
                      }}
                      onBuilderPromptSaved={handleBuilderPromptSaved}
                      onBuilderPromptGenerated={(prompt) =>
                        handleGeneratedPromptUpdate(index, prompt)
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </TabsContent>

        {/* TAB 2: Critique My Idea */}
        <TabsContent
          value="critique"
          forceMount
          className="mt-6 data-[state=inactive]:hidden"
        >
          <CustomCriticPanel
            supabaseConfigured={supabaseConfigured}
            onSaveIdea={handleSaveIdea}
            onBuilderPromptSaved={handleBuilderPromptSaved}
          />
        </TabsContent>

        {/* TAB 3: Saved Library */}
        <TabsContent value="saved" className="mt-6">
          <SavedIdeasLibrary
            ideas={savedIdeas}
            supabaseConfigured={supabaseConfigured}
            onIdeaUpdated={handleIdeaUpdated}
            onIdeaDeleted={handleIdeaDeleted}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
