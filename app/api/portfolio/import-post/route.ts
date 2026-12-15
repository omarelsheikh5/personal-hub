import { NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/env";
import { GEMINI_FLASH_MODEL, generateStructuredJson } from "@/lib/gemini";
import { isSafeHttpUrl } from "@/lib/utils";
import {
  extractedSocialPostSchema,
  socialPostExtractRequestSchema,
} from "@/lib/validations/portfolio";
import type { AchievementPlatform } from "@/types/database";

export const dynamic = "force-dynamic";

function detectPlatformFromUrl(
  url: string | null | undefined,
  hint?: AchievementPlatform
): AchievementPlatform {
  if (url) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      if (
        host === "x.com" ||
        host.endsWith(".x.com") ||
        host === "twitter.com" ||
        host.endsWith(".twitter.com")
      ) {
        return "x";
      }
      if (host === "linkedin.com" || host.endsWith(".linkedin.com")) {
        return "linkedin";
      }
      if (host === "github.com" || host.endsWith(".github.com")) {
        return "github";
      }
      if (
        host === "youtube.com" ||
        host.endsWith(".youtube.com") ||
        host === "youtu.be"
      ) {
        return "youtube";
      }
    } catch {
      // Fallback to hint below
    }
  }
  return hint ?? "other";
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&mdash;/gi, "—")
    .replace(/&ndash;/gi, "–");
}

function stripHtmlTags(html: string): string {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|blockquote|h[1-6])>/gi, "\n");
  const stripped = withoutScripts.replace(/<[^>]+>/g, " ");
  return decodeHtmlEntities(stripped)
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string | null {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(
      `<meta[^>]*${attrName}=["']${escaped}["'][^>]*content=["']([^"']+)["'][^>]*>`,
      "i"
    ),
    new RegExp(
      `<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${escaped}["'][^>]*>`,
      "i"
    ),
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(html);
    if (match?.[1]) {
      const decoded = decodeHtmlEntities(match[1]).trim();
      if (decoded.length > 0) return decoded;
    }
  }
  return null;
}

function isLikelyLoginWallOrGeneric(text: string): boolean {
  const normalized = text.replace(/\s+/g, " ").trim().toLowerCase();
  if (normalized.length < 30) return true;

  const blockedPhrases = [
    "sign in to view",
    "sign in or join linkedin",
    "linkedin login, sign in",
    "join linkedin",
    "authwall",
    "sign up for linkedin",
    "log in to x",
    "something went wrong, but don’t fret",
    "something went wrong, but don't fret",
    "javascript is not available",
    "please enable javascript",
    "see what’s happening in the world right now",
    "see what's happening in the world right now",
    "access denied",
    "security verification",
  ];

  if (blockedPhrases.some((phrase) => normalized.includes(phrase))) {
    return true;
  }

  // LinkedIn often serves a generic 1-line title when behind login wall
  if (
    normalized.length < 75 &&
    (normalized.includes("linkedin") || normalized.includes("sign in"))
  ) {
    return true;
  }

  return false;
}

async function tryExtractFromX(url: string): Promise<string | null> {
  try {
    const oembedUrl = `https://publish.twitter.com/oembed?url=${encodeURIComponent(
      url
    )}&omit_script=true`;
    const response = await fetch(oembedUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": "personal-hub-portfolio-importer",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(6_000),
    });

    if (!response.ok) return null;

    const data = (await response.json()) as {
      html?: string;
      author_name?: string;
    };

    if (!data.html) return null;
    const cleaned = stripHtmlTags(data.html);
    if (!cleaned || isLikelyLoginWallOrGeneric(cleaned)) {
      return null;
    }

    return data.author_name
      ? `Author: ${data.author_name}\n\n${cleaned}`
      : cleaned;
  } catch {
    return null;
  }
}

async function tryExtractFromWebPage(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; PersonalHubBot/1.0; +https://github.com)",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(6_000),
    });

    if (!response.ok) return null;

    // Detect redirect to LinkedIn authwall/login
    const finalUrl = response.url.toLowerCase();
    if (
      finalUrl.includes("/authwall") ||
      finalUrl.includes("/login") ||
      finalUrl.includes("/checkpoint")
    ) {
      return null;
    }

    const html = (await response.text()).slice(0, 260_000);
    const ogTitle = extractMetaContent(html, "property", "og:title");
    const ogDesc = extractMetaContent(html, "property", "og:description");
    const twitterDesc = extractMetaContent(html, "name", "twitter:description");
    const metaDesc = extractMetaContent(html, "name", "description");
    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    const pageTitle = titleMatch?.[1]
      ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, " ").trim()
      : null;

    const pieces = [
      ogTitle && `Title: ${ogTitle}`,
      ogDesc && `Content: ${ogDesc}`,
      !ogDesc && twitterDesc && `Content: ${twitterDesc}`,
      !ogDesc && !twitterDesc && metaDesc && `Content: ${metaDesc}`,
      !ogTitle && pageTitle && `Title: ${pageTitle}`,
    ].filter((piece): piece is string => Boolean(piece));

    if (pieces.length === 0) return null;

    const combined = pieces.join("\n\n").trim();
    if (isLikelyLoginWallOrGeneric(combined)) {
      return null;
    }

    return combined;
  } catch {
    return null;
  }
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

  const parsed = socialPostExtractRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Provide a valid post URL or paste the post text.",
      },
      { status: 400 }
    );
  }

  const { sourceUrl, rawText, platformHint } = parsed.data;
  const platform = detectPlatformFromUrl(sourceUrl, platformHint);
  const hasManualText = Boolean(rawText && rawText.trim().length >= 15);

  let extractedFromUrl: string | null = null;
  if (sourceUrl && isSafeHttpUrl(sourceUrl)) {
    if (platform === "x") {
      extractedFromUrl = await tryExtractFromX(sourceUrl);
    } else {
      extractedFromUrl = await tryExtractFromWebPage(sourceUrl);
    }
  }

  // Graceful Login-Wall Fallback (HTTP 200, never a 500 crash)
  if (!extractedFromUrl && !hasManualText) {
    const platformLabel =
      platform === "linkedin"
        ? "LinkedIn"
        : platform === "x"
          ? "X / Twitter"
          : "this site";

    return NextResponse.json({
      requiresManualText: true,
      platform,
      sourceUrl: sourceUrl ?? null,
      message: `${platformLabel} blocked automated extraction (login wall or rate protection). Paste the post text below and click Analyze to extract a structured achievement card.`,
    });
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured. Add it to your environment to analyze social posts.",
      },
      { status: 503 }
    );
  }

  const extractionSource: "url" | "manual" | "combined" =
    extractedFromUrl && hasManualText
      ? "combined"
      : extractedFromUrl
        ? "url"
        : "manual";

  const combinedText = [
    extractedFromUrl ? `Extracted from URL:\n${extractedFromUrl}` : null,
    hasManualText ? `User-provided post text:\n${rawText}` : null,
  ]
    .filter((segment): segment is string => Boolean(segment))
    .join("\n\n---\n\n");

  const systemInstruction = `You convert a developer's LinkedIn, X/Twitter, or social media post into a crisp, professional Portfolio Achievement card in JSON.
Rules:
1. Stay strictly faithful to facts stated in the post. Never fabricate metrics, awards, or technologies not mentioned.
2. Produce a clean, punchy "title" (no hashtag spam, under 120 chars) and a polished 2-4 sentence "description" capturing what was built, achieved, or announced.
3. Preserve the original language if the post is in Arabic or another non-English language, or keep English crisp if English.
4. Pick "category" strictly from: "Project", "Open Source", "Milestone", "Certification", "Award", "Publication", "Talk", "Other".
5. Set "platform" strictly from: "manual", "github", "linkedin", "x", "youtube", "other" (default to "${platform}").
6. Extract up to 8 concise "tags" (tech stack, topic, or domain keywords, without # symbols).
7. If an explicit date is mentioned in the post, return "achieved_at" as an ISO-8601 date string (YYYY-MM-DD); otherwise return null.
8. Set "source_url" to the provided source URL if present, otherwise null.
Return ONLY valid JSON matching the schema.`;

  try {
    const extracted = await generateStructuredJson({
      model: GEMINI_FLASH_MODEL,
      systemInstruction,
      prompt: `Today's ISO date: ${new Date().toISOString().slice(0, 10)}\nDetected platform: ${platform}\nSource URL: ${sourceUrl ?? "None"}\n\nPost Content:\n${combinedText}`,
      schema: extractedSocialPostSchema,
      temperature: 0.25,
    });

    const normalizedDate =
      extracted.achieved_at && !Number.isNaN(Date.parse(extracted.achieved_at))
        ? new Date(extracted.achieved_at).toISOString().slice(0, 10)
        : null;

    return NextResponse.json({
      requiresManualText: false,
      extractionSource,
      extracted: {
        ...extracted,
        platform: extracted.platform ?? platform,
        source_url: sourceUrl ?? extracted.source_url ?? null,
        achieved_at: normalizedDate,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Failed to analyze post with AI: ${err.message}`
            : "Failed to analyze post with AI.",
      },
      { status: 502 }
    );
  }
}
