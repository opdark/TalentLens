# TalentLens

**AI that helps candidates prepare and helps employers hire fairly. People make the decisions.**

**Live:** https://talentlens-beta-dusky.vercel.app · **Plan:** [TalentLens plan](https://docs.google.com/document/d/11E7GbuDaAr8TfcbOlOBhBj8Yy_8nyhkU1y0HZ05uHn8/edit?usp=sharing) · **Repo:** https://github.com/opdark/TalentLens

Hiring in any sector (healthcare, sales, farming, logistics, tech and more) still starts with a pile of CVs and a first round that is slow, inconsistent and easy to game. Candidates rarely get to practise, or hear back why they didn't move on.

TalentLens gives:
- **Candidates:** a job board, a CV fit score with suggested edits, and practice interviews with a voice AI that sounds like an expert in their field.
- **Employers:** an AI that reads the job description, designs a phased interview, screens every CV, and runs a fair, proctored first interview. Every score comes with evidence.

## What's inside

| For | Features |
|---|---|
| Candidates | Job board with sector search · CV check (fit score, gaps, suggested edits) · Practice interviews (voice, always-on mic, no interruptions, 16 languages with Gemini Live) · 100 free welcome points, then top-ups · Shared interview report |
| Employers | Upload a JD (PDF, Word, Markdown), paste it, or describe the job by voice → AI detects the domain, expert persona, key terms and licences to verify · Interview designer (conversation, spoken multiple-choice, video scenario; live vs practice difficulty) · AI CV screening and pipeline · Shortlist → booking link + live interview invite · Reports with evidence, PDF/TXT downloads, and share links for candidates |
| Interviews | A warm welcome, then questions prepared per candidate for the same competency, adapted to each answer · Experts per domain · 2–3 sentences per turn, plain words · 15 s locked transitions between phases · Connection-strength tracking with pause and reconnect · Live proctoring: one face in focus, external monitor blocked; no video leaves the device |
| Platform admins | Employer approvals and demo leads → pre-approved workspaces · Clients and usage (cost, revenue, margin per client, daily spend cap) · Editable plans, point rates and packs · Integrations (encrypted keys, one active payment provider) · AI agent configuration |
| Everyone | Connect Claude, ChatGPT or Cursor to your account (MCP) · Dark mode · Installable app (PWA) with an offline page · Mobile-first layouts |

## AI orchestration

Six agents run behind one gateway (`src/lib/ai/gateway.ts`). It records the cost of every call per client, enforces a platform-wide daily budget, and is provider-agnostic (DeepSeek by default; OpenAI, Anthropic and Moonshot supported).

| Agent | Job |
|---|---|
| Analyst | Reads the JD plus the company profile and builds the job context pack: domain, persona, competencies, must-verify items. Also screens and reviews CVs |
| Interviewer | Runs each phase as a domain expert, using layered context (below) |
| Evaluator | Scores each phase against its rubric, with quoted evidence |
| Reporter | Writes the employer report and the candidate-safe summary |
| Scenario writer | Writes one realistic video scenario per role |
| Job writer | Turns an employer's spoken job notes into a job description |

The interviewer's context is layered:
1. platform rules
2. company profile
3. job pack
4. phase competency
5. CV highlights
6. a rolling conversation summary

Layers 1–3 form a stable prefix that providers cache, which keeps long interviews accurate and cheap.

**Voice:** the admin picks a service per purpose (Admin → AI agents → Speech and voice), cheapest by default. Interview speech-to-text runs in the browser (free, always on). The interviewer's voice is the browser voice by default, with Smallest.ai or Gemini 3.8 Live as options, cached per sentence and each other's fallback. With Gemini Live, candidates can pick and switch between 16 interview languages. Spoken job notes are transcribed by DeepSeek, with the browser as fallback.

**Automation:** n8n workflows (`n8n/`) save each CV to the employer's Google Drive and log applicants in Google Sheets, tagged by fit level. Cal.com handles interview booking.

## Run locally

Requires Node 22 and Docker.

```bash
npm install
npx supabase start
npm run db:reset        # schema + config seed + demo data
npm run dev             # http://localhost:3000
```

Locally, AI, voice, SMS and payments run as realistic mocks until you add keys in **Admin → Integrations**, so every flow works offline.

Sign in with any demo account below.

**Tests:** `npm test`. Covers the points ledger (including concurrency), payment crediting, webhook signatures, OAuth (Google state and the MCP authorization server), the MCP protocol and multilingual translation.

## Default configuration

These come from `supabase/seed.sql` (platform settings) and `scripts/seed-demo.ts` (demo data), locally and in production.

**Demo accounts.** The password for all of them is `TalentLens!2026`. Change it on any public deployment: Supabase → Authentication → Users.

| Account | Role |
|---|---|
| admin@talentlens.example | Platform admin |
| hiring@northwind.example | Employer, Northwind Payments (tech) |
| hr@brightwaterhealth.example | Employer, Brightwater Health (healthcare) |
| jobs@harbourline.example | Employer, Harbourline (logistics and agriculture) |
| owner@atlaslogistics.example | Employer awaiting approval (Atlas Logistics) |
| emily@candidate.example | Candidate (Emily Carter) |
| james@candidate.example | Candidate (James Walker) |
| new@candidate.example | New candidate |

**Platform defaults** (all editable by the admin):

| Setting | Default |
|---|---|
| AI provider | DeepSeek (`deepseek-chat`) for all six agents |
| Interview voice | Browser voice. Smallest.ai and Gemini 3.8 Live are optional |
| Interview speech-to-text | Browser |
| Job-by-voice transcription | DeepSeek, with the browser as fallback |
| Candidate points | 100 free welcome points (once). Practice costs 50 (TalentLens job) or 70 (job from the web). CV check costs 10 |
| Point packs | Starter 100 pts / $3 · Plus 300 / $8 · Pro 1,000 / $24 |
| Employer plans | Free trial · Starter $49/mo · Growth $199/mo · Enterprise (custom) |
| Practice limits | 2 attempts per job, 24 h cooldown |
| Pause between phases | 15 s |
| AI daily spend cap | $15 across the platform |
| Mocks | On locally. In production only if `TL_ALLOW_MOCKS=true` |

**Environment variables** (`.env.example`):

| Name | What |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key (legacy API keys tab) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key. Server only |
| `APP_ENCRYPTION_KEY` | 32 random bytes, base64. Encrypts integration keys. Keep it stable: changing it makes saved keys unreadable |
| `NEXT_PUBLIC_APP_URL` | The public URL, without a trailing slash. Also the OAuth issuer for chat apps |
| `TL_ALLOW_MOCKS` | `true` makes services without a key use stand-ins instead of failing |

Provider keys (DeepSeek, Smallest.ai, Gemini, payments, SMTP, Google, Cal.com, n8n) aren't environment variables. They're entered in **Admin → Integrations** and stored encrypted.

## Connect a chat app (MCP)

Every account can connect Claude, ChatGPT, Cursor or any MCP client to TalentLens. The server address is:

```
https://talentlens-beta-dusky.vercel.app/api/mcp
```

It's also shown with a Copy button under **Chat apps**: employer Settings → Chat apps, candidate My account → Chat apps, or Chat apps in the admin sidebar.

**Claude.ai (custom connector)**
1. In Claude, open **Settings → Connectors → Add custom connector**.
2. Name it `TalentLens` and paste the server address. Leave the advanced OAuth fields empty: Claude registers itself.
3. Click **Connect**. TalentLens opens. Sign in, choose **Read**, or also tick **Make changes** (employers and admins), then **Allow**.
4. Back in Claude, enable the connector in a chat and ask, for example, "Who are my top candidates for the Data Analyst role?"

**ChatGPT:** Settings → Connectors (developer mode) → Create, then paste the same address with authentication set to OAuth. The sign-in and consent steps are the same.

**Claude Code, Cursor and other tools that use a key**
1. Under **Chat apps**, click **Create key**, name it, and optionally tick **Allow changes**.
2. Copy the key. It's shown once. Then:
   ```bash
   claude mcp add --transport http talentlens https://talentlens-beta-dusky.vercel.app/api/mcp --header "Authorization: Bearer tl_…"
   ```
   Or paste the "Config file" snippet into the tool's MCP settings.

**What each role can do**

| Role | Read | Change (only if allowed) |
| --- | --- | --- |
| Employer | `list_jobs`, `get_job`, `list_candidates`, `get_candidate`, `get_interview_report`, `hiring_overview` | `shortlist_candidate`, `reject_candidate`, `mark_hired`, `resend_interview_invite`, `create_job_draft`, `publish_job`, `close_job` |
| Candidate | `my_applications`, `my_practice_interviews`, `get_practice_feedback`, `my_points` | none |
| Platform admin | `platform_overview`, `list_companies`, `ai_usage` | `approve_company`, `reject_company`, `request_company_info` |

Change tools run the same server actions as the app's buttons, as that user, so every rule, limit, email and audit entry applies. The chat app asks before each change. Connected apps and keys are listed under Chat apps and can be disconnected at any time.

**Under the hood:** stateless Streamable HTTP at `/api/mcp`, plus an OAuth 2.1 authorization server built into the app: discovery at `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server`, dynamic client registration, client ID metadata documents, PKCE (S256), and rotating refresh tokens. `NEXT_PUBLIC_APP_URL` must match the public URL, because it's the OAuth issuer.

## Tech

- Next.js 16 (App Router)
- React 19 and TypeScript
- Supabase (Postgres, Auth, Storage)
- Plain CSS design system
- pdf-lib for reports
- MediaPipe face detection
- Vercel hosting

Architecture rules, the route map and the build log are in `BUILD_PLAN.md`; decisions are in `DECISIONS.md`; deployment and redeployment are in `DEPLOY.md`.
