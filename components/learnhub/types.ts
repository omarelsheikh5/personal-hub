import type { FlashcardDifficulty, StudySourceType } from "@/types/database";

export const PRESET_STUDY_LANGUAGES = [
  "English",
  "Arabic",
  "Spanish",
  "French",
  "German",
] as const;

export const MAX_STUDY_UPLOAD_BYTES = 25 * 1024 * 1024; // 25MB

export interface StudySessionListItem {
  id: string;
  title: string;
  source_type: StudySourceType;
  source_url: string | null;
  preferred_language: string;
  created_at: string;
  flashcard_count: number;
  message_count: number;
}

export interface SourceTypeMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
  iconBgClass: string;
}

export function getSourceTypeMeta(sourceType: StudySourceType): SourceTypeMeta {
  switch (sourceType) {
    case "pdf":
      return {
        label: "PDF Document",
        shortLabel: "PDF",
        badgeClass:
          "border-rose-500/30 bg-rose-500/15 text-rose-600 dark:text-rose-300",
        iconBgClass:
          "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400",
      };
    case "docx":
      return {
        label: "Word Document",
        shortLabel: "DOCX",
        badgeClass:
          "border-sky-500/30 bg-sky-500/15 text-sky-600 dark:text-sky-300",
        iconBgClass:
          "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400",
      };
    case "pptx":
      return {
        label: "PowerPoint Deck",
        shortLabel: "PPTX",
        badgeClass:
          "border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-300",
        iconBgClass:
          "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
      };
    case "youtube":
      return {
        label: "YouTube Lecture",
        shortLabel: "YouTube",
        badgeClass:
          "border-red-500/30 bg-red-500/15 text-red-600 dark:text-red-300",
        iconBgClass:
          "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400",
      };
  }
}

export function getDifficultyBadgeClass(
  difficulty: FlashcardDifficulty
): string {
  switch (difficulty) {
    case "Easy":
      return "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
    case "Medium":
      return "border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300";
    case "Hard":
      return "border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300";
  }
}

export interface ResolvedDocumentFile {
  sourceType: "pdf" | "docx" | "pptx";
  mimeType:
    | "application/pdf"
    | "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    | "application/vnd.openxmlformats-officedocument.presentationml.presentation";
}

/**
 * Resolves document sourceType and canonical MIME type from a File object.
 * Handles browsers (especially on Windows) that report empty or octet-stream MIME types for Office files.
 */
export function resolveDocumentFileMeta(
  file: File
): ResolvedDocumentFile | null {
  const lower = file.name.toLowerCase();

  if (lower.endsWith(".pdf")) {
    return {
      sourceType: "pdf",
      mimeType: "application/pdf",
    };
  }
  if (lower.endsWith(".docx")) {
    return {
      sourceType: "docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
  }
  if (lower.endsWith(".pptx")) {
    return {
      sourceType: "pptx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    };
  }

  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isPresetLanguage(language: string): boolean {
  return (PRESET_STUDY_LANGUAGES as readonly string[]).includes(language);
}
