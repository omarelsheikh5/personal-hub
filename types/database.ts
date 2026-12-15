export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// -----------------------------------------------------------------------------
// Domain Enums & Unions
// -----------------------------------------------------------------------------

export type AiTwinPersona = "first_person" | "third_person" | "assistant";

export type AchievementPlatform =
  | "manual"
  | "github"
  | "linkedin"
  | "x"
  | "youtube"
  | "other";

export type AchievementCategory =
  | "project"
  | "certification"
  | "award"
  | "publication"
  | "talk"
  | "open_source"
  | "milestone"
  | "other";

export type ProjectDifficulty =
  | "Beginner"
  | "Intermediate"
  | "Advanced"
  | "Expert";

export type CritiqueVerdict =
  | "Strong"
  | "Promising"
  | "Needs Pivot"
  | "Saturated";

export type StudySourceType = "pdf" | "docx" | "pptx" | "youtube";

export type FlashcardDifficulty = "Easy" | "Medium" | "Hard";

export type StudyMessageRole = "user" | "assistant";

// -----------------------------------------------------------------------------
// Rich Domain Structures (type aliases so all objects satisfy Record<string, unknown>)
// -----------------------------------------------------------------------------

export type SkillCategory = {
  category: string;
  items: string[];
};

export type CompetitorAnalysis = {
  name: string;
  url?: string | null;
  strengths: string[];
  weaknesses: string[];
  marketGap: string;
};

export type ProjectRequirements = {
  functional: string[];
  nonFunctional: string[];
  targetUsers: string[];
  coreFeatures: string[];
  successMetrics?: string[];
};

export type ProjectTechStack = {
  frontend: string[];
  backend: string[];
  database: string[];
  aiAndInfra: string[];
};

export type ProjectSystemDesign = {
  architectureOverview: string;
  techStack: ProjectTechStack;
  dataModel: string[];
  apiEndpoints: string[];
  scalingAndSecurity: string[];
};

export type ProjectIdeaPayload = {
  title: string;
  pitch: string;
  competitive_analysis: CompetitorAnalysis[];
  differentiation: string;
  requirements: ProjectRequirements;
  system_design: ProjectSystemDesign;
  mermaid_diagram: string;
  difficulty: ProjectDifficulty;
  estimated_build_time: string;
  portfolio_impact_score: number;
  is_recommended: boolean;
  recommendation_reason: string;
  builder_prompt: string;
};

export type ProjectIdeationResponse = {
  domain: string;
  executiveSummary: string;
  ideas: ProjectIdeaPayload[];
};

export type CustomIdeaCritiquePayload = {
  originalIdea: string;
  verdict: CritiqueVerdict;
  viabilityScore: number;
  strengths: string[];
  blindSpotsAndRisks: string[];
  competitiveAnalysis: CompetitorAnalysis[];
  differentiationStrategy: string;
  refinedIdea: ProjectIdeaPayload;
};

export type ExtractedSocialPost = {
  title: string;
  description: string;
  category: AchievementCategory;
  platform: AchievementPlatform;
  tags: string[];
  achieved_at?: string | null;
  source_url?: string | null;
};

export type StudyFlashcardInput = {
  question: string;
  answer: string;
  difficulty: FlashcardDifficulty;
};

// -----------------------------------------------------------------------------
// Table Row / Insert / Update Types
// (Use `type` rather than `interface` so @supabase/postgrest-js GenericTable
//  constraints `Row/Insert/Update: Record<string, unknown>` resolve cleanly.)
// -----------------------------------------------------------------------------

export type ProfileRow = {
  id: string;
  full_name: string;
  headline: string;
  bio: string;
  avatar_url: string | null;
  github_username: string | null;
  linkedin_url: string | null;
  twitter_handle: string | null;
  skills: SkillCategory[];
  ai_twin_persona: AiTwinPersona;
  last_synced_at: string | null;
  updated_at: string;
};

export type ProfileInsert = {
  id?: string;
  full_name?: string;
  headline?: string;
  bio?: string;
  avatar_url?: string | null;
  github_username?: string | null;
  linkedin_url?: string | null;
  twitter_handle?: string | null;
  skills?: SkillCategory[];
  ai_twin_persona?: AiTwinPersona;
  last_synced_at?: string | null;
  updated_at?: string;
};

export type ProfileUpdate = {
  id?: string;
  full_name?: string;
  headline?: string;
  bio?: string;
  avatar_url?: string | null;
  github_username?: string | null;
  linkedin_url?: string | null;
  twitter_handle?: string | null;
  skills?: SkillCategory[];
  ai_twin_persona?: AiTwinPersona;
  last_synced_at?: string | null;
  updated_at?: string;
};

export type AchievementRow = {
  id: string;
  title: string;
  description: string;
  category: string;
  platform: string;
  source_url: string | null;
  external_id: string | null;
  tags: string[];
  achieved_at: string;
  is_featured: boolean;
  sort_order: number;
  created_at: string;
};

export type AchievementInsert = {
  id?: string;
  title: string;
  description: string;
  category: string;
  platform?: string;
  source_url?: string | null;
  external_id?: string | null;
  tags?: string[];
  achieved_at?: string;
  is_featured?: boolean;
  sort_order?: number;
  created_at?: string;
};

export type AchievementUpdate = {
  id?: string;
  title?: string;
  description?: string;
  category?: string;
  platform?: string;
  source_url?: string | null;
  external_id?: string | null;
  tags?: string[];
  achieved_at?: string;
  is_featured?: boolean;
  sort_order?: number;
  created_at?: string;
};

export type ProjectIdeaRow = {
  id: string;
  domain: string;
  title: string;
  pitch: string;
  competitive_analysis: CompetitorAnalysis[];
  differentiation: string;
  requirements: ProjectRequirements;
  system_design: ProjectSystemDesign;
  mermaid_diagram: string | null;
  difficulty: string | null;
  estimated_build_time: string | null;
  portfolio_impact_score: number | null;
  is_recommended: boolean;
  recommendation_reason: string | null;
  builder_prompt: string | null;
  created_at: string;
};

export type ProjectIdeaInsert = {
  id?: string;
  domain: string;
  title: string;
  pitch: string;
  competitive_analysis?: CompetitorAnalysis[];
  differentiation: string;
  requirements?: ProjectRequirements;
  system_design?: ProjectSystemDesign;
  mermaid_diagram?: string | null;
  difficulty?: string | null;
  estimated_build_time?: string | null;
  portfolio_impact_score?: number | null;
  is_recommended?: boolean;
  recommendation_reason?: string | null;
  builder_prompt?: string | null;
  created_at?: string;
};

export type ProjectIdeaUpdate = {
  id?: string;
  domain?: string;
  title?: string;
  pitch?: string;
  competitive_analysis?: CompetitorAnalysis[];
  differentiation?: string;
  requirements?: ProjectRequirements;
  system_design?: ProjectSystemDesign;
  mermaid_diagram?: string | null;
  difficulty?: string | null;
  estimated_build_time?: string | null;
  portfolio_impact_score?: number | null;
  is_recommended?: boolean;
  recommendation_reason?: string | null;
  builder_prompt?: string | null;
  created_at?: string;
};

export type StudySessionRow = {
  id: string;
  title: string;
  source_type: StudySourceType;
  source_url: string | null;
  file_path: string | null;
  raw_content: string;
  preferred_language: string;
  summary_markdown: string | null;
  created_at: string;
};

export type StudySessionInsert = {
  id?: string;
  title: string;
  source_type: StudySourceType;
  source_url?: string | null;
  file_path?: string | null;
  raw_content: string;
  preferred_language?: string;
  summary_markdown?: string | null;
  created_at?: string;
};

export type StudySessionUpdate = {
  id?: string;
  title?: string;
  source_type?: StudySourceType;
  source_url?: string | null;
  file_path?: string | null;
  raw_content?: string;
  preferred_language?: string;
  summary_markdown?: string | null;
  created_at?: string;
};

export type StudyFlashcardRow = {
  id: string;
  session_id: string;
  question: string;
  answer: string;
  difficulty: FlashcardDifficulty;
  created_at: string;
};

export type StudyFlashcardInsert = {
  id?: string;
  session_id: string;
  question: string;
  answer: string;
  difficulty: FlashcardDifficulty;
  created_at?: string;
};

export type StudyFlashcardUpdate = {
  id?: string;
  session_id?: string;
  question?: string;
  answer?: string;
  difficulty?: FlashcardDifficulty;
  created_at?: string;
};

export type StudyMessageRow = {
  id: string;
  session_id: string;
  role: StudyMessageRole;
  content: string;
  created_at: string;
};

export type StudyMessageInsert = {
  id?: string;
  session_id: string;
  role: StudyMessageRole;
  content: string;
  created_at?: string;
};

export type StudyMessageUpdate = {
  id?: string;
  session_id?: string;
  role?: StudyMessageRole;
  content?: string;
  created_at?: string;
};

export type StudySessionWithRelations = StudySessionRow & {
  flashcards: StudyFlashcardRow[];
  messages: StudyMessageRow[];
};

// -----------------------------------------------------------------------------
// Supabase Database Schema Type
// -----------------------------------------------------------------------------

export type Database = {
  public: {
    Tables: {
      profile: {
        Row: ProfileRow;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      achievements: {
        Row: AchievementRow;
        Insert: AchievementInsert;
        Update: AchievementUpdate;
        Relationships: [];
      };
      project_ideas: {
        Row: ProjectIdeaRow;
        Insert: ProjectIdeaInsert;
        Update: ProjectIdeaUpdate;
        Relationships: [];
      };
      study_sessions: {
        Row: StudySessionRow;
        Insert: StudySessionInsert;
        Update: StudySessionUpdate;
        Relationships: [];
      };
      study_flashcards: {
        Row: StudyFlashcardRow;
        Insert: StudyFlashcardInsert;
        Update: StudyFlashcardUpdate;
        Relationships: [
          {
            foreignKeyName: "study_flashcards_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "study_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      study_messages: {
        Row: StudyMessageRow;
        Insert: StudyMessageInsert;
        Update: StudyMessageUpdate;
        Relationships: [
          {
            foreignKeyName: "study_messages_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "study_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_owner: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
