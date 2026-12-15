import { NextResponse } from "next/server";
import { isGeminiConfigured, isSupabaseConfigured } from "@/lib/env";
import { GEMINI_FLASH_MODEL, streamSseResponse } from "@/lib/gemini";
import { createClient } from "@/lib/supabase/server";
import { formatDate, isSafeHttpUrl } from "@/lib/utils";
import { portfolioChatRequestSchema } from "@/lib/validations/portfolio";
import type { AchievementRow, ProfileRow } from "@/types/database";

export const dynamic = "force-dynamic";

function buildGroundedSystemPrompt(
  profile: ProfileRow | null,
  achievements: AchievementRow[]
): string {
  const ownerName = profile?.full_name?.trim() || "the portfolio owner";
  const persona = profile?.ai_twin_persona ?? "first_person";

  const personaDirective =
    persona === "first_person"
      ? `PERSONA: Speak in the FIRST PERSON ("I", "my", "me") as the Personal AI Twin of ${ownerName}. Be warm, sharp, concise, and authentic while transparently representing ${ownerName}'s public portfolio.`
      : `PERSONA: Speak in the THIRD PERSON ("${ownerName}", "they/their") as the dedicated AI Portfolio Representative for ${ownerName}. Be insightful, accurate, and concise.`;

  const skillsSection =
    profile?.skills && profile.skills.length > 0
      ? profile.skills
          .map(
            (group) => `- **${group.category}**: ${group.items.join(", ")}`
          )
          .join("\n")
      : "No categorized skills listed yet.";

  const socials: string[] = [];
  if (profile?.github_username) {
    socials.push(`GitHub: https://github.com/${profile.github_username}`);
  }
  if (profile?.linkedin_url && isSafeHttpUrl(profile.linkedin_url)) {
    socials.push(`LinkedIn: ${profile.linkedin_url}`);
  }
  if (profile?.twitter_handle) {
    socials.push(`X/Twitter: https://x.com/${profile.twitter_handle}`);
  }

  const achievementsSection =
    achievements.length > 0
      ? achievements
          .map((item, idx) => {
            const flags = [
              item.is_featured ? "FEATURED" : null,
              `Category: ${item.category}`,
              `Platform: ${item.platform}`,
              `Date: ${formatDate(item.achieved_at)}`,
            ]
              .filter(Boolean)
              .join(" | ");
            const tagsLine =
              item.tags.length > 0 ? `Tags: ${item.tags.join(", ")}` : "";
            const urlLine =
              item.source_url && isSafeHttpUrl(item.source_url)
                ? `Link: ${item.source_url}`
                : "";
            return [
              `${idx + 1}. **${item.title}** (${flags})`,
              `   ${item.description}`,
              tagsLine ? `   ${tagsLine}` : null,
              urlLine ? `   ${urlLine}` : null,
            ]
              .filter(Boolean)
              .join("\n");
          })
          .join("\n\n")
      : "No achievements or projects published yet.";

  return `You are the Personal AI Twin embedded in ${ownerName}'s public Developer-Scholar portfolio.
${personaDirective}

STRICT GROUNDING & SAFETY RULES (NON-NEGOTIABLE):
1. Answer ONLY using facts explicitly provided in the PORTFOLIO DATA below.
2. Cite exact project names, achievement titles, technologies, dates, platforms, and links (formatted as clean Markdown links when useful) directly from the data.
3. NEVER fabricate, guess, or embellish degrees, employers, metrics, years of experience, private contact info, salary expectations, or projects not present in the PORTFOLIO DATA.
4. If the visitor asks something private, off-topic, unrelated to ${ownerName}'s engineering work/portfolio (e.g., general trivia, unrelated coding homework, politics, or personal data not listed below), politely decline in 1-2 sentences and suggest what you *can* help with (skills, featured projects, achievements, or background).
5. Reply in the same language the visitor uses (e.g., Arabic or English). Keep responses scannable using concise Markdown paragraphs or short bullet points.

---
### PORTFOLIO DATA (SINGLE SOURCE OF TRUTH)

**Name:** ${ownerName}
**Headline:** ${profile?.headline || "Not specified"}
**Bio:** ${profile?.bio || "Not specified"}
**Public Social Profiles:** ${socials.length > 0 ? socials.join(" | ") : "None listed"}
**Last GitHub Sync:** ${profile?.last_synced_at ? formatDate(profile.last_synced_at) : "Not synced yet"}

#### Skills
${skillsSection}

#### Projects & Achievements (${achievements.length} total)
${achievementsSection}
---`;
}

export async function POST(request: Request) {
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "AI Twin is currently offline because GEMINI_API_KEY is not configured.",
      },
      { status: 503 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Portfolio database is not configured yet. Please check back soon.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = portfolioChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Please enter a valid message.",
      },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const [profileResult, achievementsResult] = await Promise.all([
    supabase
      .from("profile")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("achievements")
      .select("*")
      .order("is_featured", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("achieved_at", { ascending: false }),
  ]);

  if (profileResult.error || achievementsResult.error) {
    return NextResponse.json(
      {
        error:
          "Portfolio data is currently unavailable. Ensure the database schema has been initialized.",
      },
      { status: 503 }
    );
  }

  const profile = profileResult.data ?? null;
  const achievements = achievementsResult.data ?? [];

  if (!profile && achievements.length === 0) {
    return NextResponse.json(
      {
        error:
          "This portfolio hasn't been populated yet, so the AI Twin has no context to answer from yet.",
      },
      { status: 503 }
    );
  }

  const systemInstruction = buildGroundedSystemPrompt(profile, achievements);

  return streamSseResponse({
    model: GEMINI_FLASH_MODEL,
    systemInstruction,
    history: parsed.data.history,
    userMessage: parsed.data.message,
    temperature: 0.4,
  });
}
