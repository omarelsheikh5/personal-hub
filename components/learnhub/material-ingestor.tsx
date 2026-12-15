"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Presentation,
  Sparkles,
  Upload,
  X,
  Youtube,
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
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { StudySessionWithRelations } from "@/types/database";
import { LanguageSelector } from "./language-selector";
import {
  formatFileSize,
  MAX_STUDY_UPLOAD_BYTES,
  resolveDocumentFileMeta,
} from "./types";

interface MaterialIngestorProps {
  onSessionCreated: (session: StudySessionWithRelations) => void;
  onCancel?: () => void;
  canCancel?: boolean;
}

type ProcessingStage =
  | "idle"
  | "uploading"
  | "extracting"
  | "generating";

interface UploadUrlResponse {
  signedUrl: string;
  token: string;
  path: string;
  sourceType: "pdf" | "docx" | "pptx";
  error?: string;
}

function uploadFileWithProgress(
  signedUrl: string,
  file: File,
  mimeType: string,
  onProgress: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl, true);
    xhr.setRequestHeader("x-upsert", "false");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        let message = `Direct storage upload failed (HTTP ${xhr.status}).`;
        try {
          const parsed = JSON.parse(xhr.responseText) as {
            message?: string;
            error?: string;
          };
          if (parsed.message || parsed.error) {
            message = parsed.message ?? parsed.error ?? message;
          }
        } catch {
          // Keep default status message.
        }
        reject(new Error(message));
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          "Network error while uploading to storage. Please check your connection and try again."
        )
      );
    };

    // Match @supabase/storage-js uploadToSignedUrl FormData contract with normalized MIME type.
    const typedFile =
      file.type === mimeType
        ? file
        : new File([file], file.name, { type: mimeType });
    const formData = new FormData();
    formData.append("cacheControl", "3600");
    formData.append("", typedFile);

    xhr.send(formData);
  });
}

function getFileIcon(fileName: string) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pptx")) {
    return <Presentation className="h-5 w-5 text-amber-400" />;
  }
  if (lower.endsWith(".docx")) {
    return <FileSpreadsheet className="h-5 w-5 text-sky-400" />;
  }
  return <FileText className="h-5 w-5 text-rose-400" />;
}

export function MaterialIngestor({
  onSessionCreated,
  onCancel,
  canCancel = false,
}: MaterialIngestorProps) {
  const [activeTab, setActiveTab] = React.useState<"document" | "youtube">(
    "document"
  );
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [docTitle, setDocTitle] = React.useState("");
  const [youtubeUrl, setYoutubeUrl] = React.useState("");
  const [youtubeTitle, setYoutubeTitle] = React.useState("");
  const [preferredLanguage, setPreferredLanguage] = React.useState("English");

  const [stage, setStage] = React.useState<ProcessingStage>("idle");
  const [uploadPercent, setUploadPercent] = React.useState(0);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const stageTimerRef = React.useRef<number | null>(null);

  const isBusy = stage !== "idle";

  React.useEffect(() => {
    return () => {
      if (stageTimerRef.current !== null) {
        window.clearTimeout(stageTimerRef.current);
      }
    };
  }, []);

  const clearStageTimer = () => {
    if (stageTimerRef.current !== null) {
      window.clearTimeout(stageTimerRef.current);
      stageTimerRef.current = null;
    }
  };

  const handleFileSelection = (file: File | null) => {
    setErrorMessage(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const meta = resolveDocumentFileMeta(file);
    if (!meta) {
      setSelectedFile(null);
      setErrorMessage(
        "Unsupported file type. Please upload a .pdf, .docx, or .pptx file."
      );
      return;
    }

    if (file.size === 0) {
      setSelectedFile(null);
      setErrorMessage("The selected file is empty.");
      return;
    }

    if (file.size > MAX_STUDY_UPLOAD_BYTES) {
      setSelectedFile(null);
      setErrorMessage(
        `This file is ${formatFileSize(file.size)}, which exceeds the 25MB limit. Compress or split the document and try again.`
      );
      return;
    }

    setSelectedFile(file);
    if (!docTitle.trim()) {
      const stripped = file.name.replace(/\.[^.]+$/, "").trim();
      setDocTitle(stripped.slice(0, 160));
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isBusy) return;
    const dropped = e.dataTransfer.files?.[0] ?? null;
    handleFileSelection(dropped);
  };

  const handleDocumentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedFile) {
      setErrorMessage("Please choose a .pdf, .docx, or .pptx file first.");
      return;
    }

    const language = preferredLanguage.trim();
    if (language.length < 2) {
      setErrorMessage("Please enter a valid target study language.");
      return;
    }

    const fileMeta = resolveDocumentFileMeta(selectedFile);
    if (!fileMeta) {
      setErrorMessage("Only .pdf, .docx, and .pptx files are supported.");
      return;
    }

    setStage("uploading");
    setUploadPercent(0);

    try {
      // 1. Request signed upload URL (bypasses serverless body limit for large files).
      const signedRes = await fetch("/api/learnhub/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: selectedFile.name,
          mimeType: fileMeta.mimeType,
          fileSize: selectedFile.size,
        }),
      });

      const signedData = (await signedRes.json()) as UploadUrlResponse;
      if (!signedRes.ok || !signedData.signedUrl || !signedData.path) {
        throw new Error(
          signedData.error || "Could not prepare secure file upload."
        );
      }

      // 2. Upload file bytes directly to private Supabase Storage bucket with progress.
      await uploadFileWithProgress(
        signedData.signedUrl,
        selectedFile,
        fileMeta.mimeType,
        (pct) => setUploadPercent(pct)
      );

      // 3. Trigger server-side extraction & Gemini study artifact generation.
      setStage("extracting");
      clearStageTimer();
      stageTimerRef.current = window.setTimeout(() => {
        setStage((prev) => (prev === "extracting" ? "generating" : prev));
      }, 2400);

      const ingestRes = await fetch("/api/learnhub/ingest-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filePath: signedData.path,
          sourceType: signedData.sourceType,
          title: docTitle.trim() || undefined,
          preferredLanguage: language,
        }),
      });

      clearStageTimer();
      const ingestJson = (await ingestRes.json()) as
        | StudySessionWithRelations
        | { error?: string };

      if (!ingestRes.ok || !("id" in ingestJson)) {
        const errMsg =
          "error" in ingestJson && ingestJson.error
            ? ingestJson.error
            : "Failed to process uploaded document.";
        throw new Error(errMsg);
      }

      toast.success(
        `Study guide & ${ingestJson.flashcards.length} flashcards ready in ${ingestJson.preferred_language}!`
      );
      setSelectedFile(null);
      setDocTitle("");
      setStage("idle");
      setUploadPercent(0);
      onSessionCreated(ingestJson);
    } catch (error) {
      clearStageTimer();
      setStage("idle");
      setUploadPercent(0);
      const message =
        error instanceof Error
          ? error.message
          : "An unexpected error occurred while processing your file.";
      setErrorMessage(message);
      toast.error(message);
    }
  };

  const handleYoutubeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedUrl = youtubeUrl.trim();
    if (!trimmedUrl) {
      setErrorMessage("Please paste a YouTube video link.");
      return;
    }

    const language = preferredLanguage.trim();
    if (language.length < 2) {
      setErrorMessage("Please enter a valid target study language.");
      return;
    }

    setStage("extracting");
    clearStageTimer();
    stageTimerRef.current = window.setTimeout(() => {
      setStage((prev) => (prev === "extracting" ? "generating" : prev));
    }, 2200);

    try {
      const response = await fetch("/api/learnhub/ingest-youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          youtubeUrl: trimmedUrl,
          title: youtubeTitle.trim() || undefined,
          preferredLanguage: language,
        }),
      });

      clearStageTimer();
      const json = (await response.json()) as
        | StudySessionWithRelations
        | { error?: string };

      if (!response.ok || !("id" in json)) {
        const errMsg =
          "error" in json && json.error
            ? json.error
            : "Failed to ingest YouTube lecture.";
        throw new Error(errMsg);
      }

      toast.success(
        `YouTube lecture ready with ${json.flashcards.length} flashcards in ${json.preferred_language}!`
      );
      setYoutubeUrl("");
      setYoutubeTitle("");
      setStage("idle");
      onSessionCreated(json);
    } catch (error) {
      clearStageTimer();
      setStage("idle");
      const message =
        error instanceof Error
          ? error.message
          : "Unable to process that YouTube video.";
      setErrorMessage(message);
      toast.error(message);
    }
  };

  const fileStages: { key: ProcessingStage; label: string }[] = [
    { key: "uploading", label: "Uploading" },
    { key: "extracting", label: "Extracting Content" },
    { key: "generating", label: "Generating Summary & Flashcards" },
  ];

  const youtubeStages: { key: ProcessingStage; label: string }[] = [
    { key: "extracting", label: "Fetching Transcript" },
    { key: "generating", label: "Generating Summary & Flashcards" },
  ];

  const activeStages = activeTab === "document" ? fileStages : youtubeStages;
  const activeStageIndex = activeStages.findIndex((s) => s.key === stage);

  return (
    <Card className="mx-auto max-w-3xl border-border/80 bg-card/90 shadow-lg">
      <CardHeader className="space-y-2 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              <Badge
                variant="default"
                className="gap-1 bg-sky-500/15 text-sky-600 dark:text-sky-300"
              >
                <Sparkles className="h-3 w-3" />
                Multimodal Study Ingestor
              </Badge>
            </div>
            <CardTitle className="text-xl sm:text-2xl">
              Start a New Study Session
            </CardTitle>
            <CardDescription>
              Upload lecture slides, PDFs (including scanned notes), Word docs,
              or paste a YouTube lecture URL to generate structured notes,
              active-recall flashcards, and a grounded AI tutor.
            </CardDescription>
          </div>
          {canCancel && onCancel && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isBusy}
              onClick={onCancel}
              aria-label="Cancel new session"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        <Tabs
          value={activeTab}
          onValueChange={(val) => {
            if (!isBusy) {
              setActiveTab(val as "document" | "youtube");
              setErrorMessage(null);
            }
          }}
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="document" disabled={isBusy} className="gap-2">
              <Upload className="h-4 w-4" />
              Upload Document
            </TabsTrigger>
            <TabsTrigger value="youtube" disabled={isBusy} className="gap-2">
              <Youtube className="h-4 w-4 text-red-500" />
              YouTube Video Link
            </TabsTrigger>
          </TabsList>

          {/* Shared Language Selection Bar */}
          <div className="mt-5 rounded-xl border border-border/80 bg-muted/30 p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Label htmlFor="ingestor-language" className="text-sm font-semibold">
                  Output Study Language
                </Label>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Summary, flashcards, and tutor replies will be generated in this language (you can switch anytime later).
                </p>
              </div>
              <LanguageSelector
                id="ingestor-language"
                value={preferredLanguage}
                onChange={setPreferredLanguage}
                mode="immediate"
                disabled={isBusy}
                className="sm:max-w-xs sm:justify-end"
              />
            </div>
          </div>

          <TabsContent value="document" className="mt-5">
            <form onSubmit={handleDocumentSubmit} className="space-y-5">
              <div
                role="button"
                tabIndex={isBusy ? -1 : 0}
                onClick={() => !isBusy && fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (!isBusy && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!isBusy) setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                }}
                onDrop={handleDrop}
                className={cn(
                  "group relative flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-all",
                  isDragging
                    ? "border-indigo-500 bg-indigo-500/10"
                    : selectedFile
                      ? "border-emerald-500/50 bg-emerald-500/5"
                      : "border-border/80 bg-muted/20 hover:border-indigo-500/50 hover:bg-muted/40",
                  isBusy && "pointer-events-none opacity-60"
                )}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  className="hidden"
                  disabled={isBusy}
                  onChange={(e) => {
                    const picked = e.target.files?.[0] ?? null;
                    handleFileSelection(picked);
                    e.target.value = "";
                  }}
                />

                {selectedFile ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10">
                      {getFileIcon(selectedFile.name)}
                    </div>
                    <div className="space-y-1">
                      <p className="max-w-md truncate text-sm font-semibold text-foreground">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatFileSize(selectedFile.size)} • Ready to upload
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFile(null);
                      }}
                    >
                      Choose a different file
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-400 transition-transform group-hover:scale-105">
                      <Upload className="h-6 w-6" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-foreground">
                        Drag & drop your study material here, or click to browse
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Up to 25MB • Direct cloud upload • Automatic AI OCR for scanned PDFs
                      </p>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                      <Badge variant="outline" className="font-mono text-[11px]">
                        .PDF
                      </Badge>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        .DOCX
                      </Badge>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        .PPTX (+ Speaker Notes)
                      </Badge>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="doc-title">Session Title (optional)</Label>
                <Input
                  id="doc-title"
                  dir="auto"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. Week 5 — Transformer Attention Mechanisms"
                  disabled={isBusy}
                  maxLength={180}
                />
              </div>

              <Button
                type="submit"
                disabled={isBusy || !selectedFile}
                className="w-full gap-2"
                size="lg"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processing Study Material...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Study Guide & Flashcards
                  </>
                )}
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="youtube" className="mt-5">
            <form onSubmit={handleYoutubeSubmit} className="space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="youtube-url">YouTube Lecture URL</Label>
                <Input
                  id="youtube-url"
                  dir="ltr"
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                  disabled={isBusy}
                  required
                />
                <p className="text-xs text-muted-foreground">
                  Supports standard watch links, <code className="font-mono">youtu.be</code>, Shorts, and embed links with captions enabled. Timestamps are preserved for exact citations.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="youtube-title">
                  Custom Title (optional — auto-detected from YouTube)
                </Label>
                <Input
                  id="youtube-title"
                  dir="auto"
                  value={youtubeTitle}
                  onChange={(e) => setYoutubeTitle(e.target.value)}
                  placeholder="Leave blank to use the video's title"
                  disabled={isBusy}
                  maxLength={180}
                />
              </div>

              <Button
                type="submit"
                disabled={isBusy || youtubeUrl.trim().length === 0}
                className="w-full gap-2"
                size="lg"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing Lecture Transcript...
                  </>
                ) : (
                  <>
                    <Youtube className="h-4 w-4" />
                    Ingest YouTube Lecture
                  </>
                )}
              </Button>
            </form>
          </TabsContent>
        </Tabs>

        {/* Live Multi-Stage Processing Feedback */}
        {isBusy && (
          <div className="space-y-3 rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4">
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="flex items-center gap-2 text-indigo-500 dark:text-indigo-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {stage === "uploading"
                  ? `Uploading document to secure storage (${uploadPercent}%)...`
                  : stage === "extracting"
                    ? activeTab === "document"
                      ? "Extracting text, slides, and speaker notes..."
                      : "Fetching video metadata and timestamped captions..."
                    : `Generating structured summary & flashcards in ${preferredLanguage.trim() || "English"}...`}
              </span>
              {stage === "uploading" && (
                <span className="font-mono text-muted-foreground">
                  {uploadPercent}%
                </span>
              )}
            </div>

            {stage === "uploading" ? (
              <Progress value={uploadPercent} />
            ) : (
              <Progress value={stage === "extracting" ? 55 : 85} />
            )}

            <div className="grid gap-2 pt-1 sm:grid-cols-3">
              {activeStages.map((step, idx) => {
                const isDone = activeStageIndex > idx;
                const isCurrent = activeStageIndex === idx;
                return (
                  <div
                    key={step.key}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors",
                      isDone
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                        : isCurrent
                          ? "border-indigo-500/40 bg-indigo-500/15 font-medium text-indigo-600 dark:text-indigo-300"
                          : "border-border/60 bg-background/40 text-muted-foreground"
                    )}
                  >
                    {isDone ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : isCurrent ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    ) : (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-muted-foreground/40" />
                    )}
                    <span className="truncate">{step.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {errorMessage && (
          <Alert variant="destructive">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <AlertTitle>Unable to process material</AlertTitle>
                <AlertDescription>{errorMessage}</AlertDescription>
              </div>
            </div>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
