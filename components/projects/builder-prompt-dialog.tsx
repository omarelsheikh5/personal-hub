"use client";

import * as React from "react";
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Database,
  Eye,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { copyTextToClipboard } from "@/components/projects/helpers";

interface BuilderPromptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectTitle: string;
  domain: string;
  promptText: string | null;
  isLoading: boolean;
  error: string | null;
  isPersisted: boolean;
  onRegenerate: () => void;
}

export function BuilderPromptDialog({
  open,
  onOpenChange,
  projectTitle,
  domain,
  promptText,
  isLoading,
  error,
  isPersisted,
  onRegenerate,
}: BuilderPromptDialogProps) {
  const [copied, setCopied] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<"rendered" | "raw">(
    "rendered"
  );

  const wordCount = React.useMemo(() => {
    if (!promptText) return 0;
    return promptText.trim().split(/\s+/).filter(Boolean).length;
  }, [promptText]);

  const handleCopy = async () => {
    if (!promptText) return;
    const ok = await copyTextToClipboard(promptText);
    if (ok) {
      setCopied(true);
      toast.success("AI Builder Prompt copied to clipboard", {
        description:
          "Ready to paste directly into Antigravity, Cursor, or Claude Code.",
      });
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      toast.error("Could not copy automatically. Switch to Raw tab to copy.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-4xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border bg-muted/30 px-6 py-5 pr-12">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default" className="gap-1">
              <Sparkles className="h-3 w-3" />
              AI Coding Agent Master Prompt
            </Badge>
            <Badge variant="secondary" dir="auto">
              {domain}
            </Badge>
            {isPersisted && promptText && !isLoading && (
              <Badge variant="success" className="gap-1">
                <Database className="h-3 w-3" />
                Saved to Library
              </Badge>
            )}
            {promptText && !isLoading && (
              <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                {wordCount.toLocaleString()} words ·{" "}
                {promptText.length.toLocaleString()} chars
              </span>
            )}
          </div>
          <DialogTitle dir="auto" className="pt-1 text-xl">
            {projectTitle}
          </DialogTitle>
          <DialogDescription>
            Complete engineering specification tailored for Antigravity, Cursor,
            or Claude Code — includes folder structure, database schema, API
            contracts, UI flows, edge cases, and build verification steps.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-6 py-4">
          {isLoading ? (
            <div className="flex min-h-[340px] flex-col items-center justify-center gap-4 text-center">
              <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/10">
                <Loader2 className="h-7 w-7 animate-spin text-indigo-400" />
              </div>
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-foreground">
                  Synthesizing execution-ready AI Builder Prompt...
                </p>
                <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
                  Architecting directory structure, database DDL, API routes,
                  UI screens, edge cases, and verification steps with Gemini
                  2.5 Pro.
                </p>
              </div>
            </div>
          ) : error ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-4 rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center">
              <AlertTriangle className="h-8 w-8 text-destructive" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Failed to generate builder prompt
                </p>
                <p className="max-w-md text-xs text-muted-foreground">
                  {error}
                </p>
              </div>
              <Button onClick={onRegenerate} variant="outline" className="gap-2">
                <RefreshCw className="h-4 w-4" />
                Try Again
              </Button>
            </div>
          ) : promptText ? (
            <Tabs
              value={viewMode}
              onValueChange={(val) =>
                setViewMode(val === "raw" ? "raw" : "rendered")
              }
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <TabsList>
                  <TabsTrigger value="rendered" className="gap-1.5 text-xs">
                    <Eye className="h-3.5 w-3.5" />
                    Rendered Spec
                  </TabsTrigger>
                  <TabsTrigger value="raw" className="gap-1.5 text-xs">
                    <Code2 className="h-3.5 w-3.5" />
                    Raw Prompt
                  </TabsTrigger>
                </TabsList>

                <Button
                  type="button"
                  size="sm"
                  onClick={handleCopy}
                  className="gap-1.5"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied Prompt
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      One-Click Copy
                    </>
                  )}
                </Button>
              </div>

              <TabsContent
                value="rendered"
                className="mt-0 min-h-0 flex-1 overflow-hidden"
              >
                <ScrollArea className="h-[52vh] rounded-xl border border-border bg-background/60 p-5">
                  <MarkdownRenderer content={promptText} compact />
                </ScrollArea>
              </TabsContent>

              <TabsContent
                value="raw"
                className="mt-0 min-h-0 flex-1 overflow-hidden"
              >
                <ScrollArea className="h-[52vh] rounded-xl border border-slate-800 bg-slate-950 p-4">
                  <pre
                    dir="ltr"
                    className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-200"
                  >
                    {promptText}
                  </pre>
                </ScrollArea>
              </TabsContent>
            </Tabs>
          ) : (
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm text-muted-foreground">
                No builder prompt generated yet for this project.
              </p>
              <Button onClick={onRegenerate} className="gap-2">
                <Sparkles className="h-4 w-4" />
                Generate AI Builder Prompt
              </Button>
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-border bg-muted/20 px-6 py-4">
          <Button
            type="button"
            variant="outline"
            onClick={onRegenerate}
            disabled={isLoading}
            className="gap-2"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
            />
            Regenerate
          </Button>
          <Button
            type="button"
            onClick={handleCopy}
            disabled={isLoading || !promptText}
            className="gap-2"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" />
                Copied to Clipboard
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy Full Prompt
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
