"use client";

import * as React from "react";
import {
  CheckCircle2,
  Info,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type {
  AchievementCategory,
  AchievementPlatform,
  AchievementRow,
  ExtractedSocialPost,
} from "@/types/database";
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_PLATFORMS,
  getPlatformMeta,
  PlatformBadge,
} from "@/components/portfolio/portfolio-badges";

interface SocialPostImporterProps {
  isGeminiReady: boolean;
  onPublished: (achievement: AchievementRow) => void;
}

interface ImportApiResponse {
  requiresManualText?: boolean;
  platform?: AchievementPlatform;
  sourceUrl?: string | null;
  message?: string;
  extractionSource?: "url" | "manual" | "combined";
  extracted?: ExtractedSocialPost;
  error?: string;
}

function guessPlatformFromUrl(url: string): AchievementPlatform | null {
  try {
    const host = new URL(url.trim()).hostname.toLowerCase();
    if (host.includes("x.com") || host.includes("twitter.com")) return "x";
    if (host.includes("linkedin.com")) return "linkedin";
    if (host.includes("github.com")) return "github";
    if (host.includes("youtube.com") || host.includes("youtu.be"))
      return "youtube";
    return "other";
  } catch {
    return null;
  }
}

export function SocialPostImporter({
  isGeminiReady,
  onPublished,
}: SocialPostImporterProps) {
  const [sourceUrl, setSourceUrl] = React.useState("");
  const [rawText, setRawText] = React.useState("");
  const [analyzing, setAnalyzing] = React.useState(false);
  const [publishing, setPublishing] = React.useState(false);
  const [manualFallbackNotice, setManualFallbackNotice] = React.useState<
    string | null
  >(null);
  const [extractionSource, setExtractionSource] = React.useState<
    "url" | "manual" | "combined" | null
  >(null);

  // Editable preview state
  const [previewActive, setPreviewActive] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [category, setCategory] =
    React.useState<AchievementCategory>("Milestone");
  const [platform, setPlatform] =
    React.useState<AchievementPlatform>("linkedin");
  const [achievedAt, setAchievedAt] = React.useState(
    new Date().toISOString().slice(0, 10)
  );
  const [previewUrl, setPreviewUrl] = React.useState("");
  const [tags, setTags] = React.useState<string[]>([]);
  const [tagDraft, setTagDraft] = React.useState("");
  const [isFeatured, setIsFeatured] = React.useState(false);

  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const detectedPlatform = React.useMemo(
    () => guessPlatformFromUrl(sourceUrl),
    [sourceUrl]
  );

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceUrl.trim() && rawText.trim().length < 15) {
      toast.error(
        "Enter a LinkedIn/X post URL or paste at least 15 characters of post text."
      );
      return;
    }

    setAnalyzing(true);
    setManualFallbackNotice(null);

    try {
      const response = await fetch("/api/portfolio/import-post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceUrl: sourceUrl.trim() || null,
          rawText: rawText.trim() || null,
          platformHint: detectedPlatform ?? undefined,
        }),
      });

      const data = (await response.json()) as ImportApiResponse;

      if (!response.ok) {
        toast.error(data.error ?? "Could not analyze social post.");
        return;
      }

      // Graceful Login-Wall Fallback: highlight textarea without crashing
      if (data.requiresManualText) {
        setManualFallbackNotice(
          data.message ??
            "Automated fetch was blocked by a login wall. Paste the post text below and analyze again."
        );
        window.setTimeout(() => {
          textareaRef.current?.focus();
          textareaRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
        }, 120);
        return;
      }

      if (!data.extracted) {
        toast.error("AI extraction returned an empty result.");
        return;
      }

      const ext = data.extracted;
      setTitle(ext.title);
      setDescription(ext.description);
      setCategory(
        ACHIEVEMENT_CATEGORIES.includes(ext.category)
          ? ext.category
          : "Milestone"
      );
      setPlatform(
        ACHIEVEMENT_PLATFORMS.includes(ext.platform)
          ? ext.platform
          : detectedPlatform ?? "other"
      );
      setAchievedAt(
        ext.achieved_at && !Number.isNaN(Date.parse(ext.achieved_at))
          ? new Date(ext.achieved_at).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
      setPreviewUrl(ext.source_url ?? sourceUrl.trim());
      setTags(ext.tags ?? []);
      setTagDraft("");
      setIsFeatured(false);
      setExtractionSource(data.extractionSource ?? "manual");
      setPreviewActive(true);
      toast.success("Post extracted! Review and edit before publishing.");
    } catch {
      toast.error("Network error while analyzing post.");
    } finally {
      setAnalyzing(false);
    }
  };

  const addTag = (raw: string) => {
    const entries = raw
      .split(",")
      .map((item) => item.trim().replace(/^#+/, ""))
      .filter(Boolean);
    if (entries.length === 0) return;
    setTags((prev) => {
      const next = [...prev];
      for (const item of entries) {
        if (next.length >= 15) break;
        if (!next.some((t) => t.toLowerCase() === item.toLowerCase())) {
          next.push(item.slice(0, 40));
        }
      }
      return next;
    });
    setTagDraft("");
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2 || description.trim().length < 5) {
      toast.error("Title and description are required before publishing.");
      return;
    }

    setPublishing(true);
    try {
      const response = await fetch("/api/portfolio/achievements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          category,
          platform,
          source_url: previewUrl.trim() || null,
          achieved_at: achievedAt
            ? new Date(`${achievedAt}T12:00:00.000Z`).toISOString()
            : new Date().toISOString(),
          tags,
          is_featured: isFeatured,
          sort_order: 0,
        }),
      });

      const data = (await response.json()) as {
        achievement?: AchievementRow;
        error?: string;
      };

      if (!response.ok || !data.achievement) {
        toast.error(data.error ?? "Failed to publish achievement.");
        return;
      }

      toast.success("Imported post published to your live portfolio!");
      onPublished(data.achievement);
      // Reset importer cleanly
      setPreviewActive(false);
      setSourceUrl("");
      setRawText("");
      setManualFallbackNotice(null);
      setExtractionSource(null);
    } catch {
      toast.error("Network error while publishing achievement.");
    } finally {
      setPublishing(false);
    }
  };

  const handleReset = () => {
    setPreviewActive(false);
    setManualFallbackNotice(null);
    setExtractionSource(null);
  };

  return (
    <Card className="border-border/80">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-4 w-4 text-indigo-400" />
              Smart X &amp; LinkedIn Post Importer
            </CardTitle>
            <CardDescription className="mt-1">
              Paste a LinkedIn or X/Twitter post URL (or copy-paste the post
              text). Gemini extracts a clean achievement card you can refine
              before publishing.
            </CardDescription>
          </div>
          {detectedPlatform && !previewActive && (
            <PlatformBadge platform={detectedPlatform} />
          )}
        </div>
      </CardHeader>

      <CardContent>
        {!isGeminiReady && (
          <Alert className="mb-4 border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300">
            <Info className="h-4 w-4" />
            <AlertTitle>Gemini API Key Required</AlertTitle>
            <AlertDescription>
              Set <code dir="ltr">GEMINI_API_KEY</code> in your environment to
              run AI post extraction.
            </AlertDescription>
          </Alert>
        )}

        {!previewActive ? (
          <form onSubmit={handleAnalyze} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="import-url">Social Post URL</Label>
              <div className="relative">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="import-url"
                  type="url"
                  dir="ltr"
                  value={sourceUrl}
                  onChange={(e) => {
                    setSourceUrl(e.target.value);
                    if (manualFallbackNotice) setManualFallbackNotice(null);
                  }}
                  placeholder="https://x.com/handle/status/... or https://www.linkedin.com/posts/..."
                  className="pl-9"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                We attempt automatic metadata extraction for X (oEmbed) and
                LinkedIn (OpenGraph). If a login wall blocks access, you can
                paste the post text below seamlessly.
              </p>
            </div>

            {manualFallbackNotice && (
              <Alert className="border-amber-500/45 bg-amber-500/10 text-amber-800 dark:text-amber-200">
                <AlertTitle className="flex items-center gap-2 text-sm">
                  <Info className="h-4 w-4 shrink-0" />
                  Quick Paste Needed (Login Wall Detected)
                </AlertTitle>
                <AlertDescription className="mt-1 text-xs leading-relaxed">
                  {manualFallbackNotice}
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="import-raw-text">
                  Post Text{" "}
                  <span className="font-normal text-muted-foreground">
                    {manualFallbackNotice
                      ? "(required for this login-walled post)"
                      : "(optional — paste if private or login-walled)"}
                  </span>
                </Label>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {rawText.length}/12000
                </span>
              </div>
              <Textarea
                ref={textareaRef}
                id="import-raw-text"
                dir="auto"
                rows={5}
                maxLength={12000}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste the LinkedIn post or X thread text here (supports English & Arabic)..."
                className={cn(
                  manualFallbackNotice &&
                    "border-amber-500 ring-2 ring-amber-500/35 focus-visible:ring-amber-500"
                )}
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {(sourceUrl || rawText) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSourceUrl("");
                    setRawText("");
                    setManualFallbackNotice(null);
                  }}
                >
                  Clear
                </Button>
              )}
              <Button
                type="submit"
                disabled={
                  analyzing ||
                  !isGeminiReady ||
                  (!sourceUrl.trim() && rawText.trim().length < 15)
                }
                className="gap-2"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing with Gemini...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    {manualFallbackNotice
                      ? "Analyze Pasted Text"
                      : "Analyze & Preview"}
                  </>
                )}
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handlePublish} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Preview &amp; Edit before publishing to your portfolio
              </div>
              {extractionSource && (
                <Badge variant="success" className="font-mono text-[10px]">
                  source: {extractionSource}
                </Badge>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="preview-title">Title</Label>
              <Input
                id="preview-title"
                dir="auto"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={180}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="preview-description">Description</Label>
              <Textarea
                id="preview-description"
                dir="auto"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={3000}
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="preview-category">Category</Label>
                <Select
                  value={category}
                  onValueChange={(val) =>
                    setCategory(val as AchievementCategory)
                  }
                >
                  <SelectTrigger id="preview-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACHIEVEMENT_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="preview-platform">Platform</Label>
                <Select
                  value={platform}
                  onValueChange={(val) =>
                    setPlatform(val as AchievementPlatform)
                  }
                >
                  <SelectTrigger id="preview-platform">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACHIEVEMENT_PLATFORMS.map((plat) => (
                      <SelectItem key={plat} value={plat}>
                        {getPlatformMeta(plat).label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="preview-date">Date</Label>
                <Input
                  id="preview-date"
                  type="date"
                  dir="ltr"
                  value={achievedAt}
                  onChange={(e) => setAchievedAt(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="preview-url">Source URL</Label>
              <Input
                id="preview-url"
                type="url"
                dir="ltr"
                value={previewUrl}
                onChange={(e) => setPreviewUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="preview-tags">Tags</Label>
              <div className="flex gap-2">
                <Input
                  id="preview-tags"
                  dir="auto"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addTag(tagDraft);
                    }
                  }}
                  placeholder="Add tag and press Enter..."
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => addTag(tagDraft)}
                  aria-label="Add tag"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <Badge
                      key={tag}
                      variant="secondary"
                      className="gap-1 pr-1 font-mono text-xs"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setTags((prev) => prev.filter((item) => item !== tag))
                        }
                        aria-label={`Remove ${tag}`}
                        className="rounded p-0.5 hover:bg-background/70"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/35 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Star className="h-4 w-4 text-amber-400" />
                Pin as Featured Project
              </div>
              <Switch
                checked={isFeatured}
                onCheckedChange={setIsFeatured}
                aria-label="Pin as featured"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleReset}
                disabled={publishing}
                className="gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Back to Input
              </Button>
              <Button type="submit" disabled={publishing} className="gap-2">
                {publishing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Publishing...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Publish to Portfolio
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
