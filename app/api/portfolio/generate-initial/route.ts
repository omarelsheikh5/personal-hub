import { NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/env";
import { GEMINI_FLASH_MODEL, generateStructuredJson } from "@/lib/gemini";
import { githubSyncRequestSchema } from "@/lib/validations/portfolio";
import type {
  AchievementInsert,
  ProfileInsert,
  ProfileUpdate,
} from "@/types/database";
import {
  fetchGitHubProfileAndRepos,
  GitHubApiError,
  initialPortfolioGenerationSchema,
  normalizeIsoDate,
  resolveSafeUrl,
  sanitizeTags,
  type GitHubRepo,
} from "@/app/api/portfolio/_lib/github";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured. Add it to your environment to generate your portfolio.",
      },
      { status: 503 }
    );
  }

  let rawBody: unknown = {};
  const contentLength = request.headers.get("content-length");
  if (contentLength !== "0") {
    try {
      const text = await request.text();
      if (text.trim().length > 0) {
        rawBody = JSON.parse(text);
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }
  }

  const parsedInput = githubSyncRequestSchema.safeParse(rawBody);
  if (!parsedInput.success) {
    return NextResponse.json(
      {
        error:
          parsedInput.error.issues[0]?.message ??
          "Invalid GitHub generation options.",
      },
      { status: 400 }
    );
  }

  const { data: existingProfile, error: profileReadError } = await auth.supabase
    .from("profile")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (profileReadError) {
    return NextResponse.json(
      { error: `Failed to load profile: ${profileReadError.message}` },
      { status: 500 }
    );
  }

  const targetUsername =
    parsedInput.data.username ?? existingProfile?.github_username ?? null;

  if (!targetUsername) {
    return NextResponse.json(
      {
        error:
          "Set your GitHub username first in the Profile form before generating your portfolio.",
      },
      { status: 400 }
    );
  }

  let githubUser;
  let repos: GitHubRepo[];
  try {
    const fetched = await fetchGitHubProfileAndRepos(targetUsername, {
      maxRepos: parsedInput.data.maxRepos,
      includeForks: parsedInput.data.includeForks,
    });
    githubUser = fetched.user;
    repos = fetched.repos;
  } catch (err) {
    if (err instanceof GitHubApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Failed to fetch GitHub data: ${err.message}`
            : "Failed to fetch GitHub data.",
      },
      { status: 502 }
    );
  }

  const rankedRepos = [...repos]
    .sort((a, b) => {
      const scoreA = a.stargazers_count * 3 + a.forks_count * 2 + (a.description ? 5 : 0);
      const scoreB = b.stargazers_count * 3 + b.forks_count * 2 + (b.description ? 5 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return Date.parse(b.pushed_at ?? b.updated_at) - Date.parse(a.pushed_at ?? a.updated_at);
    })
    .slice(0, 24);

  const repoByExternalId = new Map<string, GitHubRepo>();
  const compactRepos = rankedRepos.map((repo) => {
    const externalId = `github:repo:${repo.id}`;
    repoByExternalId.set(externalId, repo);
    return {
      external_id: externalId,
      name: repo.name,
      description: repo.description ?? "",
      language: repo.language,
      topics: repo.topics.slice(0, 10),
      stars: repo.stargazers_count,
      forks: repo.forks_count,
      archived: repo.archived,
      homepage: repo.homepage,
      html_url: repo.html_url,
      created_at: repo.created_at,
      pushed_at: repo.pushed_at ?? repo.updated_at,
    };
  });

  const systemInstruction = `You are a Principal Developer-Scholar portfolio strategist.
Given real GitHub profile and repository metadata, synthesize a sharp, authentic engineering portfolio in JSON strictly grounded in the provided data.
Rules:
1. NEVER invent employers, degrees, metrics, technologies, or repositories not evidenced in the GitHub input.
2. Produce a crisp editorial headline (under 140 chars) and a polished 2-4 sentence bio in clean prose.
3. Group inferred technical skills into 3-6 logical categories (e.g., "Languages", "Frameworks & UI", "Backend & Data", "AI & Tooling") using ONLY technologies evidenced by the repos' languages, topics, and descriptions.
4. Select up to 12 of the strongest, non-trivial repositories as portfolio achievements. For EVERY achievement:
   - Copy "external_id" VERBATIM from the input repository's "external_id" field (e.g., "github:repo:12345").
   - Write a clean, human-readable title and a concise, impact-focused 2-3 sentence description.
   - Choose category from: "Project", "Open Source", "Milestone", "Publication", "Other".
   - Mark the top 3-4 strongest projects with "is_featured": true (and the rest false).
   - Provide up to 6 concise tags and preserve the repository's "pushed_at" or "created_at" as "achieved_at".
   - Set "source_url" to the repository's "html_url".
Return ONLY valid JSON matching the exact schema.`;

  const prompt = JSON.stringify(
    {
      existing_profile: existingProfile
        ? {
            full_name: existingProfile.full_name,
            headline: existingProfile.headline,
            bio: existingProfile.bio,
          }
        : null,
      github_user: {
        login: githubUser.login,
        name: githubUser.name,
        bio: githubUser.bio,
        company: githubUser.company,
        location: githubUser.location,
        blog: githubUser.blog,
        public_repos: githubUser.public_repos,
        followers: githubUser.followers,
      },
      repositories: compactRepos,
    },
    null,
    2
  );

  let generated;
  try {
    generated = await generateStructuredJson({
      model: GEMINI_FLASH_MODEL,
      systemInstruction,
      prompt: `Analyze this GitHub profile and repositories to generate the initial portfolio JSON:\n\n${prompt}`,
      schema: initialPortfolioGenerationSchema,
      temperature: 0.35,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `AI portfolio generation failed: ${err.message}`
            : "AI portfolio generation failed.",
      },
      { status: 502 }
    );
  }

  const nowIso = new Date().toISOString();
  const resolvedFullName =
    existingProfile?.full_name?.trim() ||
    githubUser.name?.trim() ||
    generated.full_name?.trim() ||
    githubUser.login;

  const resolvedAvatar = resolveSafeUrl(
    existingProfile?.avatar_url,
    githubUser.avatar_url
  );

  const resolvedTwitter =
    existingProfile?.twitter_handle?.trim() ||
    githubUser.twitter_username?.replace(/^@+/, "").trim() ||
    null;

  let savedProfile;
  if (existingProfile) {
    const updatePayload: ProfileUpdate = {
      full_name: resolvedFullName,
      headline: generated.headline,
      bio: generated.bio,
      avatar_url: resolvedAvatar,
      github_username: githubUser.login,
      twitter_handle: resolvedTwitter,
      skills: generated.skills,
      last_synced_at: nowIso,
    };

    const { data, error } = await auth.supabase
      .from("profile")
      .update(updatePayload)
      .eq("id", existingProfile.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        { error: `Failed to save generated profile: ${error.message}` },
        { status: 500 }
      );
    }
    savedProfile = data;
  } else {
    const insertPayload: ProfileInsert = {
      full_name: resolvedFullName,
      headline: generated.headline,
      bio: generated.bio,
      avatar_url: resolvedAvatar,
      github_username: githubUser.login,
      twitter_handle: resolvedTwitter,
      skills: generated.skills,
      ai_twin_persona: "first_person",
      last_synced_at: nowIso,
    };

    const { data, error } = await auth.supabase
      .from("profile")
      .insert(insertPayload)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        { error: `Failed to create generated profile: ${error.message}` },
        { status: 500 }
      );
    }
    savedProfile = data;
  }

  // Strictly keep only achievements whose external_id matches a real fetched GitHub repository.
  const seenExternalIds = new Set<string>();
  const upsertRows: AchievementInsert[] = [];

  for (let idx = 0; idx < generated.achievements.length; idx++) {
    const item = generated.achievements[idx];
    const matchedRepo = repoByExternalId.get(item.external_id);
    if (!matchedRepo || seenExternalIds.has(item.external_id)) {
      continue;
    }
    seenExternalIds.add(item.external_id);

    upsertRows.push({
      title: item.title,
      description: item.description,
      category: item.category,
      platform: "github",
      source_url: resolveSafeUrl(item.source_url, matchedRepo.html_url),
      external_id: item.external_id,
      tags: sanitizeTags(
        item.tags.length > 0
          ? item.tags
          : [
              ...(matchedRepo.language ? [matchedRepo.language] : []),
              ...matchedRepo.topics.slice(0, 5),
            ]
      ),
      achieved_at: normalizeIsoDate(
        item.achieved_at,
        matchedRepo.pushed_at ?? matchedRepo.created_at
      ),
      is_featured: item.is_featured,
      sort_order: idx,
    });
  }

  if (upsertRows.length > 0) {
    const { error: upsertError } = await auth.supabase
      .from("achievements")
      .upsert(upsertRows, { onConflict: "external_id" });

    if (upsertError) {
      return NextResponse.json(
        {
          error: `Profile saved, but failed to upsert GitHub achievements: ${upsertError.message}`,
        },
        { status: 500 }
      );
    }
  }

  const { data: allAchievements, error: listError } = await auth.supabase
    .from("achievements")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("achieved_at", { ascending: false });

  if (listError) {
    return NextResponse.json(
      { error: `Generated portfolio, but failed to reload achievements: ${listError.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({
    profile: savedProfile,
    achievements: allAchievements ?? [],
    syncedCount: upsertRows.length,
    repoCount: repos.length,
  });
}
