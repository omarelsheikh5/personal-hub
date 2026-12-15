import { NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import {
  extractDocumentContent,
  generateStudyArtifacts,
} from "@/lib/extractors";
import {
  learnhubIngestFileSchema,
  MAX_STUDY_FILE_SIZE_BYTES,
} from "@/lib/validations/learnhub";
import type {
  StudyFlashcardInsert,
  StudySessionWithRelations,
} from "@/types/database";

export const runtime = "nodejs";
export const maxDuration = 60;

const STUDY_MATERIALS_BUCKET = "study-materials";
const SAFE_UPLOAD_PATH_REGEX = /^uploads\/[a-zA-Z0-9._-]+$/;

function buildDefaultTitle(filePath: string, sourceType: string): string {
  const base = filePath.split("/").pop() ?? `Study Material.${sourceType}`;
  const cleaned = base.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  return cleaned.slice(0, 140) || `Untitled ${sourceType.toUpperCase()} Study Session`;
}

export async function POST(request: Request): Promise<NextResponse> {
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

  const parsed = learnhubIngestFileSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid file ingest request.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const { filePath, sourceType, title, preferredLanguage } = parsed.data;

  if (
    !SAFE_UPLOAD_PATH_REGEX.test(filePath) ||
    !filePath.toLowerCase().endsWith(`.${sourceType}`)
  ) {
    return NextResponse.json(
      { error: "Invalid storage file path for the specified document type." },
      { status: 400 }
    );
  }

  const { data: downloadedBlob, error: downloadError } =
    await auth.supabase.storage
      .from(STUDY_MATERIALS_BUCKET)
      .download(filePath);

  if (downloadError || !downloadedBlob) {
    return NextResponse.json(
      {
        error:
          downloadError?.message ||
          "Uploaded file could not be retrieved from storage. Please try uploading again.",
      },
      { status: 404 }
    );
  }

  const arrayBuffer = await downloadedBlob.arrayBuffer();
  if (arrayBuffer.byteLength === 0) {
    await auth.supabase.storage.from(STUDY_MATERIALS_BUCKET).remove([filePath]);
    return NextResponse.json(
      { error: "The uploaded file is empty." },
      { status: 400 }
    );
  }

  if (arrayBuffer.byteLength > MAX_STUDY_FILE_SIZE_BYTES) {
    await auth.supabase.storage.from(STUDY_MATERIALS_BUCKET).remove([filePath]);
    return NextResponse.json(
      { error: "File exceeds the maximum 25MB size limit." },
      { status: 413 }
    );
  }

  const buffer = Buffer.from(arrayBuffer);

  let extractedText: string;
  try {
    const extraction = await extractDocumentContent(buffer, sourceType);
    extractedText = extraction.text;
  } catch (error) {
    // Best-effort cleanup so unreadable uploads do not consume storage quota.
    await auth.supabase.storage
      .from(STUDY_MATERIALS_BUCKET)
      .remove([filePath])
      .catch(() => undefined);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to extract readable content from this document.",
      },
      { status: 422 }
    );
  }

  const resolvedTitle =
    title && title.trim().length > 0
      ? title.trim()
      : buildDefaultTitle(filePath, sourceType);

  let summaryMarkdown: string;
  let generatedFlashcards;
  try {
    const artifacts = await generateStudyArtifacts(
      extractedText,
      preferredLanguage,
      {
        title: resolvedTitle,
        sourceType,
      }
    );
    summaryMarkdown = artifacts.summaryMarkdown;
    generatedFlashcards = artifacts.flashcards;
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? `Content was extracted, but AI study generation failed: ${error.message}`
            : "Failed to generate study summary and flashcards.",
      },
      { status: 502 }
    );
  }

  const { data: sessionRow, error: sessionError } = await auth.supabase
    .from("study_sessions")
    .insert({
      title: resolvedTitle,
      source_type: sourceType,
      source_url: null,
      file_path: filePath,
      raw_content: extractedText,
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
          "Failed to save the study session to the database.",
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
    // Roll back orphan session if flashcards failed to persist.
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
