import { z } from "zod";
import { isSafeHttpUrl } from "@/lib/utils";

const optionalSafeUrlSchema = z
  .string()
  .trim()
  .max(2048, "URL is too long")
  .optional()
  .nullable()
  .transform((val) => (val === "" ? null : val ?? null))
  .refine((val) => val === null || isSafeHttpUrl(val), {
    message: "Must be a valid http:// or https:// URL",
  });

export const aiTwinPersonaSchema = z.enum(["first_person", "third_person"]);

export const achievementCategorySchema = z.enum([
  "Project",
  "Open Source",
  "Milestone",
  "Certification",
  "Award",
  "Publication",
  "Talk",
  "Other",
]);

export const achievementPlatformSchema = z.enum([
  "manual",
  "github",
  "linkedin",
  "x",
  "youtube",
  "other",
]);

export const skillCategorySchema = z.object({
  category: z.string().trim().min(1, "Category name is required").max(80),
  items: z
    .array(z.string().trim().min(1).max(60))
    .min(1, "Add at least one skill")
    .max(30),
});

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(1, "Full name is required").max(120),
  headline: z.string().trim().min(1, "Headline is required").max(220),
  bio: z.string().trim().max(4000).default(""),
  avatar_url: optionalSafeUrlSchema,
  github_username: z
    .string()
    .trim()
    .max(60)
    .optional()
    .nullable()
    .transform((val) => (val === "" ? null : val ?? null))
    .refine((val) => val === null || /^[a-zA-Z0-9-]+$/.test(val), {
      message: "GitHub username may only contain letters, numbers, and hyphens",
    }),
  linkedin_url: optionalSafeUrlSchema,
  twitter_handle: z
    .string()
    .trim()
    .max(60)
    .optional()
    .nullable()
    .transform((val) => {
      if (!val) return null;
      return val.replace(/^@+/, "");
    }),
  skills: z.array(skillCategorySchema).max(20).default([]),
  ai_twin_persona: aiTwinPersonaSchema.default("first_person"),
});

export const achievementCreateSchema = z.object({
  title: z.string().trim().min(2, "Title is required").max(180),
  description: z.string().trim().min(5, "Description is required").max(3000),
  category: achievementCategorySchema.default("Project"),
  platform: achievementPlatformSchema.default("manual"),
  source_url: optionalSafeUrlSchema,
  external_id: z
    .string()
    .trim()
    .max(200)
    .optional()
    .nullable()
    .transform((val) => (val === "" ? null : val ?? null)),
  tags: z
    .array(z.string().trim().min(1).max(40))
    .max(15)
    .default([]),
  achieved_at: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || !Number.isNaN(Date.parse(val)),
      "Invalid date format"
    ),
  is_featured: z.boolean().default(false),
  sort_order: z.number().int().min(0).max(10000).default(0),
});

export const achievementUpdateSchema = achievementCreateSchema.partial().extend({
  id: z.string().uuid("Invalid achievement ID"),
});

export const achievementDeleteSchema = z.object({
  id: z.string().uuid("Invalid achievement ID"),
});

export const achievementReorderSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().uuid("Invalid achievement ID"),
        sort_order: z.number().int().min(0).max(100000),
      })
    )
    .min(1, "Provide at least one achievement to reorder")
    .max(500),
});

export const socialPostExtractRequestSchema = z
  .object({
    sourceUrl: optionalSafeUrlSchema,
    rawText: z
      .string()
      .trim()
      .max(12000, "Post text is too long")
      .optional()
      .nullable()
      .transform((val) => (val === "" ? null : val ?? null)),
    platformHint: achievementPlatformSchema.optional(),
  })
  .refine(
    (data) =>
      Boolean(data.sourceUrl) ||
      Boolean(data.rawText && data.rawText.trim().length >= 15),
    {
      message:
        "Provide a valid post URL or paste at least 15 characters from your social post.",
    }
  );

export const extractedSocialPostSchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().min(10).max(2000),
  category: achievementCategorySchema,
  platform: achievementPlatformSchema,
  tags: z.array(z.string().trim().min(1).max(40)).max(10),
  achieved_at: z.string().trim().nullable().optional(),
  source_url: optionalSafeUrlSchema,
});

export const githubSyncRequestSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-zA-Z0-9-]+$/, "Invalid GitHub username")
    .optional(),
  includeForks: z.boolean().optional().default(false),
  maxRepos: z.number().int().min(1).max(100).optional().default(30),
});

export const portfolioChatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(4000),
});

export const portfolioChatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Message cannot be empty")
    .max(2000, "Message is too long"),
  history: z.array(portfolioChatMessageSchema).max(20).default([]),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type AchievementCreateInput = z.infer<typeof achievementCreateSchema>;
export type AchievementUpdateInput = z.infer<typeof achievementUpdateSchema>;
export type AchievementReorderRequest = z.infer<
  typeof achievementReorderSchema
>;
export type SocialPostExtractRequest = z.infer<
  typeof socialPostExtractRequestSchema
>;
export type GithubSyncRequest = z.infer<typeof githubSyncRequestSchema>;
export type PortfolioChatRequest = z.infer<typeof portfolioChatRequestSchema>;
