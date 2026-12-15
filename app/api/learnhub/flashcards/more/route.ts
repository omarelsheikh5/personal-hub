import { NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/env";
import { generateMoreFlashcards } from "@/lib/extractors";
import { learnhubMoreFlashcardsRequestSchema } from "@/lib/validations/learnhub";
import type { StudyFlashcardInsert } from "@/types/database";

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
          "GEMINI_API_KEY is not configured. Add it to your environment variables to generate additional flashcards.",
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

  const parsed = learnhubMoreFlashcardsRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Invalid flashcard request.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const { sessionId, count } = parsed.data;

  const [sessionRes, existingCardsRes] = await Promise.all([
    auth.supabase
      .from("study_sessions")
      .select("id, title, source_type, raw_content, preferred_language")
      .eq("id", sessionId)
      .maybeSingle(),
    auth.supabase
      .from("study_flashcards")
      .select("question")
      .eq("session_id", sessionId),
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

  if (existingCardsRes.error) {
    return NextResponse.json(
      { error: existingCardsRes.error.message },
      { status: 500 }
    );
  }

  const session = sessionRes.data;
  const existingQuestions = (existingCardsRes.data ?? []).map(
    (row) => row.question
  );

  let newCards;
  try {
    newCards = await generateMoreFlashcards({
      rawContent: session.raw_content,
      preferredLanguage: session.preferred_language,
      existingQuestions,
      count,
      title: session.title,
      sourceType: session.source_type,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate additional flashcards.",
      },
      { status: 502 }
    );
  }

  const inserts: StudyFlashcardInsert[] = newCards.map((card) => ({
    session_id: sessionId,
    question: card.question,
    answer: card.answer,
    difficulty: card.difficulty,
  }));

  const { data: insertedRows, error: insertError } = await auth.supabase
    .from("study_flashcards")
    .insert(inserts)
    .select("*");

  if (insertError || !insertedRows) {
    return NextResponse.json(
      {
        error:
          insertError?.message || "Failed to save new flashcards to database.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ flashcards: insertedRows }, { status: 201 });
}
