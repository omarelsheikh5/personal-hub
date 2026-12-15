import "server-only";
import { z } from "zod";
import { getGithubToken } from "@/lib/env";
import { isSafeHttpUrl } from "@/lib/utils";
import {
  achievementCategorySchema,
  skillCategorySchema,
} from "@/lib/validations/portfolio";

export interface GitHubUserProfile {
  login: string;
  name: string | null;
  bio: string | null;
  avatar_url: string | null;
  html_url: string;
  blog: string | null;
  location: string | null;
  company: string | null;
  twitter_username: string | null;
  public_repos: number;
  followers: number;
}

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  topics: string[];
  stargazers_count: number;
  forks_count: number;
  fork: boolean;
  archived: boolean;
  created_at: string;
  updated_at: string;
  pushed_at: string | null;
}

export interface GitHubRelease {
  id: number;
  tag_name: string;
  name: string | null;
  body: string | null;
  html_url: string;
  published_at: string | null;
  created_at: string;
  draft: boolean;
  prerelease: boolean;
  repo_name: string;
  repo_full_name: string;
  repo_language: string | null;
  repo_topics: string[];
}

export class GitHubApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
  }
}

function buildGitHubHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "personal-hub-portfolio-sync",
  };
  const token = getGithubToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchGitHubJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: buildGitHubHeaders(),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (response.status === 404) {
    throw new GitHubApiError(
      "GitHub resource or username was not found. Double-check the GitHub username.",
      404
    );
  }

  if (response.status === 403 || response.status === 429) {
    const remaining = response.headers.get("x-ratelimit-remaining");
    const hint =
      remaining === "0"
        ? "GitHub API rate limit reached. Add a GITHUB_TOKEN to .env.local for higher limits."
        : "GitHub API access was rate-limited or forbidden. Check GITHUB_TOKEN permissions.";
    throw new GitHubApiError(hint, 429);
  }

  if (!response.ok) {
    throw new GitHubApiError(
      `GitHub API request failed with status ${response.status}.`,
      response.status
    );
  }

  return (await response.json()) as T;
}

export async function fetchGitHubProfileAndRepos(
  username: string,
  options?: { maxRepos?: number; includeForks?: boolean }
): Promise<{ user: GitHubUserProfile; repos: GitHubRepo[] }> {
  const encodedUser = encodeURIComponent(username.trim());
  const perPage = Math.min(Math.max(options?.maxRepos ?? 30, 1), 100);
  const includeForks = options?.includeForks ?? false;

  const [user, rawRepos] = await Promise.all([
    fetchGitHubJson<GitHubUserProfile>(
      `https://api.github.com/users/${encodedUser}`
    ),
    fetchGitHubJson<GitHubRepo[]>(
      `https://api.github.com/users/${encodedUser}/repos?sort=updated&per_page=${perPage}&type=owner`
    ),
  ]);

  const repos = rawRepos.filter((repo) => {
    if (!includeForks && repo.fork) return false;
    return true;
  });

  return { user, repos };
}

export async function fetchGitHubRecentReleases(
  username: string,
  repos: GitHubRepo[],
  options?: { maxReposToCheck?: number; sinceIso?: string | null }
): Promise<GitHubRelease[]> {
  const maxReposToCheck = options?.maxReposToCheck ?? 8;
  const sinceTime = options?.sinceIso ? Date.parse(options.sinceIso) : null;

  const targetRepos = repos
    .filter((repo) => !repo.archived)
    .slice(0, maxReposToCheck);

  const releaseBatches = await Promise.allSettled(
    targetRepos.map(async (repo) => {
      const encodedOwner = encodeURIComponent(username.trim());
      const encodedRepo = encodeURIComponent(repo.name);
      const releases = await fetchGitHubJson<
        Array<{
          id: number;
          tag_name: string;
          name: string | null;
          body: string | null;
          html_url: string;
          published_at: string | null;
          created_at: string;
          draft: boolean;
          prerelease: boolean;
        }>
      >(
        `https://api.github.com/repos/${encodedOwner}/${encodedRepo}/releases?per_page=3`
      );

      return releases
        .filter((rel) => !rel.draft)
        .filter((rel) => {
          if (!sinceTime || Number.isNaN(sinceTime)) return true;
          const relDate = Date.parse(rel.published_at ?? rel.created_at);
          return !Number.isNaN(relDate) && relDate > sinceTime;
        })
        .map<GitHubRelease>((rel) => ({
          ...rel,
          repo_name: repo.name,
          repo_full_name: repo.full_name,
          repo_language: repo.language,
          repo_topics: repo.topics ?? [],
        }));
    })
  );

  const collected: GitHubRelease[] = [];
  for (const batch of releaseBatches) {
    if (batch.status === "fulfilled") {
      collected.push(...batch.value);
    }
  }

  return collected;
}

export function normalizeIsoDate(
  input: string | null | undefined,
  fallbackIso?: string
): string {
  if (input) {
    const parsed = Date.parse(input);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  if (fallbackIso) {
    const parsedFallback = Date.parse(fallbackIso);
    if (!Number.isNaN(parsedFallback)) {
      return new Date(parsedFallback).toISOString();
    }
  }
  return new Date().toISOString();
}

export function sanitizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of tags) {
    const trimmed = raw.trim().slice(0, 40);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
    if (cleaned.length >= 10) break;
  }
  return cleaned;
}

export function resolveSafeUrl(
  candidate: string | null | undefined,
  fallback: string | null | undefined
): string | null {
  if (candidate && isSafeHttpUrl(candidate)) return candidate.trim();
  if (fallback && isSafeHttpUrl(fallback)) return fallback.trim();
  return null;
}

export const initialPortfolioAchievementSchema = z.object({
  external_id: z.string().trim().min(1).max(200),
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().min(10).max(2000),
  category: achievementCategorySchema,
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  achieved_at: z.string().trim().optional().nullable(),
  source_url: z.string().trim().optional().nullable(),
  is_featured: z.boolean().default(false),
});

export const initialPortfolioGenerationSchema = z.object({
  full_name: z.string().trim().min(1).max(120).optional(),
  headline: z.string().trim().min(4).max(220),
  bio: z.string().trim().min(20).max(2500),
  skills: z.array(skillCategorySchema).min(1).max(12),
  achievements: z.array(initialPortfolioAchievementSchema).max(20),
});

export const githubSyncCategorySchema = z.enum([
  "Project",
  "Open Source",
  "Milestone",
]);

export const githubSyncAchievementItemSchema = z.object({
  external_id: z.string().trim().min(1).max(200),
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().min(10).max(2000),
  category: githubSyncCategorySchema,
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  achieved_at: z.string().trim().optional().nullable(),
  source_url: z.string().trim().optional().nullable(),
});

export const githubSyncBatchSchema = z.object({
  achievements: z.array(githubSyncAchievementItemSchema).max(25),
});
