import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Service-role Supabase client that bypasses RLS.
 * Strictly server-only — use exclusively for verified cron jobs, public read
 * fallbacks where explicitly intended, or owner-authorized admin operations.
 */
export function createAdminClient(): SupabaseClient<Database> {
  const { url, serviceRoleKey } = getSupabaseAdminEnv();
  return createClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
