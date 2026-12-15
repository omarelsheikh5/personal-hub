import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/env";
import { GEMINI_PRO_MODEL, generateStructuredJson } from "@/lib/gemini";
import {
  customIdeaCritiqueResponseSchema,
  projectCritiqueRequestSchema,
} from "@/lib/validations/projects";
import type { CustomIdeaCritiquePayload } from "@/types/database";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CRITIQUE_SYSTEM_INSTRUCTION = `You are a brutally honest, constructive Staff Engineer, Technical Founder, and Hiring Committee Reviewer.

Your job is to stress-test a developer's raw project pitch, expose market/technical blind spots, benchmark it against real competitors, and transform it into an upgraded, portfolio-defining architectural blueprint.

CRITICAL OUTPUT RULES:
1. Return ONLY a single valid JSON object matching the exact requested schema (no markdown fences, no commentary).
2. Be candid and grounded — avoid empty praise. Calibrate "verdict" ("Strong" | "Promising" | "Needs Pivot" | "Saturated") honestly with "viabilityScore" (integer 1–100):
   - Strong: 80–100
   - Promising: 60–79
   - Needs Pivot: 35–59
   - Saturated: 1–34
3. Cite 2 to 4 REAL existing competitors/tools in "competitiveAnalysis" (and inside "refinedIdea.competitive_analysis") with accurate summaries and concrete weaknesses. Use valid https:// URLs only when certain, otherwise null.
4. Build a complete upgraded "refinedIdea" that resolves the identified blind spots and includes:
   - Concrete MVP features, nice-to-have roadmap, and non-functional requirements
   - Production-ready system_design (tech_stack, database_overview, api_flow, scaling_and_security)
   - Valid Mermaid "flowchart TD" or "flowchart LR" diagram using simple alphanumeric node IDs and double-quoted labels (e.g., Client["Web Client"], DB[("PostgreSQL")]) — NEVER include markdown fences, HTML tags, or unescaped double quotes inside labels.
   - Realistic integer "portfolio_impact_score" from 1 to 10
   - "is_recommended": true and a crisp "recommendation_reason" explaining why this upgraded version significantly outperforms the original pitch.`;

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:mermaid)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return (match?.[1] ?? trimmed).trim();
}

function normalizeCritiqueResponse(
  raw: CustomIdeaCritiquePayload
): CustomIdeaCritiquePayload {
  return {
    ...raw,
    refinedIdea: {
      ...raw.refinedIdea,
      is_recommended: true,
      mermaid_diagram: stripCodeFences(raw.refinedIdea.mermaid_diagram),
      requirements: {
        ...raw.refinedIdea.requirements,
        problem_statement:
          raw.refinedIdea.problem_statement ||
          raw.refinedIdea.requirements.problem_statement,
        target_audience:
          raw.refinedIdea.target_audience ||
          raw.refinedIdea.requirements.target_audience,
      },
    },
  };
}

export async function POST(request: NextRequest) {
  const auth = await requireOwnerSession();
  if (!auth.ok) {
    return auth.response;
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "Gemini API key is not configured. Add GEMINI_API_KEY to .env.local to critique ideas.",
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

  const parsed = projectCritiqueRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Invalid critique request payload.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const { domain, ideaPitch, targetAudience, constraints } = parsed.data;

  const prompt = [
    `Critique and upgrade the following developer project idea:`,
    `- Domain: ${domain}`,
    `- User's Rough Idea Pitch: ${ideaPitch}`,
    targetAudience ? `- Intended Target Audience: ${targetAudience}` : "",
    constraints ? `- Technical / Time / Resource Constraints: ${constraints}` : "",
    ``,
    `Return a single JSON object matching this EXACT structure:`,
    `{`,
    `  "originalIdea": "Concise 1–2 sentence restatement of the submitted idea",`,
    `  "verdict": "Strong | Promising | Needs Pivot | Saturated",`,
    `  "viabilityScore": 74,`,
    `  "strengths": ["3–5 genuine strengths of the idea"],`,
    `  "blindSpotsAndRisks": ["3–6 candid market, UX, architectural, or scope risks"],`,
    `  "competitiveAnalysis": [`,
    `    {`,
    `      "name": "Real Competitor Name",`,
    `      "summary": "What they do today",`,
    `      "weaknesses": ["Concrete weakness 1", "Concrete weakness 2"],`,
    `      "strengths": ["Notable strength"],`,
    `      "url": "https://example.com or null"`,
    `    }`,
    `  ],`,
    `  "differentiationStrategy": "Concrete positioning, wedge, and product pivot strategy to stand out",`,
    `  "refinedIdea": {`,
    `    "title": "Upgraded high-impact project title",`,
    `    "pitch": "Sharper 1–2 sentence pitch reflecting the critique upgrades",`,
    `    "problem_statement": "Well-defined problem solved by the upgraded version",`,
    `    "target_audience": "Focused target user persona",`,
    `    "competitive_analysis": [/* 2–3 real competitors */],`,
    `    "differentiation": "How this refined architecture beats incumbents",`,
    `    "requirements": {`,
    `      "problem_statement": "Same concrete problem statement",`,
    `      "target_audience": "Same target audience",`,
    `      "mvp_features": ["4–6 scoped MVP features"],`,
    `      "nice_to_have": ["3–5 follow-up features"],`,
    `      "non_functional": ["3–5 concrete performance/security/UX requirements"]`,
    `    },`,
    `    "system_design": {`,
    `      "tech_stack": ["Specific modern technologies"],`,
    `      "database_overview": "Core schema, relationships, indexing, storage",`,
    `      "api_flow": "End-to-end request/response/async data flow",`,
    `      "scaling_and_security": ["3–5 security and scaling practices"]`,
    `    },`,
    `    "mermaid_diagram": "flowchart TD\\n  User[\\"Client App\\"] -->|\\"HTTPS\\"| API[\\"Backend API\\"]\\n  API --> DB[(\\"Database\\")]",`,
    `    "difficulty": "Beginner | Intermediate | Advanced | Expert",`,
    `    "estimated_build_time": "e.g. 3–4 weeks",`,
    `    "portfolio_impact_score": 8,`,
    `    "is_recommended": true,`,
    `    "recommendation_reason": "Why this refined blueprint fixes the original blind spots and maximizes portfolio signal"`,
    `  }`,
    `}`,
  ]
    .filter((line) => line !== "")
    .join("\n");

  try {
    const critique = await generateStructuredJson<CustomIdeaCritiquePayload>({
      model: GEMINI_PRO_MODEL,
      systemInstruction: CRITIQUE_SYSTEM_INSTRUCTION,
      prompt,
      schema: customIdeaCritiqueResponseSchema,
      fallbackToFlash: true,
      temperature: 0.45,
    });

    const normalized = normalizeCritiqueResponse(critique);
    return NextResponse.json(normalized, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to critique project idea.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
