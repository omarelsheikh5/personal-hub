import { z } from "zod";
import { isSafeHttpUrl } from "@/lib/utils";

export const studySourceTypeSchema = z.enum(["pdf", "docx", "pptx", "youtube"]);

export const flashcardDifficultySchema = z.enum(["Easy", "Medium", "Hard"]);

export const studyLanguageSchema = z
  .string()
  .trim()
  .min(2, "Language is required")
  .max(60)
  .default("English");

export const youtubeUrlSchema = z
  .string()
  .trim()
  .refine((val) => isSafeHttpUrl(val), "Must be a valid http/https URL")
  .refine(
    (val) => {
      try {
        const host = new URL(val).hostname.toLowerCase();
        return (
          host === "youtube.com" ||
          host === "www.youtube.com" ||
          host === "m.youtube.com" ||
          host === "youtu.be"
        );
      } catch {
        return false;
      }
    },
    { message: "Must be a valid YouTube video URL (youtube.com or youtu.be)" }
  );

export const learnhubIngestYoutubeSchema = z.object({
  youtubeUrl: youtubeUrlSchema,
  title: z.string().trim().max(180).optional(),
  preferredLanguage: studyLanguageSchema,
});

export const learnhubSummaryRequestSchema = z.object({
  sessionId: z.string().uuid("Invalid study session ID"),
  preferredLanguage: studyLanguageSchema.optional(),
  regenerate: z.boolean().optional().default(false),
});

export const studyFlashcardInputSchema = z.object({
  question: z.string().trim().min(3).max(1000),
  answer: z.string().trim().min(2).max(2000),
  difficulty: flashcardDifficultySchema,
});

export const generatedFlashcardsResponseSchema = z.object({
  flashcards: z.array(studyFlashcardInputSchema).min(3).max(30),
});

export const learnhubFlashcardsRequestSchema = z.object({
  sessionId: z.string().uuid("Invalid study session ID"),
  count: z.number().int().min(5).max(25).optional().default(12),
  preferredLanguage: studyLanguageSchema.optional(),
  replaceExisting: z.boolean().optional().default(true),
});

export const learnhubChatRequestSchema = z.object({
  sessionId: z.string().uuid("Invalid study session ID"),
  message: z
    .string()
    .trim()
    .min(1, "Question cannot be empty")
    .max(3000, "Question is too long"),
  preferredLanguage: studyLanguageSchema.optional(),
});

export const learnhubSessionUpdateSchema = z.object({
  id: z.string().uuid("Invalid study session ID"),
  title: z.string().trim().min(2).max(180).optional(),
  preferred_language: studyLanguageSchema.optional(),
});

export const learnhubSessionDeleteSchema = z.object({
  id: z.string().uuid("Invalid study session ID"),
});

export type LearnhubIngestYoutubeRequest = z.infer<
  typeof learnhubIngestYoutubeSchema
>;
export type LearnhubSummaryRequest = z.infer<
  typeof learnhubSummaryRequestSchema
>;
export type LearnhubFlashcardsRequest = z.infer<
  typeof learnhubFlashcardsRequestSchema
>;
export type LearnhubChatRequest = z.infer<typeof learnhubChatRequestSchema>;
export type LearnhubSessionUpdateRequest = z.infer<
  typeof learnhubSessionUpdateSchema
>;
