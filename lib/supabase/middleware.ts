import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import {
  getPublicSupabaseEnv,
  isSupabaseConfigured,
} from "@/lib/env-public";
import type { Database } from "@/types/database";

export interface MiddlewareSessionResult {
  supabase: SupabaseClient<Database> | null;
  user: User | null;
  response: NextResponse;
}

export async function updateSession(
  request: NextRequest
): Promise<MiddlewareSessionResult> {
  let response = NextResponse.next({
    request,
  });

  if (!isSupabaseConfigured()) {
    return {
      supabase: null,
      user: null,
      response,
    };
  }

  const { url, anonKey } = getPublicSupabaseEnv();

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return {
    supabase,
    user,
    response,
  };
}
