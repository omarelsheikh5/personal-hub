import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Globe,
  Layers,
  Presentation,
  RefreshCw,
  Sparkles,
  Star,
  Trophy,
  Wand2,
  Youtube,
} from "lucide-react";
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
import { getOwnerSession } from "@/lib/auth";
import {
  getGithubToken,
  getOptionalCronSecret,
  isGeminiConfigured,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/env";
import { cn, formatDate, formatRelativeTime } from "@/lib/utils";
import type {
  AchievementRow,
  ProfileRow,
  ProjectIdeaRow,
  StudySessionRow,
  StudySourceType,
} from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Overview",
  description:
    "Live command center for your AI portfolio, Project Architect library, and LearnHub study workspace.",
};

type RecentAchievement = Pick<
  AchievementRow,
  | "id"
  | "title"
  | "category"
  | "platform"
  | "is_featured"
  | "achieved_at"
  | "source_url"
>;

type RecentProjectIdea = Pick<
  ProjectIdeaRow,
  | "id"
  | "title"
  | "domain"
  | "difficulty"
  | "portfolio_impact_score"
  | "is_recommended"
  | "created_at"
>;

type RecentStudySession = Pick<
  StudySessionRow,
  "id" | "title" | "source_type" | "preferred_language" | "created_at"
>;

interface DashboardOverviewData {
  profile: ProfileRow | null;
  achievementsCount: number;
  featuredAchievementsCount: number;
  latestAchievements: RecentAchievement[];
  ideasCount: number;
  recommendedIdeasCount: number;
  latestIdeas: RecentProjectIdea[];
  sessionsCount: number;
  flashcardsCount: number;
  latestSessions: RecentStudySession[];
  dbError: string | null;
}

const EMPTY_DATA: DashboardOverviewData = {
  profile: null,
  achievementsCount: 0,
  featuredAchievementsCount: 0,
  latestAchievements: [],
  ideasCount: 0,
  recommendedIdeasCount: 0,
  latestIdeas: [],
  sessionsCount: 0,
  flashcardsCount: 0,
  latestSessions: [],
  dbError: null,
};

async function loadDashboardOverviewData(
  supabaseConfigured: boolean
): Promise<DashboardOverviewData> {
  if (!supabaseConfigured) {
    return EMPTY_DATA;
  }

  try {
    const session = await getOwnerSession();
    if (!session) {
      return EMPTY_DATA;
    }

    const { supabase } = session;

    const [
      profileRes,
      achievementsCountRes,
      featuredAchievementsCountRes,
      latestAchievementsRes,
      ideasCountRes,
      recommendedIdeasCountRes,
      latestIdeasRes,
      sessionsCountRes,
      latestSessionsRes,
      flashcardsCountRes,
    ] = await Promise.all([
      supabase
        .from("profile")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from("achievements").select("id", { count: "exact", head: true }),
      supabase
        .from("achievements")
        .select("id", { count: "exact", head: true })
        .eq("is_featured", true),
      supabase
        .from("achievements")
        .select(
          "id, title, category, platform, is_featured, achieved_at, source_url"
        )
        .order("achieved_at", { ascending: false })
        .limit(4),
      supabase.from("project_ideas").select("id", { count: "exact", head: true }),
      supabase
        .from("project_ideas")
        .select("id", { count: "exact", head: true })
        .eq("is_recommended", true),
      supabase
        .from("project_ideas")
        .select(
          "id, title, domain, difficulty, portfolio_impact_score, is_recommended, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(3),
      supabase
        .from("study_sessions")
        .select("id", { count: "exact", head: true }),
      supabase
        .from("study_sessions")
        .select("id, title, source_type, preferred_language, created_at")
        .order("created_at", { ascending: false })
        .limit(3),
      supabase
        .from("study_flashcards")
        .select("id", { count: "exact", head: true }),
    ]);

    const firstError =
      profileRes.error ??
      achievementsCountRes.error ??
      featuredAchievementsCountRes.error ??
      latestAchievementsRes.error ??
      ideasCountRes.error ??
      recommendedIdeasCountRes.error ??
      latestIdeasRes.error ??
      sessionsCountRes.error ??
      latestSessionsRes.error ??
      flashcardsCountRes.error;

    return {
      profile: profileRes.error ? null : (profileRes.data ?? null),
      achievementsCount: achievementsCountRes.count ?? 0,
      featuredAchievementsCount: featuredAchievementsCountRes.count ?? 0,
      latestAchievements: latestAchievementsRes.error
        ? []
        : (latestAchievementsRes.data ?? []),
      ideasCount: ideasCountRes.count ?? 0,
      recommendedIdeasCount: recommendedIdeasCountRes.count ?? 0,
      latestIdeas: latestIdeasRes.error ? [] : (latestIdeasRes.data ?? []),
      sessionsCount: sessionsCountRes.count ?? 0,
      flashcardsCount: flashcardsCountRes.count ?? 0,
      latestSessions: latestSessionsRes.error
        ? []
        : (latestSessionsRes.data ?? []),
      dbError: firstError ? firstError.message : null,
    };
  } catch (error) {
    return {
      ...EMPTY_DATA,
      dbError:
        error instanceof Error
          ? error.message
          : "Unable to query Supabase workspace tables.",
    };
  }
}

function getSourceTypeIcon(sourceType: StudySourceType) {
  switch (sourceType) {
    case "pdf":
      return FileText;
    case "docx":
      return FileSpreadsheet;
    case "pptx":
      return Presentation;
    case "youtube":
      return Youtube;
  }
}

function formatPlatformLabel(platform: string): string {
  switch (platform.toLowerCase()) {
    case "github":
      return "GitHub";
    case "linkedin":
      return "LinkedIn";
    case "x":
      return "X";
    case "youtube":
      return "YouTube";
    case "manual":
      return "Manual";
    default:
      return platform;
  }
}

export default async function DashboardOverviewPage() {
  const supabaseConfigured = isSupabaseConfigured();
  const supabaseAdminConfigured = isSupabaseAdminConfigured();
  const geminiConfigured = isGeminiConfigured();
  const cronSecretConfigured = Boolean(getOptionalCronSecret());
  const githubTokenConfigured = Boolean(getGithubToken());

  const data = await loadDashboardOverviewData(supabaseConfigured);

  const ownerName = data.profile?.full_name?.trim() || "";
  const ownerHeadline = data.profile?.headline?.trim() || "";
  const githubUsername = data.profile?.github_username?.trim() || "";
  const hasSyncedBefore = Boolean(data.profile?.last_synced_at);

  const isGithubSyncReady = Boolean(
    githubUsername &&
      supabaseAdminConfigured &&
      geminiConfigured &&
      cronSecretConfigured
  );

  const isProfileInitialized = Boolean(
    ownerName && githubUsername && data.achievementsCount > 0
  );

  const readinessPills = [
    {
      label: "Supabase",
      ready: supabaseConfigured && !data.dbError,
      detail: !supabaseConfigured
        ? "Not Configured"
        : data.dbError
          ? "Schema Pending"
          : "Connected",
    },
    {
      label: "Gemini AI",
      ready: geminiConfigured,
      detail: geminiConfigured ? "Ready" : "Key Missing",
    },
    {
      label: "GitHub Sync",
      ready: isGithubSyncReady,
      detail: isGithubSyncReady
        ? githubTokenConfigured
          ? "Auto + Token"
          : "Auto Ready"
        : githubUsername
          ? "Manual Only"
          : "Not Linked",
    },
  ];

  const setupChecklist = [
    {
      title: "Connect Supabase & run database schema",
      description:
        "Configure Supabase env vars and run supabase/schema.sql to create all 6 tables, RLS policies, and the private study-materials bucket.",
      done: supabaseConfigured && !data.dbError,
    },
    {
      title: "Configure Google Gemini API key",
      description:
        "Set GEMINI_API_KEY in .env.local or Vercel to power the AI Twin, Project Architect, GitHub synthesis, and LearnHub.",
      done: geminiConfigured,
    },
    {
      title: "Set GitHub username & generate initial portfolio",
      description:
        "Open Portfolio Manager, enter your GitHub username, and click Generate Initial Portfolio to populate your bio, skills, and projects.",
      done: isProfileInitialized,
    },
    {
      title: "Enable automated daily GitHub sync",
      description:
        "Add SUPABASE_SERVICE_ROLE_KEY and CRON_SECRET so Vercel Cron (/api/cron/sync-github) updates achievements automatically every midnight UTC.",
      done: supabaseAdminConfigured && cronSecretConfigured,
    },
  ];

  const completedSetupSteps = setupChecklist.filter((step) => step.done).length;

  return (
    <div className="space-y-8">
      {/* Welcome Header, Readiness Pills & Quick Actions */}
      <section className="flex flex-col gap-5 border-b border-border/80 pb-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-xs uppercase tracking-widest text-emerald-500 dark:text-emerald-400">
                Command Center
              </p>
              {githubUsername && (
                <Badge
                  variant="secondary"
                  dir="ltr"
                  className="gap-1 font-mono text-[11px]"
                >
                  <GitBranch className="h-3 w-3 text-indigo-400" />@{githubUsername}
                </Badge>
              )}
            </div>

            <h1
              dir="auto"
              className="text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              {ownerName ? `Welcome back, ${ownerName}` : "Workspace Overview"}
            </h1>

            <p dir="auto" className="max-w-2xl text-sm text-muted-foreground">
              {ownerHeadline ||
                "Manage your self-updating AI portfolio, architect new software systems, and accelerate multimodal study sessions from one private hub."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="gap-2">
              <Link href="/" target="_blank" rel="noopener noreferrer">
                <Globe className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
                View Public Portfolio
                <ExternalLink className="h-3.5 w-3.5 opacity-60" />
              </Link>
            </Button>
            <Button asChild variant="secondary" size="sm" className="gap-2">
              <Link href="/dashboard/portfolio">
                <RefreshCw className="h-4 w-4 text-indigo-400" />
                Sync GitHub
              </Link>
            </Button>
            <Button asChild variant="secondary" size="sm" className="gap-2">
              <Link href="/dashboard/projects">
                <Compass className="h-4 w-4 text-emerald-400" />
                Architect Idea
              </Link>
            </Button>
            <Button asChild size="sm" className="gap-2">
              <Link href="/dashboard/learnhub">
                <BookOpen className="h-4 w-4" />
                New Study Session
              </Link>
            </Button>
          </div>
        </div>

        {/* Environment Readiness Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Environment:
          </span>
          {readinessPills.map((pill) => (
            <div
              key={pill.label}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium",
                pill.ready
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  pill.ready ? "bg-emerald-500" : "bg-amber-500"
                )}
              />
              <span>{pill.label}</span>
              <span className="font-mono text-[11px] opacity-80">
                · {pill.detail}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Graceful Unconfigured / Schema Error Banner */}
      {(!supabaseConfigured || data.dbError) && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          <AlertTitle>
            {!supabaseConfigured
              ? "Supabase Environment Not Configured"
              : "Database Tables Need Initialization"}
          </AlertTitle>
          <AlertDescription className="mt-1 space-y-1 text-sm">
            {!supabaseConfigured ? (
              <p>
                Copy <code dir="ltr" className="font-mono text-xs">.env.example</code>{" "}
                to <code dir="ltr" className="font-mono text-xs">.env.local</code>,
                add your Supabase &amp; Gemini keys, and execute{" "}
                <code dir="ltr" className="font-mono text-xs">supabase/schema.sql</code>{" "}
                in the Supabase SQL Editor to unlock persistence.
              </p>
            ) : (
              <p>
                Connected to Supabase, but a workspace query returned an error:{" "}
                <code dir="ltr" className="font-mono text-xs">
                  {data.dbError}
                </code>
                . Ensure <code dir="ltr" className="font-mono text-xs">supabase/schema.sql</code>{" "}
                has been executed with your exact{" "}
                <code dir="ltr" className="font-mono text-xs">OWNER_EMAIL</code>.
              </p>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Setup Checklist Card (shown until profile & initial portfolio are configured) */}
      {!isProfileInitialized && (
        <Card className="border-indigo-500/30 bg-gradient-to-br from-indigo-500/10 via-card to-emerald-500/5">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-400" />
                <CardTitle className="text-lg">
                  Quick-Start Setup Checklist
                </CardTitle>
                <Badge variant="secondary" className="font-mono text-[11px]">
                  {completedSetupSteps}/{setupChecklist.length} complete
                </Badge>
              </div>
              <CardDescription>
                Complete these steps to launch your live public portfolio, AI
                Twin, and automated daily GitHub sync.
              </CardDescription>
            </div>
            <Button asChild size="sm" className="gap-2 self-start sm:self-auto">
              <Link href="/dashboard/portfolio">
                <Wand2 className="h-4 w-4" />
                Configure Portfolio
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-2">
              {setupChecklist.map((step) => (
                <div
                  key={step.title}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border p-3.5 transition-colors",
                    step.done
                      ? "border-emerald-500/25 bg-emerald-500/5"
                      : "border-border/80 bg-background/60"
                  )}
                >
                  {step.done ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                  <div className="space-y-1">
                    <p
                      className={cn(
                        "text-sm font-medium leading-snug",
                        step.done && "text-muted-foreground line-through"
                      )}
                    >
                      {step.title}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {step.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4 Crisp KPI Metric Cards */}
      <section aria-label="Workspace metrics">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* KPI 1: Achievements & Projects */}
          <Link href="/dashboard/portfolio" className="group block">
            <Card className="h-full border-border/80 bg-card/80 transition-all group-hover:border-indigo-500/40 group-hover:bg-card">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Achievements &amp; Projects
                </CardTitle>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
                  <Briefcase className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-bold tracking-tight">
                    {data.achievementsCount}
                  </span>
                  <span className="text-xs text-muted-foreground">total</span>
                </div>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Star className="h-3.5 w-3.5 text-amber-400" />
                  <span>
                    {data.featuredAchievementsCount} featured on portfolio
                  </span>
                </p>
              </CardContent>
            </Card>
          </Link>

          {/* KPI 2: Saved Project Ideas */}
          <Link href="/dashboard/projects" className="group block">
            <Card className="h-full border-border/80 bg-card/80 transition-all group-hover:border-emerald-500/40 group-hover:bg-card">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Saved Project Ideas
                </CardTitle>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                  <Compass className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-bold tracking-tight">
                    {data.ideasCount}
                  </span>
                  <span className="text-xs text-muted-foreground">saved</span>
                </div>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Trophy className="h-3.5 w-3.5 text-emerald-400" />
                  <span>
                    {data.recommendedIdeasCount} recommended{" "}
                    {data.recommendedIdeasCount === 1 ? "pick" : "picks"}
                  </span>
                </p>
              </CardContent>
            </Card>
          </Link>

          {/* KPI 3: LearnHub Study Sessions */}
          <Link href="/dashboard/learnhub" className="group block">
            <Card className="h-full border-border/80 bg-card/80 transition-all group-hover:border-sky-500/40 group-hover:bg-card">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  LearnHub Sessions
                </CardTitle>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/30 bg-sky-500/15 text-sky-400">
                  <BookOpen className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-bold tracking-tight">
                    {data.sessionsCount}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {data.sessionsCount === 1 ? "session" : "sessions"}
                  </span>
                </div>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Layers className="h-3.5 w-3.5 text-sky-400" />
                  <span>
                    {data.flashcardsCount} flashcards generated
                  </span>
                </p>
              </CardContent>
            </Card>
          </Link>

          {/* KPI 4: Last GitHub Sync */}
          <Link href="/dashboard/portfolio" className="group block">
            <Card className="h-full border-border/80 bg-card/80 transition-all group-hover:border-indigo-500/40 group-hover:bg-card">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Last GitHub Sync
                </CardTitle>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-secondary/70 text-foreground">
                  <Clock className="h-4 w-4 text-emerald-400" />
                </div>
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
                  {hasSyncedBefore
                    ? formatRelativeTime(data.profile?.last_synced_at)
                    : "Never synced yet"}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {hasSyncedBefore
                    ? formatDate(data.profile?.last_synced_at, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })
                    : "Open Portfolio Manager to sync"}
                </p>
              </CardContent>
            </Card>
          </Link>
        </div>
      </section>

      {/* 3 Compact Recent-Activity Panels */}
      <section aria-label="Recent workspace activity">
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Panel 1: Portfolio Manager */}
          <Card className="flex flex-col border-border/80 bg-card/80">
            <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Award className="h-4 w-4 text-indigo-400" />
                  Portfolio Achievements
                </CardTitle>
                <CardDescription className="text-xs">
                  Latest synced repos, milestones &amp; social imports
                </CardDescription>
              </div>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <Link href="/dashboard/portfolio">
                  Manage
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between gap-4">
              {data.latestAchievements.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-border/80 bg-background/40 p-6 text-center">
                  <Briefcase className="h-6 w-6 text-indigo-400/70" />
                  <p className="mt-2 text-sm font-medium">
                    No achievements yet
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Generate your initial portfolio from GitHub or import a
                    LinkedIn/X post.
                  </p>
                  <Button
                    asChild
                    variant="secondary"
                    size="sm"
                    className="mt-4 gap-1.5"
                  >
                    <Link href="/dashboard/portfolio">
                      Open Portfolio Manager
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {data.latestAchievements.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-lg border border-border/70 bg-background/50 p-3 transition-colors hover:border-indigo-500/30"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p
                          dir="auto"
                          className="line-clamp-1 text-sm font-medium text-foreground"
                        >
                          {item.title}
                        </p>
                        {item.is_featured && (
                          <Star
                            aria-label="Featured"
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400"
                          />
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="secondary"
                            className="px-1.5 py-0 text-[10px]"
                          >
                            {item.category}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="px-1.5 py-0 font-mono text-[10px]"
                          >
                            {formatPlatformLabel(item.platform)}
                          </Badge>
                        </div>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {formatDate(item.achieved_at)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Panel 2: Project Architect */}
          <Card className="flex flex-col border-border/80 bg-card/80">
            <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Compass className="h-4 w-4 text-emerald-400" />
                  Project Blueprints
                </CardTitle>
                <CardDescription className="text-xs">
                  Recently architected ideas &amp; system designs
                </CardDescription>
              </div>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <Link href="/dashboard/projects">
                  Explore
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between gap-4">
              {data.latestIdeas.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-border/80 bg-background/40 p-6 text-center">
                  <Compass className="h-6 w-6 text-emerald-400/70" />
                  <p className="mt-2 text-sm font-medium">
                    No saved blueprints yet
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Generate competitive-researched project ideas or critique a
                    custom pitch.
                  </p>
                  <Button
                    asChild
                    variant="secondary"
                    size="sm"
                    className="mt-4 gap-1.5"
                  >
                    <Link href="/dashboard/projects">
                      Open Project Architect
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {data.latestIdeas.map((idea) => (
                    <li
                      key={idea.id}
                      className={cn(
                        "rounded-lg border p-3 transition-colors",
                        idea.is_recommended
                          ? "border-emerald-500/35 bg-emerald-500/5 hover:border-emerald-500/50"
                          : "border-border/70 bg-background/50 hover:border-emerald-500/30"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p
                          dir="auto"
                          className="line-clamp-1 text-sm font-medium text-foreground"
                        >
                          {idea.title}
                        </p>
                        {typeof idea.portfolio_impact_score === "number" && (
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-emerald-500 dark:text-emerald-400">
                            {idea.portfolio_impact_score}/10
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {idea.is_recommended && (
                            <Badge
                              variant="success"
                              className="px-1.5 py-0 text-[10px]"
                            >
                              Best Pick
                            </Badge>
                          )}
                          <Badge
                            variant="secondary"
                            dir="auto"
                            className="max-w-[140px] truncate px-1.5 py-0 text-[10px]"
                          >
                            {idea.domain}
                          </Badge>
                          {idea.difficulty && (
                            <Badge
                              variant="outline"
                              className="px-1.5 py-0 font-mono text-[10px]"
                            >
                              {idea.difficulty}
                            </Badge>
                          )}
                        </div>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {formatRelativeTime(idea.created_at)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Panel 3: LearnHub Studio */}
          <Card className="flex flex-col border-border/80 bg-card/80">
            <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BookOpen className="h-4 w-4 text-sky-400" />
                  LearnHub Sessions
                </CardTitle>
                <CardDescription className="text-xs">
                  Recent PDFs, slides &amp; YouTube lectures
                </CardDescription>
              </div>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <Link href="/dashboard/learnhub">
                  Study
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between gap-4">
              {data.latestSessions.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-border/80 bg-background/40 p-6 text-center">
                  <BookOpen className="h-6 w-6 text-sky-400/70" />
                  <p className="mt-2 text-sm font-medium">
                    No study sessions yet
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Upload a PDF, DOCX, PPTX slide deck, or paste a YouTube
                    lecture URL.
                  </p>
                  <Button
                    asChild
                    variant="secondary"
                    size="sm"
                    className="mt-4 gap-1.5"
                  >
                    <Link href="/dashboard/learnhub">
                      Launch LearnHub Studio
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {data.latestSessions.map((session) => {
                    const SourceIcon = getSourceTypeIcon(session.source_type);
                    return (
                      <li
                        key={session.id}
                        className="rounded-lg border border-border/70 bg-background/50 p-3 transition-colors hover:border-sky-500/30"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-sky-500/25 bg-sky-500/10 text-sky-400">
                            <SourceIcon className="h-3.5 w-3.5" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <p
                              dir="auto"
                              className="line-clamp-1 text-sm font-medium text-foreground"
                            >
                              {session.title}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge
                                  variant="outline"
                                  className="px-1.5 py-0 font-mono text-[10px] uppercase"
                                >
                                  {session.source_type}
                                </Badge>
                                <Badge
                                  variant="secondary"
                                  className="px-1.5 py-0 text-[10px]"
                                >
                                  {session.preferred_language}
                                </Badge>
                              </div>
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {formatRelativeTime(session.created_at)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
