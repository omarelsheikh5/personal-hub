import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/env";
import { GEMINI_PRO_MODEL, generateStructuredJson } from "@/lib/gemini";
import {
  projectIdeateRequestSchema,
  projectIdeationResponseSchema,
} from "@/lib/validations/projects";
import type {
  ProjectIdeaPayload,
  ProjectIdeationResponse,
} from "@/types/database";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const IDEATION_SYSTEM_INSTRUCTION = `You are a Principal Software Architect, Staff Engineer, and Startup Product Strategist advising a developer on high-impact portfolio projects.

Your job is to propose deeply researched, technically impressive, genuinely differentiated software project ideas — never generic CRUD clones or toy demos.

CRITICAL OUTPUT RULES:
1. Return ONLY a single valid JSON object matching the requested schema (no markdown fences, no commentary).
2. Generate distinct, concrete project ideas with realistic engineering depth, specific real-world competitors, sharp differentiation angles, actionable requirements, and production-grade system designs.
3. For every idea's "competitive_analysis", cite 2 to 3 REAL existing tools, platforms, or open-source projects in the domain, summarizing what they do and identifying concrete, specific weaknesses or gaps. Only include "url" when you are confident it is a valid https:// URL; otherwise set "url" to null.
4. For every idea's "mermaid_diagram", output clean, syntactically valid Mermaid flowchart code starting with "flowchart TD" or "flowchart LR":
   - Use simple alphanumeric node IDs only (e.g., Client, Gateway, Auth, Worker, DB, Cache).
   - Wrap EVERY node label in double quotes inside its shape brackets, e.g., Client["Next.js Web App"], DB[("PostgreSQL + pgvector")], Queue["Redis Job Queue"].
   - NEVER include markdown fences (\`\`\`), raw HTML tags, or unescaped double quotes inside node labels.
   - Use clean edge labels like: Client -->|"HTTPS JSON"| API
5. Score "portfolio_impact_score" as an integer from 1 to 10 (differentiated realistically across ideas based on architectural depth, visual wow-factor, and hiring-manager signal).
6. Mark EXACTLY ONE idea with "is_recommended": true — the strongest overall starting pick balancing portfolio impact, originality, and execution feasibility — and set "is_recommended": false on all other ideas.
7. Provide a specific "recommendation_reason" for every idea: for the recommended idea explain why it is the #1 Best Starting Pick; for each alternative explain the specific scenario in which a builder should pick it instead.
8. Include both top-level "problem_statement" and "target_audience" AND mirror them inside "requirements.problem_statement" and "requirements.target_audience".`;

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:mermaid)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return (match?.[1] ?? trimmed).trim();
}

function normalizeIdeationResponse(
  raw: ProjectIdeationResponse
): ProjectIdeationResponse {
  const cleanedIdeas: ProjectIdeaPayload[] = raw.ideas.map((idea) => ({
    ...idea,
    mermaid_diagram: stripCodeFences(idea.mermaid_diagram),
    requirements: {
      ...idea.requirements,
      problem_statement:
        idea.problem_statement || idea.requirements.problem_statement,
      target_audience:
        idea.target_audience || idea.requirements.target_audience,
    },
  }));

  // Post-validation safeguard: guarantee EXACTLY ONE idea has is_recommended === true.
  const recommendedIndices = cleanedIdeas
    .map((idea, index) => (idea.is_recommended ? index : -1))
    .filter((index) => index !== -1);

  let chosenIndex = 0;

  if (recommendedIndices.length === 1) {
    chosenIndex = recommendedIndices[0] ?? 0;
  } else if (recommendedIndices.length > 1) {
    chosenIndex = recommendedIndices.reduce((bestIdx, currentIdx) => {
      const bestScore = cleanedIdeas[bestIdx]?.portfolio_impact_score ?? 0;
      const currentScore =
        cleanedIdeas[currentIdx]?.portfolio_impact_score ?? 0;
      return currentScore > bestScore ? currentIdx : bestIdx;
    }, recommendedIndices[0] ?? 0);
  } else {
    chosenIndex = cleanedIdeas.reduce((bestIdx, idea, currentIdx) => {
      const bestScore = cleanedIdeas[bestIdx]?.portfolio_impact_score ?? 0;
      return idea.portfolio_impact_score > bestScore ? currentIdx : bestIdx;
    }, 0);
  }

  const normalizedIdeas = cleanedIdeas.map((idea, index) => ({
    ...idea,
    is_recommended: index === chosenIndex,
  }));

  // Surface the Best Starting Pick first, followed by remaining ideas sorted by impact score.
  normalizedIdeas.sort((a, b) => {
    if (a.is_recommended !== b.is_recommended) {
      return a.is_recommended ? -1 : 1;
    }
    return b.portfolio_impact_score - a.portfolio_impact_score;
  });

  return {
    domain: raw.domain,
    executiveSummary: raw.executiveSummary,
    ideas: normalizedIdeas,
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
          "Gemini API key is not configured. Add GEMINI_API_KEY to .env.local to run project ideation.",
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

  const parsed = projectIdeateRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Invalid ideation parameters.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const { domain, skillLevel, preferredTechStack, targetTimeline, count } =
    parsed.data;

  const prompt = [
    `Generate exactly ${count} distinct, high-impact software engineering project blueprints for the following brief:`,
    `- Target Field / Domain: ${domain}`,
    skillLevel
      ? `- Target Skill Level: ${skillLevel}`
      : `- Target Skill Level: Mix of Intermediate to Expert portfolio-grade projects`,
    preferredTechStack
      ? `- Preferred Tech Stack: ${preferredTechStack}`
      : `- Preferred Tech Stack: Choose the most fitting modern production stack for each idea`,
    targetTimeline
      ? `- Target Build Timeline: ${targetTimeline}`
      : `- Target Build Timeline: Realistic solo-builder timeline (e.g. 2–6 weeks)`,
    ``,
    `Return a JSON object with this EXACT structure:`,
    `{`,
    `  "domain": "${domain}",`,
    `  "executiveSummary": "2–4 sentence strategic overview of opportunities and market gaps in this domain and why the top pick wins.",`,
    `  "ideas": [`,
    `    {`,
    `      "title": "Memorable project name + crisp descriptor",`,
    `      "pitch": "Compelling 1–2 sentence pitch",`,
    `      "problem_statement": "Concrete pain point and why existing workflows fail",`,
    `      "target_audience": "Specific user persona or engineering team segment",`,
    `      "competitive_analysis": [`,
    `        {`,
    `          "name": "Real Existing Product / OSS Tool",`,
    `          "summary": "What it does and who uses it",`,
    `          "weaknesses": ["Concrete limitation 1", "Concrete limitation 2"],`,
    `          "strengths": ["Key strength"],`,
    `          "url": "https://example.com or null"`,
    `        }`,
    `      ],`,
    `      "differentiation": "Clear 'How to Be Different' strategy explaining the unfair advantage and wedge",`,
    `      "requirements": {`,
    `        "problem_statement": "Same concrete problem statement",`,
    `        "target_audience": "Same target audience",`,
    `        "mvp_features": ["4–6 core launch features"],`,
    `        "nice_to_have": ["3–5 phase-2 features"],`,
    `        "non_functional": ["3–5 concrete performance, security, reliability, or UX constraints"]`,
    `      },`,
    `      "system_design": {`,
    `        "tech_stack": ["Specific framework/database/infra items"],`,
    `        "database_overview": "Key tables/collections, relationships, indexing, and storage strategy",`,
    `        "api_flow": "Concrete end-to-end request, auth, processing, and response/streaming flow",`,
    `        "scaling_and_security": ["3–5 concrete scaling, rate-limiting, or security patterns"]`,
    `      },`,
    `      "mermaid_diagram": "flowchart TD\\n  A[\\"Web Client\\"] -->|\\"HTTPS\\"| B[\\"API Layer\\"]\\n  B --> C[(\\"Database\\")]",`,
    `      "difficulty": "Beginner | Intermediate | Advanced | Expert",`,
    `      "estimated_build_time": "e.g. 3–4 weeks",`,
    `      "portfolio_impact_score": 9,`,
    `      "is_recommended": true,`,
    `      "recommendation_reason": "Specific justification for why this is the #1 Best Starting Pick (or when to pick this alternative)"`,
    `    }`,
    `  ]`,
    `}`,
    ``,
    `Ensure ideas array length is exactly ${count}, every competitive_analysis array has 2–3 real competitors, portfolio_impact_score is an integer 1–10, and EXACTLY ONE idea has is_recommended: true.`,
  ].join("\n");

  try {
    const generated = await generateStructuredJson<ProjectIdeationResponse>({
      model: GEMINI_PRO_MODEL,
      systemInstruction: IDEATION_SYSTEM_INSTRUCTION,
      prompt,
      schema: projectIdeationResponseSchema,
      fallbackToFlash: true,
      temperature: 0.55,
    });

    const normalized = normalizeIdeationResponse(generated);
    return NextResponse.json(normalized, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to generate project ideas.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
