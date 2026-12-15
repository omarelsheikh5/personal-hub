"use client";

import * as React from "react";
import {
  Bot,
  Loader2,
  MessageSquareText,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn, readSseStream } from "@/lib/utils";
import type { StudyMessageRow, StudySourceType } from "@/types/database";

interface LectureChatProps {
  sessionId: string;
  sessionTitle: string;
  sourceType: StudySourceType;
  preferredLanguage: string;
  messages: StudyMessageRow[];
  onMessagesChange: (messages: StudyMessageRow[]) => void;
  disabled?: boolean;
  className?: string;
}

function getStarterQuestions(sourceType: StudySourceType): string[] {
  const base = [
    "Summarize the 3 most important takeaways",
    "Quiz me on the hardest concept here",
    "Explain the main formulas/code step by step",
  ];

  if (sourceType === "youtube") {
    return [...base, "Give me a timestamped outline of the key moments"];
  }
  if (sourceType === "pptx") {
    return [...base, "Walk me through the most important slides and notes"];
  }
  return [...base, "List key definitions and common exam pitfalls"];
}

export function LectureChat({
  sessionId,
  sessionTitle,
  sourceType,
  preferredLanguage,
  messages,
  onMessagesChange,
  disabled = false,
  className,
}: LectureChatProps) {
  const [inputValue, setInputValue] = React.useState("");
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [streamingReply, setStreamingReply] = React.useState("");
  const [pendingUserMessage, setPendingUserMessage] =
    React.useState<StudyMessageRow | null>(null);

  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);
  const abortControllerRef = React.useRef<AbortController | null>(null);
  const messagesRef = React.useRef<StudyMessageRow[]>(messages);

  React.useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Cancel in-flight stream when switching study sessions.
  React.useEffect(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setStreamingReply("");
    setPendingUserMessage(null);
    setInputValue("");
  }, [sessionId]);

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, streamingReply, pendingUserMessage]);

  const starterQuestions = React.useMemo(
    () => getStarterQuestions(sourceType),
    [sourceType]
  );

  const sendMessage = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isStreaming || disabled) return;

    const nowIso = new Date().toISOString();
    const optimisticUser: StudyMessageRow = {
      id: `local-user-${Date.now()}`,
      session_id: sessionId,
      role: "user",
      content: question,
      created_at: nowIso,
    };

    setInputValue("");
    setPendingUserMessage(optimisticUser);
    setStreamingReply("");
    setIsStreaming(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let accumulated = "";

    try {
      const response = await fetch("/api/learnhub/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          message: question,
          preferredLanguage,
        }),
        signal: controller.signal,
      });

      accumulated = await readSseStream(response, {
        onChunk: (chunk) => {
          setStreamingReply((prev) => prev + chunk);
        },
        onError: (errMsg) => {
          toast.error(errMsg);
        },
      });

      const finalAssistantText = accumulated.trim();
      const nextMessages: StudyMessageRow[] = [
        ...messagesRef.current,
        optimisticUser,
        ...(finalAssistantText
          ? [
              {
                id: `local-assistant-${Date.now()}`,
                session_id: sessionId,
                role: "assistant" as const,
                content: finalAssistantText,
                created_at: new Date().toISOString(),
              },
            ]
          : []),
      ];

      onMessagesChange(nextMessages);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      const message =
        error instanceof Error
          ? error.message
          : "Failed to get a response from the Lecture Tutor.";
      toast.error(message);

      // Keep user input recoverable if request failed before any streaming began.
      if (!accumulated) {
        setInputValue(question);
      } else {
        onMessagesChange([
          ...messagesRef.current,
          optimisticUser,
          {
            id: `local-assistant-partial-${Date.now()}`,
            session_id: sessionId,
            role: "assistant",
            content: accumulated.trim(),
            created_at: new Date().toISOString(),
          },
        ]);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setPendingUserMessage(null);
      setStreamingReply("");
      setIsStreaming(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(inputValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(inputValue);
    }
  };

  const displayedMessages = pendingUserMessage
    ? [...messages, pendingUserMessage]
    : messages;

  return (
    <div
      className={cn(
        "flex h-full min-h-[520px] flex-col overflow-hidden rounded-xl border border-border/80 bg-card/90 shadow-sm",
        className
      )}
    >
      {/* Chat Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-muted/30 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-500/35 bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
            <MessageSquareText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold leading-tight text-foreground">
              Context-Aware Lecture Tutor
            </h2>
            <p
              dir="auto"
              className="truncate text-[11px] text-muted-foreground"
              title={sessionTitle}
            >
              Grounded in: {sessionTitle}
            </p>
          </div>
        </div>
        <Badge variant="secondary" className="shrink-0 text-[10px]">
          {preferredLanguage}
        </Badge>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {displayedMessages.length === 0 && !isStreaming ? (
          <div className="flex h-full flex-col items-center justify-center space-y-5 py-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
              <Sparkles className="h-6 w-6" />
            </div>
            <div className="max-w-sm space-y-1.5">
              <p className="text-sm font-semibold text-foreground">
                Ask anything about this study material
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Every answer is grounded strictly in your uploaded document or
                transcript—with slide numbers, sections, or timestamps cited
                whenever available.
              </p>
            </div>

            <div className="flex w-full max-w-md flex-col gap-2 pt-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Starter Questions
              </p>
              {starterQuestions.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  disabled={disabled || isStreaming}
                  onClick={() => void sendMessage(starter)}
                  className="rounded-lg border border-border/80 bg-background/70 px-3.5 py-2.5 text-start text-xs font-medium text-foreground transition-all hover:border-indigo-500/50 hover:bg-indigo-500/5 disabled:opacity-50"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {displayedMessages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={cn(
                    "flex items-start gap-2.5",
                    isUser ? "flex-row-reverse" : "flex-row"
                  )}
                >
                  <div
                    className={cn(
                      "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
                      isUser
                        ? "border-indigo-500/30 bg-indigo-500/15 text-indigo-500 dark:text-indigo-300"
                        : "border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                    )}
                  >
                    {isUser ? (
                      <User className="h-3.5 w-3.5" />
                    ) : (
                      <Bot className="h-3.5 w-3.5" />
                    )}
                  </div>

                  <div
                    dir="auto"
                    className={cn(
                      "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                      isUser
                        ? "rounded-tr-sm bg-primary text-primary-foreground shadow-sm"
                        : "rounded-tl-sm border border-border/80 bg-muted/40 text-foreground"
                    )}
                  >
                    {isUser ? (
                      <p dir="auto" className="whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                    ) : (
                      <MarkdownRenderer content={msg.content} compact />
                    )}
                  </div>
                </div>
              );
            })}

            {isStreaming && (
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                  <Bot className="h-3.5 w-3.5" />
                </div>
                <div
                  dir="auto"
                  className="max-w-[85%] rounded-2xl rounded-tl-sm border border-indigo-500/30 bg-muted/40 px-3.5 py-2.5 text-sm"
                >
                  {streamingReply ? (
                    <MarkdownRenderer content={streamingReply} compact />
                  ) : (
                    <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                      Reading material & formulating answer...
                    </span>
                  )}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-border/80 bg-background/60 p-3"
      >
        <div className="flex items-end gap-2">
          <Textarea
            dir="auto"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a follow-up question about this material..."
            disabled={disabled || isStreaming}
            rows={2}
            maxLength={3000}
            className="min-h-[44px] max-h-32 resize-none py-2.5 text-sm"
            aria-label="Ask the lecture tutor"
          />
          <Button
            type="submit"
            size="icon"
            disabled={disabled || isStreaming || inputValue.trim().length === 0}
            className="h-11 w-11 shrink-0"
            aria-label="Send message"
          >
            {isStreaming ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          Enter to send • Shift + Enter for new line • Chat history auto-saves
        </p>
      </form>
    </div>
  );
}
