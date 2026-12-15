# Personal Educational Hub & AI Portfolio Platform

A full-stack, single-owner **Developer-Scholar** platform built with **Next.js 14 (App Router)**, **Supabase**, and **Google Gemini 2.5**. It pairs a **public, self-updating developer portfolio and grounded Personal AI Twin** with a **3-layer locked private command center** housing three AI-powered productivity workspaces — architected to run **100% on free-tier infrastructure** (Vercel Hobby, Supabase Free, and Google AI Studio Free).

---

## Executive Overview

### Public Surface (`/` & `/api/chat/portfolio`)
- **Self-Updated Developer Portfolio**: Editorial bento showcase presenting your bio, categorized skills, featured work, and filterable chronological achievements timeline — always synced from Supabase with zero manual redeploys.
- **Grounded Personal AI Twin**: Floating and docked streaming SSE chat assistant (`gemini-2.5-flash`) with configurable **First-Person** or **Third-Person** persona. Strictly grounded in your live `profile` and `achievements` database records so recruiters and visitors get accurate, cited answers about your work without hallucinations or off-topic drift.

### Private Single-Owner Command Center (`/dashboard`)
1. **Module 1 — Portfolio Manager (`/dashboard/portfolio`)**:
   - **One-Click Initial Portfolio Generator**: Fetches your GitHub profile and top repositories, synthesizes a sharp bio, headline, categorized skills, and curated project achievements via Gemini, and idempotently upserts them into Supabase.
   - **Automated Daily GitHub Sync**: Scheduled via Vercel Cron (`/api/cron/sync-github`) every midnight UTC (plus a manual **Sync GitHub Now** trigger) to detect new repositories and releases, write concise achievement summaries, and upsert without duplicates (`external_id`).
   - **Smart Social Post Importer**: Paste a LinkedIn or X (Twitter) post URL or raw text to extract a clean, structured achievement card — complete with graceful login-wall fallback and an editable preview before publishing.
   - **Full Profile & Achievements CRUD**: Edit identity, social links, AI Twin persona, skill categories, featured pins, and custom ordering.

2. **Module 2 — Project Ideas Generator & Architect (`/dashboard/projects`)**:
   - **Domain Ideation Engine**: Uses `gemini-2.5-pro` (with automatic `gemini-2.5-flash` fallback) to architect 3–5 concrete software ideas tailored to your domain, skill level, tech stack, and timeline — complete with real competitor analysis, differentiation angles, MVP/non-functional requirements, system design, interactive **Mermaid.js** architecture diagrams, portfolio impact scores (1–10), and a single highlighted **Best Starting Pick**.
   - **Custom Idea Critic**: Pitch your own software idea for a candid verdict (`Strong`, `Promising`, `Needs Pivot`, `Saturated`), viability score (1–100), blind spots, competitive benchmark, and an upgraded full blueprint.
   - **One-Click AI Builder Prompt**: Synthesizes a copy-paste-ready 8-section master specification prompt for AI coding agents and persists it directly to your **Saved Library**.

3. **Module 3 — LearnHub Multimodal AI Study Companion (`/dashboard/learnhub`)**:
   - **Direct-to-Storage Uploads (Up to 25 MB)**: Drag-and-drop `.pdf`, `.docx`, or `.pptx` files upload directly from the browser to a private Supabase Storage bucket via short-lived signed URLs — completely bypassing Vercel's 4.5 MB serverless body limit.
   - **Smart Server-Side Extraction**: Extracts selectable text from PDFs (`pdf-parse`) with automatic **Gemini multimodal OCR fallback** for scanned/image-only PDFs; extracts clean Word text (`mammoth`), numerically ordered PowerPoint slides plus speaker notes (`jszip` + `xml2js`), and timestamped YouTube lecture transcripts (`youtube-transcript` + oEmbed).
   - **Multilingual Study Workspace**: Generates structured Markdown study guides (`dir="auto"` for seamless Arabic/RTL and English/LTR rendering), interactive 3D flip-card decks & expandable study sheets (Easy/Medium/Hard), on-demand non-duplicate flashcard expansion, live post-ingestion **Language Switching**, and a persistent **material-grounded streaming AI Tutor**.

---

## Architecture Overview

```mermaid
flowchart TD
    Visitor["Public Visitor / Recruiter"] --> PublicSite["Public Portfolio (/)"]
    PublicSite --> AiTwinApi["POST /api/chat/portfolio (SSE Stream)"]

    Owner["Single Owner (OWNER_EMAIL)"] --> Login["Owner Login (/login + /auth/callback)"]
    Login --> L1["Layer 1: Edge Middleware (middleware.ts)"]
    L1 --> L2["Layer 2: Server Guard (getOwnerSession / requireOwnerSession)"]
    L2 --> Dash["Private Command Center (/dashboard/*)"]
    Dash --> Mod1["Portfolio Manager (/dashboard/portfolio)"]
    Dash --> Mod2["Project Architect (/dashboard/projects)"]
    Dash --> Mod3["LearnHub Studio (/dashboard/learnhub)"]

    Mod3 --> SignedUrl["POST /api/learnhub/upload-url"]
    SignedUrl --> Storage["Supabase Private Storage (study-materials, <= 25 MB)"]
    Storage --> Ingest["POST /api/learnhub/ingest-file"]

    VercelCron["Vercel Cron (0 0 * * * UTC)"] --> CronApi["GET /api/cron/sync-github (Bearer CRON_SECRET)"]
    CronApi --> AdminClient["Supabase Admin Client (Service Role)"]
    CronApi --> GitHub["GitHub REST API (+ optional GITHUB_TOKEN)"]

    Mod1 --> L3["Layer 3: Postgres RLS (public.is_owner())"]
    Mod2 --> L3
    Ingest --> L3
    AdminClient --> DB["Supabase Postgres (6 Tables + RLS)"]
    L3 --> DB
    AiTwinApi --> DB

    AiTwinApi --> GeminiFlash["Gemini 2.5 Flash (gemini-2.5-flash)"]
    CronApi --> GeminiFlash
    Ingest --> GeminiFlash
    Mod2 --> GeminiPro["Gemini 2.5 Pro (gemini-2.5-pro)"]
    GeminiPro -. "Auto 429/5xx Fallback + Zod Repair" .-> GeminiFlash
```

### 3-Layer Single-Owner Security Model
1. **Layer 1 — Edge Middleware (`middleware.ts`)**: Intercepts `/dashboard/*` and all private `/api/{portfolio,projects,learnhub,dashboard}/*` routes, refreshes the Supabase session cookie, and enforces exact case-insensitive match against `OWNER_EMAIL`.
2. **Layer 2 — Server Component & Route Handler Guards (`lib/auth.ts`)**: Every dashboard layout and private API route independently verifies `getOwnerSession()` or `requireOwnerSession()` on the server (never trusting client state).
3. **Layer 3 — Database & Storage Row Level Security (`supabase/schema.sql`)**: Postgres RLS policies use `public.is_owner()` (comparing `auth.jwt() ->> 'email'` to your owner email). Public visitors can only `SELECT` from `profile` and `achievements`; all writes and all private tables (`project_ideas`, `study_sessions`, `study_flashcards`, `study_messages`, and `study-materials` storage objects) are strictly owner-only.

---

## Tech Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| **Framework** | Next.js 14.2 (App Router), React 18, TypeScript 5 | Server Components, Route Handlers, Edge Middleware, SEO (`robots.ts`, `sitemap.ts`) |
| **Styling & UI** | Tailwind CSS 3, Radix UI Primitives, Lucide Icons, Framer Motion, Sonner | Developer-Scholar dark/light design system, 3D flip cards, accessible modals/tabs, toasts |
| **Database & Auth** | Supabase Postgres, Supabase Auth (Email + GitHub OAuth), Supabase Storage | 6 relational tables with RLS, private `study-materials` bucket with signed uploads |
| **AI & Streaming** | `@google/genai` (`gemini-2.5-pro` & `gemini-2.5-flash`), Zod 3 | Structured JSON with Zod validation & repair retry, Pro-to-Flash fallback, SSE streaming |
| **Content & Visuals** | `react-markdown`, `remark-gfm`, `rehype-highlight`, `highlight.js`, `mermaid` | Bilingual `dir="auto"` notes, syntax-highlighted `dir="ltr"` code, live architecture diagrams |
| **Document Extractors** | `pdf-parse`, `mammoth`, `jszip`, `xml2js`, `youtube-transcript` | Server-side PDF/DOCX/PPTX/YouTube ingestion (+ Gemini OCR fallback for scanned PDFs) |
| **Automation** | Vercel Cron (`vercel.json`) + GitHub REST API | Daily midnight UTC portfolio synchronization secured by constant-time `CRON_SECRET` check |

---

## Complete Route Map

### Public Pages & SEO Assets
| Route | Access | Description |
| --- | --- | --- |
| `/` | Public | Self-updated Developer-Scholar portfolio, skills bento, achievements timeline, and floating Personal AI Twin chat |
| `/login` | Public | Single-owner sign-in portal (Email/Password and GitHub OAuth) |
| `/auth/callback` | Public | Supabase OAuth/PKCE code exchange handler with owner email verification |
| `/robots.txt` | Public | Generated by `app/robots.ts` — allows `/`, disallows `/dashboard`, `/login`, `/auth`, `/api` |
| `/sitemap.xml` | Public | Generated by `app/sitemap.ts` — indexes `/` using `NEXT_PUBLIC_SITE_URL` / `VERCEL_URL` |
| `/icon.svg` | Public | Minimal indigo/emerald Developer-Scholar SVG favicon (`app/icon.svg`) |

### Owner-Protected Dashboard Pages
| Route | Access | Description |
| --- | --- | --- |
| `/dashboard` | Owner Only | Live Command Center: readiness pills, setup checklist, 4 KPI cards, and recent activity across all modules |
| `/dashboard/portfolio` | Owner Only | Module 1: Profile & skills editor, AI Twin persona, GitHub sync/bootstrap, achievements CRUD, social post importer |
| `/dashboard/projects` | Owner Only | Module 2: Domain idea generator, custom idea critic, Mermaid system designs, builder prompts, saved library |
| `/dashboard/learnhub` | Owner Only | Module 3: Document & YouTube ingestor, study guide, 3D flashcards, language switcher, streaming lecture tutor |

### API Routes
| Endpoint | Methods | Access | Description |
| --- | --- | --- | --- |
| `/api/chat/portfolio` | `POST` | Public | Streaming SSE Personal AI Twin grounded in live `profile` + `achievements` |
| `/api/cron/sync-github` | `GET`, `POST` | Cron Secret or Owner | Automated daily (`GET`, `Authorization: Bearer <CRON_SECRET>`) & manual (`POST`) GitHub repo/release sync |
| `/api/portfolio/profile` | `GET`, `PUT` | Owner Only | Fetch or upsert portfolio profile, skills, socials, and AI Twin persona |
| `/api/portfolio/achievements` | `GET`, `POST`, `PATCH`, `DELETE` | Owner Only | Full achievements CRUD, featured pin toggle, and batch sort-order reordering |
| `/api/portfolio/generate-initial` | `POST` | Owner Only | Bootstrap profile bio, skills, and curated achievements from GitHub via Gemini |
| `/api/portfolio/import-post` | `POST` | Owner Only | Extract structured achievement card from X/LinkedIn URL or pasted post text |
| `/api/projects/ideate` | `POST` | Owner Only | Generate 3–5 researched software blueprints with Mermaid diagrams & Best Pick |
| `/api/projects/critique` | `POST` | Owner Only | Critically evaluate a custom pitch and return verdict + upgraded blueprint |
| `/api/projects/builder-prompt` | `POST` | Owner Only | Synthesize and optionally persist an 8-section AI coding agent builder prompt |
| `/api/projects/saved` | `GET`, `POST`, `PATCH`, `DELETE` | Owner Only | Manage bookmarked project blueprints in `project_ideas` |
| `/api/learnhub/upload-url` | `POST` | Owner Only | Issue signed direct-upload URL for Supabase private `study-materials` bucket |
| `/api/learnhub/ingest-file` | `POST` | Owner Only | Extract PDF/DOCX/PPTX from storage, generate summary & flashcards, persist session |
| `/api/learnhub/ingest-youtube` | `POST` | Owner Only | Fetch YouTube oEmbed + timestamped transcript, generate summary & flashcards |
| `/api/learnhub/sessions` | `GET`, `PATCH`, `DELETE` | Owner Only | List/load study sessions with relations, rename session, or cascade-delete (+ storage cleanup) |
| `/api/learnhub/switch-language` | `POST` | Owner Only | Regenerate session summary and flashcards in a new language from saved `raw_content` |
| `/api/learnhub/flashcards/more` | `POST` | Owner Only | Generate and append strictly non-duplicate additional flashcards |
| `/api/learnhub/chat` | `POST` | Owner Only | Persist user message, stream grounded lecture tutor SSE reply, persist assistant reply |

---

## Step-by-Step Deployment Guide (100% Free-Tier Friendly)

### Step 1: Supabase Setup (Free Plan)

1. **Create a Free Project**:
   - Sign in at [supabase.com](https://supabase.com) and click **New Project**.
   - Choose a region close to your Vercel region and set a strong database password.

2. **Run the Database Schema & RLS Script**:
   - Open [`supabase/schema.sql`](./supabase/schema.sql) in this repository.
   - Locate `public.is_owner()` (around line 25) and replace `your-owner-email@example.com` with the **exact email address** you will use for `OWNER_EMAIL`:
     ```sql
     select lower(coalesce(auth.jwt() ->> 'email', '')) = lower('your-real-email@example.com');
     ```
   - Copy the full contents of `supabase/schema.sql`, paste into **Supabase Dashboard → SQL Editor → New Query**, and click **Run**. (The script is idempotent and safe to re-run.)

3. **Verify Tables, RLS Policies, and Private Storage Bucket**:
   - **Table Editor**: Confirm all 6 tables exist with **RLS enabled** (shield badge):
     1. `profile` (public read, owner write)
     2. `achievements` (public read, owner write)
     3. `project_ideas` (strictly owner-only)
     4. `study_sessions` (strictly owner-only)
     5. `study_flashcards` (strictly owner-only, cascade delete)
     6. `study_messages` (strictly owner-only, cascade delete)
   - **Storage**: Confirm the private bucket `study-materials` exists (`Public: OFF`, max file size `25 MB`, restricted to PDF/DOCX/PPTX MIME types) with owner-only storage policies.

4. **Configure Supabase Authentication**:
   - Go to **Authentication → Providers**:
     - Ensure **Email** is enabled (you can create your single owner user manually under **Authentication → Users → Add User** with your exact `OWNER_EMAIL`).
     - *(Optional)* Enable **GitHub OAuth**: create a GitHub OAuth App at **GitHub → Settings → Developer settings → OAuth Apps** with Authorization callback URL `https://<your-project-ref>.supabase.co/auth/v1/callback`, then paste the Client ID & Secret into Supabase.
   - Go to **Authentication → URL Configuration**:
     - Set **Site URL** to your production domain (or `http://localhost:3000` during local testing).
     - Under **Redirect URLs**, add both:
       - `http://localhost:3000/auth/callback`
       - `https://<your-app>.vercel.app/auth/callback`
   - **Security Best Practice**: Go to **Authentication → Providers → Email** (or **User Signups**) and **disable "Allow new users to sign up"** once your owner account is created. Even if left enabled, all 3 security layers reject any email other than `OWNER_EMAIL`, but disabling public sign-ups keeps your Supabase Auth table spotless.

5. **Copy Your Supabase Keys**:
   - Go to **Project Settings → API** and note:
     - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
     - `anon / public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY` (**server-only — never expose to the browser**)

---

### Step 2: Google Gemini API Key (Free Tier)

1. Visit **Google AI Studio**: [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Click **Create API key** (select or create a Google Cloud project) and copy the key for `GEMINI_API_KEY`.
3. **How Model Routing & Fallback Works (`lib/gemini.ts`)**:
   - **`gemini-2.5-flash`** powers high-speed, free-tier-friendly workflows: Personal AI Twin chat, GitHub repo/release synthesis, social post extraction, LearnHub summaries/flashcards/OCR fallback, and grounded lecture Q&A.
   - **`gemini-2.5-pro`** powers deep reasoning in **Project Architect** (competitive ideation, custom idea critique, and master builder prompts).
   - If `gemini-2.5-pro` hits a free-tier rate limit (`429`), quota exhaustion, or temporary `5xx` error, `lib/gemini.ts` **automatically falls back to `gemini-2.5-flash`** and performs an automatic **Zod schema repair retry** if malformed JSON is ever returned — so workflows stay reliable on the free tier.

---

### Step 3: Local Development

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Configure Environment Variables**:
   Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
   Fill in each variable:

   | Variable | Required | Exposure | Description |
   | --- | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public | Your Supabase Project URL (`https://<ref>.supabase.co`) |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public | Supabase publishable `anon` key used with RLS |
   | `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server Only | Admin key used exclusively by `/api/cron/sync-github` for unattended cron runs |
   | `GEMINI_API_KEY` | Yes | Server Only | Google AI Studio API key powering all Gemini 2.5 features |
   | `OWNER_EMAIL` | Yes | Server Only | Single-owner login email (must exactly match `public.is_owner()` in `supabase/schema.sql`) |
   | `CRON_SECRET` | Yes | Server Only | Random secret (minimum 16 chars; e.g. `openssl rand -hex 32`) authenticating Vercel Cron |
   | `GITHUB_TOKEN` | Optional | Server Only | GitHub Personal Access Token (public read scope) raising GitHub API limit from 60 → 5,000 req/hr |
   | `NEXT_PUBLIC_SITE_URL` | Optional | Public | Canonical site URL (e.g. `https://yourdomain.com`) used by `robots.ts` & `sitemap.ts` (falls back to `VERCEL_URL`) |

3. **Run the Development Server**:
   ```bash
   npm run dev
   ```
   - Public Portfolio: `http://localhost:3000`
   - Owner Login: `http://localhost:3000/login`
   - Private Dashboard: `http://localhost:3000/dashboard`

4. **Quality Verification Scripts**:
   ```bash
   npm run typecheck   # tsc --noEmit
   npm run lint        # next lint
   npm run build       # production Next.js build
   ```

---

### Step 4: Deploy to Vercel Free Hobby Tier

1. **Push to GitHub**:
   Push your repository to a private or public GitHub repository.
2. **Import into Vercel**:
   - Go to [vercel.com/new](https://vercel.com/new), import your repository (Framework Preset: **Next.js**).
3. **Add Environment Variables**:
   - In **Project Settings → Environment Variables**, add all 7 variables from `.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `OWNER_EMAIL`, `CRON_SECRET`, and optional `GITHUB_TOKEN` / `NEXT_PUBLIC_SITE_URL`) for **Production** (and Preview if desired).
4. **Deploy**:
   - Click **Deploy**. After the build finishes, copy your live `https://<your-app>.vercel.app` domain and make sure `https://<your-app>.vercel.app/auth/callback` is listed in Supabase **Authentication → URL Configuration → Redirect URLs**.
5. **Automated Daily GitHub Sync (`vercel.json`)**:
   - [`vercel.json`](./vercel.json) registers a Hobby-tier-compatible daily cron job:
     ```json
     {
       "crons": [
         {
           "path": "/api/cron/sync-github",
           "schedule": "0 0 * * *"
         }
       ]
     }
     ```
   - Every day at `00:00 UTC`, Vercel invokes `GET /api/cron/sync-github` with `Authorization: Bearer <CRON_SECRET>`. The handler verifies the token using constant-time SHA-256 comparison (`verifyCronOrOwnerAuth`), checks for new GitHub repos/releases not yet in `achievements`, synthesizes cards via Gemini, upserts idempotently, and updates `profile.last_synced_at`.
6. **How Large File Uploads Bypass Vercel's 4.5 MB Limit**:
   - Vercel Serverless Functions cap HTTP request bodies at 4.5 MB.
   - Instead of sending `.pdf`/`.docx`/`.pptx` files through Next.js API routes, LearnHub calls `POST /api/learnhub/upload-url` to obtain a short-lived Supabase signed upload URL, uploads the binary **directly from the browser to Supabase Storage (`study-materials`)** with live progress (up to **25 MB**), and then calls `POST /api/learnhub/ingest-file` with only the tiny JSON `filePath`.

---

## Post-Deployment Verification Checklist

- [ ] **Owner Auth Lockdown**: Visit `/dashboard` while signed out → redirected to `/login`. Attempt sign-in with any non-owner email → blocked with `unauthorized` error.
- [ ] **Portfolio Bootstrap**: Sign in with `OWNER_EMAIL` → open `/dashboard/portfolio` → enter your GitHub username → click **Generate Initial Portfolio** → confirm profile, skills, and achievements populate.
- [ ] **Public Portfolio & AI Twin**: Open `/` in an incognito window → confirm your portfolio renders cleanly and test a question in **Ask My AI Twin** (verify streaming SSE and accurate citations).
- [ ] **Manual & Cron GitHub Sync**: Click **Sync GitHub Now** in `/dashboard/portfolio` → confirm `Last GitHub Sync` updates on `/dashboard`.
- [ ] **Project Architect**: Open `/dashboard/projects` → generate blueprints for a domain → confirm Mermaid diagram renders, click **Save**, and generate a **Builder Prompt**.
- [ ] **LearnHub Studio**: Open `/dashboard/learnhub` → upload a PDF/PPTX/DOCX or paste a YouTube lecture URL → verify study guide, 3D flashcards, language switcher, and streaming Q&A persist across page reloads.

---

## Troubleshooting

| Issue | Cause | Fix |
| --- | --- | --- |
| **Redirected to `/login?error=unauthorized`** | Signed-in email does not match `OWNER_EMAIL` or `public.is_owner()` | Verify `OWNER_EMAIL` in `.env.local`/Vercel and the email inside `public.is_owner()` in `supabase/schema.sql` match identically (case-insensitive, no stray spaces). Re-run `supabase/schema.sql` if you updated it. |
| **GitHub Sync returns HTTP 403 / Rate Limit** | Unauthenticated GitHub REST API is capped at 60 requests/hour per shared IP | Add a free GitHub Personal Access Token (public read access) as `GITHUB_TOKEN` in Vercel/local env to raise the quota to 5,000 requests/hour. |
| **Scanned or Image-Only PDFs** | `pdf-parse` extracts fewer than 80 non-whitespace characters from image scans | Handled automatically — `lib/extractors/pdf.ts` falls back to Gemini 2.5 Flash multimodal binary extraction (`extractTextFromBinaryWithGemini`). Ensure the PDF is readable, unencrypted, and under 25 MB. |
| **YouTube Ingestion Fails ("Transcripts Disabled")** | Video creator disabled captions or video is private/age-restricted | Only public videos with manual or auto-generated YouTube captions can be ingested via `youtube-transcript`. For private lectures, export slides/notes as PDF/PPTX and upload via Document mode. |
| **LinkedIn / X Import Shows Login Wall** | LinkedIn and some X posts block server-side scraping behind authentication | Handled gracefully — the importer highlights the **Post Text** textarea so you can paste the post copy directly while preserving the original URL for Gemini extraction. |
| **Database Schema Error Banner on Dashboard** | `supabase/schema.sql` has not been executed yet | Run `supabase/schema.sql` in the Supabase SQL Editor and refresh `/dashboard`. |
