"use client";

import * as React from "react";
import {
  Bookmark,
  Filter,
  FlaskConical,
  Loader2,
  Search,
  Sparkles,
  Star,
  TerminalSquare,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  DIFFICULTY_OPTIONS,
  extractApiError,
  rowToIdeaPayload,
} from "@/components/projects/helpers";
import { IdeaCard } from "@/components/projects/idea-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { ProjectIdeaRow } from "@/types/database";

interface SavedIdeasLibraryProps {
  ideas: ProjectIdeaRow[];
  supabaseConfigured: boolean;
  onIdeaUpdated: (updated: ProjectIdeaRow) => void;
  onIdeaDeleted: (deletedId: string) => void;
  onNavigateTab: (tab: "ideate" | "critique") => void;
}

export function SavedIdeasLibrary({
  ideas,
  supabaseConfigured,
  onIdeaUpdated,
  onIdeaDeleted,
  onNavigateTab,
}: SavedIdeasLibraryProps) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [difficultyFilter, setDifficultyFilter] = React.useState<string>("all");
  const [recommendedOnly, setRecommendedOnly] = React.useState(false);
  const [withPromptOnly, setWithPromptOnly] = React.useState(false);

  const [pendingDeleteId, setPendingDeleteId] = React.useState<string | null>(
    null
  );
  const [isDeleting, setIsDeleting] = React.useState(false);

  const pendingDeleteRow = React.useMemo(
    () => ideas.find((row) => row.id === pendingDeleteId) ?? null,
    [ideas, pendingDeleteId]
  );

  const filteredIdeas = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return ideas.filter((row) => {
      if (difficultyFilter !== "all" && row.difficulty !== difficultyFilter) {
        return false;
      }
      if (recommendedOnly && !row.is_recommended) {
        return false;
      }
      if (withPromptOnly && !row.builder_prompt) {
        return false;
      }
      if (!query) return true;

      const techStack = Array.isArray(row.system_design?.tech_stack)
        ? row.system_design.tech_stack.join(" ")
        : "";
      const haystack = [
        row.title,
        row.domain,
        row.pitch,
        row.differentiation,
        techStack,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [ideas, searchQuery, difficultyFilter, recommendedOnly, withPromptOnly]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    difficultyFilter !== "all" ||
    recommendedOnly ||
    withPromptOnly;

  const resetFilters = () => {
    setSearchQuery("");
    setDifficultyFilter("all");
    setRecommendedOnly(false);
    setWithPromptOnly(false);
  };

  const handleToggleRecommended = async (id: string, nextValue: boolean) => {
    try {
      const response = await fetch("/api/projects/saved", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, is_recommended: nextValue }),
      });

      if (!response.ok) {
        const message = await extractApiError(
          response,
          "Failed to update recommendation flag"
        );
        toast.error(message);
        return;
      }

      const data = (await response.json()) as { idea: ProjectIdeaRow };
      onIdeaUpdated(data.idea);
      toast.success(
        nextValue
          ? "Highlighted as Best Starting Pick"
          : "Removed Best Starting Pick highlight"
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Network error while updating saved idea."
      );
    }
  };

  const handleBuilderPromptSaved = (ideaId: string, prompt: string) => {
    const existing = ideas.find((item) => item.id === ideaId);
    if (!existing) return;
    onIdeaUpdated({
      ...existing,
      builder_prompt: prompt,
    });
  };

  const confirmDelete = async () => {
    if (!pendingDeleteId || isDeleting) return;
    setIsDeleting(true);

    try {
      const response = await fetch("/api/projects/saved", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pendingDeleteId }),
      });

      if (!response.ok) {
        const message = await extractApiError(
          response,
          "Failed to delete project blueprint"
        );
        toast.error(message);
        return;
      }

      onIdeaDeleted(pendingDeleteId);
      setPendingDeleteId(null);
      toast.success("Blueprint deleted from your library");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Network error while deleting saved idea."
      );
    } finally {
      setIsDeleting(false);
    }
  };

  if (ideas.length === 0) {
    return (
      <Card className="border-dashed border-border/80 bg-card/60">
        <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/10">
            <Bookmark className="h-7 w-7 text-indigo-400" />
          </div>
          <h3 className="mt-4 text-lg font-semibold">
            Your Saved Blueprint Library is Empty
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
            {supabaseConfigured
              ? "Generate domain blueprints or critique your own project concept, then click Save / Bookmark to archive complete specs, Mermaid diagrams, and AI Builder Prompts here."
              : "Connect Supabase environment variables to persist and manage your saved project blueprints across sessions."}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button
              type="button"
              onClick={() => onNavigateTab("ideate")}
              className="gap-2"
            >
              <Sparkles className="h-4 w-4" />
              Generate Project Ideas
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onNavigateTab("critique")}
              className="gap-2"
            >
              <FlaskConical className="h-4 w-4" />
              Critique My Idea
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Search & Filter Toolbar */}
      <Card className="border-border/80 bg-card/80">
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-7">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                dir="auto"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by title, domain, pitch, or tech stack..."
                className="pl-9 pr-9"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="md:col-span-5">
              <Select
                value={difficultyFilter}
                onValueChange={setDifficultyFilter}
              >
                <SelectTrigger>
                  <div className="flex items-center gap-2">
                    <Filter className="h-3.5 w-3.5 text-muted-foreground" />
                    <SelectValue placeholder="Filter by difficulty" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Difficulty Levels</SelectItem>
                  {DIFFICULTY_OPTIONS.map((level) => (
                    <SelectItem key={level} value={level}>
                      {level}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRecommendedOnly((prev) => !prev)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  recommendedOnly
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                    : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
                )}
              >
                <Star className="h-3.5 w-3.5" />
                Best Picks Only
              </button>

              <button
                type="button"
                onClick={() => setWithPromptOnly((prev) => !prev)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  withPromptOnly
                    ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                    : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
                )}
              >
                <TerminalSquare className="h-3.5 w-3.5" />
                Has Builder Prompt
              </button>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                  className="h-7 px-2 text-xs text-muted-foreground"
                >
                  Reset Filters
                </Button>
              )}
            </div>

            <Badge variant="secondary" className="font-mono text-[11px]">
              Showing {filteredIdeas.length} of {ideas.length}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Filtered Results */}
      {filteredIdeas.length === 0 ? (
        <Card className="border-dashed border-border/80 bg-card/60">
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-sm font-medium text-foreground">
              No saved blueprints match your current search or filters.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetFilters}
              className="mt-4"
            >
              Clear All Filters
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {filteredIdeas.map((row, index) => (
            <IdeaCard
              key={row.id}
              idea={rowToIdeaPayload(row)}
              domain={row.domain}
              savedId={row.id}
              createdAt={row.created_at}
              defaultExpanded={index === 0}
              supabaseConfigured={supabaseConfigured}
              onBuilderPromptSaved={handleBuilderPromptSaved}
              onToggleRecommended={handleToggleRecommended}
              onDeleteRequest={(id) => setPendingDeleteId(id)}
            />
          ))}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(pendingDeleteId)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) {
            setPendingDeleteId(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              Delete Saved Blueprint?
            </DialogTitle>
            <DialogDescription>
              This permanently removes{" "}
              <span className="font-semibold text-foreground" dir="auto">
                {pendingDeleteRow?.title ?? "this project idea"}
              </span>{" "}
              including its Mermaid architecture diagram and saved AI Builder
              Prompt from Supabase.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPendingDeleteId(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={confirmDelete}
              disabled={isDeleting}
              className="gap-2"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4" />
                  Delete Permanently
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
