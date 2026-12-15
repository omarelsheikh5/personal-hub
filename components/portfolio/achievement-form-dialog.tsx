"use client";

import * as React from "react";
import { Loader2, Plus, Star, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type {
  AchievementCategory,
  AchievementPlatform,
  AchievementRow,
} from "@/types/database";
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_PLATFORMS,
  getPlatformMeta,
} from "@/components/portfolio/portfolio-badges";

interface AchievementFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  achievement?: AchievementRow | null;
  defaultSortOrder?: number;
  onSaved: (achievement: AchievementRow, mode: "create" | "edit") => void;
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  return parsed.toISOString().slice(0, 10);
}

export function AchievementFormDialog({
  open,
  onOpenChange,
  achievement,
  defaultSortOrder = 0,
  onSaved,
}: AchievementFormDialogProps) {
  const isEditing = Boolean(achievement);

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [category, setCategory] = React.useState<AchievementCategory>("Project");
  const [platform, setPlatform] = React.useState<AchievementPlatform>("manual");
  const [sourceUrl, setSourceUrl] = React.useState("");
  const [achievedAt, setAchievedAt] = React.useState(toDateInputValue(null));
  const [tags, setTags] = React.useState<string[]>([]);
  const [tagDraft, setTagDraft] = React.useState("");
  const [isFeatured, setIsFeatured] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setFormError(null);
    setTagDraft("");
    if (achievement) {
      setTitle(achievement.title);
      setDescription(achievement.description);
      const validCat = ACHIEVEMENT_CATEGORIES.includes(
        achievement.category as AchievementCategory
      )
        ? (achievement.category as AchievementCategory)
        : "Other";
      const validPlat = ACHIEVEMENT_PLATFORMS.includes(
        achievement.platform as AchievementPlatform
      )
        ? (achievement.platform as AchievementPlatform)
        : "other";
      setCategory(validCat);
      setPlatform(validPlat);
      setSourceUrl(achievement.source_url ?? "");
      setAchievedAt(toDateInputValue(achievement.achieved_at));
      setTags(achievement.tags ?? []);
      setIsFeatured(achievement.is_featured);
    } else {
      setTitle("");
      setDescription("");
      setCategory("Project");
      setPlatform("manual");
      setSourceUrl("");
      setAchievedAt(toDateInputValue(null));
      setTags([]);
      setIsFeatured(false);
    }
  }, [open, achievement]);

  const addTag = (raw: string) => {
    const pieces = raw
      .split(",")
      .map((item) => item.trim().replace(/^#+/, ""))
      .filter(Boolean);
    if (pieces.length === 0) return;

    setTags((prev) => {
      const next = [...prev];
      for (const piece of pieces) {
        if (next.length >= 15) break;
        const exists = next.some(
          (t) => t.toLowerCase() === piece.toLowerCase()
        );
        if (!exists) {
          next.push(piece.slice(0, 40));
        }
      }
      return next;
    });
    setTagDraft("");
  };

  const removeTag = (target: string) => {
    setTags((prev) => prev.filter((item) => item !== target));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (title.trim().length < 2) {
      setFormError("Please provide a title (at least 2 characters).");
      return;
    }
    if (description.trim().length < 5) {
      setFormError("Please provide a description (at least 5 characters).");
      return;
    }

    const pendingTags = tagDraft.trim()
      ? [
          ...tags,
          ...tagDraft
            .split(",")
            .map((t) => t.trim().replace(/^#+/, ""))
            .filter(Boolean),
        ].slice(0, 15)
      : tags;

    setSubmitting(true);
    try {
      const payload = {
        ...(isEditing && achievement ? { id: achievement.id } : {}),
        title: title.trim(),
        description: description.trim(),
        category,
        platform,
        source_url: sourceUrl.trim() || null,
        achieved_at: achievedAt
          ? new Date(`${achievedAt}T12:00:00.000Z`).toISOString()
          : new Date().toISOString(),
        tags: pendingTags,
        is_featured: isFeatured,
        ...(isEditing ? {} : { sort_order: defaultSortOrder }),
      };

      const response = await fetch("/api/portfolio/achievements", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        achievement?: AchievementRow;
        error?: string;
      };

      if (!response.ok || !data.achievement) {
        const errMsg = data.error ?? "Failed to save achievement.";
        setFormError(errMsg);
        toast.error(errMsg);
        return;
      }

      toast.success(
        isEditing
          ? "Achievement updated successfully."
          : "Achievement added to portfolio."
      );
      onSaved(data.achievement, isEditing ? "edit" : "create");
      onOpenChange(false);
    } catch {
      const errMsg = "Network error while saving achievement.";
      setFormError(errMsg);
      toast.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Achievement" : "Add Portfolio Achievement"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update this portfolio entry. Changes reflect live on your public portfolio and AI Twin."
              : "Add a project, open-source contribution, milestone, certification, or talk to your timeline."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ach-title">Title</Label>
            <Input
              id="ach-title"
              dir="auto"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Built Distributed Vector Search Engine in Rust"
              maxLength={180}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ach-description">Description</Label>
            <Textarea
              id="ach-description"
              dir="auto"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize what you built, your technical role, and concrete impact..."
              maxLength={3000}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="ach-category">Category</Label>
              <Select
                value={category}
                onValueChange={(val) =>
                  setCategory(val as AchievementCategory)
                }
              >
                <SelectTrigger id="ach-category">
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
              <Label htmlFor="ach-platform">Platform</Label>
              <Select
                value={platform}
                onValueChange={(val) =>
                  setPlatform(val as AchievementPlatform)
                }
              >
                <SelectTrigger id="ach-platform">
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
              <Label htmlFor="ach-date">Date Achieved</Label>
              <Input
                id="ach-date"
                type="date"
                dir="ltr"
                value={achievedAt}
                onChange={(e) => setAchievedAt(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ach-url">Source URL (optional)</Label>
            <Input
              id="ach-url"
              type="url"
              dir="ltr"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://github.com/username/project"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="ach-tags">Tags ({tags.length}/15)</Label>
            <div className="flex gap-2">
              <Input
                id="ach-tags"
                dir="auto"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTag(tagDraft);
                  }
                }}
                placeholder="Type a tag and press Enter (e.g., Next.js, PostgreSQL)"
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
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tags.map((tag) => (
                  <Badge
                    key={tag}
                    variant="secondary"
                    className="gap-1 pr-1 font-mono text-xs"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      aria-label={`Remove tag ${tag}`}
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
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <Star className="h-3.5 w-3.5 text-amber-400" />
                Feature in Bento Showcase
              </div>
              <p className="text-xs text-muted-foreground">
                Pinned entries appear prominently in the Featured Work section.
              </p>
            </div>
            <Switch
              checked={isFeatured}
              onCheckedChange={setIsFeatured}
              aria-label="Feature this achievement"
            />
          </div>

          {formError && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive dark:text-red-300"
            >
              {formError}
            </p>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} className="gap-2">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? "Save Changes" : "Add Achievement"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
