import { NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/env";
import {
  extractYoutubeContent,
  generateStudyArtifacts,
} from "@/lib/extractors";
import { learnhubIngestYoutubeSchema } from "@/lib/validations/learnhub";
import type {
  StudyFlashcardInsert,
  StudySessionWithRelations,
} from "@/types/database";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireOwnerSession();
  if (!auth.ok) {
    return auth.response;
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured. Add it to your environment variables to ingest YouTube lectures.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = learnhubIngestYoutubeSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Invalid YouTube URL request.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const { youtubeUrl, title, preferredLanguage } = parsed.data;

  let extracted;
  try {
    extracted = await extractYoutubeContent(youtubeUrl);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to extract YouTube video transcript.",
      },
      { status: 422 }
    );
  }

  const resolvedTitle =
    title && title.trim().length > 0 ? title.trim() : extracted.title;

  let summaryMarkdown: string;
  let generatedFlashcards;
  try {
    const artifacts = await generateStudyArtifacts(
      extracted.transcript,
      preferredLanguage,
      {
        title: resolvedTitle,
        sourceType: "youtube",
      }
    );
    summaryMarkdown = artifacts.summaryMarkdown;
    generatedFlashcards = artifacts.flashcards;
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? `Transcript was fetched, but AI study generation failed: ${error.message}`
            : "Failed to generate study summary and flashcards.",
      },
      { status: 502 }
    );
  }

  const { data: sessionRow, error: sessionError } = await auth.supabase
    .from("study_sessions")
    .insert({
      title: resolvedTitle,
      source_type: "youtube",
      source_url: extracted.canonicalUrl,
      file_path: null,
      raw_content: extracted.transcript,
      preferred_language: preferredLanguage,
      summary_markdown: summaryMarkdown,
    })
    .select("*")
    .single();

  if (sessionError || !sessionRow) {
    return NextResponse.json(
      {
        error:
          sessionError?.message ||
          "Failed to save the YouTube study session to the database.",
      },
      { status: 500 }
    );
  }

  const flashcardInserts: StudyFlashcardInsert[] = generatedFlashcards.map(
    (card) => ({
      session_id: sessionRow.id,
      question: card.question,
      answer: card.answer,
      difficulty: card.difficulty,
    })
  );

  const { data: insertedFlashcards, error: flashcardsError } = await auth.supabase
    .from("study_flashcards")
    .insert(flashcardInserts)
    .select("*");

  if (flashcardsError || !insertedFlashcards) {
    await auth.supabase.from("study_sessions").delete().eq("id", sessionRow.id);
    return NextResponse.json(
      {
        error:
          flashcardsError?.message ||
          "Failed to save generated flashcards to the database.",
      },
      { status: 500 }
    );
  }

  const payload: StudySessionWithRelations = {
    ...sessionRow,
    flashcards: insertedFlashcards,
    messages: [],
  };

  return NextResponse.json(payload, { status: 201 });
}
