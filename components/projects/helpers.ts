import type {
  CompetitorAnalysis,
  CritiqueVerdict,
  ProjectDifficulty,
  ProjectIdeaPayload,
  ProjectIdeaRow,
  ProjectRequirements,
  ProjectSystemDesign,
} from "@/types/database";

export const STARTER_DOMAINS = [
  "AI Developer Tools",
  "EdTech & Study Tech",
  "FinTech Analytics",
  "Climate / Energy Tech",
  "Healthcare & BioTech",
  "Cybersecurity & Privacy",
] as const;

export const DIFFICULTY_OPTIONS: readonly ProjectDifficulty[] = [
  "Beginner",
  "Intermediate",
  "Advanced",
  "Expert",
] as const;

export const TIMELINE_PRESETS = [
  "1–2 weeks",
  "2–4 weeks",
  "1–2 months",
  "2–3 months",
] as const;

export function isProjectDifficulty(
  value: string | null | undefined
): value is ProjectDifficulty {
  return (
    value === "Beginner" ||
    value === "Intermediate" ||
    value === "Advanced" ||
    value === "Expert"
  );
}

export function getDifficultyBadgeClasses(
  difficulty: string | null | undefined
): string {
  switch (difficulty) {
    case "Beginner":
      return "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
    case "Intermediate":
      return "border-sky-500/35 bg-sky-500/15 text-sky-700 dark:text-sky-300";
    case "Advanced":
      return "border-indigo-500/40 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300";
    case "Expert":
      return "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300";
    default:
      return "border-border bg-secondary text-secondary-foreground";
  }
}

export function getVerdictStyles(verdict: CritiqueVerdict): {
  badgeClass: string;
  ringClass: string;
  barClass: string;
  summary: string;
} {
  switch (verdict) {
    case "Strong":
      return {
        badgeClass:
          "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
        ringClass: "border-emerald-500/40 bg-emerald-500/5",
        barClass: "bg-emerald-500",
        summary: "High-conviction wedge with clear technical differentiation.",
      };
    case "Promising":
      return {
        badgeClass:
          "border-indigo-500/40 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
        ringClass: "border-indigo-500/40 bg-indigo-500/5",
        barClass: "bg-indigo-500",
        summary: "Strong foundation that benefits from sharper positioning.",
      };
    case "Needs Pivot":
      return {
        badgeClass:
          "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300",
        ringClass: "border-amber-500/40 bg-amber-500/5",
        barClass: "bg-amber-500",
        summary:
          "Core insight has potential, but scope or wedge needs realignment.",
      };
    case "Saturated":
      return {
        badgeClass:
          "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300",
        ringClass: "border-rose-500/40 bg-rose-500/5",
        barClass: "bg-rose-500",
        summary:
          "Crowded space — adopt the refined niche wedge below to stand out.",
      };
  }
}

export function getImpactScoreMeta(score: number | null | undefined): {
  clamped: number;
  label: string;
  fillClass: string;
  textClass: string;
} {
  const numeric = typeof score === "number" && Number.isFinite(score) ? score : 7;
  const clamped = Math.min(10, Math.max(1, Math.round(numeric)));

  if (clamped >= 9) {
    return {
      clamped,
      label: "Standout Flagship",
      fillClass: "bg-emerald-500",
      textClass: "text-emerald-600 dark:text-emerald-300",
    };
  }
  if (clamped >= 7) {
    return {
      clamped,
      label: "High Portfolio Signal",
      fillClass: "bg-indigo-500",
      textClass: "text-indigo-600 dark:text-indigo-300",
    };
  }
  if (clamped >= 5) {
    return {
      clamped,
      label: "Solid Engineering Build",
      fillClass: "bg-sky-500",
      textClass: "text-sky-600 dark:text-sky-300",
    };
  }
  return {
    clamped,
    label: "Starter Prototype",
    fillClass: "bg-amber-500",
    textClass: "text-amber-600 dark:text-amber-300",
  };
}

/**
 * Converts a persisted Supabase `project_ideas` row back into a schema-valid
 * `ProjectIdeaPayload` so saved blueprints can be inspected identically and fed
 * cleanly into `/api/projects/builder-prompt`.
 */
export function rowToIdeaPayload(row: ProjectIdeaRow): ProjectIdeaPayload {
  const rawReq = (row.requirements ?? {}) as Partial<ProjectRequirements>;
  const rawDesign = (row.system_design ?? {}) as Partial<ProjectSystemDesign>;
  const rawCompetitors = Array.isArray(row.competitive_analysis)
    ? row.competitive_analysis
    : [];

  const problemStatement =
    rawReq.problem_statement && rawReq.problem_statement.trim().length >= 10
      ? rawReq.problem_statement.trim()
      : row.pitch.trim().length >= 10
        ? row.pitch.trim()
        : `Addresses core workflow bottlenecks in ${row.domain}.`;

  const targetAudience =
    rawReq.target_audience && rawReq.target_audience.trim().length >= 3
      ? rawReq.target_audience.trim()
      : `Developers and practitioners in ${row.domain}`;

  const competitors: CompetitorAnalysis[] =
    rawCompetitors.length > 0
      ? rawCompetitors
      : [
          {
            name: "Existing Manual Workflows",
            summary: `General-purpose tools currently used across ${row.domain}.`,
            weaknesses: ["Fragmented developer experience and limited automation"],
          },
        ];

  const mvpFeatures =
    Array.isArray(rawReq.mvp_features) && rawReq.mvp_features.length > 0
      ? rawReq.mvp_features
      : ["Core domain workflow implementation"];

  const niceToHave = Array.isArray(rawReq.nice_to_have)
    ? rawReq.nice_to_have
    : [];

  const nonFunctional =
    Array.isArray(rawReq.non_functional) && rawReq.non_functional.length > 0
      ? rawReq.non_functional
      : ["Low-latency responses, strict input validation, and accessible UX"];

  const techStack =
    Array.isArray(rawDesign.tech_stack) && rawDesign.tech_stack.length > 0
      ? rawDesign.tech_stack
      : ["TypeScript", "Next.js", "PostgreSQL"];

  const databaseOverview =
    rawDesign.database_overview &&
    rawDesign.database_overview.trim().length >= 10
      ? rawDesign.database_overview.trim()
      : "Relational PostgreSQL schema storing core domain entities with indexed queries.";

  const apiFlow =
    rawDesign.api_flow && rawDesign.api_flow.trim().length >= 10
      ? rawDesign.api_flow.trim()
      : "Authenticated HTTPS JSON endpoints validating inputs and coordinating persistence.";

  const mermaidDiagram =
    row.mermaid_diagram && row.mermaid_diagram.trim().length >= 10
      ? row.mermaid_diagram.trim()
      : 'flowchart TD\n  Client["Web Client"] --> API["Application API"]\n  API --> DB[("PostgreSQL")]';

  const difficulty: ProjectDifficulty = isProjectDifficulty(row.difficulty)
    ? row.difficulty
    : "Intermediate";

  const score =
    typeof row.portfolio_impact_score === "number" &&
    row.portfolio_impact_score >= 1 &&
    row.portfolio_impact_score <= 10
      ? Math.round(row.portfolio_impact_score)
      : 8;

  const recommendationReason =
    row.recommendation_reason && row.recommendation_reason.trim().length >= 5
      ? row.recommendation_reason.trim()
      : "Saved project architecture blueprint from your Project Architect library.";

  return {
    title: row.title,
    pitch: row.pitch,
    problem_statement: problemStatement,
    target_audience: targetAudience,
    competitive_analysis: competitors,
    differentiation: row.differentiation,
    requirements: {
      problem_statement: problemStatement,
      target_audience: targetAudience,
      mvp_features: mvpFeatures,
      nice_to_have: niceToHave,
      non_functional: nonFunctional,
    },
    system_design: {
      tech_stack: techStack,
      database_overview: databaseOverview,
      api_flow: apiFlow,
      scaling_and_security: rawDesign.scaling_and_security,
    },
    mermaid_diagram: mermaidDiagram,
    difficulty,
    estimated_build_time: row.estimated_build_time?.trim() || "2–4 weeks",
    portfolio_impact_score: score,
    is_recommended: row.is_recommended,
    recommendation_reason: recommendationReason,
    builder_prompt: row.builder_prompt,
  };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to manual textarea fallback.
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function extractApiError(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    if (typeof data.error === "string" && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // Ignore non-JSON body.
  }
  return `${fallback} (HTTP ${response.status})`;
}
