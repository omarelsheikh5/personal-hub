import { NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/env";
import { generateStudyArtifacts } from "@/lib/extractors";
import { learnhubSwitchLanguageSchema } from "@/lib/validations/learnhub";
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
          "GEMINI_API_KEY is not configured. Add it to your environment variables to switch study languages.",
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

  const parsed = learnhubSwitchLanguageSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Invalid language switch request.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const { sessionId, preferredLanguage } = parsed.data;

  const [sessionRes, existingFlashcardsRes, messagesRes] = await Promise.all([
    auth.supabase
      .from("study_sessions")
      .select("*")
      .eq("id", sessionId)
      .maybeSingle(),
    auth.supabase
      .from("study_flashcards")
      .select("id")
      .eq("session_id", sessionId),
    auth.supabase
      .from("study_messages")
      .select("*")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true }),
  ]);

  if (sessionRes.error) {
    return NextResponse.json(
      { error: sessionRes.error.message },
      { status: 500 }
    );
  }

  if (!sessionRes.data) {
    return NextResponse.json(
      { error: "Study session not found." },
      { status: 404 }
    );
  }

  const session = sessionRes.data;

  let artifacts;
  try {
    artifacts = await generateStudyArtifacts(
      session.raw_content,
      preferredLanguage,
      {
        title: session.title,
        sourceType: session.source_type,
      }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? `Failed to regenerate study materials in ${preferredLanguage}: ${error.message}`
            : "Failed to regenerate study materials.",
      },
      { status: 502 }
    );
  }

  const oldCardIds = (existingFlashcardsRes.data ?? []).map((row) => row.id);

  const newCardInserts: StudyFlashcardInsert[] = artifacts.flashcards.map(
    (card) => ({
      session_id: sessionId,
      question: card.question,
      answer: card.answer,
      difficulty: card.difficulty,
    })
  );

  // Insert replacement flashcards first so existing cards are preserved if insert fails.
  const { data: insertedFlashcards, error: insertError } = await auth.supabase
    .from("study_flashcards")
    .insert(newCardInserts)
    .select("*");

  if (insertError || !insertedFlashcards) {
    return NextResponse.json(
      {
        error:
          insertError?.message ||
          "Failed to store translated flashcards in the database.",
      },
      { status: 500 }
    );
  }

  const { data: updatedSession, error: updateError } = await auth.supabase
    .from("study_sessions")
    .update({
      preferred_language: preferredLanguage,
      summary_markdown: artifacts.summaryMarkdown,
    })
    .eq("id", sessionId)
    .select("*")
    .single();

  if (updateError || !updatedSession) {
    const insertedIds = insertedFlashcards.map((row) => row.id);
    if (insertedIds.length > 0) {
      await auth.supabase
        .from("study_flashcards")
        .delete()
        .in("id", insertedIds);
    }
    return NextResponse.json(
      {
        error:
          updateError?.message ||
          "Failed to update study session language and summary.",
      },
      { status: 500 }
    );
  }

  if (oldCardIds.length > 0) {
    await auth.supabase
      .from("study_flashcards")
      .delete()
      .in("id", oldCardIds);
  }

  const payload: StudySessionWithRelations = {
    ...updatedSession,
    flashcards: insertedFlashcards,
    messages: messagesRes.data ?? [],
  };

  return NextResponse.json(payload);
}
