import { NextResponse } from "next/server";
import { verifyCronOrOwnerAuth } from "@/lib/auth";
import { isGeminiConfigured, isSupabaseAdminConfigured } from "@/lib/env";
import { GEMINI_FLASH_MODEL, generateStructuredJson } from "@/lib/gemini";
import { createAdminClient } from "@/lib/supabase/admin";
import { githubSyncRequestSchema } from "@/lib/validations/portfolio";
import type { AchievementInsert, AchievementRow } from "@/types/database";
import {
  fetchGitHubProfileAndRepos,
  fetchGitHubRecentReleases,
  GitHubApiError,
  githubSyncBatchSchema,
  normalizeIsoDate,
  resolveSafeUrl,
  sanitizeTags,
} from "@/app/api/portfolio/_lib/github";

export const dynamic = "force-dynamic";

interface SyncCandidate {
  external_id: string;
  kind: "repo" | "release";
  name: string;
  description: string;
  language: string | null;
  topics: string[];
  stars?: number;
  tag_name?: string;
  html_url: string;
  event_at: string;
}

async function executeGitHubSync(
  request: Request,
  trigger: "cron" | "manual"
): Promise<NextResponse> {
  const auth = await verifyCronOrOwnerAuth(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase admin credentials (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) are not configured.",
      },
      { status: 503 }
    );
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured. Add it to your environment to run GitHub sync.",
      },
      { status: 503 }
    );
  }

  let parsedOptions = {
    username: undefined as string | undefined,
    includeForks: false,
    maxRepos: 30,
  };

  if (trigger === "manual") {
    try {
      const text = await request.text();
      if (text.trim().length > 0) {
        const parsed = githubSyncRequestSchema.safeParse(JSON.parse(text));
        if (!parsed.success) {
          return NextResponse.json(
            {
              error:
                parsed.error.issues[0]?.message ??
                "Invalid GitHub sync options.",
            },
            { status: 400 }
          );
        }
        parsedOptions = {
          username: parsed.data.username,
          includeForks: parsed.data.includeForks,
          maxRepos: parsed.data.maxRepos,
        };
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }
  }

  const admin = createAdminClient();

  const { data: profile, error: profileError } = await admin
    .from("profile")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (profileError) {
    return NextResponse.json(
      { error: `Failed to read profile: ${profileError.message}` },
      { status: 500 }
    );
  }

  const githubUsername =
    parsedOptions.username ?? profile?.github_username?.trim() ?? null;

  if (!githubUsername) {
    return NextResponse.json(
      {
        error:
          "No GitHub username configured in your portfolio profile. Save a GitHub username first.",
      },
      { status: 400 }
    );
  }

  const { data: existingRows, error: existingError } = await admin
    .from("achievements")
    .select("external_id")
    .not("external_id", "is", null);

  if (existingError) {
    return NextResponse.json(
      {
        error: `Failed to read existing synced items: ${existingError.message}`,
      },
      { status: 500 }
    );
  }

  const existingExternalIds = new Set<string>(
    (existingRows ?? [])
      .map((row) => row.external_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0)
  );

  let repos;
  let releases;
  try {
    const fetched = await fetchGitHubProfileAndRepos(githubUsername, {
      maxRepos: parsedOptions.maxRepos,
      includeForks: parsedOptions.includeForks,
    });
    repos = fetched.repos;
    releases = await fetchGitHubRecentReleases(githubUsername, repos, {
      maxReposToCheck: 8,
      sinceIso: profile?.last_synced_at ?? null,
    });
  } catch (err) {
    if (err instanceof GitHubApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Failed to fetch GitHub activity: ${err.message}`
            : "Failed to fetch GitHub activity.",
      },
      { status: 502 }
    );
  }

  const lastSyncedMs = profile?.last_synced_at
    ? Date.parse(profile.last_synced_at)
    : null;
  const hasValidLastSync =
    lastSyncedMs !== null && !Number.isNaN(lastSyncedMs);

  const allCandidates: SyncCandidate[] = [];

  for (const rel of releases) {
    const externalId = `github:release:${rel.id}`;
    if (existingExternalIds.has(externalId)) continue;
    allCandidates.push({
      external_id: externalId,
      kind: "release",
      name: `${rel.repo_name} ${rel.name || rel.tag_name}`.trim(),
      description: (rel.body ?? "").slice(0, 600),
      language: rel.repo_language,
      topics: rel.repo_topics.slice(0, 8),
      tag_name: rel.tag_name,
      html_url: rel.html_url,
      event_at: rel.published_at ?? rel.created_at,
    });
  }

  for (const repo of repos) {
    const externalId = `github:repo:${repo.id}`;
    if (existingExternalIds.has(externalId)) continue;
    allCandidates.push({
      external_id: externalId,
      kind: "repo",
      name: repo.name,
      description: repo.description ?? "",
      language: repo.language,
      topics: repo.topics.slice(0, 8),
      stars: repo.stargazers_count,
      html_url: repo.html_url,
      event_at: repo.pushed_at ?? repo.updated_at ?? repo.created_at,
    });
  }

  // Prioritize items updated since last_synced_at; on first run or manual sync
  // also include top recent unsynced repos/releases so nothing is missed.
  const recentCandidates = hasValidLastSync
    ? allCandidates.filter((item) => {
        const ts = Date.parse(item.event_at);
        return !Number.isNaN(ts) && ts > lastSyncedMs;
      })
    : allCandidates;

  const selectedCandidates = (
    recentCandidates.length > 0
      ? recentCandidates
      : trigger === "manual"
        ? allCandidates
        : []
  ).slice(0, 12);

  const nowIso = new Date().toISOString();

  if (selectedCandidates.length === 0) {
    if (profile) {
      await admin
        .from("profile")
        .update({ last_synced_at: nowIso })
        .eq("id", profile.id);
    }

    return NextResponse.json({
      syncedCount: 0,
      skippedExistingCount: existingExternalIds.size,
      syncedAchievements: [],
      lastSyncedAt: nowIso,
      authMethod: auth.method,
      message: "Portfolio is already up to date with GitHub.",
    });
  }

  const candidateByExternalId = new Map<string, SyncCandidate>(
    selectedCandidates.map((item) => [item.external_id, item])
  );

  const systemInstruction = `You transform new GitHub repositories and releases into crisp, portfolio-worthy Achievement cards in JSON.
Rules:
1. Only include meaningful projects, open-source contributions, or release milestones. Skip empty scratch/test repos if they have no substance.
2. For each item, copy "external_id" VERBATIM from the input (e.g., "github:repo:123" or "github:release:456").
3. Write a clean "title" and a concise 2-3 sentence "description" strictly grounded in the provided repository/release metadata.
4. Set "category" strictly to one of: "Project", "Open Source", "Milestone" (use "Milestone" for releases, "Project" or "Open Source" for repos).
5. Extract up to 6 concise "tags" from language, topics, and description.
6. Keep "achieved_at" aligned with the input "event_at" ISO date and "source_url" equal to "html_url".
Return ONLY valid JSON matching the schema.`;

  let synthesized;
  try {
    synthesized = await generateStructuredJson({
      model: GEMINI_FLASH_MODEL,
      systemInstruction,
      prompt: `Convert these newly detected GitHub items for @${githubUsername} into structured Achievement cards:\n\n${JSON.stringify(
        selectedCandidates,
        null,
        2
      )}`,
      schema: githubSyncBatchSchema,
      temperature: 0.3,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `AI synthesis failed during GitHub sync: ${err.message}`
            : "AI synthesis failed during GitHub sync.",
      },
      { status: 502 }
    );
  }

  const seenIds = new Set<string>();
  const rowsToUpsert: AchievementInsert[] = [];

  for (const item of synthesized.achievements) {
    const candidate = candidateByExternalId.get(item.external_id);
    if (!candidate || seenIds.has(item.external_id)) continue;
    seenIds.add(item.external_id);

    rowsToUpsert.push({
      title: item.title,
      description: item.description,
      category: item.category,
      platform: "github",
      source_url: resolveSafeUrl(item.source_url, candidate.html_url),
      external_id: item.external_id,
      tags: sanitizeTags(
        item.tags.length > 0
          ? item.tags
          : [
              ...(candidate.language ? [candidate.language] : []),
              ...candidate.topics.slice(0, 5),
            ]
      ),
      achieved_at: normalizeIsoDate(item.achieved_at, candidate.event_at),
      is_featured: false,
      sort_order: 0,
    });
  }

  let upsertedAchievements: AchievementRow[] = [];
  if (rowsToUpsert.length > 0) {
    const { data: upserted, error: upsertError } = await admin
      .from("achievements")
      .upsert(rowsToUpsert, { onConflict: "external_id" })
      .select("*");

    if (upsertError) {
      return NextResponse.json(
        { error: `Failed to save synced achievements: ${upsertError.message}` },
        { status: 500 }
      );
    }
    upsertedAchievements = upserted ?? [];
  }

  if (profile) {
    const { error: syncTimestampError } = await admin
      .from("profile")
      .update({ last_synced_at: nowIso })
      .eq("id", profile.id);

    if (syncTimestampError) {
      return NextResponse.json(
        {
          error: `Synced ${upsertedAchievements.length} items, but failed to update last_synced_at: ${syncTimestampError.message}`,
        },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({
    syncedCount: upsertedAchievements.length,
    skippedExistingCount: existingExternalIds.size,
    syncedAchievements: upsertedAchievements,
    lastSyncedAt: nowIso,
    authMethod: auth.method,
    message:
      upsertedAchievements.length > 0
        ? `Synced ${upsertedAchievements.length} new GitHub achievement${
            upsertedAchievements.length === 1 ? "" : "s"
          }.`
        : "Checked recent GitHub activity; no new portfolio-worthy items found.",
  });
}

export async function GET(request: Request) {
  return executeGitHubSync(request, "cron");
}

export async function POST(request: Request) {
  return executeGitHubSync(request, "manual");
}
