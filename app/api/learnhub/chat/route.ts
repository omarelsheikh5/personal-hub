import { NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/env";
import { buildLectureTutorSystemInstruction } from "@/lib/extractors";
import {
  GEMINI_FLASH_MODEL,
  streamSseResponse,
  type ChatHistoryTurn,
} from "@/lib/gemini";
import { learnhubChatRequestSchema } from "@/lib/validations/learnhub";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_HISTORY_MESSAGES = 24;

export async function POST(request: Request): Promise<Response> {
  const auth = await requireOwnerSession();
  if (!auth.ok) {
    return auth.response;
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured. Add it to your environment variables to use LearnHub AI chat.",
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

  const parsed = learnhubChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Invalid chat message.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const { sessionId, message, preferredLanguage } = parsed.data;

  const [sessionRes, historyRes] = await Promise.all([
    auth.supabase
      .from("study_sessions")
      .select("id, title, source_type, raw_content, preferred_language")
      .eq("id", sessionId)
      .maybeSingle(),
    auth.supabase
      .from("study_messages")
      .select("role, content")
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

  if (historyRes.error) {
    return NextResponse.json(
      { error: historyRes.error.message },
      { status: 500 }
    );
  }

  const session = sessionRes.data;
  const previousMessages = (historyRes.data ?? []).slice(-MAX_HISTORY_MESSAGES);
  const history: ChatHistoryTurn[] = previousMessages.map((turn) => ({
    role: turn.role,
    content: turn.content,
  }));

  const { error: insertUserError } = await auth.supabase
    .from("study_messages")
    .insert({
      session_id: sessionId,
      role: "user",
      content: message,
    });

  if (insertUserError) {
    return NextResponse.json(
      { error: insertUserError.message },
      { status: 500 }
    );
  }

  const targetLanguage = preferredLanguage ?? session.preferred_language;
  const systemInstruction = buildLectureTutorSystemInstruction({
    title: session.title,
    sourceType: session.source_type,
    preferredLanguage: targetLanguage,
    rawContent: session.raw_content,
  });

  return streamSseResponse({
    model: GEMINI_FLASH_MODEL,
    systemInstruction,
    history,
    userMessage: message,
    temperature: 0.45,
    onComplete: async (fullText: string) => {
      const cleaned = fullText.trim();
      if (!cleaned) return;
      await auth.supabase.from("study_messages").insert({
        session_id: sessionId,
        role: "assistant",
        content: cleaned,
      });
    },
  });
}
