import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerSession } from "@/lib/auth";
import {
  projectDeleteRequestSchema,
  projectSaveRequestSchema,
} from "@/lib/validations/projects";
import type { ProjectIdeaInsert, ProjectIdeaUpdate } from "@/types/database";

export const dynamic = "force-dynamic";

const projectPatchRequestSchema = z
  .object({
    id: z.string().uuid("Invalid project idea ID"),
    builder_prompt: z.string().trim().max(12000).nullable().optional(),
    is_recommended: z.boolean().optional(),
  })
  .refine(
    (payload) =>
      payload.builder_prompt !== undefined ||
      payload.is_recommended !== undefined,
    {
      message:
        "Provide at least one updatable field (builder_prompt or is_recommended).",
    }
  );

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) {
    return auth.response;
  }

  const { data, error } = await auth.supabase
    .from("project_ideas")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: `Failed to load saved project ideas: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ ideas: data ?? [] }, { status: 200 });
}

export async function POST(request: NextRequest) {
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

  const parsed = projectSaveRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Invalid project idea payload.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const payload = parsed.data;

  const insertPayload: ProjectIdeaInsert = {
    domain: payload.domain,
    title: payload.title,
    pitch: payload.pitch,
    competitive_analysis: payload.competitive_analysis,
    differentiation: payload.differentiation,
    requirements: {
      problem_statement:
        payload.problem_statement || payload.requirements.problem_statement,
      target_audience:
        payload.target_audience || payload.requirements.target_audience,
      mvp_features: payload.requirements.mvp_features,
      nice_to_have: payload.requirements.nice_to_have,
      non_functional: payload.requirements.non_functional,
    },
    system_design: payload.system_design,
    mermaid_diagram: payload.mermaid_diagram,
    difficulty: payload.difficulty,
    estimated_build_time: payload.estimated_build_time,
    portfolio_impact_score: payload.portfolio_impact_score,
    is_recommended: payload.is_recommended,
    recommendation_reason: payload.recommendation_reason,
    builder_prompt: payload.builder_prompt ?? null,
  };

  const { data, error } = await auth.supabase
    .from("project_ideas")
    .insert(insertPayload)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: `Failed to save project idea: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ idea: data }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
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

  const parsed = projectPatchRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Invalid update payload.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const updatePayload: ProjectIdeaUpdate = {};
  if (parsed.data.builder_prompt !== undefined) {
    updatePayload.builder_prompt = parsed.data.builder_prompt;
  }
  if (parsed.data.is_recommended !== undefined) {
    updatePayload.is_recommended = parsed.data.is_recommended;
  }

  const { data, error } = await auth.supabase
    .from("project_ideas")
    .update(updatePayload)
    .eq("id", parsed.data.id)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: `Failed to update project idea: ${error.message}` },
      { status: 500 }
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Project idea not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ idea: data }, { status: 200 });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireOwnerSession();
  if (!auth.ok) {
    return auth.response;
  }

  let rawId: unknown = request.nextUrl.searchParams.get("id");
  if (!rawId) {
    try {
      const body = (await request.json()) as { id?: unknown };
      rawId = body?.id;
    } catch {
      rawId = undefined;
    }
  }

  const parsed = projectDeleteRequestSchema.safeParse({ id: rawId });
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Valid project idea UUID is required.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("project_ideas")
    .delete()
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: `Failed to delete project idea: ${error.message}` },
      { status: 500 }
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Project idea not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ deletedId: data.id }, { status: 200 });
}
