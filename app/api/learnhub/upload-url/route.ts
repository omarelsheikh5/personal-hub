import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/env";
import { learnhubUploadUrlRequestSchema } from "@/lib/validations/learnhub";
import type { DocumentFileSourceType } from "@/lib/extractors";

export const runtime = "nodejs";

const STUDY_MATERIALS_BUCKET = "study-materials";

const MIME_TO_SOURCE_TYPE: Record<string, DocumentFileSourceType> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "pptx",
};

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireOwnerSession();
  if (!auth.ok) {
    return auth.response;
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured. Add it to your environment variables before uploading study materials.",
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

  const parsed = learnhubUploadUrlRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid upload request.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const { fileName, mimeType } = parsed.data;
  const sourceType = MIME_TO_SOURCE_TYPE[mimeType];

  if (!sourceType) {
    return NextResponse.json(
      { error: "Unsupported file MIME type. Use .pdf, .docx, or .pptx." },
      { status: 400 }
    );
  }

  if (!fileName.toLowerCase().endsWith(`.${sourceType}`)) {
    return NextResponse.json(
      {
        error: `File extension does not match MIME type (expected .${sourceType}).`,
      },
      { status: 400 }
    );
  }

  const storagePath = `uploads/${Date.now()}-${randomUUID()}.${sourceType}`;

  const { data, error } = await auth.supabase.storage
    .from(STUDY_MATERIALS_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (error || !data) {
    return NextResponse.json(
      {
        error:
          error?.message ||
          "Failed to create signed upload URL. Verify the 'study-materials' bucket and storage policies exist in Supabase.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    signedUrl: data.signedUrl,
    token: data.token,
    path: data.path,
    sourceType,
  });
}
