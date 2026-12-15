import { NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { profileUpdateSchema } from "@/lib/validations/portfolio";
import type { ProfileInsert, ProfileUpdate } from "@/types/database";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const { data: profile, error } = await auth.supabase
    .from("profile")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: `Failed to fetch portfolio profile: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ profile: profile ?? null });
}

export async function PUT(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue
          ? `${firstIssue.path.join(".") || "Profile"}: ${firstIssue.message}`
          : "Invalid profile fields.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const { data: existing, error: fetchError } = await auth.supabase
    .from("profile")
    .select("id")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json(
      { error: `Failed to inspect existing profile: ${fetchError.message}` },
      { status: 500 }
    );
  }

  const payload = parsed.data;

  if (existing) {
    const updateData: ProfileUpdate = {
      full_name: payload.full_name,
      headline: payload.headline,
      bio: payload.bio,
      avatar_url: payload.avatar_url,
      github_username: payload.github_username,
      linkedin_url: payload.linkedin_url,
      twitter_handle: payload.twitter_handle,
      skills: payload.skills,
      ai_twin_persona: payload.ai_twin_persona,
    };

    const { data: updated, error: updateError } = await auth.supabase
      .from("profile")
      .update(updateData)
      .eq("id", existing.id)
      .select("*")
      .single();

    if (updateError) {
      return NextResponse.json(
        { error: `Failed to update profile: ${updateError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ profile: updated });
  }

  const insertData: ProfileInsert = {
    full_name: payload.full_name,
    headline: payload.headline,
    bio: payload.bio,
    avatar_url: payload.avatar_url,
    github_username: payload.github_username,
    linkedin_url: payload.linkedin_url,
    twitter_handle: payload.twitter_handle,
    skills: payload.skills,
    ai_twin_persona: payload.ai_twin_persona,
  };

  const { data: created, error: insertError } = await auth.supabase
    .from("profile")
    .insert(insertData)
    .select("*")
    .single();

  if (insertError) {
    return NextResponse.json(
      { error: `Failed to create profile: ${insertError.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ profile: created }, { status: 201 });
}
