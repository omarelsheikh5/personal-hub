"use client";

import * as React from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  History,
  Layers,
  Loader2,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Presentation,
  Search,
  Sparkles,
  Trash2,
  X,
  Youtube,
} from "lucide-react";
import { toast } from "sonner";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn, formatDate, formatRelativeTime, isSafeHttpUrl } from "@/lib/utils";
import type {
  StudyFlashcardRow,
  StudyMessageRow,
  StudySessionWithRelations,
  StudySourceType,
} from "@/types/database";
import { FlashcardDeck } from "./flashcard-deck";
import { LanguageSelector } from "./language-selector";
import { LectureChat } from "./lecture-chat";
import { MaterialIngestor } from "./material-ingestor";
import { getSourceTypeMeta, type StudySessionListItem } from "./types";

interface LearnHubWorkspaceProps {
  initialSessions: StudySessionListItem[];
  initialActiveSession: StudySessionWithRelations | null;
  supabaseConfigured: boolean;
}

function SourceTypeIcon({
  sourceType,
  className,
}: {
  sourceType: StudySourceType;
  className?: string;
}) {
  switch (sourceType) {
    case "pdf":
      return <FileText className={cn("h-4 w-4", className)} />;
    case "docx":
      return <FileSpreadsheet className={cn("h-4 w-4", className)} />;
    case "pptx":
      return <Presentation className={cn("h-4 w-4", className)} />;
    case "youtube":
      return <Youtube className={cn("h-4 w-4", className)} />;
  }
}

function toListItem(session: StudySessionWithRelations): StudySessionListItem {
  return {
    id: session.id,
    title: session.title,
    source_type: session.source_type,
    source_url: session.source_url,
    preferred_language: session.preferred_language,
    created_at: session.created_at,
    flashcard_count: session.flashcards.length,
    message_count: session.messages.length,
  };
}

export function LearnHubWorkspace({
  initialSessions,
  initialActiveSession,
  supabaseConfigured,
}: LearnHubWorkspaceProps) {
  const [sessions, setSessions] =
    React.useState<StudySessionListItem[]>(initialSessions);
  const [sessionCache, setSessionCache] = React.useState<
    Record<string, StudySessionWithRelations>
  >(() =>
    initialActiveSession
      ? { [initialActiveSession.id]: initialActiveSession }
      : {}
  );
  const [activeSessionId, setActiveSessionId] = React.useState<string | null>(
    initialActiveSession?.id ?? null
  );
  const [isCreatingNew, setIsCreatingNew] = React.useState<boolean>(
    !initialActiveSession
  );

  // History Panel & Search
  const [isHistoryCollapsed, setIsHistoryCollapsed] = React.useState(false);
  const [isMobileHistoryOpen, setIsMobileHistoryOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isLoadingSession, setIsLoadingSession] = React.useState(false);

  // Active Session Controls
  const [desktopTab, setDesktopTab] = React.useState<"summary" | "flashcards">(
    "summary"
  );
  const [mobileTab, setMobileTab] = React.useState<
    "summary" | "flashcards" | "chat"
  >("summary");
  const [isSwitchingLanguage, setIsSwitchingLanguage] = React.useState(false);
  const [copiedSummary, setCopiedSummary] = React.useState(false);

  // Inline Title Rename
  const [isEditingTitle, setIsEditingTitle] = React.useState(false);
  const [titleDraft, setTitleDraft] = React.useState("");
  const [isSavingTitle, setIsSavingTitle] = React.useState(false);

  // Delete Confirmation
  const [sessionToDelete, setSessionToDelete] =
    React.useState<StudySessionListItem | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const activeSession = activeSessionId
    ? sessionCache[activeSessionId] ?? null
    : null;

  const filteredSessions = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.source_type.toLowerCase().includes(q) ||
        item.preferred_language.toLowerCase().includes(q)
    );
  }, [sessions, searchQuery]);

  const handleSelectSession = async (sessionId: string) => {
    setIsMobileHistoryOpen(false);
    setIsCreatingNew(false);
    setIsEditingTitle(false);

    if (sessionCache[sessionId]) {
      setActiveSessionId(sessionId);
      return;
    }

    setActiveSessionId(sessionId);
    setIsLoadingSession(true);

    try {
      const response = await fetch(
        `/api/learnhub/sessions?id=${encodeURIComponent(sessionId)}`
      );
      const data = (await response.json()) as
        | StudySessionWithRelations
        | { error?: string };

      if (!response.ok || !("id" in data)) {
        const msg =
          "error" in data && data.error
            ? data.error
            : "Failed to load study session.";
        throw new Error(msg);
      }

      setSessionCache((prev) => ({ ...prev, [data.id]: data }));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to load selected study session."
      );
    } finally {
      setIsLoadingSession(false);
    }
  };

  const handleSessionCreated = (created: StudySessionWithRelations) => {
    setSessionCache((prev) => ({ ...prev, [created.id]: created }));
    setSessions((prev) => [
      toListItem(created),
      ...prev.filter((item) => item.id !== created.id),
    ]);
    setActiveSessionId(created.id);
    setIsCreatingNew(false);
    setDesktopTab("summary");
    setMobileTab("summary");
  };

  const handleSwitchLanguage = async (nextLanguage: string) => {
    if (!activeSession || isSwitchingLanguage) return;
    if (nextLanguage.trim() === activeSession.preferred_language) return;

    setIsSwitchingLanguage(true);
    const toastId = toast.loading(
      `Regenerating study summary & flashcards in ${nextLanguage}...`
    );

    try {
      const response = await fetch("/api/learnhub/switch-language", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: activeSession.id,
          preferredLanguage: nextLanguage,
        }),
      });

      const updated = (await response.json()) as
        | StudySessionWithRelations
        | { error?: string };

      if (!response.ok || !("id" in updated)) {
        const msg =
          "error" in updated && updated.error
            ? updated.error
            : "Failed to switch session language.";
        throw new Error(msg);
      }

      setSessionCache((prev) => ({ ...prev, [updated.id]: updated }));
      setSessions((prev) =>
        prev.map((item) =>
          item.id === updated.id ? toListItem(updated) : item
        )
      );
      toast.success(
        `Switched study guide & ${updated.flashcards.length} flashcards to ${updated.preferred_language}!`,
        { id: toastId }
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to regenerate in the selected language.",
        { id: toastId }
      );
    } finally {
      setIsSwitchingLanguage(false);
    }
  };

  const handleFlashcardsAppended = (newCards: StudyFlashcardRow[]) => {
    if (!activeSession) return;
    const updatedSession: StudySessionWithRelations = {
      ...activeSession,
      flashcards: [...activeSession.flashcards, ...newCards],
    };
    setSessionCache((prev) => ({
      ...prev,
      [activeSession.id]: updatedSession,
    }));
    setSessions((prev) =>
      prev.map((item) =>
        item.id === activeSession.id
          ? { ...item, flashcard_count: updatedSession.flashcards.length }
          : item
      )
    );
  };

  const handleMessagesChange = (nextMessages: StudyMessageRow[]) => {
    if (!activeSession) return;
    const updatedSession: StudySessionWithRelations = {
      ...activeSession,
      messages: nextMessages,
    };
    setSessionCache((prev) => ({
      ...prev,
      [activeSession.id]: updatedSession,
    }));
    setSessions((prev) =>
      prev.map((item) =>
        item.id === activeSession.id
          ? { ...item, message_count: nextMessages.length }
          : item
      )
    );
  };

  const handleSaveTitle = async () => {
    if (!activeSession || isSavingTitle) return;
    const trimmed = titleDraft.trim();
    if (trimmed.length < 2 || trimmed === activeSession.title) {
      setIsEditingTitle(false);
      return;
    }

    setIsSavingTitle(true);
    try {
      const response = await fetch("/api/learnhub/sessions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: activeSession.id, title: trimmed }),
      });

      const json = (await response.json()) as {
        session?: { title: string };
        error?: string;
      };

      if (!response.ok || !json.session) {
        throw new Error(json.error || "Failed to rename session.");
      }

      const newTitle = json.session.title;
      setSessionCache((prev) => ({
        ...prev,
        [activeSession.id]: { ...activeSession, title: newTitle },
      }));
      setSessions((prev) =>
        prev.map((item) =>
          item.id === activeSession.id ? { ...item, title: newTitle } : item
        )
      );
      toast.success("Session title updated.");
      setIsEditingTitle(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not rename session."
      );
    } finally {
      setIsSavingTitle(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!sessionToDelete || isDeleting) return;
    const targetId = sessionToDelete.id;
    setIsDeleting(true);

    try {
      const response = await fetch("/api/learnhub/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: targetId }),
      });

      const json = (await response.json()) as {
        deleted?: boolean;
        error?: string;
      };

      if (!response.ok || !json.deleted) {
        throw new Error(json.error || "Failed to delete study session.");
      }

      const remaining = sessions.filter((item) => item.id !== targetId);
      setSessions(remaining);
      setSessionCache((prev) => {
        const copy = { ...prev };
        delete copy[targetId];
        return copy;
      });
      setSessionToDelete(null);
      toast.success("Study session deleted.");

      if (activeSessionId === targetId) {
        if (remaining.length > 0) {
          void handleSelectSession(remaining[0].id);
        } else {
          setActiveSessionId(null);
          setIsCreatingNew(true);
        }
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to delete study session."
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopySummary = async () => {
    if (!activeSession?.summary_markdown) return;
    try {
      await navigator.clipboard.writeText(activeSession.summary_markdown);
      setCopiedSummary(true);
      toast.success("Study summary copied to clipboard.");
      window.setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      toast.error("Clipboard access is unavailable in this browser context.");
    }
  };

  const handleDownloadSummary = () => {
    if (!activeSession?.summary_markdown) return;
    const safeFileName =
      activeSession.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60) || "learnhub-summary";

    const blob = new Blob([activeSession.summary_markdown], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeFileName}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const renderHistoryContent = () => (
    <div className="flex h-full flex-col gap-3">
      <Button
        type="button"
        onClick={() => {
          setIsCreatingNew(true);
          setIsMobileHistoryOpen(false);
        }}
        className="w-full gap-2"
      >
        <Plus className="h-4 w-4" />
        New Study Session
      </Button>

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search sessions..."
          className="h-9 pl-8 text-xs"
          aria-label="Search study sessions"
        />
      </div>

      <ScrollArea className="flex-1 pe-1">
        {filteredSessions.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border/70 px-3 py-8 text-center">
            <BookOpen className="mx-auto h-6 w-6 text-muted-foreground/60" />
            <p className="mt-2 text-xs font-medium text-muted-foreground">
              {sessions.length === 0
                ? "No study sessions yet"
                : "No matching sessions"}
            </p>
          </div>
        ) : (
          <div className="space-y-1.5 pb-4">
            {filteredSessions.map((item) => {
              const meta = getSourceTypeMeta(item.source_type);
              const isSelected = !isCreatingNew && activeSessionId === item.id;
              return (
                <div
                  key={item.id}
                  className={cn(
                    "group relative rounded-xl border p-2.5 transition-all",
                    isSelected
                      ? "border-indigo-500/50 bg-indigo-500/10 shadow-sm"
                      : "border-border/70 bg-card/60 hover:border-border hover:bg-muted/40"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => void handleSelectSession(item.id)}
                    className="flex w-full items-start gap-2.5 text-start"
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                        meta.iconBgClass
                      )}
                    >
                      <SourceTypeIcon sourceType={item.source_type} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1 pe-6">
                      <p
                        dir="auto"
                        className="line-clamp-2 text-xs font-semibold leading-snug text-foreground"
                      >
                        {item.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-border/70 bg-background/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                          {meta.shortLabel}
                        </span>
                        <span className="truncate rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-600 dark:text-sky-300">
                          {item.preferred_language}
                        </span>
                      </div>
                      <p className="text-[10px] text-muted-foreground">
                        {item.flashcard_count} cards •{" "}
                        {formatRelativeTime(item.created_at)}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSessionToDelete(item);
                    }}
                    aria-label={`Delete ${item.title}`}
                    className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground opacity-70 transition-opacity hover:bg-destructive/15 hover:text-destructive group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  );

  const renderSummaryTab = () => {
    if (!activeSession) return null;
    const summaryText = activeSession.summary_markdown?.trim();

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-sky-400" />
            <span>
              Structured Study Guide • {activeSession.preferred_language}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!summaryText}
              onClick={handleCopySummary}
              className="h-8 gap-1.5 text-xs"
            >
              {copiedSummary ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Summary
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!summaryText}
              onClick={handleDownloadSummary}
              className="h-8 gap-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              .md
            </Button>
          </div>
        </div>

        <Card className="border-border/80 bg-card/85">
          <CardContent className="p-5 sm:p-6">
            {summaryText ? (
              <div dir="auto">
                <MarkdownRenderer content={summaryText} />
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No study summary is available for this session yet. Try
                switching the output language above to regenerate it.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    );
  };

  if (!supabaseConfigured) {
    return (
      <div className="space-y-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-sky-400">
            Module 03 — Multimodal AI Study Companion
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            LearnHub Studio
          </h1>
        </div>
        <Alert>
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 text-sky-400" />
            <div className="space-y-1">
              <AlertTitle>Supabase configuration required</AlertTitle>
              <AlertDescription>
                Configure your Supabase environment variables and run{" "}
                <code className="font-mono">supabase/schema.sql</code> to store
                study materials, flashcards, and lecture chat history.
              </AlertDescription>
            </div>
          </div>
        </Alert>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Studio Top Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <p className="font-mono text-xs uppercase tracking-widest text-sky-400">
            Module 03 — Multimodal AI Study Companion
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            LearnHub Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mobile History Sheet Trigger */}
          <Sheet
            open={isMobileHistoryOpen}
            onOpenChange={setIsMobileHistoryOpen}
          >
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-2 xl:hidden"
              >
                <History className="h-4 w-4 text-sky-400" />
                Sessions ({sessions.length})
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[86vw] max-w-sm p-4">
              <SheetHeader className="pb-2">
                <SheetTitle className="flex items-center gap-2 text-base">
                  <History className="h-4 w-4 text-sky-400" />
                  Study Sessions
                </SheetTitle>
                <SheetDescription className="text-xs">
                  Resume a past lecture, slide deck, or document.
                </SheetDescription>
              </SheetHeader>
              <div className="mt-2 h-[calc(100%-4.5rem)]">
                {renderHistoryContent()}
              </div>
            </SheetContent>
          </Sheet>

          {/* Desktop History Collapse Toggle */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsHistoryCollapsed((prev) => !prev)}
            className="hidden gap-2 xl:inline-flex"
          >
            {isHistoryCollapsed ? (
              <>
                <PanelLeftOpen className="h-4 w-4 text-sky-400" />
                Show History ({sessions.length})
              </>
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4 text-muted-foreground" />
                Hide History
              </>
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => setIsCreatingNew(true)}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" />
            New Study Session
          </Button>
        </div>
      </div>

      {/* Main Studio Shell */}
      <div className="flex gap-5">
        {/* Desktop Collapsible Sessions History Panel */}
        {!isHistoryCollapsed && (
          <aside className="hidden w-64 shrink-0 xl:block">
            <div className="sticky top-6 flex h-[calc(100vh-8rem)] flex-col rounded-xl border border-border/80 bg-card/80 p-3.5 shadow-sm">
              <div className="mb-3 flex items-center justify-between px-0.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <History className="h-3.5 w-3.5 text-sky-400" />
                  Study History
                </span>
                <Badge variant="secondary" className="font-mono text-[10px]">
                  {sessions.length}
                </Badge>
              </div>
              <div className="min-h-0 flex-1">{renderHistoryContent()}</div>
            </div>
          </aside>
        )}

        {/* Right Primary Canvas */}
        <div className="min-w-0 flex-1">
          {isCreatingNew ? (
            <MaterialIngestor
              onSessionCreated={handleSessionCreated}
              canCancel={sessions.length > 0}
              onCancel={() => {
                setIsCreatingNew(false);
                if (!activeSessionId && sessions[0]) {
                  void handleSelectSession(sessions[0].id);
                }
              }}
            />
          ) : isLoadingSession ? (
            <div className="space-y-4">
              <Skeleton className="h-24 w-full rounded-xl" />
              <div className="grid gap-5 lg:grid-cols-12">
                <Skeleton className="h-[520px] rounded-xl lg:col-span-7" />
                <Skeleton className="h-[520px] rounded-xl lg:col-span-5" />
              </div>
            </div>
          ) : activeSession ? (
            <div className="space-y-5">
              {/* Active Session Header */}
              <Card className="border-border/80 bg-card/90">
                <CardContent className="p-4 sm:p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          className={cn(
                            "gap-1.5",
                            getSourceTypeMeta(activeSession.source_type)
                              .badgeClass
                          )}
                        >
                          <SourceTypeIcon
                            sourceType={activeSession.source_type}
                            className="h-3.5 w-3.5"
                          />
                          {getSourceTypeMeta(activeSession.source_type).label}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {formatDate(activeSession.created_at)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          • {activeSession.flashcards.length} flashcards
                        </span>
                        {activeSession.source_url &&
                          isSafeHttpUrl(activeSession.source_url) && (
                            <a
                              href={activeSession.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-500 hover:underline dark:text-indigo-400"
                            >
                              Watch Video
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                      </div>

                      {isEditingTitle ? (
                        <div className="flex items-center gap-2">
                          <Input
                            dir="auto"
                            value={titleDraft}
                            onChange={(e) => setTitleDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleSaveTitle();
                              } else if (e.key === "Escape") {
                                setIsEditingTitle(false);
                              }
                            }}
                            disabled={isSavingTitle}
                            maxLength={180}
                            className="h-9 max-w-lg text-sm font-semibold"
                            autoFocus
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={isSavingTitle}
                            onClick={() => void handleSaveTitle()}
                          >
                            {isSavingTitle ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              "Save"
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={isSavingTitle}
                            onClick={() => setIsEditingTitle(false)}
                            aria-label="Cancel rename"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h2
                            dir="auto"
                            className="truncate text-lg font-semibold tracking-tight text-foreground sm:text-xl"
                            title={activeSession.title}
                          >
                            {activeSession.title}
                          </h2>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                            onClick={() => {
                              setTitleDraft(activeSession.title);
                              setIsEditingTitle(true);
                            }}
                            aria-label="Rename session"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* Live Post-Ingestion Language Switcher */}
                    <div className="flex flex-col gap-1 lg:items-end">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        Study Language (regenerates summary & flashcards)
                      </span>
                      <LanguageSelector
                        value={activeSession.preferred_language}
                        onChange={(lang) => void handleSwitchLanguage(lang)}
                        mode="apply"
                        compact
                        isLoading={isSwitchingLanguage}
                        disabled={isSwitchingLanguage}
                      />
                    </div>
                  </div>

                  {isSwitchingLanguage && (
                    <div className="mt-3 flex items-center gap-2 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-600 dark:text-indigo-300">
                      <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                      <span>
                        Regenerating structured summary and flashcards in the
                        new language...
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Desktop Split-Screen Study Workspace (Summary/Flashcards Left + Docked Lecture Chat Right) */}
              <div className="hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-5">
                <div className="min-w-0 lg:col-span-7">
                  <Tabs
                    value={desktopTab}
                    onValueChange={(v) =>
                      setDesktopTab(v as "summary" | "flashcards")
                    }
                  >
                    <TabsList className="grid w-full max-w-md grid-cols-2">
                      <TabsTrigger value="summary" className="gap-2">
                        <BookOpen className="h-4 w-4" />
                        Study Summary
                      </TabsTrigger>
                      <TabsTrigger value="flashcards" className="gap-2">
                        <Layers className="h-4 w-4" />
                        Flashcards ({activeSession.flashcards.length})
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="summary" className="mt-4">
                      {renderSummaryTab()}
                    </TabsContent>

                    <TabsContent value="flashcards" className="mt-4">
                      <FlashcardDeck
                        sessionId={activeSession.id}
                        flashcards={activeSession.flashcards}
                        onFlashcardsAppended={handleFlashcardsAppended}
                        disabled={isSwitchingLanguage}
                      />
                    </TabsContent>
                  </Tabs>
                </div>

                <div className="lg:sticky lg:top-6 lg:col-span-5">
                  <LectureChat
                    sessionId={activeSession.id}
                    sessionTitle={activeSession.title}
                    sourceType={activeSession.source_type}
                    preferredLanguage={activeSession.preferred_language}
                    messages={activeSession.messages}
                    onMessagesChange={handleMessagesChange}
                    disabled={isSwitchingLanguage}
                    className="h-[calc(100vh-8rem)] max-h-[760px]"
                  />
                </div>
              </div>

              {/* Mobile / Tablet Tabbed Workspace */}
              <div className="lg:hidden">
                <Tabs
                  value={mobileTab}
                  onValueChange={(v) =>
                    setMobileTab(v as "summary" | "flashcards" | "chat")
                  }
                >
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="summary" className="gap-1.5 text-xs">
                      <BookOpen className="h-3.5 w-3.5" />
                      Summary
                    </TabsTrigger>
                    <TabsTrigger value="flashcards" className="gap-1.5 text-xs">
                      <Layers className="h-3.5 w-3.5" />
                      Cards ({activeSession.flashcards.length})
                    </TabsTrigger>
                    <TabsTrigger value="chat" className="gap-1.5 text-xs">
                      <MessageSquareText className="h-3.5 w-3.5" />
                      Chat
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="summary" className="mt-4">
                    {renderSummaryTab()}
                  </TabsContent>

                  <TabsContent value="flashcards" className="mt-4">
                    <FlashcardDeck
                      sessionId={activeSession.id}
                      flashcards={activeSession.flashcards}
                      onFlashcardsAppended={handleFlashcardsAppended}
                      disabled={isSwitchingLanguage}
                    />
                  </TabsContent>

                  <TabsContent value="chat" className="mt-4">
                    <LectureChat
                      sessionId={activeSession.id}
                      sessionTitle={activeSession.title}
                      sourceType={activeSession.source_type}
                      preferredLanguage={activeSession.preferred_language}
                      messages={activeSession.messages}
                      onMessagesChange={handleMessagesChange}
                      disabled={isSwitchingLanguage}
                      className="h-[68vh] min-h-[460px]"
                    />
                  </TabsContent>
                </Tabs>
              </div>
            </div>
          ) : (
            <MaterialIngestor
              onSessionCreated={handleSessionCreated}
              canCancel={false}
            />
          )}
        </div>
      </div>

      {/* Delete Session Confirmation Dialog */}
      <Dialog
        open={Boolean(sessionToDelete)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setSessionToDelete(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Study Session?</DialogTitle>
            <DialogDescription>
              This will permanently remove{" "}
              <span className="font-semibold text-foreground">
                {sessionToDelete?.title}
              </span>
              , along with all its flashcards, chat history, and uploaded file
              from storage. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setSessionToDelete(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={() => void handleConfirmDelete()}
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
                  Delete Session
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
