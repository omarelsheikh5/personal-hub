"use client";

import * as React from "react";
import {
  AlertCircle,
  Bot,
  MessageSquareText,
  RotateCcw,
  SendHorizontal,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";
import { cn, isSafeHttpUrl, readSseStream } from "@/lib/utils";
import type { ProfileRow } from "@/types/database";
import { getInitials } from "@/components/portfolio/portfolio-badges";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
}

interface AiTwinChatProps {
  profile: ProfileRow | null;
  achievementsCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  queuedPrompt?: string | null;
  onQueuedPromptConsumed?: () => void;
}

const STARTER_PROMPTS = [
  "What are your strongest tech stacks?",
  "Tell me about your most recent project",
  "What achievements did you unlock this year?",
  "What makes your engineering background stand out?",
] as const;

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function AiTwinChat({
  profile,
  achievementsCount,
  open,
  onOpenChange,
  queuedPrompt,
  onQueuedPromptConsumed,
}: AiTwinChatProps) {
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [input, setInput] = React.useState("");
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = React.useState<string | null>(
    null
  );

  const abortControllerRef = React.useRef<AbortController | null>(null);
  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  const ownerName = profile?.full_name?.trim() || "Portfolio Owner";
  const personaLabel =
    profile?.ai_twin_persona === "third_person"
      ? "AI Portfolio Representative"
      : "Personal AI Twin";
  const safeAvatar =
    profile?.avatar_url && isSafeHttpUrl(profile.avatar_url)
      ? profile.avatar_url
      : null;

  const scrollToBottom = React.useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  React.useEffect(() => {
    scrollToBottom();
  }, [messages, isStreaming, scrollToBottom]);

  React.useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 180);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [open]);

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const sendMessage = React.useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isStreaming) return;

      setErrorMessage(null);
      setLastFailedPrompt(null);
      setInput("");

      const historySnapshot = messages
        .filter((msg) => !msg.isStreaming && msg.content.trim().length > 0)
        .slice(-16)
        .map((msg) => ({
          role: msg.role,
          content: msg.content,
        }));

      const userMsgId = createId();
      const assistantMsgId = createId();

      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: "user", content: trimmed },
        { id: assistantMsgId, role: "assistant", content: "", isStreaming: true },
      ]);
      setIsStreaming(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const response = await fetch("/api/chat/portfolio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            history: historySnapshot,
          }),
          signal: controller.signal,
        });

        await readSseStream(response, {
          onChunk: (chunkText) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMsgId
                  ? { ...msg, content: msg.content + chunkText }
                  : msg
              )
            );
          },
          onDone: () => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMsgId
                  ? { ...msg, isStreaming: false }
                  : msg
              )
            );
          },
          onError: (errMsg) => {
            setErrorMessage(errMsg);
            setLastFailedPrompt(trimmed);
          },
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setMessages((prev) =>
            prev
              .map((msg) =>
                msg.id === assistantMsgId
                  ? { ...msg, isStreaming: false }
                  : msg
              )
              .filter(
                (msg) => !(msg.id === assistantMsgId && msg.content.length === 0)
              )
          );
        } else {
          const message =
            err instanceof Error
              ? err.message
              : "Could not reach the AI Twin right now.";
          setErrorMessage(message);
          setLastFailedPrompt(trimmed);
          setMessages((prev) =>
            prev.filter(
              (msg) => !(msg.id === assistantMsgId && msg.content.length === 0)
            )
          );
        }
      } finally {
        setIsStreaming(false);
        abortControllerRef.current = null;
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId ? { ...msg, isStreaming: false } : msg
          )
        );
      }
    },
    [isStreaming, messages]
  );

  React.useEffect(() => {
    if (open && queuedPrompt && !isStreaming) {
      const promptToSend = queuedPrompt;
      onQueuedPromptConsumed?.();
      void sendMessage(promptToSend);
    }
  }, [open, queuedPrompt, isStreaming, onQueuedPromptConsumed, sendMessage]);

  const handleStop = () => {
    abortControllerRef.current?.abort();
  };

  const handleClear = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setMessages([]);
    setErrorMessage(null);
    setLastFailedPrompt(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  return (
    <>
      {!open && (
        <div className="fixed bottom-5 right-5 z-40 sm:bottom-6 sm:right-6">
          <Button
            type="button"
            size="lg"
            onClick={() => onOpenChange(true)}
            className="group h-12 rounded-full border border-indigo-400/30 bg-indigo-600 px-5 text-sm font-medium text-white shadow-lg shadow-indigo-950/35 transition-all hover:-translate-y-0.5 hover:bg-indigo-500 hover:shadow-indigo-900/45"
          >
            <span className="relative mr-2 flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </span>
            <Sparkles className="mr-2 h-4 w-4 transition-transform group-hover:rotate-12" />
            Ask My AI Twin
          </Button>
        </div>
      )}

      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="flex h-full w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
        >
          {/* Header */}
          <SheetHeader className="shrink-0 border-b border-border bg-card/95 px-5 py-4 pr-12">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative">
                  <Avatar className="h-10 w-10 border border-indigo-500/35">
                    {safeAvatar && (
                      <AvatarImage src={safeAvatar} alt={ownerName} />
                    )}
                    <AvatarFallback className="bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                      {getInitials(ownerName)}
                    </AvatarFallback>
                  </Avatar>
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card bg-emerald-400"
                  />
                </div>
                <div className="min-w-0">
                  <SheetTitle className="truncate text-base font-semibold">
                    {ownerName}&apos;s AI Twin
                  </SheetTitle>
                  <SheetDescription className="flex items-center gap-1.5 text-xs">
                    <span className="truncate">{personaLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                      Grounded ({achievementsCount})
                    </span>
                  </SheetDescription>
                </div>
              </div>

              {messages.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClear}
                  title="Clear conversation"
                  className="h-8 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Clear</span>
                </Button>
              )}
            </div>
          </SheetHeader>

          {/* Messages Viewport */}
          <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-5">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
                        <Bot className="h-5 w-5" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-foreground">
                          Grounded in live portfolio data
                        </p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          Ask about technical skills, architecture decisions,
                          featured builds, or verified achievements. Every
                          answer cites directly from the portfolio record.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <p className="flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      <MessageSquareText className="h-3.5 w-3.5 text-indigo-400" />
                      Suggested Starter Prompts
                    </p>
                    <div className="grid gap-2">
                      {STARTER_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          disabled={isStreaming}
                          onClick={() => void sendMessage(prompt)}
                          className="group flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-background/70 px-3.5 py-3 text-left text-sm text-foreground transition-all hover:border-indigo-500/45 hover:bg-indigo-500/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                        >
                          <span dir="auto" className="leading-snug">
                            {prompt}
                          </span>
                          <SendHorizontal className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-400" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map((msg) => {
                  const isUser = msg.role === "user";
                  return (
                    <div
                      key={msg.id}
                      className={cn(
                        "flex gap-2.5",
                        isUser ? "justify-end" : "justify-start"
                      )}
                    >
                      {!isUser && (
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-500 dark:text-indigo-300">
                          <Sparkles className="h-3.5 w-3.5" />
                        </div>
                      )}
                      <div
                        className={cn(
                          "max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-sm",
                          isUser
                            ? "rounded-tr-sm bg-indigo-600 text-white"
                            : "rounded-tl-sm border border-border bg-background/90 text-foreground"
                        )}
                      >
                        {isUser ? (
                          <p
                            dir="auto"
                            className="whitespace-pre-wrap break-words leading-relaxed"
                          >
                            {msg.content}
                          </p>
                        ) : msg.content.length > 0 ? (
                          <div>
                            <MarkdownRenderer content={msg.content} compact />
                            {msg.isStreaming && (
                              <span
                                aria-label="Streaming response"
                                className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-emerald-500 dark:text-emerald-400"
                              >
                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                                streaming
                              </span>
                            )}
                          </div>
                        ) : (
                          <div
                            aria-label="AI Twin is thinking"
                            className="flex items-center gap-1.5 py-1 text-muted-foreground"
                          >
                            <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400 [animation-delay:-0.3s]" />
                            <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400 [animation-delay:-0.15s]" />
                            <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400" />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive dark:text-red-300"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div className="flex-1 space-y-2">
                        <p dir="auto" className="leading-relaxed">
                          {errorMessage}
                        </p>
                        {lastFailedPrompt && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void sendMessage(lastFailedPrompt)}
                            className="h-7 gap-1.5 border-destructive/40 text-xs"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Retry question
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Input Composer */}
          <div className="shrink-0 border-t border-border bg-card/95 p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="flex items-end gap-2"
            >
              <div className="relative flex-1">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  dir="auto"
                  maxLength={2000}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={`Ask ${ownerName}'s AI Twin anything...`}
                  disabled={isStreaming}
                  aria-label="Message AI Twin"
                  className="max-h-32 min-h-[44px] w-full resize-none rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                />
              </div>

              {isStreaming ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  onClick={handleStop}
                  aria-label="Stop generating"
                  className="h-11 w-11 shrink-0 rounded-xl"
                >
                  <Square className="h-4 w-4 fill-current" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  size="icon"
                  disabled={input.trim().length === 0}
                  aria-label="Send message"
                  className="h-11 w-11 shrink-0 rounded-xl"
                >
                  <SendHorizontal className="h-4 w-4" />
                </Button>
              )}
            </form>
            <p className="mt-2 text-center text-[11px] text-muted-foreground">
              Responses are strictly grounded in published portfolio data.
            </p>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
