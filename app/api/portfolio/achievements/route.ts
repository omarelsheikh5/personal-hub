import { NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import {
  achievementCreateSchema,
  achievementDeleteSchema,
  achievementReorderSchema,
  achievementUpdateSchema,
} from "@/lib/validations/portfolio";
import type { AchievementInsert, AchievementUpdate } from "@/types/database";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const { data: achievements, error } = await auth.supabase
    .from("achievements")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("achieved_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: `Failed to fetch achievements: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ achievements: achievements ?? [] });
}

export async function POST(request: Request) {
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

  const parsed = achievementCreateSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue
          ? `${firstIssue.path.join(".") || "Achievement"}: ${firstIssue.message}`
          : "Invalid achievement fields.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const achievedAtIso = data.achieved_at
    ? new Date(data.achieved_at).toISOString()
    : new Date().toISOString();

  const insertPayload: AchievementInsert = {
    title: data.title,
    description: data.description,
    category: data.category,
    platform: data.platform,
    source_url: data.source_url,
    external_id: data.external_id,
    tags: data.tags,
    achieved_at: achievedAtIso,
    is_featured: data.is_featured,
    sort_order: data.sort_order,
  };

  const { data: created, error } = await auth.supabase
    .from("achievements")
    .insert(insertPayload)
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "An achievement with this external ID already exists." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: `Failed to create achievement: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ achievement: created }, { status: 201 });
}

export async function PATCH(request: Request) {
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

  // Batch reorder branch
  if (
    typeof body === "object" &&
    body !== null &&
    "items" in body &&
    Array.isArray((body as { items?: unknown }).items)
  ) {
    const parsedReorder = achievementReorderSchema.safeParse(body);
    if (!parsedReorder.success) {
      return NextResponse.json(
        {
          error:
            parsedReorder.error.issues[0]?.message ?? "Invalid reorder request.",
          issues: parsedReorder.error.issues,
        },
        { status: 400 }
      );
    }

    const results = await Promise.all(
      parsedReorder.data.items.map((item) =>
        auth.supabase
          .from("achievements")
          .update({ sort_order: item.sort_order })
          .eq("id", item.id)
      )
    );

    const failed = results.find((res) => res.error);
    if (failed?.error) {
      return NextResponse.json(
        { error: `Failed to reorder achievements: ${failed.error.message}` },
        { status: 500 }
      );
    }

    const { data: refreshed, error: refreshError } = await auth.supabase
      .from("achievements")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("achieved_at", { ascending: false });

    if (refreshError) {
      return NextResponse.json(
        {
          error: `Reordered, but failed to refresh list: ${refreshError.message}`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ achievements: refreshed ?? [] });
  }

  // Single achievement update branch
  const parsedUpdate = achievementUpdateSchema.safeParse(body);
  if (!parsedUpdate.success) {
    const firstIssue = parsedUpdate.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue
          ? `${firstIssue.path.join(".") || "Achievement"}: ${firstIssue.message}`
          : "Invalid achievement update payload.",
        issues: parsedUpdate.error.issues,
      },
      { status: 400 }
    );
  }

  const { id, ...fields } = parsedUpdate.data;
  const updatePayload: AchievementUpdate = {};

  if (fields.title !== undefined) updatePayload.title = fields.title;
  if (fields.description !== undefined)
    updatePayload.description = fields.description;
  if (fields.category !== undefined) updatePayload.category = fields.category;
  if (fields.platform !== undefined) updatePayload.platform = fields.platform;
  if (fields.source_url !== undefined)
    updatePayload.source_url = fields.source_url;
  if (fields.external_id !== undefined)
    updatePayload.external_id = fields.external_id;
  if (fields.tags !== undefined) updatePayload.tags = fields.tags;
  if (fields.achieved_at !== undefined) {
    updatePayload.achieved_at = new Date(fields.achieved_at).toISOString();
  }
  if (fields.is_featured !== undefined)
    updatePayload.is_featured = fields.is_featured;
  if (fields.sort_order !== undefined)
    updatePayload.sort_order = fields.sort_order;

  if (Object.keys(updatePayload).length === 0) {
    return NextResponse.json(
      { error: "No fields provided to update." },
      { status: 400 }
    );
  }

  const { data: updated, error } = await auth.supabase
    .from("achievements")
    .update(updatePayload)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "Another achievement already uses that external ID." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: `Failed to update achievement: ${error.message}` },
      { status: 500 }
    );
  }

  if (!updated) {
    return NextResponse.json(
      { error: "Achievement not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ achievement: updated });
}

export async function DELETE(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  let idParam = url.searchParams.get("id");

  if (!idParam) {
    try {
      const body = (await request.json()) as { id?: unknown };
      if (typeof body.id === "string") {
        idParam = body.id;
      }
    } catch {
      // Fall through to validation failure below.
    }
  }

  const parsed = achievementDeleteSchema.safeParse({ id: idParam });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Valid achievement ID is required." },
      { status: 400 }
    );
  }

  const { error } = await auth.supabase
    .from("achievements")
    .delete()
    .eq("id", parsed.data.id);

  if (error) {
    return NextResponse.json(
      { error: `Failed to delete achievement: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ deletedId: parsed.data.id });
}
