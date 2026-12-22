-- =============================================================================
-- Personal Educational Hub & AI Portfolio Platform — Supabase Schema & RLS
-- =============================================================================
-- IMPORTANT SETUP INSTRUCTION:
-- Before executing this script in the Supabase SQL Editor, replace BOTH
-- occurrences (or the single definition below) of:
--     your-owner-email@example.com
-- with the EXACT email address you set in OWNER_EMAIL (.env.local / Vercel).
--
-- This migration is fully idempotent and safe to re-run.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Single-Owner Authorization Helper
-- -----------------------------------------------------------------------------
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = lower('your-owner-email@example.com');
$$;

grant execute on function public.is_owner() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Shared Timestamp Trigger Helper
-- -----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Tables
-- -----------------------------------------------------------------------------

-- 3.1 Profile (publicly readable portfolio identity, owner-only editable)
create table if not exists public.profile (
  id uuid primary key default gen_random_uuid(),
  full_name text not null default '',
  headline text not null default '',
  bio text not null default '',
  avatar_url text,
  github_username text,
  linkedin_url text,
  twitter_handle text,
  skills jsonb not null default '[]'::jsonb,
  ai_twin_persona text not null default 'first_person'
    check (ai_twin_persona in ('first_person', 'third_person')),
  last_synced_at timestamptz,
  updated_at timestamptz not null default now()
);

drop trigger if exists set_profile_updated_at on public.profile;
create trigger set_profile_updated_at
  before update on public.profile
  for each row
  execute function public.handle_updated_at();

-- 3.2 Achievements (publicly readable portfolio timeline & projects, owner-only writes)
create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  category text not null,
  platform text not null default 'manual',
  source_url text,
  external_id text unique,
  tags text[] not null default '{}',
  achieved_at timestamptz not null default now(),
  is_featured boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 3.3 Project Ideas (strictly owner-only private workspace)
create table if not exists public.project_ideas (
  id uuid primary key default gen_random_uuid(),
  domain text not null,
  title text not null,
  pitch text not null,
  competitive_analysis jsonb not null default '[]'::jsonb,
  differentiation text not null,
  requirements jsonb not null default '{}'::jsonb,
  system_design jsonb not null default '{}'::jsonb,
  mermaid_diagram text,
  difficulty text,
  estimated_build_time text,
  portfolio_impact_score integer
    check (portfolio_impact_score is null or (portfolio_impact_score >= 1 and portfolio_impact_score <= 10)),
  is_recommended boolean not null default false,
  recommendation_reason text,
  builder_prompt text,
  created_at timestamptz not null default now()
);

-- 3.4 Study Sessions (strictly owner-only private LearnHub workspace)
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  source_type text not null
    check (source_type in ('pdf', 'docx', 'pptx', 'youtube')),
  source_url text,
  file_path text,
  raw_content text not null,
  preferred_language text not null default 'English',
  summary_markdown text,
  created_at timestamptz not null default now()
);

-- 3.5 Study Flashcards (cascade delete with study_sessions, owner-only)
create table if not exists public.study_flashcards (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.study_sessions(id) on delete cascade,
  question text not null,
  answer text not null,
  difficulty text not null
    check (difficulty in ('Easy', 'Medium', 'Hard')),
  created_at timestamptz not null default now()
);

-- 3.6 Study Messages (cascade delete with study_sessions, owner-only)
create table if not exists public.study_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.study_sessions(id) on delete cascade,
  role text not null
    check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 4. Indexes
-- -----------------------------------------------------------------------------
create index if not exists idx_achievements_achieved_at
  on public.achievements (achieved_at desc);

create index if not exists idx_achievements_featured_sort
  on public.achievements (is_featured desc, sort_order asc, achieved_at desc);

create index if not exists idx_achievements_category
  on public.achievements (category);

create index if not exists idx_achievements_platform
  on public.achievements (platform);

create index if not exists idx_project_ideas_created_at
  on public.project_ideas (created_at desc);

create index if not exists idx_project_ideas_domain
  on public.project_ideas (domain);

create index if not exists idx_project_ideas_recommended
  on public.project_ideas (is_recommended);

create index if not exists idx_study_sessions_created_at
  on public.study_sessions (created_at desc);

create index if not exists idx_study_flashcards_session_id
  on public.study_flashcards (session_id);

create index if not exists idx_study_messages_session_created
  on public.study_messages (session_id, created_at asc);

-- -----------------------------------------------------------------------------
-- 5. Table Grants & Row Level Security (RLS)
-- -----------------------------------------------------------------------------
-- Newer Supabase projects require explicit table grants in addition to RLS.
grant usage on schema public to anon, authenticated, service_role;

grant select on public.profile, public.achievements to anon;

grant select, insert, update, delete on
  public.profile,
  public.achievements,
  public.project_ideas,
  public.study_sessions,
  public.study_flashcards,
  public.study_messages
to authenticated, service_role;

alter table public.profile enable row level security;
alter table public.achievements enable row level security;
alter table public.project_ideas enable row level security;
alter table public.study_sessions enable row level security;
alter table public.study_flashcards enable row level security;
alter table public.study_messages enable row level security;

-- 5.1 profile policies
drop policy if exists "profile_public_select" on public.profile;
create policy "profile_public_select"
  on public.profile
  for select
  to anon, authenticated
  using (true);

drop policy if exists "profile_owner_insert" on public.profile;
create policy "profile_owner_insert"
  on public.profile
  for insert
  to authenticated
  with check (public.is_owner());

drop policy if exists "profile_owner_update" on public.profile;
create policy "profile_owner_update"
  on public.profile
  for update
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "profile_owner_delete" on public.profile;
create policy "profile_owner_delete"
  on public.profile
  for delete
  to authenticated
  using (public.is_owner());

-- 5.2 achievements policies
drop policy if exists "achievements_public_select" on public.achievements;
create policy "achievements_public_select"
  on public.achievements
  for select
  to anon, authenticated
  using (true);

drop policy if exists "achievements_owner_insert" on public.achievements;
create policy "achievements_owner_insert"
  on public.achievements
  for insert
  to authenticated
  with check (public.is_owner());

drop policy if exists "achievements_owner_update" on public.achievements;
create policy "achievements_owner_update"
  on public.achievements
  for update
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "achievements_owner_delete" on public.achievements;
create policy "achievements_owner_delete"
  on public.achievements
  for delete
  to authenticated
  using (public.is_owner());

-- 5.3 project_ideas policies (owner-only)
drop policy if exists "project_ideas_owner_select" on public.project_ideas;
create policy "project_ideas_owner_select"
  on public.project_ideas
  for select
  to authenticated
  using (public.is_owner());

drop policy if exists "project_ideas_owner_insert" on public.project_ideas;
create policy "project_ideas_owner_insert"
  on public.project_ideas
  for insert
  to authenticated
  with check (public.is_owner());

drop policy if exists "project_ideas_owner_update" on public.project_ideas;
create policy "project_ideas_owner_update"
  on public.project_ideas
  for update
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "project_ideas_owner_delete" on public.project_ideas;
create policy "project_ideas_owner_delete"
  on public.project_ideas
  for delete
  to authenticated
  using (public.is_owner());

-- 5.4 study_sessions policies (owner-only)
drop policy if exists "study_sessions_owner_select" on public.study_sessions;
create policy "study_sessions_owner_select"
  on public.study_sessions
  for select
  to authenticated
  using (public.is_owner());

drop policy if exists "study_sessions_owner_insert" on public.study_sessions;
create policy "study_sessions_owner_insert"
  on public.study_sessions
  for insert
  to authenticated
  with check (public.is_owner());

drop policy if exists "study_sessions_owner_update" on public.study_sessions;
create policy "study_sessions_owner_update"
  on public.study_sessions
  for update
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "study_sessions_owner_delete" on public.study_sessions;
create policy "study_sessions_owner_delete"
  on public.study_sessions
  for delete
  to authenticated
  using (public.is_owner());

-- 5.5 study_flashcards policies (owner-only)
drop policy if exists "study_flashcards_owner_select" on public.study_flashcards;
create policy "study_flashcards_owner_select"
  on public.study_flashcards
  for select
  to authenticated
  using (public.is_owner());

drop policy if exists "study_flashcards_owner_insert" on public.study_flashcards;
create policy "study_flashcards_owner_insert"
  on public.study_flashcards
  for insert
  to authenticated
  with check (public.is_owner());

drop policy if exists "study_flashcards_owner_update" on public.study_flashcards;
create policy "study_flashcards_owner_update"
  on public.study_flashcards
  for update
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "study_flashcards_owner_delete" on public.study_flashcards;
create policy "study_flashcards_owner_delete"
  on public.study_flashcards
  for delete
  to authenticated
  using (public.is_owner());

-- 5.6 study_messages policies (owner-only)
drop policy if exists "study_messages_owner_select" on public.study_messages;
create policy "study_messages_owner_select"
  on public.study_messages
  for select
  to authenticated
  using (public.is_owner());

drop policy if exists "study_messages_owner_insert" on public.study_messages;
create policy "study_messages_owner_insert"
  on public.study_messages
  for insert
  to authenticated
  with check (public.is_owner());

drop policy if exists "study_messages_owner_update" on public.study_messages;
create policy "study_messages_owner_update"
  on public.study_messages
  for update
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "study_messages_owner_delete" on public.study_messages;
create policy "study_messages_owner_delete"
  on public.study_messages
  for delete
  to authenticated
  using (public.is_owner());

-- -----------------------------------------------------------------------------
-- 6. Private Storage Bucket: study-materials (owner-only)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'study-materials',
  'study-materials',
  false,
  26214400,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "study_materials_owner_select" on storage.objects;
create policy "study_materials_owner_select"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'study-materials' and public.is_owner());

drop policy if exists "study_materials_owner_insert" on storage.objects;
create policy "study_materials_owner_insert"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'study-materials' and public.is_owner());

drop policy if exists "study_materials_owner_update" on storage.objects;
create policy "study_materials_owner_update"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'study-materials' and public.is_owner())
  with check (bucket_id = 'study-materials' and public.is_owner());

drop policy if exists "study_materials_owner_delete" on storage.objects;
create policy "study_materials_owner_delete"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'study-materials' and public.is_owner());
