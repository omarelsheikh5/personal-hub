import { z } from "zod";

export const projectDifficultySchema = z.enum([
  "Beginner",
  "Intermediate",
  "Advanced",
  "Expert",
]);

export const critiqueVerdictSchema = z.enum([
  "Strong",
  "Promising",
  "Needs Pivot",
  "Saturated",
]);

export const competitorAnalysisSchema = z.object({
  name: z.string().trim().min(1).max(120),
  summary: z.string().trim().min(5).max(600),
  weaknesses: z.array(z.string().trim().min(1).max(300)).min(1).max(8),
  url: z.string().trim().max(500).nullable().optional(),
  strengths: z.array(z.string().trim().min(1).max(300)).max(8).optional(),
});

export const projectRequirementsSchema = z.object({
  problem_statement: z.string().trim().min(5).max(1500).optional(),
  target_audience: z.string().trim().min(3).max(600).optional(),
  mvp_features: z.array(z.string().trim().min(1).max(400)).min(1).max(15),
  nice_to_have: z
    .array(z.string().trim().min(1).max(400))
    .max(15)
    .default([]),
  non_functional: z.array(z.string().trim().min(1).max(400)).min(1).max(15),
});

export const projectSystemDesignSchema = z.object({
  tech_stack: z.array(z.string().trim().min(1).max(120)).min(1).max(20),
  database_overview: z.string().trim().min(10).max(2500),
  api_flow: z.string().trim().min(10).max(2500),
  scaling_and_security: z
    .array(z.string().trim().min(1).max(400))
    .max(15)
    .optional(),
});

export const projectIdeaPayloadSchema = z.object({
  title: z.string().trim().min(2).max(160),
  pitch: z.string().trim().min(10).max(1500),
  problem_statement: z.string().trim().min(10).max(1500),
  target_audience: z.string().trim().min(3).max(600),
  competitive_analysis: z.array(competitorAnalysisSchema).min(1).max(8),
  differentiation: z.string().trim().min(10).max(2000),
  requirements: projectRequirementsSchema,
  system_design: projectSystemDesignSchema,
  mermaid_diagram: z.string().trim().min(10).max(8000),
  difficulty: projectDifficultySchema,
  estimated_build_time: z.string().trim().min(2).max(80),
  portfolio_impact_score: z.number().int().min(1).max(10),
  is_recommended: z.boolean().default(false),
  recommendation_reason: z.string().trim().min(5).max(1000),
  builder_prompt: z.string().trim().max(12000).nullable().optional(),
});

export const projectIdeationResponseSchema = z.object({
  domain: z.string().trim().min(2).max(160),
  executiveSummary: z.string().trim().min(10).max(2000),
  ideas: z.array(projectIdeaPayloadSchema).min(3).max(5),
});

export const customIdeaCritiqueResponseSchema = z.object({
  originalIdea: z.string().trim().min(5).max(3000),
  verdict: critiqueVerdictSchema,
  viabilityScore: z.number().int().min(1).max(100),
  strengths: z.array(z.string().trim().min(1).max(400)).min(1).max(10),
  blindSpotsAndRisks: z.array(z.string().trim().min(1).max(400)).min(1).max(10),
  competitiveAnalysis: z.array(competitorAnalysisSchema).min(1).max(8),
  differentiationStrategy: z.string().trim().min(10).max(2000),
  refinedIdea: projectIdeaPayloadSchema,
});

export const projectIdeateRequestSchema = z.object({
  domain: z
    .string()
    .trim()
    .min(2, "Enter a domain or topic (e.g., FinTech, EdTech, DevTools)")
    .max(160),
  skillLevel: projectDifficultySchema.optional(),
  preferredTechStack: z.string().trim().max(400).optional(),
  targetTimeline: z.string().trim().max(100).optional(),
  count: z.number().int().min(3).max(5).optional().default(4),
});

export const projectCritiqueRequestSchema = z.object({
  domain: z.string().trim().min(2, "Specify a domain").max(160),
  ideaPitch: z
    .string()
    .trim()
    .min(20, "Describe your project idea in at least 20 characters")
    .max(5000),
  targetAudience: z.string().trim().max(300).optional(),
  constraints: z.string().trim().max(500).optional(),
});

export const projectSaveRequestSchema = projectIdeaPayloadSchema.extend({
  domain: z.string().trim().min(2).max(160),
});

export const projectBuilderPromptRequestSchema = z.object({
  ideaId: z.string().uuid("Invalid project idea ID").optional(),
  domain: z.string().trim().min(2).max(160),
  idea: projectIdeaPayloadSchema,
});

export const projectDeleteRequestSchema = z.object({
  id: z.string().uuid("Invalid project idea ID"),
});

export type ProjectIdeateRequest = z.infer<typeof projectIdeateRequestSchema>;
export type ProjectCritiqueRequest = z.infer<
  typeof projectCritiqueRequestSchema
>;
export type ProjectSaveRequest = z.infer<typeof projectSaveRequestSchema>;
export type ProjectBuilderPromptRequest = z.infer<
  typeof projectBuilderPromptRequestSchema
>;
