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
  url: z.string().trim().max(500).nullable().optional(),
  strengths: z.array(z.string().trim().min(1).max(300)).min(1).max(8),
  weaknesses: z.array(z.string().trim().min(1).max(300)).min(1).max(8),
  marketGap: z.string().trim().min(1).max(500),
});

export const projectRequirementsSchema = z.object({
  functional: z.array(z.string().trim().min(1).max(400)).min(1).max(15),
  nonFunctional: z.array(z.string().trim().min(1).max(400)).min(1).max(15),
  targetUsers: z.array(z.string().trim().min(1).max(200)).min(1).max(10),
  coreFeatures: z.array(z.string().trim().min(1).max(300)).min(1).max(15),
  successMetrics: z.array(z.string().trim().min(1).max(300)).max(10).optional(),
});

export const projectTechStackSchema = z.object({
  frontend: z.array(z.string().trim().min(1).max(100)).default([]),
  backend: z.array(z.string().trim().min(1).max(100)).default([]),
  database: z.array(z.string().trim().min(1).max(100)).default([]),
  aiAndInfra: z.array(z.string().trim().min(1).max(100)).default([]),
});

export const projectSystemDesignSchema = z.object({
  architectureOverview: z.string().trim().min(10).max(3000),
  techStack: projectTechStackSchema,
  dataModel: z.array(z.string().trim().min(1).max(400)).min(1).max(15),
  apiEndpoints: z.array(z.string().trim().min(1).max(400)).min(1).max(20),
  scalingAndSecurity: z.array(z.string().trim().min(1).max(400)).min(1).max(15),
});

export const projectIdeaPayloadSchema = z.object({
  title: z.string().trim().min(2).max(160),
  pitch: z.string().trim().min(10).max(1500),
  competitive_analysis: z.array(competitorAnalysisSchema).min(1).max(8),
  differentiation: z.string().trim().min(10).max(2000),
  requirements: projectRequirementsSchema,
  system_design: projectSystemDesignSchema,
  mermaid_diagram: z.string().trim().min(10).max(8000),
  difficulty: projectDifficultySchema,
  estimated_build_time: z.string().trim().min(2).max(80),
  portfolio_impact_score: z.number().int().min(1).max(100),
  is_recommended: z.boolean().default(false),
  recommendation_reason: z.string().trim().min(5).max(1000),
  builder_prompt: z.string().trim().min(20).max(12000),
});

export const projectIdeationResponseSchema = z.object({
  domain: z.string().trim().min(2).max(160),
  executiveSummary: z.string().trim().min(10).max(2000),
  ideas: z.array(projectIdeaPayloadSchema).min(1).max(5),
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
  skillFocus: z.string().trim().max(400).optional(),
  targetDifficulty: projectDifficultySchema.optional(),
  timeBudget: z.string().trim().max(100).optional(),
  count: z.number().int().min(2).max(4).optional().default(3),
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

export const projectDeleteRequestSchema = z.object({
  id: z.string().uuid("Invalid project idea ID"),
});

export type ProjectIdeateRequest = z.infer<typeof projectIdeateRequestSchema>;
export type ProjectCritiqueRequest = z.infer<
  typeof projectCritiqueRequestSchema
>;
export type ProjectSaveRequest = z.infer<typeof projectSaveRequestSchema>;
