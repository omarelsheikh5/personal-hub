import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerSession } from "@/lib/auth";
import {
  learnhubSessionDeleteSchema,
  learnhubSessionUpdateSchema,
} from "@/lib/validations/learnhub";
import type {
  StudySessionUpdate,
  StudySessionWithRelations,
} from "@/types/database";

export const runtime = "nodejs";

const STUDY_MATERIALS_BUCKET = "study-materials";
const uuidSchema = z.string().uuid("Invalid study session ID");

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireOwnerSession();
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  const idParam = searchParams.get("id");

  if (idParam) {
    const parsedId = uuidSchema.safeParse(idParam);
    if (!parsedId.success) {
      return NextResponse.json(
        { error: "Invalid study session ID." },
        { status: 400 }
      );
    }

    const sessionId = parsedId.data;
    const [sessionRes, flashcardsRes, messagesRes] = await Promise.all([
      auth.supabase
        .from("study_sessions")
        .select("*")
        .eq("id", sessionId)
        .maybeSingle(),
      auth.supabase
        .from("study_flashcards")
        .select("*")
        .eq("session_id", sessionId)
        .order("created_at", { ascending: true }),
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

    if (flashcardsRes.error || messagesRes.error) {
      return NextResponse.json(
        {
          error:
            flashcardsRes.error?.message ??
            messagesRes.error?.message ??
            "Failed to load study session relations.",
        },
        { status: 500 }
      );
    }

    const payload: StudySessionWithRelations = {
      ...sessionRes.data,
      flashcards: flashcardsRes.data ?? [],
      messages: messagesRes.data ?? [],
    };

    return NextResponse.json(payload);
  }

  const [sessionsRes, flashcardLinksRes, messageLinksRes] = await Promise.all([
    auth.supabase
      .from("study_sessions")
      .select(
        "id, title, source_type, source_url, preferred_language, created_at"
      )
      .order("created_at", { ascending: false }),
    auth.supabase.from("study_flashcards").select("session_id"),
    auth.supabase.from("study_messages").select("session_id"),
  ]);

  if (sessionsRes.error) {
    return NextResponse.json(
      { error: sessionsRes.error.message },
      { status: 500 }
    );
  }

  const flashcardCounts = new Map<string, number>();
  for (const row of flashcardLinksRes.data ?? []) {
    flashcardCounts.set(
      row.session_id,
      (flashcardCounts.get(row.session_id) ?? 0) + 1
    );
  }

  const messageCounts = new Map<string, number>();
  for (const row of messageLinksRes.data ?? []) {
    messageCounts.set(
      row.session_id,
      (messageCounts.get(row.session_id) ?? 0) + 1
    );
  }

  const sessions = (sessionsRes.data ?? []).map((session) => ({
    id: session.id,
    title: session.title,
    source_type: session.source_type,
    source_url: session.source_url,
    preferred_language: session.preferred_language,
    created_at: session.created_at,
    flashcard_count: flashcardCounts.get(session.id) ?? 0,
    message_count: messageCounts.get(session.id) ?? 0,
  }));

  return NextResponse.json({ sessions });
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await requireOwnerSession();
  if (!auth.ok) {
    return auth.response;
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

  const parsed = learnhubSessionUpdateSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Invalid session update payload.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const { id, title, preferred_language } = parsed.data;
  const updatePayload: StudySessionUpdate = {};
  if (title !== undefined) {
    updatePayload.title = title;
  }
  if (preferred_language !== undefined) {
    updatePayload.preferred_language = preferred_language;
  }

  if (Object.keys(updatePayload).length === 0) {
    return NextResponse.json(
      { error: "Provide at least one field to update (title or preferred_language)." },
      { status: 400 }
    );
  }

  const { data: updated, error } = await auth.supabase
    .from("study_sessions")
    .update(updatePayload)
    .eq("id", id)
    .select(
      "id, title, source_type, source_url, file_path, preferred_language, summary_markdown, created_at"
    )
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!updated) {
    return NextResponse.json(
      { error: "Study session not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ session: updated });
}

export async function DELETE(request: Request): Promise<NextResponse> {
  const auth = await requireOwnerSession();
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  let rawPayload: unknown = { id: searchParams.get("id") ?? undefined };

  if (!rawPayload || !(rawPayload as { id?: string }).id) {
    try {
      rawPayload = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Provide a valid study session ID to delete." },
        { status: 400 }
      );
    }
  }

  const parsed = learnhubSessionDeleteSchema.safeParse(rawPayload);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Invalid study session ID.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const { id } = parsed.data;

  const { data: existing, error: fetchError } = await auth.supabase
    .from("study_sessions")
    .select("id, file_path")
    .eq("id", id)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }

  if (!existing) {
    return NextResponse.json(
      { error: "Study session not found." },
      { status: 404 }
    );
  }

  if (existing.file_path) {
    await auth.supabase.storage
      .from(STUDY_MATERIALS_BUCKET)
      .remove([existing.file_path])
      .catch(() => undefined);
  }

  const { error: deleteError } = await auth.supabase
    .from("study_sessions")
    .delete()
    .eq("id", id);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true, id });
}
