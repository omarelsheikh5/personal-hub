"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bot,
  Calendar,
  Clock,
  ExternalLink,
  Github,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Share2,
  Sparkles,
  Star,
  Trash2,
  User,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn, formatDate, formatRelativeTime, isSafeHttpUrl } from "@/lib/utils";
import type {
  AchievementRow,
  AiTwinPersona,
  ProfileRow,
  SkillCategory,
} from "@/types/database";
import { AchievementFormDialog } from "@/components/portfolio/achievement-form-dialog";
import {
  ACHIEVEMENT_PLATFORMS,
  CategoryBadge,
  getInitials,
  getPlatformMeta,
  PlatformBadge,
} from "@/components/portfolio/portfolio-badges";
import { SocialPostImporter } from "@/components/portfolio/social-post-importer";

interface PortfolioManagerProps {
  initialProfile: ProfileRow | null;
  initialAchievements: AchievementRow[];
  isGeminiReady: boolean;
}

interface ProfileFormState {
  full_name: string;
  headline: string;
  bio: string;
  avatar_url: string;
  github_username: string;
  linkedin_url: string;
  twitter_handle: string;
  ai_twin_persona: AiTwinPersona;
  skills: SkillCategory[];
}

function profileToFormState(profile: ProfileRow | null): ProfileFormState {
  return {
    full_name: profile?.full_name ?? "",
    headline: profile?.headline ?? "",
    bio: profile?.bio ?? "",
    avatar_url: profile?.avatar_url ?? "",
    github_username: profile?.github_username ?? "",
    linkedin_url: profile?.linkedin_url ?? "",
    twitter_handle: profile?.twitter_handle ?? "",
    ai_twin_persona: profile?.ai_twin_persona ?? "first_person",
    skills: Array.isArray(profile?.skills) ? profile.skills : [],
  };
}

export function PortfolioManager({
  initialProfile,
  initialAchievements,
  isGeminiReady,
}: PortfolioManagerProps) {
  const [profile, setProfile] = React.useState<ProfileRow | null>(
    initialProfile
  );
  const [profileForm, setProfileForm] = React.useState<ProfileFormState>(() =>
    profileToFormState(initialProfile)
  );
  const [achievements, setAchievements] =
    React.useState<AchievementRow[]>(initialAchievements);

  const [activeTab, setActiveTab] = React.useState("achievements");

  // Skills editor local inputs
  const [newCategoryName, setNewCategoryName] = React.useState("");
  const [skillDraftByIndex, setSkillDraftByIndex] = React.useState<
    Record<number, string>
  >({});

  // Async action states
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [generatingInitial, setGeneratingInitial] = React.useState(false);
  const [syncingGithub, setSyncingGithub] = React.useState(false);
  const [reordering, setReordering] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  // Achievement filters & dialogs
  const [searchQuery, setSearchQuery] = React.useState("");
  const [platformFilter, setPlatformFilter] = React.useState("all");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingAchievement, setEditingAchievement] =
    React.useState<AchievementRow | null>(null);
  const [deleteCandidate, setDeleteCandidate] =
    React.useState<AchievementRow | null>(null);

  const isFiltered =
    searchQuery.trim().length > 0 || platformFilter !== "all";

  const filteredAchievements = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return achievements.filter((item) => {
      if (
        platformFilter !== "all" &&
        item.platform.toLowerCase() !== platformFilter
      ) {
        return false;
      }
      if (q) {
        const text = [
          item.title,
          item.description,
          item.category,
          item.platform,
          ...item.tags,
        ]
          .join(" ")
          .toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [achievements, searchQuery, platformFilter]);

  const featuredCount = React.useMemo(
    () => achievements.filter((a) => a.is_featured).length,
    [achievements]
  );

  // ---- Profile & Skills Handlers ----
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileForm.full_name.trim() || !profileForm.headline.trim()) {
      toast.error("Full name and headline are required.");
      return;
    }

    const cleanedSkills = profileForm.skills
      .map((group, idx) => {
        const draftRaw = skillDraftByIndex[idx] ?? "";
        const draftItems = draftRaw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const merged = [...group.items.map((s) => s.trim()).filter(Boolean)];
        for (const item of draftItems) {
          if (
            merged.length < 30 &&
            !merged.some((existing) => existing.toLowerCase() === item.toLowerCase())
          ) {
            merged.push(item.slice(0, 60));
          }
        }
        return {
          category: group.category.trim(),
          items: merged,
        };
      })
      .filter((group) => group.category.length > 0 && group.items.length > 0);
    setSkillDraftByIndex({});

    setSavingProfile(true);
    try {
      const response = await fetch("/api/portfolio/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...profileForm,
          skills: cleanedSkills,
        }),
      });

      const data = (await response.json()) as {
        profile?: ProfileRow;
        error?: string;
      };

      if (!response.ok || !data.profile) {
        toast.error(data.error ?? "Failed to save profile.");
        return;
      }

      setProfile(data.profile);
      setProfileForm(profileToFormState(data.profile));
      toast.success("Portfolio profile & skills saved!");
    } catch {
      toast.error("Network error while saving profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddSkillCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    if (
      profileForm.skills.some(
        (g) => g.category.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      toast.error("That skill category already exists.");
      return;
    }
    setProfileForm((prev) => ({
      ...prev,
      skills: [...prev.skills, { category: trimmed, items: [] }],
    }));
    setNewCategoryName("");
  };

  const handleRemoveSkillCategory = (index: number) => {
    setProfileForm((prev) => ({
      ...prev,
      skills: prev.skills.filter((_, idx) => idx !== index),
    }));
  };

  const handleAddSkillItem = (categoryIndex: number) => {
    const raw = skillDraftByIndex[categoryIndex] ?? "";
    const candidates = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (candidates.length === 0) return;

    setProfileForm((prev) => ({
      ...prev,
      skills: prev.skills.map((group, idx) => {
        if (idx !== categoryIndex) return group;
        const merged = [...group.items];
        for (const item of candidates) {
          if (merged.length >= 30) break;
          if (!merged.some((s) => s.toLowerCase() === item.toLowerCase())) {
            merged.push(item.slice(0, 60));
          }
        }
        return { ...group, items: merged };
      }),
    }));

    setSkillDraftByIndex((prev) => ({ ...prev, [categoryIndex]: "" }));
  };

  const handleRemoveSkillItem = (categoryIndex: number, skillName: string) => {
    setProfileForm((prev) => ({
      ...prev,
      skills: prev.skills.map((group, idx) =>
        idx === categoryIndex
          ? {
              ...group,
              items: group.items.filter((item) => item !== skillName),
            }
          : group
      ),
    }));
  };

  // ---- GitHub Generate & Sync Handlers ----
  const handleGenerateInitial = async () => {
    const username =
      profileForm.github_username.trim() ||
      profile?.github_username?.trim() ||
      "";
    if (!username) {
      setActiveTab("profile");
      toast.error("Enter your GitHub username in Profile & Skills first.");
      return;
    }

    setGeneratingInitial(true);
    try {
      const response = await fetch("/api/portfolio/generate-initial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });

      const data = (await response.json()) as {
        profile?: ProfileRow;
        achievements?: AchievementRow[];
        syncedCount?: number;
        repoCount?: number;
        error?: string;
      };

      if (!response.ok || !data.profile) {
        toast.error(data.error ?? "Failed to generate initial portfolio.");
        return;
      }

      setProfile(data.profile);
      setProfileForm(profileToFormState(data.profile));
      if (Array.isArray(data.achievements)) {
        setAchievements(data.achievements);
      }

      toast.success(
        `Portfolio generated from @${username} (${data.syncedCount ?? 0} achievements from ${data.repoCount ?? 0} repos).`
      );
    } catch {
      toast.error("Network error while generating portfolio.");
    } finally {
      setGeneratingInitial(false);
    }
  };

  const handleSyncGithubNow = async () => {
    const username =
      profileForm.github_username.trim() ||
      profile?.github_username?.trim() ||
      "";
    if (!username) {
      setActiveTab("profile");
      toast.error("Save a GitHub username in Profile & Skills first.");
      return;
    }

    setSyncingGithub(true);
    try {
      const response = await fetch("/api/cron/sync-github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });

      const data = (await response.json()) as {
        syncedCount?: number;
        lastSyncedAt?: string;
        message?: string;
        error?: string;
      };

      if (!response.ok) {
        toast.error(data.error ?? "GitHub sync failed.");
        return;
      }

      if (data.lastSyncedAt) {
        setProfile((prev) =>
          prev ? { ...prev, last_synced_at: data.lastSyncedAt ?? null } : prev
        );
      }

      // Reload ordered achievements cleanly from server
      const listRes = await fetch("/api/portfolio/achievements");
      if (listRes.ok) {
        const listData = (await listRes.json()) as {
          achievements?: AchievementRow[];
        };
        if (Array.isArray(listData.achievements)) {
          setAchievements(listData.achievements);
        }
      }

      toast.success(
        data.message ??
          `Synced ${data.syncedCount ?? 0} new GitHub items.`
      );
    } catch {
      toast.error("Network error while syncing GitHub.");
    } finally {
      setSyncingGithub(false);
    }
  };

  // ---- Achievement CRUD & Optimistic Reorder / Feature Toggle ----
  const handleAchievementSaved = (
    saved: AchievementRow,
    mode: "create" | "edit"
  ) => {
    setAchievements((prev) => {
      if (mode === "edit") {
        return prev.map((item) => (item.id === saved.id ? saved : item));
      }
      return [saved, ...prev];
    });
  };

  const handleToggleFeatured = async (target: AchievementRow) => {
    const nextValue = !target.is_featured;
    setAchievements((prev) =>
      prev.map((item) =>
        item.id === target.id ? { ...item, is_featured: nextValue } : item
      )
    );

    try {
      const response = await fetch("/api/portfolio/achievements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: target.id, is_featured: nextValue }),
      });

      const data = (await response.json()) as {
        achievement?: AchievementRow;
        error?: string;
      };

      if (!response.ok || !data.achievement) {
        throw new Error(data.error ?? "Failed to update featured status.");
      }

      setAchievements((prev) =>
        prev.map((item) =>
          item.id === target.id ? data.achievement! : item
        )
      );
      toast.success(
        nextValue ? "Pinned to Featured Work." : "Removed from Featured Work."
      );
    } catch (err) {
      // Roll back optimistic state
      setAchievements((prev) =>
        prev.map((item) =>
          item.id === target.id
            ? { ...item, is_featured: target.is_featured }
            : item
        )
      );
      toast.error(
        err instanceof Error ? err.message : "Could not toggle featured pin."
      );
    }
  };

  const handleMoveAchievement = async (
    index: number,
    direction: "up" | "down"
  ) => {
    if (reordering || isFiltered) return;
    const swapIndex = direction === "up" ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= achievements.length) return;

    const previousOrder = achievements;
    const nextOrder = [...achievements];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(swapIndex, 0, moved);

    const normalizedOrder = nextOrder.map((item, idx) => ({
      ...item,
      sort_order: idx,
    }));

    setAchievements(normalizedOrder);
    setReordering(true);

    try {
      const response = await fetch("/api/portfolio/achievements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: normalizedOrder.map((item) => ({
            id: item.id,
            sort_order: item.sort_order,
          })),
        }),
      });

      const data = (await response.json()) as {
        achievements?: AchievementRow[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save achievement order.");
      }

      if (Array.isArray(data.achievements)) {
        setAchievements(data.achievements);
      }
      toast.success("Order updated.");
    } catch (err) {
      setAchievements(previousOrder);
      toast.error(
        err instanceof Error ? err.message : "Could not reorder achievements."
      );
    } finally {
      setReordering(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteCandidate) return;
    const targetId = deleteCandidate.id;
    setDeletingId(targetId);

    try {
      const response = await fetch(
        `/api/portfolio/achievements?id=${encodeURIComponent(targetId)}`,
        { method: "DELETE" }
      );
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        toast.error(data.error ?? "Failed to delete achievement.");
        return;
      }

      setAchievements((prev) => prev.filter((item) => item.id !== targetId));
      setDeleteCandidate(null);
      toast.success("Achievement removed from portfolio.");
    } catch {
      toast.error("Network error while deleting achievement.");
    } finally {
      setDeletingId(null);
    }
  };

  const safeAvatarPreview =
    profileForm.avatar_url && isSafeHttpUrl(profileForm.avatar_url)
      ? profileForm.avatar_url
      : null;

  return (
    <div className="space-y-6">
      {/* Page Header & GitHub Automation Bar */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Portfolio Manager
            </h1>
            <Badge
              variant="secondary"
              className="gap-1.5 font-mono text-[11px]"
            >
              <Clock className="h-3 w-3 text-emerald-400" />
              Last GitHub sync: {formatRelativeTime(profile?.last_synced_at)}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Control your public portfolio, AI Twin persona, GitHub auto-sync,
            and LinkedIn/X achievement imports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleSyncGithubNow}
            disabled={syncingGithub || generatingInitial || !isGeminiReady}
            className="gap-2"
          >
            {syncingGithub ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Sync GitHub Now
          </Button>

          <Button
            type="button"
            onClick={handleGenerateInitial}
            disabled={generatingInitial || syncingGithub || !isGeminiReady}
            className="gap-2"
          >
            {generatingInitial ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Wand2 className="h-4 w-4" />
            )}
            Generate Initial Portfolio
          </Button>

          <Button asChild variant="secondary" className="gap-1.5">
            <Link href="/" target="_blank" rel="noopener noreferrer">
              Live Site
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {!isGeminiReady && (
        <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Gemini API Key Not Configured</AlertTitle>
          <AlertDescription>
            Manual editing works normally, but GitHub AI generation, GitHub
            sync synthesis, Social Post Import, and the Public AI Twin require{" "}
            <code dir="ltr">GEMINI_API_KEY</code> in your environment.
          </AlertDescription>
        </Alert>
      )}

      {/* Quick Telemetry Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="bg-card/80">
          <CardContent className="p-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Total Achievements
            </p>
            <p className="mt-1 font-mono text-2xl font-bold">
              {achievements.length}
            </p>
          </CardContent>
        </Card>
        <Card className="bg-card/80">
          <CardContent className="p-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Featured Pins
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-500 dark:text-emerald-400">
              {featuredCount}
            </p>
          </CardContent>
        </Card>
        <Card className="bg-card/80">
          <CardContent className="p-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Skill Categories
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-indigo-500 dark:text-indigo-400">
              {profileForm.skills.length}
            </p>
          </CardContent>
        </Card>
        <Card className="bg-card/80">
          <CardContent className="p-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              AI Twin Voice
            </p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {profileForm.ai_twin_persona === "first_person"
                ? 'First Person ("I / My")'
                : 'Third Person ("They / Owner")'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Management Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-3 sm:w-auto sm:inline-flex">
          <TabsTrigger value="achievements" className="gap-2">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Achievements ({achievements.length})</span>
          </TabsTrigger>
          <TabsTrigger value="profile" className="gap-2">
            <User className="h-3.5 w-3.5" />
            <span>Profile &amp; Skills</span>
          </TabsTrigger>
          <TabsTrigger value="import" className="gap-2">
            <Share2 className="h-3.5 w-3.5" />
            <span>Import Social Post</span>
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: ACHIEVEMENTS CRUD & REORDER */}
        <TabsContent value="achievements" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search achievements or tags..."
                  className="pl-9"
                />
              </div>

              <Select value={platformFilter} onValueChange={setPlatformFilter}>
                <SelectTrigger className="w-full sm:w-44">
                  <SelectValue placeholder="All Platforms" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Platforms</SelectItem>
                  {ACHIEVEMENT_PLATFORMS.map((plat) => (
                    <SelectItem key={plat} value={plat}>
                      {getPlatformMeta(plat).label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              onClick={() => {
                setEditingAchievement(null);
                setDialogOpen(true);
              }}
              className="gap-2"
            >
              <Plus className="h-4 w-4" />
              Add Achievement
            </Button>
          </div>

          {isFiltered && (
            <p className="text-xs text-muted-foreground">
              Clear search/platform filters to reorder entries with Up/Down
              controls.
            </p>
          )}

          {achievements.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400">
                  <Github className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-semibold">
                    No achievements yet
                  </h3>
                  <p className="max-w-md text-sm text-muted-foreground">
                    Set your GitHub username and click{" "}
                    <strong>Generate Initial Portfolio</strong>, import a
                    LinkedIn/X post, or create a manual entry.
                  </p>
                </div>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <Button
                    type="button"
                    onClick={() => {
                      setEditingAchievement(null);
                      setDialogOpen(true);
                    }}
                    className="gap-1.5"
                  >
                    <Plus className="h-4 w-4" />
                    Add Manual Entry
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setActiveTab("import")}
                    className="gap-1.5"
                  >
                    <Share2 className="h-4 w-4" />
                    Import Social Post
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : filteredAchievements.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No achievements match your current filter.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredAchievements.map((item, idx) => {
                const safeSource =
                  item.source_url && isSafeHttpUrl(item.source_url)
                    ? item.source_url
                    : null;

                return (
                  <Card
                    key={item.id}
                    className={cn(
                      "transition-colors",
                      item.is_featured && "border-emerald-500/35"
                    )}
                  >
                    <CardContent className="p-4 sm:p-5">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        {/* Left: Reorder controls + content */}
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          {!isFiltered && (
                            <div className="flex shrink-0 flex-col gap-1 pt-0.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={idx === 0 || reordering}
                                onClick={() =>
                                  void handleMoveAchievement(idx, "up")
                                }
                                aria-label="Move achievement up"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={
                                  idx === achievements.length - 1 || reordering
                                }
                                onClick={() =>
                                  void handleMoveAchievement(idx, "down")
                                }
                                aria-label="Move achievement down"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <PlatformBadge platform={item.platform} />
                              <CategoryBadge category={item.category} />
                              {item.is_featured && (
                                <Badge
                                  variant="success"
                                  className="gap-1 text-[11px]"
                                >
                                  <Star className="h-2.5 w-2.5 fill-current" />
                                  Featured
                                </Badge>
                              )}
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                                <Calendar className="h-3 w-3" />
                                {formatDate(item.achieved_at)}
                              </span>
                            </div>

                            <h3
                              dir="auto"
                              className="text-base font-semibold leading-snug text-foreground"
                            >
                              {item.title}
                            </h3>

                            <p
                              dir="auto"
                              className="text-sm leading-relaxed text-muted-foreground"
                            >
                              {item.description}
                            </p>

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {item.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-md bg-secondary/80 px-2 py-0.5 font-mono text-[11px] text-secondary-foreground"
                                >
                                  #{tag}
                                </span>
                              ))}
                              {safeSource && (
                                <a
                                  href={safeSource}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-500 hover:text-indigo-400"
                                >
                                  Source
                                  <ArrowUpRight className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Right: Pin, Edit, Delete */}
                        <div className="flex shrink-0 items-center justify-end gap-1 border-t border-border/60 pt-3 sm:border-t-0 sm:pt-0">
                          <Button
                            type="button"
                            variant={item.is_featured ? "secondary" : "ghost"}
                            size="sm"
                            onClick={() => void handleToggleFeatured(item)}
                            title={
                              item.is_featured
                                ? "Unpin from Featured"
                                : "Pin as Featured"
                            }
                            className={cn(
                              "h-8 gap-1.5 px-2.5 text-xs",
                              item.is_featured &&
                                "text-amber-500 dark:text-amber-300"
                            )}
                          >
                            <Star
                              className={cn(
                                "h-3.5 w-3.5",
                                item.is_featured && "fill-current"
                              )}
                            />
                            <span className="hidden md:inline">
                              {item.is_featured ? "Pinned" : "Pin"}
                            </span>
                          </Button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditingAchievement(item);
                              setDialogOpen(true);
                            }}
                            aria-label="Edit achievement"
                            className="h-8 w-8"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteCandidate(item)}
                            aria-label="Delete achievement"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: PROFILE, SOCIALS, AI TWIN PERSONA & SKILLS */}
        <TabsContent value="profile">
          <form onSubmit={handleSaveProfile} className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-3">
              {/* Identity & Bio */}
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg">
                    Public Identity &amp; Narrative
                  </CardTitle>
                  <CardDescription>
                    Appears in the Hero section of your portfolio and anchors
                    your AI Twin&apos;s identity.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-4">
                    <Avatar className="h-16 w-16 border border-indigo-500/35">
                      {safeAvatarPreview && (
                        <AvatarImage
                          src={safeAvatarPreview}
                          alt={profileForm.full_name || "Profile avatar"}
                        />
                      )}
                      <AvatarFallback className="bg-indigo-500/15 text-base font-bold text-indigo-500 dark:text-indigo-300">
                        {getInitials(profileForm.full_name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 space-y-1.5">
                      <Label htmlFor="prof-avatar">Avatar Image URL</Label>
                      <Input
                        id="prof-avatar"
                        type="url"
                        dir="ltr"
                        value={profileForm.avatar_url}
                        onChange={(e) =>
                          setProfileForm((prev) => ({
                            ...prev,
                            avatar_url: e.target.value,
                          }))
                        }
                        placeholder="https://avatars.githubusercontent.com/u/..."
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-name">Full Name</Label>
                      <Input
                        id="prof-name"
                        dir="auto"
                        value={profileForm.full_name}
                        onChange={(e) =>
                          setProfileForm((prev) => ({
                            ...prev,
                            full_name: e.target.value,
                          }))
                        }
                        placeholder="Your full name"
                        maxLength={120}
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="prof-headline">Headline</Label>
                      <Input
                        id="prof-headline"
                        dir="auto"
                        value={profileForm.headline}
                        onChange={(e) =>
                          setProfileForm((prev) => ({
                            ...prev,
                            headline: e.target.value,
                          }))
                        }
                        placeholder="e.g., Full-Stack Systems Engineer & AI Researcher"
                        maxLength={220}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prof-bio">Bio</Label>
                    <Textarea
                      id="prof-bio"
                      dir="auto"
                      rows={5}
                      value={profileForm.bio}
                      onChange={(e) =>
                        setProfileForm((prev) => ({
                          ...prev,
                          bio: e.target.value,
                        }))
                      }
                      placeholder="Write a concise engineering narrative (supports English & Arabic)..."
                      maxLength={4000}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Social Links & AI Twin Persona */}
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Connected Socials</CardTitle>
                    <CardDescription>
                      GitHub powers automatic initial generation &amp; daily
                      cron sync.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-github">GitHub Username</Label>
                      <Input
                        id="prof-github"
                        dir="ltr"
                        value={profileForm.github_username}
                        onChange={(e) =>
                          setProfileForm((prev) => ({
                            ...prev,
                            github_username: e.target.value,
                          }))
                        }
                        placeholder="octocat"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="prof-linkedin">LinkedIn URL</Label>
                      <Input
                        id="prof-linkedin"
                        type="url"
                        dir="ltr"
                        value={profileForm.linkedin_url}
                        onChange={(e) =>
                          setProfileForm((prev) => ({
                            ...prev,
                            linkedin_url: e.target.value,
                          }))
                        }
                        placeholder="https://linkedin.com/in/username"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="prof-twitter">X / Twitter Handle</Label>
                      <Input
                        id="prof-twitter"
                        dir="ltr"
                        value={profileForm.twitter_handle}
                        onChange={(e) =>
                          setProfileForm((prev) => ({
                            ...prev,
                            twitter_handle: e.target.value.replace(/^@+/, ""),
                          }))
                        }
                        placeholder="handle (without @)"
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <Bot className="h-4 w-4 text-indigo-400" />
                      AI Twin Persona
                    </CardTitle>
                    <CardDescription>
                      Choose how your public AI Twin speaks to visitors.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-2.5">
                    {(
                      [
                        {
                          value: "first_person" as const,
                          title: "First Person (AI Twin)",
                          sample: '"I built this using Next.js and Supabase..."',
                        },
                        {
                          value: "third_person" as const,
                          title: "Third Person (Representative)",
                          sample:
                            '"They engineered this platform using Next.js..."',
                        },
                      ] as const
                    ).map((option) => {
                      const active =
                        profileForm.ai_twin_persona === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() =>
                            setProfileForm((prev) => ({
                              ...prev,
                              ai_twin_persona: option.value,
                            }))
                          }
                          className={cn(
                            "rounded-xl border p-3.5 text-left transition-all",
                            active
                              ? "border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/40"
                              : "border-border bg-background/50 hover:border-indigo-500/35"
                          )}
                        >
                          <div className="text-sm font-semibold text-foreground">
                            {option.title}
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {option.sample}
                          </p>
                        </button>
                      );
                    })}
                  </CardContent>
                </Card>
              </div>
            </div>

            {/* Interactive Categorized Skills Editor */}
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-lg">
                      Categorized Skills Bento
                    </CardTitle>
                    <CardDescription>
                      Organize skills into clean domain groups displayed on your
                      public portfolio.
                    </CardDescription>
                  </div>

                  <div className="flex gap-2">
                    <Input
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddSkillCategory();
                        }
                      }}
                      placeholder="New category (e.g., AI & LLMs)"
                      className="h-9 w-52"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddSkillCategory}
                      className="h-9 gap-1.5"
                    >
                      <Plus className="h-4 w-4" />
                      Add Group
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {profileForm.skills.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                    No skill categories yet. Add a group above or run{" "}
                    <strong>Generate Initial Portfolio</strong> to extract
                    skills automatically from your GitHub repositories.
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {profileForm.skills.map((group, catIdx) => (
                      <div
                        key={`skill-cat-${catIdx}`}
                        className="rounded-xl border border-border bg-background/60 p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Input
                            dir="auto"
                            value={group.category}
                            onChange={(e) =>
                              setProfileForm((prev) => ({
                                ...prev,
                                skills: prev.skills.map((g, idx) =>
                                  idx === catIdx
                                    ? { ...g, category: e.target.value }
                                    : g
                                ),
                              }))
                            }
                            aria-label="Category name"
                            className="h-8 font-mono text-xs font-semibold uppercase tracking-wider"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleRemoveSkillCategory(catIdx)}
                            aria-label={`Remove category ${group.category}`}
                            className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {group.items.map((skill) => (
                            <Badge
                              key={skill}
                              variant="secondary"
                              className="gap-1 pr-1 text-xs"
                            >
                              <span dir="auto">{skill}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveSkillItem(catIdx, skill)
                                }
                                aria-label={`Remove skill ${skill}`}
                                className="rounded p-0.5 hover:bg-background/70"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </Badge>
                          ))}
                        </div>

                        <div className="flex gap-2">
                          <Input
                            dir="auto"
                            value={skillDraftByIndex[catIdx] ?? ""}
                            onChange={(e) =>
                              setSkillDraftByIndex((prev) => ({
                                ...prev,
                                [catIdx]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === ",") {
                                e.preventDefault();
                                handleAddSkillItem(catIdx);
                              }
                            }}
                            placeholder="Add skill (Enter or comma)..."
                            className="h-8 text-xs"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleAddSkillItem(catIdx)}
                            className="h-8 px-2.5 text-xs"
                          >
                            Add
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex items-center justify-end">
              <Button
                type="submit"
                size="lg"
                disabled={savingProfile}
                className="gap-2"
              >
                {savingProfile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Profile &amp; Skills
              </Button>
            </div>
          </form>
        </TabsContent>

        {/* TAB 3: SMART SOCIAL POST IMPORTER */}
        <TabsContent value="import">
          <SocialPostImporter
            isGeminiReady={isGeminiReady}
            onPublished={(created) => {
              setAchievements((prev) => [created, ...prev]);
              setActiveTab("achievements");
            }}
          />
        </TabsContent>
      </Tabs>

      {/* Create / Edit Achievement Dialog */}
      <AchievementFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        achievement={editingAchievement}
        defaultSortOrder={0}
        onSaved={handleAchievementSaved}
      />

      {/* Confirm Delete Dialog */}
      <Dialog
        open={Boolean(deleteCandidate)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDeleteCandidate(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Achievement</DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently remove{" "}
              <span className="font-medium text-foreground">
                &ldquo;{deleteCandidate?.title}&rdquo;
              </span>{" "}
              from your portfolio and AI Twin memory?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteCandidate(null)}
              disabled={Boolean(deletingId)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={Boolean(deletingId)}
              className="gap-2"
            >
              {deletingId && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
