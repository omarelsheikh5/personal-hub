import type { Metadata } from "next";
import { ProjectsWorkspace } from "@/components/projects/projects-workspace";
import { getOwnerSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import type { ProjectIdeaRow } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Project Architect",
  description:
    "Generate competitive-researched software project ideas, critique custom pitches, design Mermaid architectures, and export AI builder prompts.",
};

export default async function DashboardProjectsPage() {
  const supabaseConfigured = isSupabaseConfigured();
  let initialSavedIdeas: ProjectIdeaRow[] = [];
  let initialLoadError: string | null = null;

  if (supabaseConfigured) {
    const session = await getOwnerSession();
    if (session) {
      const { data, error } = await session.supabase
        .from("project_ideas")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        initialLoadError = `Unable to load saved project ideas: ${error.message}`;
      } else {
        initialSavedIdeas = data ?? [];
      }
    }
  }

  return (
    <ProjectsWorkspace
      initialSavedIdeas={initialSavedIdeas}
      supabaseConfigured={supabaseConfigured}
      initialLoadError={initialLoadError}
    />
  );
}
