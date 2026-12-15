import type { Metadata } from "next";
import { getOwnerSession } from "@/lib/auth";
import { isGeminiConfigured } from "@/lib/env";
import type { AchievementRow, ProfileRow } from "@/types/database";
import { PortfolioManager } from "@/components/portfolio/portfolio-manager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Portfolio Manager",
  description:
    "Manage your Developer-Scholar profile, GitHub auto-sync, LinkedIn/X imports, and Personal AI Twin persona.",
};

export default async function DashboardPortfolioPage() {
  const session = await getOwnerSession();

  let profile: ProfileRow | null = null;
  let achievements: AchievementRow[] = [];

  if (session) {
    const [profileRes, achievementsRes] = await Promise.all([
      session.supabase
        .from("profile")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      session.supabase
        .from("achievements")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("achieved_at", { ascending: false }),
    ]);

    if (!profileRes.error && profileRes.data) {
      profile = profileRes.data;
    }
    if (!achievementsRes.error && achievementsRes.data) {
      achievements = achievementsRes.data;
    }
  }

  return (
    <PortfolioManager
      initialProfile={profile}
      initialAchievements={achievements}
      isGeminiReady={isGeminiConfigured()}
    />
  );
}
