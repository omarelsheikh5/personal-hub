import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/env";
import { GEMINI_PRO_MODEL, generateText } from "@/lib/gemini";
import { projectBuilderPromptRequestSchema } from "@/lib/validations/projects";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BUILDER_PROMPT_LENGTH = 11800;

const BUILDER_PROMPT_SYSTEM_INSTRUCTION = `You are a Principal Software Architect writing an execution-ready Master Build Specification designed to be pasted directly into an autonomous AI coding agent (such as Antigravity, Cursor, or Claude Code).

OUTPUT REQUIREMENTS:
1. Output ONLY the copy-paste-ready master prompt itself in clean Markdown. Do NOT include any conversational intro or outro (no "Here is your prompt:", no "Good luck!").
2. Keep the prompt dense, concrete, unambiguous, and thoroughly engineered — target ~1,300 to 1,900 words (strictly under 11,500 characters total so it stays crisp and fits cleanly in context windows and database storage).
3. Structure the prompt with these exact top-level Markdown sections:
   - # Build Specification: <Project Title>
   - ## 1. Project Overview & Differentiation
   - ## 2. Tech Stack & Engineering Guardrails
   - ## 3. Exact Folder Structure (use a fenced text tree)
   - ## 4. Database Schema & Security Policies (concrete tables, columns, indexes, RLS/auth rules in a fenced SQL or schema block)
   - ## 5. API Routes / Server Actions & Data Contracts (concrete methods, routes, Zod inputs, responses, error codes)
   - ## 6. Key UI Screens & Interactive Flows (every primary view, empty/loading/error states, responsive & dark-mode UX)
   - ## 7. Edge Cases, Security & Non-Functional Requirements
   - ## 8. Step-by-Step Build & Verification Plan (phased execution checklist ending with typecheck, lint, and production build checks)
4. Every section must be customized directly to the provided project blueprint — never leave placeholders, TBDs, or generic boilerplate.`;

export async function POST(request: NextRequest) {
  const auth = await requireOwnerSession();
  if (!auth.ok) {
    return auth.response;
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "Gemini API key is not configured. Add GEMINI_API_KEY to .env.local to generate builder prompts.",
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

  const parsed = projectBuilderPromptRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Invalid builder prompt request.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const { ideaId, domain, idea } = parsed.data;

  const competitorsText = idea.competitive_analysis
    .map(
      (comp) =>
        `- ${comp.name}: ${comp.summary} | Weaknesses: ${comp.weaknesses.join("; ")}`
    )
    .join("\n");

  const prompt = [
    `Synthesize a complete, copy-paste-ready AI Builder Master Prompt for the following software project blueprint:`,
    ``,
    `Domain: ${domain}`,
    `Title: ${idea.title}`,
    `Pitch: ${idea.pitch}`,
    `Problem Statement: ${idea.problem_statement}`,
    `Target Audience: ${idea.target_audience}`,
    `Difficulty: ${idea.difficulty} | Estimated Build Time: ${idea.estimated_build_time} | Portfolio Impact Score: ${idea.portfolio_impact_score}/10`,
    `How to Be Different: ${idea.differentiation}`,
    ``,
    `Competitive Context:`,
    competitorsText,
    ``,
    `MVP Features:`,
    ...idea.requirements.mvp_features.map((item) => `- ${item}`),
    ``,
    `Nice-to-Have Features:`,
    ...(idea.requirements.nice_to_have.length > 0
      ? idea.requirements.nice_to_have.map((item) => `- ${item}`)
      : ["- None specified"]),
    ``,
    `Non-Functional Requirements:`,
    ...idea.requirements.non_functional.map((item) => `- ${item}`),
    ``,
    `System Design:`,
    `- Tech Stack: ${idea.system_design.tech_stack.join(", ")}`,
    `- Database Overview: ${idea.system_design.database_overview}`,
    `- API Flow: ${idea.system_design.api_flow}`,
    ...(idea.system_design.scaling_and_security &&
    idea.system_design.scaling_and_security.length > 0
      ? [
          `- Scaling & Security: ${idea.system_design.scaling_and_security.join("; ")}`,
        ]
      : []),
    ``,
    `Architecture Mermaid Diagram:`,
    `\`\`\`mermaid`,
    idea.mermaid_diagram,
    `\`\`\``,
    ``,
    `Write the complete master prompt now so a developer can copy and paste it directly into Antigravity, Cursor, or Claude Code to build this system end-to-end.`,
  ].join("\n");

  try {
    const rawPrompt = await generateText({
      model: GEMINI_PRO_MODEL,
      systemInstruction: BUILDER_PROMPT_SYSTEM_INSTRUCTION,
      prompt,
      fallbackToFlash: true,
      temperature: 0.35,
    });

    const builderPrompt =
      rawPrompt.length > MAX_BUILDER_PROMPT_LENGTH
        ? `${rawPrompt.slice(0, MAX_BUILDER_PROMPT_LENGTH).trimEnd()}\n`
        : rawPrompt.trim();

    if (ideaId) {
      const { data: updated, error: updateError } = await auth.supabase
        .from("project_ideas")
        .update({ builder_prompt: builderPrompt })
        .eq("id", ideaId)
        .select("id")
        .maybeSingle();

      if (updateError) {
        return NextResponse.json(
          {
            builder_prompt: builderPrompt,
            saved: false,
            warning: `Prompt generated, but failed to persist to Supabase: ${updateError.message}`,
          },
          { status: 200 }
        );
      }

      return NextResponse.json(
        {
          builder_prompt: builderPrompt,
          saved: Boolean(updated),
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        builder_prompt: builderPrompt,
        saved: false,
      },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to generate AI builder prompt.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
