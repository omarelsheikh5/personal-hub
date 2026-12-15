"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Clock,
  Filter,
  Github,
  Layers,
  LayoutDashboard,
  Linkedin,
  Lock,
  Search,
  Sparkles,
  Star,
  Terminal,
  X,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn, formatDate, formatRelativeTime, isSafeHttpUrl } from "@/lib/utils";
import type { AchievementRow, ProfileRow } from "@/types/database";
import { AiTwinChat } from "@/components/portfolio/ai-twin-chat";
import {
  buildGitHubProfileUrl,
  buildLinkedInProfileUrl,
  buildXProfileUrl,
  CategoryBadge,
  getInitials,
  getPlatformMeta,
  PlatformBadge,
  XLogoIcon,
} from "@/components/portfolio/portfolio-badges";

interface PublicPortfolioViewProps {
  profile: ProfileRow | null;
  achievements: AchievementRow[];
  isConfigured: boolean;
  isOwnerLoggedIn: boolean;
}

export function PublicPortfolioView({
  profile,
  achievements,
  isConfigured,
  isOwnerLoggedIn,
}: PublicPortfolioViewProps) {
  const [chatOpen, setChatOpen] = React.useState(false);
  const [queuedPrompt, setQueuedPrompt] = React.useState<string | null>(null);
  const [platformFilter, setPlatformFilter] = React.useState<string>("all");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [searchQuery, setSearchQuery] = React.useState("");

  const hasContent = Boolean(
    profile &&
      (profile.full_name.trim() ||
        profile.headline.trim() ||
        profile.bio.trim() ||
        profile.skills.length > 0)
  ) || achievements.length > 0;

  const featuredAchievements = React.useMemo(
    () => achievements.filter((item) => item.is_featured),
    [achievements]
  );

  const availablePlatforms = React.useMemo(() => {
    const set = new Set<string>();
    for (const item of achievements) {
      if (item.platform) set.add(item.platform.toLowerCase());
    }
    return Array.from(set);
  }, [achievements]);

  const availableCategories = React.useMemo(() => {
    const set = new Set<string>();
    for (const item of achievements) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set);
  }, [achievements]);

  const filteredAchievements = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return achievements.filter((item) => {
      if (
        platformFilter !== "all" &&
        item.platform.toLowerCase() !== platformFilter
      ) {
        return false;
      }
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          item.title,
          item.description,
          item.category,
          item.platform,
          ...item.tags,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [achievements, platformFilter, categoryFilter, searchQuery]);

  const askAboutTopic = (prompt: string) => {
    setQueuedPrompt(prompt);
    setChatOpen(true);
  };

  if (!isConfigured || !hasContent) {
    return (
      <div className="relative min-h-screen overflow-hidden bg-background text-foreground">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.16),_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(16,185,129,0.10),_transparent_50%)]"
        />

        <header className="relative z-10 border-b border-border/60 bg-background/70 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-500/35 bg-indigo-500/15 font-mono text-xs font-bold text-indigo-500 dark:text-indigo-300">
                DS
              </div>
              <span className="text-sm font-semibold tracking-tight">
                Personal Hub
              </span>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <Button asChild size="sm" variant="outline" className="gap-1.5">
                <Link href={isOwnerLoggedIn ? "/dashboard/portfolio" : "/login"}>
                  {isOwnerLoggedIn ? (
                    <>
                      <LayoutDashboard className="h-3.5 w-3.5" />
                      Portfolio Manager
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      Owner Sign In
                    </>
                  )}
                </Link>
              </Button>
            </div>
          </div>
        </header>

        <main className="relative z-10 mx-auto flex max-w-3xl flex-col items-center justify-center px-4 py-20 sm:px-6 sm:py-28">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="w-full"
          >
            <Card className="border-border/80 bg-card/90 shadow-2xl backdrop-blur">
              <CardHeader className="space-y-4 pb-4 text-center">
                <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Self-Updated AI Portfolio &amp; Personal Twin
                </div>
                <CardTitle className="text-3xl font-bold tracking-tight sm:text-4xl">
                  Your Portfolio Is Ready to Launch
                </CardTitle>
                <CardDescription className="mx-auto max-w-xl text-sm leading-relaxed sm:text-base">
                  {!isConfigured
                    ? "Connect your Supabase and Gemini environment variables in .env.local, run supabase/schema.sql, and sign in to auto-generate your portfolio directly from GitHub."
                    : "Sign in to the Portfolio Manager to generate your initial bio, skills, and project showcase from GitHub or import highlights from LinkedIn and X."}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-6 pt-2">
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    {
                      step: "01",
                      title: "Connect GitHub",
                      desc: "Auto-synthesize your bio, skills bento, and project timeline in one click.",
                    },
                    {
                      step: "02",
                      title: "Import Social Wins",
                      desc: "Turn X & LinkedIn announcements into clean achievement cards.",
                    },
                    {
                      step: "03",
                      title: "Activate AI Twin",
                      desc: "Let visitors ask grounded, cited questions about your work 24/7.",
                    },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="rounded-xl border border-border/70 bg-background/60 p-4"
                    >
                      <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {item.step}
                      </span>
                      <h3 className="mt-1.5 text-sm font-semibold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {item.desc}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <Button asChild size="lg" className="gap-2">
                    <Link href="/dashboard/portfolio">
                      Open Portfolio Manager
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  {!isOwnerLoggedIn && (
                    <Button asChild size="lg" variant="outline" className="gap-2">
                      <Link href="/login">
                        <Lock className="h-4 w-4" />
                        Owner Sign In
                      </Link>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </main>
      </div>
    );
  }

  const displayName = profile?.full_name?.trim() || "Developer-Scholar";
  const safeAvatarUrl =
    profile?.avatar_url && isSafeHttpUrl(profile.avatar_url)
      ? profile.avatar_url
      : null;
  const githubUrl = buildGitHubProfileUrl(profile?.github_username);
  const linkedinUrl = buildLinkedInProfileUrl(profile?.linkedin_url);
  const xUrl = buildXProfileUrl(profile?.twitter_handle);
  const totalSkillCount = (profile?.skills ?? []).reduce(
    (sum, cat) => sum + cat.items.length,
    0
  );
  const hasActiveFilters =
    platformFilter !== "all" ||
    categoryFilter !== "all" ||
    searchQuery.trim().length > 0;

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      {/* Ambient Editorial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.14),_transparent_60%),radial-gradient(ellipse_at_top_right,_rgba(16,185,129,0.08),_transparent_45%)]"
      />

      {/* Sticky Minimal Navigation */}
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-500/35 bg-indigo-500/15 font-mono text-xs font-bold text-indigo-600 dark:text-indigo-300">
              {getInitials(displayName)}
            </div>
            <span dir="auto" className="truncate text-sm font-semibold tracking-tight">
              {displayName}
            </span>
          </Link>

          <nav
            aria-label="Portfolio sections"
            className="hidden items-center gap-6 text-sm text-muted-foreground md:flex"
          >
            {profile?.skills && profile.skills.length > 0 && (
              <a
                href="#skills"
                className="transition-colors hover:text-foreground"
              >
                Skills
              </a>
            )}
            {featuredAchievements.length > 0 && (
              <a
                href="#featured"
                className="transition-colors hover:text-foreground"
              >
                Featured
              </a>
            )}
            <a
              href="#timeline"
              className="transition-colors hover:text-foreground"
            >
              Timeline
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="hidden gap-1.5 text-muted-foreground hover:text-foreground sm:inline-flex"
            >
              <Link href={isOwnerLoggedIn ? "/dashboard/portfolio" : "/dashboard"}>
                <LayoutDashboard className="h-4 w-4" />
                <span>Dashboard</span>
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setChatOpen(true)}
              className="gap-1.5 rounded-full"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ask AI Twin</span>
              <span className="sm:hidden">AI Twin</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-20 px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
        {/* Editorial Hero Section */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="relative"
        >
          <div className="grid gap-10 lg:grid-cols-[1fr_auto] lg:items-start">
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar className="h-16 w-16 border-2 border-indigo-500/40 shadow-md sm:h-20 sm:w-20">
                  {safeAvatarUrl && (
                    <AvatarImage src={safeAvatarUrl} alt={displayName} />
                  )}
                  <AvatarFallback className="bg-indigo-500/15 text-lg font-bold text-indigo-600 dark:text-indigo-300">
                    {getInitials(displayName)}
                  </AvatarFallback>
                </Avatar>

                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    AI-Synced Living Portfolio
                    {profile?.last_synced_at && (
                      <span className="text-muted-foreground">
                        · updated {formatRelativeTime(profile.last_synced_at)}
                      </span>
                    )}
                  </div>
                  <h1
                    dir="auto"
                    className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl"
                  >
                    {displayName}
                  </h1>
                </div>
              </div>

              {profile?.headline && (
                <p
                  dir="auto"
                  className="max-w-3xl text-lg font-medium leading-snug text-indigo-600 dark:text-indigo-300 sm:text-xl"
                >
                  {profile.headline}
                </p>
              )}

              {profile?.bio && (
                <p
                  dir="auto"
                  className="max-w-3xl whitespace-pre-line text-base leading-relaxed text-muted-foreground"
                >
                  {profile.bio}
                </p>
              )}

              {/* Primary CTA & Social Links */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="button"
                  size="lg"
                  onClick={() => setChatOpen(true)}
                  className="gap-2 rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-950/25 hover:bg-indigo-500"
                >
                  <Sparkles className="h-4 w-4" />
                  Ask My AI Twin
                </Button>

                {githubUrl && (
                  <Button
                    asChild
                    variant="outline"
                    size="lg"
                    className="gap-2 rounded-xl"
                  >
                    <a
                      href={githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Github className="h-4 w-4" />
                      GitHub
                      <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                    </a>
                  </Button>
                )}

                {linkedinUrl && (
                  <Button
                    asChild
                    variant="outline"
                    size="lg"
                    className="gap-2 rounded-xl"
                  >
                    <a
                      href={linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Linkedin className="h-4 w-4 text-sky-500" />
                      LinkedIn
                      <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                    </a>
                  </Button>
                )}

                {xUrl && (
                  <Button
                    asChild
                    variant="outline"
                    size="lg"
                    className="gap-2 rounded-xl"
                  >
                    <a href={xUrl} target="_blank" rel="noopener noreferrer">
                      <XLogoIcon className="h-3.5 w-3.5" />
                      @{profile?.twitter_handle?.replace(/^@+/, "")}
                      <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                    </a>
                  </Button>
                )}
              </div>
            </div>

            {/* Compact Editorial Telemetry Card */}
            <div className="grid grid-cols-3 gap-3 lg:w-64 lg:grid-cols-1">
              <div className="rounded-xl border border-border/80 bg-card/80 p-4 backdrop-blur">
                <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Achievements
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-foreground">
                  {achievements.length}
                </p>
              </div>
              <div className="rounded-xl border border-border/80 bg-card/80 p-4 backdrop-blur">
                <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Featured
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {featuredAchievements.length}
                </p>
              </div>
              <div className="rounded-xl border border-border/80 bg-card/80 p-4 backdrop-blur">
                <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Core Skills
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                  {totalSkillCount}
                </p>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Bento Grid: Categorized Skills */}
        {profile?.skills && profile.skills.length > 0 && (
          <section id="skills" className="scroll-mt-24 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-wider text-indigo-500 dark:text-indigo-400">
                  <Terminal className="h-3.5 w-3.5" />
                  Technical Stack
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
                  Skills &amp; Craft
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  askAboutTopic("What are your strongest tech stacks?")
                }
                className="gap-1.5 text-xs text-muted-foreground hover:text-indigo-400"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Ask AI Twin about stack depth
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {profile.skills.map((group, idx) => (
                <motion.div
                  key={`${group.category}-${idx}`}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.3, delay: idx * 0.04 }}
                  className={cn(
                    "group rounded-2xl border border-border/80 bg-card/85 p-5 shadow-sm transition-all hover:border-indigo-500/40 hover:shadow-md",
                    idx === 0 && profile.skills.length >= 4 && "sm:col-span-2 lg:col-span-1"
                  )}
                >
                  <div className="mb-3.5 flex items-center justify-between gap-2">
                    <h3
                      dir="auto"
                      className="font-mono text-xs font-semibold uppercase tracking-wider text-foreground"
                    >
                      {group.category}
                    </h3>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {group.items.length}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {group.items.map((skill) => (
                      <span
                        key={skill}
                        dir="auto"
                        className="inline-flex items-center rounded-lg border border-border/80 bg-background/80 px-2.5 py-1 text-xs font-medium text-foreground transition-colors group-hover:border-indigo-500/30"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </motion.div>
              ))}
            </div>
          </section>
        )}

        {/* Bento Grid: Featured Projects */}
        {featuredAchievements.length > 0 && (
          <section id="featured" className="scroll-mt-24 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  Selected Highlights
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
                  Featured Work
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  askAboutTopic("Tell me about your featured projects and their impact")
                }
                className="gap-1.5 text-xs text-muted-foreground hover:text-indigo-400"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Deep-dive with AI Twin
              </Button>
            </div>

            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-6">
              {featuredAchievements.map((item, idx) => {
                const isLead = idx === 0 && featuredAchievements.length >= 2;
                const safeSource =
                  item.source_url && isSafeHttpUrl(item.source_url)
                    ? item.source_url
                    : null;

                return (
                  <motion.article
                    key={item.id}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-40px" }}
                    transition={{ duration: 0.3, delay: idx * 0.05 }}
                    className={cn(
                      "group relative flex flex-col justify-between rounded-2xl border border-border/80 bg-card/90 p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-500/45 hover:shadow-lg",
                      isLead
                        ? "md:col-span-2 lg:col-span-4"
                        : featuredAchievements.length === 1
                          ? "md:col-span-2 lg:col-span-6"
                          : idx === 1 && featuredAchievements.length >= 2
                            ? "md:col-span-1 lg:col-span-2"
                            : "md:col-span-1 lg:col-span-3"
                    )}
                  >
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <PlatformBadge platform={item.platform} />
                          <CategoryBadge category={item.category} />
                        </div>
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
                          <Calendar className="h-3 w-3" />
                          {formatDate(item.achieved_at)}
                        </span>
                      </div>

                      <div className="space-y-2">
                        <h3
                          dir="auto"
                          className={cn(
                            "font-semibold tracking-tight text-foreground transition-colors group-hover:text-indigo-500 dark:group-hover:text-indigo-300",
                            isLead ? "text-xl sm:text-2xl" : "text-lg"
                          )}
                        >
                          {item.title}
                        </h3>
                        <p
                          dir="auto"
                          className="text-sm leading-relaxed text-muted-foreground"
                        >
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
                      <div className="flex flex-wrap gap-1.5">
                        {item.tags.slice(0, 6).map((tag) => (
                          <Badge
                            key={tag}
                            variant="secondary"
                            className="font-mono text-[11px] font-normal"
                          >
                            {tag}
                          </Badge>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            askAboutTopic(`Tell me more about "${item.title}"`)
                          }
                          className="h-8 gap-1 px-2.5 text-xs text-muted-foreground hover:text-indigo-400"
                        >
                          <Sparkles className="h-3 w-3" />
                          Ask Twin
                        </Button>
                        {safeSource && (
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1 px-3 text-xs"
                          >
                            <a
                              href={safeSource}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Source
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                        )}
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </section>
        )}

        {/* Chronological Achievements Timeline */}
        <section id="timeline" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-wider text-indigo-500 dark:text-indigo-400">
                <Layers className="h-3.5 w-3.5" />
                Verified Chronology
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
                Achievements Timeline
              </h2>
            </div>

            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              <span>
                Showing {filteredAchievements.length} of {achievements.length}
              </span>
            </div>
          </div>

          {/* Filter Bar */}
          {achievements.length > 0 && (
            <div className="rounded-2xl border border-border/80 bg-card/80 p-4 backdrop-blur">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                {/* Platform Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                    <Filter className="h-3.5 w-3.5" />
                    Platform:
                  </span>
                  <button
                    type="button"
                    onClick={() => setPlatformFilter("all")}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                      platformFilter === "all"
                        ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                        : "border-border bg-background/70 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    All
                  </button>
                  {availablePlatforms.map((plat) => {
                    const meta = getPlatformMeta(plat);
                    const Icon = meta.icon;
                    const active = platformFilter === plat;
                    return (
                      <button
                        key={plat}
                        type="button"
                        onClick={() => setPlatformFilter(plat)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                          active
                            ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                            : "border-border bg-background/70 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Icon className="h-3 w-3" />
                        {meta.label}
                      </button>
                    );
                  })}
                </div>

                {/* Category Select & Search */}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Select
                    value={categoryFilter}
                    onValueChange={setCategoryFilter}
                  >
                    <SelectTrigger
                      aria-label="Filter by category"
                      className="h-9 w-full sm:w-44"
                    >
                      <SelectValue placeholder="All Categories" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Categories</SelectItem>
                      {availableCategories.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search title or tag..."
                      aria-label="Search achievements"
                      className="h-9 pl-8 pr-8 text-xs"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Timeline Entries */}
          {achievements.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center">
                <p className="text-sm text-muted-foreground">
                  No achievements published yet. Sync GitHub or import a social
                  post from the Portfolio Manager.
                </p>
              </CardContent>
            </Card>
          ) : filteredAchievements.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                <p className="text-sm text-muted-foreground">
                  No achievements match the current filters.
                </p>
                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPlatformFilter("all");
                      setCategoryFilter("all");
                      setSearchQuery("");
                    }}
                  >
                    Reset Filters
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="relative pl-6 sm:pl-8">
              {/* Vertical rail */}
              <div
                aria-hidden="true"
                className="absolute bottom-2 left-2.5 top-2 w-px bg-gradient-to-b from-indigo-500/60 via-border to-transparent sm:left-3.5"
              />

              <div className="space-y-5">
                {filteredAchievements.map((item) => {
                  const safeSource =
                    item.source_url && isSafeHttpUrl(item.source_url)
                      ? item.source_url
                      : null;

                  return (
                    <article key={item.id} className="relative">
                      {/* Timeline Node */}
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute -left-[22px] top-6 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-background sm:-left-[26px]",
                          item.is_featured
                            ? "bg-emerald-400 ring-4 ring-emerald-500/15"
                            : "bg-indigo-500 ring-4 ring-indigo-500/15"
                        )}
                      />

                      <div className="rounded-2xl border border-border/80 bg-card/85 p-5 shadow-sm transition-all hover:border-indigo-500/35 hover:shadow-md">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <PlatformBadge platform={item.platform} />
                            <CategoryBadge category={item.category} />
                            {item.is_featured && (
                              <Badge variant="success" className="gap-1 text-[11px]">
                                <Star className="h-2.5 w-2.5 fill-current" />
                                Featured
                              </Badge>
                            )}
                          </div>
                          <time
                            dateTime={item.achieved_at}
                            className="font-mono text-xs text-muted-foreground"
                          >
                            {formatDate(item.achieved_at)}
                          </time>
                        </div>

                        <h3
                          dir="auto"
                          className="mt-3 text-base font-semibold tracking-tight text-foreground sm:text-lg"
                        >
                          {item.title}
                        </h3>

                        <p
                          dir="auto"
                          className="mt-1.5 text-sm leading-relaxed text-muted-foreground"
                        >
                          {item.description}
                        </p>

                        {(item.tags.length > 0 || safeSource) && (
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-3">
                            <div className="flex flex-wrap gap-1.5">
                              {item.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-md bg-secondary/75 px-2 py-0.5 font-mono text-[11px] text-secondary-foreground"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>

                            {safeSource && (
                              <a
                                href={safeSource}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 transition-colors hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
                              >
                                View source
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Footer */}
      <footer className="mt-16 border-t border-border/70 bg-card/40">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <span className="font-mono text-foreground">{displayName}</span>
            <span aria-hidden="true">·</span>
            <span>Powered by Personal Hub &amp; Gemini AI Twin</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="inline-flex items-center gap-1 font-medium text-indigo-500 hover:text-indigo-400 dark:text-indigo-400"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Chat with AI Twin
            </button>
            <Link
              href={isOwnerLoggedIn ? "/dashboard/portfolio" : "/login"}
              className="transition-colors hover:text-foreground"
            >
              {isOwnerLoggedIn ? "Portfolio Manager" : "Owner Access"}
            </Link>
          </div>
        </div>
      </footer>

      {/* Floating Personal AI Twin Drawer */}
      <AiTwinChat
        profile={profile}
        achievementsCount={achievements.length}
        open={chatOpen}
        onOpenChange={setChatOpen}
        queuedPrompt={queuedPrompt}
        onQueuedPromptConsumed={() => setQueuedPrompt(null)}
      />
    </div>
  );
}
