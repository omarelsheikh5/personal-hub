import "server-only";
import { createHash, timingSafeEqual } from "crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { isOwnerEmail } from "@/lib/auth-edge";
import { getOptionalCronSecret, isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export { isOwnerEmail };

export interface OwnerSession {
  user: User;
  supabase: SupabaseClient<Database>;
}

export type RequireOwnerResult =
  | { ok: true; user: User; supabase: SupabaseClient<Database> }
  | { ok: false; response: NextResponse };

export type CronOrOwnerAuthResult =
  | { ok: true; method: "cron" }
  | { ok: true; method: "owner"; user: User; supabase: SupabaseClient<Database> }
  | { ok: false; response: NextResponse };

/**
 * Returns the active owner session or null if unauthenticated, unauthorized,
 * or if Supabase is not configured yet.
 */
export async function getOwnerSession(): Promise<OwnerSession | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user || !isOwnerEmail(user.email)) {
    return null;
  }

  return { user, supabase };
}

/**
 * Route Handler guard enforcing Layer 3 single-owner authentication.
 * Returns `{ ok: true, user, supabase }` or a ready-to-return 401/403/503 NextResponse.
 */
export async function requireOwnerSession(): Promise<RequireOwnerResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Supabase is not configured. Check your environment variables." },
        { status: 503 }
      ),
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    };
  }

  if (!isOwnerEmail(user.email)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden: single-owner access only." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user, supabase };
}

/**
 * Server Action guard returning an authenticated owner session or throwing an Error.
 */
export async function requireOwnerAction(): Promise<OwnerSession> {
  const session = await getOwnerSession();
  if (!session) {
    throw new Error("Unauthorized: owner sign-in required.");
  }
  return session;
}

function constantTimeTokenMatch(provided: string, expected: string): boolean {
  const providedDigest = createHash("sha256").update(provided).digest();
  const expectedDigest = createHash("sha256").update(expected).digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

/**
 * Authenticates either Vercel Cron (`Authorization: Bearer <CRON_SECRET>`)
 * using constant-time comparison, OR an authenticated owner browser session.
 */
export async function verifyCronOrOwnerAuth(
  request: Request
): Promise<CronOrOwnerAuthResult> {
  const authHeader = request.headers.get("authorization");
  const cronSecret = getOptionalCronSecret();

  if (authHeader && cronSecret) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match?.[1] && constantTimeTokenMatch(match[1], cronSecret)) {
      return { ok: true, method: "cron" };
    }
  }

  const ownerSession = await getOwnerSession();
  if (ownerSession) {
    return {
      ok: true,
      method: "owner",
      user: ownerSession.user,
      supabase: ownerSession.supabase,
    };
  }

  return {
    ok: false,
    response: NextResponse.json(
      { error: "Unauthorized: valid cron secret or owner session required." },
      { status: 401 }
    ),
  };
}
