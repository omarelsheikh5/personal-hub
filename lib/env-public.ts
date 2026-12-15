import { z } from "zod";

const publicSupabaseSchema = z.object({
  url: z.string().url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL"),
  anonKey: z.string().min(1, "NEXT_PUBLIC_SUPABASE_ANON_KEY is required"),
});

export interface PublicSupabaseEnv {
  url: string;
  anonKey: string;
}

/**
 * Checks whether the public Supabase credentials are present and minimally valid.
 * Safe to invoke at build time and in both client and server contexts.
 */
export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return publicSupabaseSchema.safeParse({ url, anonKey }).success;
}

/**
 * Lazily validates and returns the public Supabase URL and anon key.
 * Throws only at runtime when called without valid configuration.
 */
export function getPublicSupabaseEnv(): PublicSupabaseEnv {
  const parsed = publicSupabaseSchema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(
      `Missing or invalid public Supabase environment variables (${issues}). Check .env.local against .env.example.`
    );
  }

  return parsed.data;
}
