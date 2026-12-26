# TalentLens

**AI that helps candidates prepare and helps employers hire fairly. People make the decisions.**

Hiring in any sector (healthcare, sales, farming, logistics, tech and more) still starts with a pile of CVs and a first round that is slow, inconsistent and easy to game. Candidates rarely get to practise, or hear back why they didn't move on.

TalentLens gives:
- **Candidates:** a job board, a CV fit score with suggested edits, and practice interviews with a voice AI that sounds like an expert in their field.
- **Employers:** an AI that reads the job description, designs a phased interview, screens every CV, and runs a fair, proctored first interview. Every score comes with evidence.

## What's inside

| For | Features |
|---|---|
| Candidates | Job board with sector search · CV check (fit score, gaps, suggested edits) · Practice interviews (voice, always-on mic, no interruptions) · Points with a free monthly allowance and top-ups · Shared interview report |
| Employers | Upload a JD (PDF, Word, Markdown) → AI detects the domain, expert persona, key terms and licences to verify · Interview designer (conversation, spoken multiple-choice, video scenario; live vs practice difficulty) · AI CV screening and pipeline · Shortlist → booking link + live interview invite · Reports with evidence, PDF/TXT downloads, and share links for candidates |
| Interviews | Questions generated per candidate for the same competency · Experts per domain · 2–3 sentences per turn, plain words · 15 s locked transitions between phases · Connection-strength tracking with pause and reconnect · Live proctoring: one face in focus, external monitor blocked; no video leaves the device |
| Platform admins | Employer approvals and demo leads → pre-approved workspaces · Clients and usage (cost, revenue, margin per client, daily spend cap) · Editable plans, point rates and packs · Integrations (encrypted keys, one active payment provider) · AI agent configuration |
| Everyone | Dark mode · Installable app (PWA) with an offline page · Mobile-first layouts |

## AI orchestration

Five agents run behind one gateway (`src/lib/ai/gateway.ts`). It records the cost of every call per client, enforces a platform-wide daily budget, and is provider-agnostic (DeepSeek by default; OpenAI, Anthropic and Moonshot supported).

| Agent | Job |
|---|---|
| Analyst | Reads the JD plus the company profile and builds the job context pack: domain, persona, competencies, must-verify items. Also screens and reviews CVs |
| Interviewer | Runs each phase as a domain expert, using layered context (below) |
| Evaluator | Scores each phase against its rubric, with quoted evidence |
| Reporter | Writes the employer report and the candidate-safe summary |
| Scenario writer | Writes one realistic video scenario per role |

The interviewer's context is layered:
1. platform rules
2. company profile
3. job pack
4. phase competency
5. CV highlights
6. a rolling conversation summary

Layers 1–3 form a stable prefix that providers cache, which keeps long interviews accurate and cheap.

**Voice:** speech-to-text runs in the browser (free and always on); text-to-speech uses Smallest.ai, cached per sentence, with the browser voice as a fallback.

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

Demo accounts (password `TalentLens!2026`):

| Account | Role |
|---|---|
| ama@candidate.example | Candidate |
| hiring@northwind.example | Employer (tech) |
| hr@korlehealth.example | Employer (healthcare) |
| jobs@harbourline.example | Employer (logistics and agriculture) |
| owner@kora.example | Employer awaiting approval |
| admin@talentlens.example | Platform admin |

**Tests:** `npm test`. Covers the points ledger (including concurrency), payment crediting, webhook signatures and OAuth state.

## Connect a chat app (MCP)

Every account can connect Claude, ChatGPT, Cursor or any MCP client to TalentLens at `https://<your-domain>/api/mcp`.

- **Claude.ai and ChatGPT:** add a custom connector with that address. The app signs in through TalentLens (OAuth 2.1 with PKCE, dynamic client registration or client metadata documents), and the user chooses **Read** or **Read and change** on the consent screen.
- **Claude Code, Cursor and other tools:** create an access key under **Chat apps** (employer Settings, candidate My account, or admin sidebar), optionally allowing changes, then:
  `claude mcp add --transport http talentlens https://<your-domain>/api/mcp --header "Authorization: Bearer tl_…"`

| Role | Read | Change (only if allowed) |
| --- | --- | --- |
| Employer | `list_jobs`, `get_job`, `list_candidates`, `get_candidate`, `get_interview_report`, `hiring_overview` | `shortlist_candidate`, `reject_candidate`, `mark_hired`, `resend_interview_invite`, `create_job_draft`, `publish_job`, `close_job` |
| Candidate | `my_applications`, `my_practice_interviews`, `get_practice_feedback`, `my_points` | none |
| Platform admin | `platform_overview`, `list_companies`, `ai_usage` | `approve_company`, `reject_company`, `request_company_info` |

Change tools run the same server actions as the app's buttons, as that user, so every rule, limit, email and audit entry applies. Connections and keys are listed under Chat apps and can be removed at any time. `NEXT_PUBLIC_APP_URL` must be the public URL: it's the OAuth issuer.

## Tech

- Next.js 16 (App Router)
- React 19 and TypeScript
- Supabase (Postgres, Auth, Storage)
- Plain CSS design system
- pdf-lib for reports
- MediaPipe face detection
- Vercel hosting

Architecture rules, the route map and the build log are in `BUILD_PLAN.md`; decisions are in `DECISIONS.md`; deployment is in `DEPLOY.md`.
