import type { Metadata } from "next";
import { LearnHubWorkspace } from "@/components/learnhub/learnhub-workspace";
import type { StudySessionListItem } from "@/components/learnhub/types";
import { getOwnerSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import type { StudySessionWithRelations } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "LearnHub Studio",
  description:
    "Multimodal AI study companion for PDFs, DOCX, PPTX slide decks, and YouTube lectures with structured notes, flashcards, and context-aware Q&A.",
};

export default async function LearnHubPage() {
  const configured = isSupabaseConfigured();

  if (!configured) {
    return (
      <LearnHubWorkspace
        initialSessions={[]}
        initialActiveSession={null}
        supabaseConfigured={false}
      />
    );
  }

  const ownerSession = await getOwnerSession();
  if (!ownerSession) {
    return (
      <LearnHubWorkspace
        initialSessions={[]}
        initialActiveSession={null}
        supabaseConfigured={true}
      />
    );
  }

  const { supabase } = ownerSession;

  const [sessionsRes, flashcardLinksRes, messageLinksRes] = await Promise.all([
    supabase
      .from("study_sessions")
      .select(
        "id, title, source_type, source_url, preferred_language, created_at"
      )
      .order("created_at", { ascending: false }),
    supabase.from("study_flashcards").select("session_id"),
    supabase.from("study_messages").select("session_id"),
  ]);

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

  const initialSessions: StudySessionListItem[] = (sessionsRes.data ?? []).map(
    (session) => ({
      id: session.id,
      title: session.title,
      source_type: session.source_type,
      source_url: session.source_url,
      preferred_language: session.preferred_language,
      created_at: session.created_at,
      flashcard_count: flashcardCounts.get(session.id) ?? 0,
      message_count: messageCounts.get(session.id) ?? 0,
    })
  );

  let initialActiveSession: StudySessionWithRelations | null = null;

  if (initialSessions.length > 0) {
    const latestId = initialSessions[0].id;
    const [latestSessionRes, flashcardsRes, messagesRes] = await Promise.all([
      supabase
        .from("study_sessions")
        .select("*")
        .eq("id", latestId)
        .maybeSingle(),
      supabase
        .from("study_flashcards")
        .select("*")
        .eq("session_id", latestId)
        .order("created_at", { ascending: true }),
      supabase
        .from("study_messages")
        .select("*")
        .eq("session_id", latestId)
        .order("created_at", { ascending: true }),
    ]);

    if (latestSessionRes.data) {
      initialActiveSession = {
        ...latestSessionRes.data,
        flashcards: flashcardsRes.data ?? [],
        messages: messagesRes.data ?? [],
      };
    }
  }

  return (
    <LearnHubWorkspace
      initialSessions={initialSessions}
      initialActiveSession={initialActiveSession}
      supabaseConfigured={true}
    />
  );
}
