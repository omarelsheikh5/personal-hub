import type { Metadata } from "next";
import { getOwnerSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { AchievementRow, ProfileRow } from "@/types/database";
import { PublicPortfolioView } from "@/components/portfolio/public-portfolio-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Portfolio & Personal AI Twin — Personal Hub",
  description:
    "Self-updated Developer-Scholar portfolio showcasing verified engineering projects, skills, and a live grounded Personal AI Twin.",
};

async function loadPublicPortfolio(): Promise<{
  profile: ProfileRow | null;
  achievements: AchievementRow[];
  isConfigured: boolean;
  isOwnerLoggedIn: boolean;
}> {
  if (!isSupabaseConfigured()) {
    return {
      profile: null,
      achievements: [],
      isConfigured: false,
      isOwnerLoggedIn: false,
    };
  }

  try {
    const supabase = await createClient();
    const [profileResult, achievementsResult, ownerSession] = await Promise.all(
      [
        supabase
          .from("profile")
          .select("*")
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("achievements")
          .select("*")
          .order("sort_order", { ascending: true })
          .order("achieved_at", { ascending: false }),
        getOwnerSession().catch(() => null),
      ]
    );

    const profile = profileResult.error ? null : (profileResult.data ?? null);
    const achievements = achievementsResult.error
      ? []
      : (achievementsResult.data ?? []);

    return {
      profile,
      achievements,
      isConfigured: true,
      isOwnerLoggedIn: Boolean(ownerSession),
    };
  } catch {
    return {
      profile: null,
      achievements: [],
      isConfigured: false,
      isOwnerLoggedIn: false,
    };
  }
}

export default async function HomePage() {
  const data = await loadPublicPortfolio();

  return (
    <PublicPortfolioView
      profile={data.profile}
      achievements={data.achievements}
      isConfigured={data.isConfigured}
      isOwnerLoggedIn={data.isOwnerLoggedIn}
    />
  );
}
