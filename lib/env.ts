import "server-only";
import { z } from "zod";
import {
  getPublicSupabaseEnv,
  isSupabaseConfigured,
  type PublicSupabaseEnv,
} from "@/lib/env-public";

export { getPublicSupabaseEnv, isSupabaseConfigured, type PublicSupabaseEnv };

const supabaseAdminSchema = z.object({
  url: z.string().url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL"),
  serviceRoleKey: z
    .string()
    .min(1, "SUPABASE_SERVICE_ROLE_KEY is required for admin operations"),
});

const geminiKeySchema = z
  .string()
  .min(1, "GEMINI_API_KEY is required for AI features");

const ownerEmailSchema = z
  .string()
  .trim()
  .email("OWNER_EMAIL must be a valid email address");

const cronSecretSchema = z
  .string()
  .min(16, "CRON_SECRET must be at least 16 characters");

export interface SupabaseAdminEnv {
  url: string;
  serviceRoleKey: string;
}

export function getSupabaseAdminEnv(): SupabaseAdminEnv {
  const parsed = supabaseAdminSchema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(
      `Missing or invalid Supabase admin environment variables (${issues}).`
    );
  }

  return parsed.data;
}

export function isSupabaseAdminConfigured(): boolean {
  return supabaseAdminSchema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  }).success;
}

export function getGeminiApiKey(): string {
  const parsed = geminiKeySchema.safeParse(process.env.GEMINI_API_KEY);
  if (!parsed.success) {
    throw new Error(
      "GEMINI_API_KEY is missing. Set it in .env.local or your deployment environment."
    );
  }
  return parsed.data;
}

export function isGeminiConfigured(): boolean {
  return geminiKeySchema.safeParse(process.env.GEMINI_API_KEY).success;
}

export function getOwnerEmail(): string {
  const parsed = ownerEmailSchema.safeParse(process.env.OWNER_EMAIL);
  if (!parsed.success) {
    throw new Error(
      "OWNER_EMAIL is missing or invalid. Set it in .env.local to enable owner authentication."
    );
  }
  return parsed.data.toLowerCase();
}

export function getOptionalOwnerEmail(): string | null {
  const parsed = ownerEmailSchema.safeParse(process.env.OWNER_EMAIL);
  return parsed.success ? parsed.data.toLowerCase() : null;
}

export function getCronSecret(): string {
  const parsed = cronSecretSchema.safeParse(process.env.CRON_SECRET);
  if (!parsed.success) {
    throw new Error(
      "CRON_SECRET is missing or too short (minimum 16 characters)."
    );
  }
  return parsed.data;
}

export function getOptionalCronSecret(): string | null {
  const raw = process.env.CRON_SECRET?.trim();
  return raw && raw.length >= 16 ? raw : null;
}

export function getGithubToken(): string | undefined {
  const token = process.env.GITHUB_TOKEN?.trim();
  return token && token.length > 0 ? token : undefined;
}
