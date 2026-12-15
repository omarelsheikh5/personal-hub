"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Layers,
  ListChecks,
  Loader2,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { FlashcardDifficulty, StudyFlashcardRow } from "@/types/database";
import { getDifficultyBadgeClass } from "./types";

interface FlashcardDeckProps {
  sessionId: string;
  flashcards: StudyFlashcardRow[];
  onFlashcardsAppended: (newCards: StudyFlashcardRow[]) => void;
  disabled?: boolean;
}

type DeckMode = "flip" | "sheet";
type DifficultyFilter = "All" | FlashcardDifficulty;

const DIFFICULTY_FILTERS: readonly DifficultyFilter[] = [
  "All",
  "Easy",
  "Medium",
  "Hard",
];

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    target.isContentEditable
  );
}

export function FlashcardDeck({
  sessionId,
  flashcards,
  onFlashcardsAppended,
  disabled = false,
}: FlashcardDeckProps) {
  const [mode, setMode] = React.useState<DeckMode>("flip");
  const [filter, setFilter] = React.useState<DifficultyFilter>("All");
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [isFlipped, setIsFlipped] = React.useState(false);
  const [shuffleOrder, setShuffleOrder] = React.useState<string[] | null>(null);
  const [openAccordionIds, setOpenAccordionIds] = React.useState<string[]>([]);
  const [isGeneratingMore, setIsGeneratingMore] = React.useState(false);

  // Reset navigation when switching sessions.
  React.useEffect(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setFilter("All");
    setShuffleOrder(null);
    setOpenAccordionIds([]);
  }, [sessionId]);

  const difficultyCounts = React.useMemo(() => {
    const counts: Record<DifficultyFilter, number> = {
      All: flashcards.length,
      Easy: 0,
      Medium: 0,
      Hard: 0,
    };
    for (const card of flashcards) {
      counts[card.difficulty] += 1;
    }
    return counts;
  }, [flashcards]);

  const orderedCards = React.useMemo(() => {
    const filtered =
      filter === "All"
        ? flashcards
        : flashcards.filter((card) => card.difficulty === filter);

    if (!shuffleOrder) return filtered;

    const indexMap = new Map(shuffleOrder.map((id, idx) => [id, idx]));
    return [...filtered].sort((a, b) => {
      const ia = indexMap.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const ib = indexMap.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return ia - ib;
    });
  }, [flashcards, filter, shuffleOrder]);

  // Keep index within bounds when filters or cards change.
  React.useEffect(() => {
    if (orderedCards.length === 0) {
      setCurrentIndex(0);
      setIsFlipped(false);
    } else if (currentIndex >= orderedCards.length) {
      setCurrentIndex(orderedCards.length - 1);
      setIsFlipped(false);
    }
  }, [orderedCards.length, currentIndex]);

  const currentCard = orderedCards[currentIndex] ?? null;
  const totalCount = orderedCards.length;
  const progressPercent =
    totalCount > 0 ? Math.round(((currentIndex + 1) / totalCount) * 100) : 0;

  const goPrev = React.useCallback(() => {
    if (totalCount <= 1) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : totalCount - 1));
  }, [totalCount]);

  const goNext = React.useCallback(() => {
    if (totalCount <= 1) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev < totalCount - 1 ? prev + 1 : 0));
  }, [totalCount]);

  const toggleFlip = React.useCallback(() => {
    if (!currentCard) return;
    setIsFlipped((prev) => !prev);
  }, [currentCard]);

  // Keyboard shortcuts for Flip-Card Mode (Space, ArrowLeft, ArrowRight).
  React.useEffect(() => {
    if (mode !== "flip" || totalCount === 0) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.code === "Space") {
        event.preventDefault();
        toggleFlip();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mode, totalCount, toggleFlip, goNext, goPrev]);

  const handleToggleShuffle = () => {
    if (shuffleOrder) {
      setShuffleOrder(null);
      setCurrentIndex(0);
      setIsFlipped(false);
      return;
    }

    const ids = flashcards.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = ids[i];
      ids[i] = ids[j];
      ids[j] = temp;
    }
    setShuffleOrder(ids);
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  const handleGenerateMore = async () => {
    if (isGeneratingMore || disabled) return;
    setIsGeneratingMore(true);

    try {
      const response = await fetch("/api/learnhub/flashcards/more", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, count: 5 }),
      });

      const json = (await response.json()) as {
        flashcards?: StudyFlashcardRow[];
        error?: string;
      };

      if (!response.ok || !Array.isArray(json.flashcards)) {
        throw new Error(
          json.error || "Failed to generate additional flashcards."
        );
      }

      const added = json.flashcards;
      onFlashcardsAppended(added);
      toast.success(
        `Added ${added.length} new non-duplicate flashcard${added.length === 1 ? "" : "s"}!`
      );
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "Could not generate additional flashcards.";
      toast.error(msg);
    } finally {
      setIsGeneratingMore(false);
    }
  };

  const allAccordionExpanded =
    orderedCards.length > 0 && openAccordionIds.length === orderedCards.length;

  const handleToggleAllAccordion = () => {
    if (allAccordionExpanded) {
      setOpenAccordionIds([]);
    } else {
      setOpenAccordionIds(orderedCards.map((c) => c.id));
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Controls Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Dual Mode Switch */}
        <div className="inline-flex items-center rounded-lg border border-border/80 bg-muted/60 p-1">
          <button
            type="button"
            onClick={() => setMode("flip")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
              mode === "flip"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Layers className="h-3.5 w-3.5" />
            Flip Cards
          </button>
          <button
            type="button"
            onClick={() => setMode("sheet")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
              mode === "sheet"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ListChecks className="h-3.5 w-3.5" />
            Study Sheet
          </button>
        </div>

        {/* Generate More Button */}
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={isGeneratingMore || disabled}
          onClick={handleGenerateMore}
          className="gap-1.5 self-start sm:self-auto"
        >
          {isGeneratingMore ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
              Generating 5 New Questions...
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5 text-emerald-400" />
              Generate More Questions
            </>
          )}
        </Button>
      </div>

      {/* Difficulty Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {DIFFICULTY_FILTERS.map((level) => {
            const count = difficultyCounts[level];
            const isActive = filter === level;
            return (
              <button
                key={level}
                type="button"
                onClick={() => {
                  setFilter(level);
                  setCurrentIndex(0);
                  setIsFlipped(false);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  isActive
                    ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                    : "border-border/80 bg-card text-muted-foreground hover:border-border hover:text-foreground"
                )}
              >
                <span>{level}</span>
                <span className="rounded-full bg-background/70 px-1.5 py-0.2 font-mono text-[10px]">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {mode === "flip" && totalCount > 1 && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant={shuffleOrder ? "secondary" : "ghost"}
              size="sm"
              onClick={handleToggleShuffle}
              className="h-7 gap-1.5 px-2.5 text-xs"
            >
              <Shuffle className="h-3.5 w-3.5" />
              {shuffleOrder ? "Shuffled" : "Shuffle"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setCurrentIndex(0);
                setIsFlipped(false);
              }}
              className="h-7 gap-1 px-2.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>
        )}

        {mode === "sheet" && totalCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleToggleAllAccordion}
            className="h-7 gap-1.5 px-2.5 text-xs"
          >
            {allAccordionExpanded ? (
              <>
                <ChevronsDownUp className="h-3.5 w-3.5" />
                Collapse All
              </>
            ) : (
              <>
                <ChevronsUpDown className="h-3.5 w-3.5" />
                Expand All
              </>
            )}
          </Button>
        )}
      </div>

      {/* Empty State */}
      {totalCount === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 px-6 py-12 text-center">
          <Sparkles className="h-8 w-8 text-muted-foreground/60" />
          <p className="mt-3 text-sm font-medium text-foreground">
            {flashcards.length === 0
              ? "No flashcards in this session yet."
              : `No ${filter} flashcards found.`}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {flashcards.length === 0
              ? 'Click "Generate More Questions" to create active-recall cards.'
              : "Switch to another difficulty filter or generate more questions."}
          </p>
          {filter !== "All" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => setFilter("All")}
            >
              Show All Cards
            </Button>
          )}
        </div>
      ) : mode === "flip" && currentCard ? (
        /* Interactive 3D Flip-Card Mode */
        <div className="space-y-4">
          {/* Progress Header */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-mono">
                Card {currentIndex + 1} of {totalCount}
              </span>
              <span className="hidden sm:inline">
                Press <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">Space</kbd> to flip •{" "}
                <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">←</kbd>{" "}
                <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">→</kbd> to navigate
              </span>
            </div>
            <Progress value={progressPercent} className="h-2" />
          </div>

          {/* 3D Flip Stage */}
          <div
            style={{ perspective: "1200px" }}
            className="w-full select-none"
          >
            <motion.div
              role="button"
              tabIndex={0}
              aria-label={
                isFlipped
                  ? "Flashcard answer shown. Click or press Space to show question."
                  : "Flashcard question shown. Click or press Space to reveal answer."
              }
              onClick={(e) => {
                if (
                  e.target instanceof HTMLElement &&
                  e.target.closest("button, a")
                ) {
                  return;
                }
                toggleFlip();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  toggleFlip();
                }
              }}
              animate={{ rotateY: isFlipped ? 180 : 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 24 }}
              style={{ transformStyle: "preserve-3d" }}
              className="relative min-h-[290px] w-full cursor-pointer sm:min-h-[320px]"
            >
              {/* Front Face (Question) */}
              <div
                style={{
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                }}
                className={cn(
                  "absolute inset-0 flex flex-col justify-between rounded-2xl border border-border/90 bg-gradient-to-br from-card via-card to-indigo-500/5 p-6 shadow-md",
                  isFlipped && "pointer-events-none"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-indigo-500 dark:text-indigo-400">
                    Question
                  </span>
                  <Badge
                    className={cn(
                      "text-[11px]",
                      getDifficultyBadgeClass(currentCard.difficulty)
                    )}
                  >
                    {currentCard.difficulty}
                  </Badge>
                </div>

                <div
                  dir="auto"
                  className="my-auto max-h-[195px] overflow-y-auto py-4 text-center text-base font-medium leading-relaxed text-foreground sm:text-lg"
                >
                  <MarkdownRenderer
                    content={currentCard.question}
                    compact
                    className="text-center"
                  />
                </div>

                <div className="flex items-center justify-center text-xs text-muted-foreground">
                  Click card or press Space to reveal answer
                </div>
              </div>

              {/* Back Face (Answer) */}
              <div
                style={{
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                  transform: "rotateY(180deg)",
                }}
                className={cn(
                  "absolute inset-0 flex flex-col justify-between rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-card via-card to-emerald-500/5 p-6 shadow-md",
                  !isFlipped && "pointer-events-none"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Answer
                  </span>
                  <Badge
                    className={cn(
                      "text-[11px]",
                      getDifficultyBadgeClass(currentCard.difficulty)
                    )}
                  >
                    {currentCard.difficulty}
                  </Badge>
                </div>

                <div
                  dir="auto"
                  className="my-auto max-h-[205px] overflow-y-auto py-3 text-sm leading-relaxed text-foreground"
                >
                  <MarkdownRenderer content={currentCard.answer} compact />
                </div>

                <div className="flex items-center justify-center text-xs text-muted-foreground">
                  Click card or press Space to return to question
                </div>
              </div>
            </motion.div>
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={goPrev}
              disabled={totalCount <= 1}
              className="gap-1.5"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={toggleFlip}
              className="min-w-[130px]"
            >
              {isFlipped ? "Show Question" : "Flip Answer"}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={goNext}
              disabled={totalCount <= 1}
              className="gap-1.5"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : (
        /* Expandable Study Sheet Mode */
        <div className="rounded-xl border border-border/80 bg-card/60 px-4">
          <Accordion
            type="multiple"
            value={openAccordionIds}
            onValueChange={setOpenAccordionIds}
          >
            {orderedCards.map((card, index) => (
              <AccordionItem key={card.id} value={card.id}>
                <AccordionTrigger className="gap-3 py-3.5 text-start hover:no-underline">
                  <div className="flex flex-1 items-start gap-3 pe-2">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted font-mono text-[11px] font-semibold text-muted-foreground">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p
                        dir="auto"
                        className="text-sm font-medium leading-snug text-foreground"
                      >
                        {card.question}
                      </p>
                      <Badge
                        className={cn(
                          "text-[10px]",
                          getDifficultyBadgeClass(card.difficulty)
                        )}
                      >
                        {card.difficulty}
                      </Badge>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="ps-9">
                  <div
                    dir="auto"
                    className="rounded-lg border border-border/60 bg-muted/35 p-3.5 text-sm"
                  >
                    <MarkdownRenderer content={card.answer} compact />
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      )}
    </div>
  );
}
