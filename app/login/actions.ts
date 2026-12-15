"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isOwnerEmail } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export interface LoginActionState {
  error: string | null;
}

const loginCredentialsSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
  next: z.string().optional(),
});

function sanitizeNextPath(nextPath: string | null | undefined): string {
  if (!nextPath) return "/dashboard";
  const trimmed = nextPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/dashboard";
  }
  return trimmed;
}

export async function signInWithPasswordAction(
  _prevState: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        "Supabase environment variables are not configured yet. Add them to .env.local first.",
    };
  }

  const parsed = loginCredentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid login input.",
    };
  }

  const { email, password, next } = parsed.data;

  // Reject non-owner email upfront before issuing credentials to Supabase.
  if (!isOwnerEmail(email)) {
    return {
      error:
        "Access denied. This dashboard is restricted to the configured owner account.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return {
      error: "Invalid email or password. Please verify your credentials.",
    };
  }

  if (!isOwnerEmail(data.user.email)) {
    await supabase.auth.signOut();
    return {
      error:
        "Access denied. Signed out because this account does not match OWNER_EMAIL.",
    };
  }

  redirect(sanitizeNextPath(next));
}

export async function signInWithGithubAction(formData: FormData): Promise<void> {
  const nextPath = sanitizeNextPath(
    typeof formData.get("next") === "string"
      ? (formData.get("next") as string)
      : undefined
  );

  if (!isSupabaseConfigured()) {
    redirect("/login?error=config");
  }

  const headerList = headers();
  const originHeader = headerList.get("origin");
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  const origin =
    originHeader ?? (host ? `${proto}://${host}` : "http://localhost:3000");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
    },
  });

  if (error || !data.url) {
    redirect("/login?error=auth_failed");
  }

  redirect(data.url);
}

export async function signOutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
