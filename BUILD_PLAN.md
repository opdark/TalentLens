# TalentLens build plan

Source of truth for the build. **Read fully before writing code.** Progress is tracked at the bottom.

- **Approved designs:** the design canvas (https://claude.ai/artifact/1WL7CK7myKvezq2rMQbogw). A local copy of every screen is in `design/*.dc.html`; open the relevant one and match it: layout, copy, states and spacing.
- **Deadline:** Mon 2026-12-28 04:00 GMT. Live link (Vercel) plus a demo video.
- **Stack:** Next.js 16 (App Router, `src/`), React 19, TypeScript, Supabase (Postgres, Auth, Storage), plain CSS from the design library. No Tailwind and no shadcn. Next 16 differs from older versions: read `node_modules/next/dist/docs/` when unsure. For example, middleware is `src/proxy.ts`, and `params`, `searchParams` and `cookies()` are async.

## Run locally

```bash
npx supabase start          # local Postgres/Auth/Storage (ports 54321–54324)
npm run db:reset            # apply migrations + seed config + seed demo data
npm run dev                 # http://localhost:3000
```

Demo accounts (password `TalentLens!2026`):

| Account | Role |
|---|---|
| emily@candidate.example | Candidate (Emily Carter), verified, 100 welcome points |
| james@candidate.example | Candidate (James Walker), verified |
| new@candidate.example | Candidate, phone not verified |
| hiring@northwind.example | Employer, Northwind Payments (Michael Reed), approved |
| hr@brightwaterhealth.example | Employer, Brightwater Health (Sarah Thompson), approved |
| jobs@harbourline.example | Employer, Harbourline Freight (Daniel Hughes), approved |
| owner@atlaslogistics.example | Employer, Atlas Logistics (Ryan Cooper), pending approval |
| admin@talentlens.example | Platform admin |

**Local email:** Mailpit at http://127.0.0.1:54324.

**Mocks:** with `TL_ALLOW_MOCKS=true` (the local default), AI, voice, SMS and payment calls without a configured key use local mocks. Every feature must work end to end with mocks.

## Architecture rules (all workstreams)

1. **Data access.** The browser never queries tables; RLS denies everything. Server Components, Server Actions and Route Handlers check the user with `src/lib/auth.ts` (`requireRole`, `requireEmployer`, `requireAdmin`), then use `db()` (service role).
   - **Scope every employer query by `org_id`** from `requireEmployer()`.
   - **Scope every candidate query by `candidate_id = profile.id`.**
2. **AI** goes only through `chat()` in `src/lib/ai/gateway.ts`.
   - Always pass `purpose`, `ctx` (`orgId`/`userId`/`sessionId`) for cost tracking, and a `mock` that returns realistic output for local dev.
   - Put stable context first in `messages` (platform rules → company → job pack), then the changing parts, so providers can cache the prefix.
3. **Points.** Use `spend()` in `src/lib/points.ts` (atomic) for CV reviews (10 pts) and practice interviews (50 pts on TalentLens jobs, 70 on outside jobs).
   - Employer-sponsored practice is free to the candidate (`interview_sessions.sponsored=true`).
   - Call `ensureWelcomePoints(profile)` when a candidate opens their account or points (grants once, ever).
   - Refund with `refund()` if the AI call fails after spending.
4. **Secrets:** integration secrets and OAuth tokens are encrypted with `encrypt`/`decrypt` in `src/lib/crypto.ts`. Never send them to the browser; show only `mask()`.
5. **Employers never see technical terms:** no model, token, API, LLM, n8n or provider names in employer- or candidate-facing UI. Plain words: "AI", "interviews left this month".
6. **UI:** use the design classes (`tl-btn`, `tl-card`, `tl-table`…) and the shared kit in `src/components/ui` (`Modal`, `Drawer`, `Confirm`/`useConfirm`, `useToast`, `usePager` + `Pager`, `Combobox`, `ThemeToggle`, `Logo`, `Spinner`, `Signal`, `Field`, `DOMAINS`).
   - Don't re-create these.
   - **Tables:** every table is paginated (10/25/50/100).
   - **Sensitive actions:** confirmed in a dialog.
   - **Copy:** one purpose per page, minimal copy, no cards inside cards.
   - **Theme:** dark mode works everywhere. Colours always come from `var(--…)`.
   - **Inputs:** custom-styled, never browser defaults.
   - **Interactive elements:** pointer cursor.
7. **Forms** use Server Actions with zod validation. Return `{ ok: false, error }` rather than throwing for user errors.
8. **Speaking style for every AI agent:** plain words, simple grammar, 2–3 sentences per turn, max; one question at a time; never interrupts; respectful.
9. **Ownership:**
   - Only edit files in your workstream's paths (below). Shared files (`src/lib/*.ts` at the top level, `src/components/ui`, `src/styles`, `supabase/migrations`, `src/app/layout.tsx`, `src/app/globals.css`) are owned by the lead.
   - **Need a schema change?** Add a NEW migration file named `supabase/migrations/2026122600xxxx_<workstream>_<what>.sql`, apply it with `npx supabase migration up`, then run `npm run db:types`. Never edit existing migrations.
   - **Need a shared change?** Note it in your final report.
10. **Verification.** Run `npm run typecheck` and `npm run lint`; both must pass for your files.
    - Test your pages in the running dev server (`curl` or Playwright in `/home/thomas/workspace/Interviewer/node_modules/playwright`).
    - Do NOT run `next build` or start another dev server; the lead runs one on port 3000.
    - Do not commit; the lead commits.

## Route map

| Area | Routes | Workstream |
|---|---|---|
| Public site | `/` job board · `/jobs/[id]` · `/for-employers` · `/pricing` · `/demo` · `/offline` | A |
| Auth | `/sign-in` · `/sign-up` (candidate) · `/auth/callback` · `/sign-out` | A |
| Candidate | `/account` (tabs: profile, cvs, applications, practice, points) · `/cv-check` · `/cv-check/[id]` · `/r/[token]` (shared report) | A |
| Interview | `/practice/[jobId]` (setup) · `/interview/[sessionId]/check` · `/interview/[sessionId]` (room: conversation, MCQ, video, transitions) · `/interview/[sessionId]/feedback` | B |
| Employer | `/employer` (jobs) · `/employer/sign-up` · `/employer/onboarding` · `/employer/jobs/new` · `/employer/jobs/[id]` (candidates) · `/employer/jobs/[id]/design` · `/employer/candidates` · `/employer/reports/[id]` · `/employer/settings` · `/invite/[token]` | C |
| Admin | `/admin` (approvals + demo leads) · `/admin/usage` · `/admin/pricing` · `/admin/integrations` · `/admin/agents` | D |
| Services | `src/lib/payments/*` · `src/lib/sms/*` · `src/lib/voice/*` · `src/lib/email.ts` · `src/lib/automation.ts` · `src/lib/calendar.ts` · `src/lib/google/*` · `/api/payments/*` · `/api/webhooks/*` · `/api/google/*` · `n8n/` | E |

### Workstream paths

- **A, candidate and public:**
  - `src/app/(site)/**`, `src/app/(auth)/**`, `src/app/account/**`, `src/app/cv-check/**`, `src/app/r/**`
  - `src/components/site/**`, `src/components/candidate/**`
  - `src/lib/ai/agents/cv.ts`, `src/lib/candidate/**`
  - `public/manifest.webmanifest`, `public/sw.js`, `public/icons/**`
- **B, interview runtime:**
  - `src/app/practice/**`, `src/app/interview/**`, `src/app/api/interview/**`, `src/app/api/voice/**`
  - `src/components/interview/**`
  - `src/lib/interview/**`, `src/lib/ai/agents/{interviewer,evaluator,reporter,scenario}.ts`
- **C, employer:**
  - `src/app/employer/**`, `src/app/invite/**`, `src/app/api/employer/**`
  - `src/components/employer/**`
  - `src/lib/employer/**`, `src/lib/ai/agents/analyst.ts`, `src/lib/pdf/**`
- **D, platform admin:**
  - `src/app/admin/**`, `src/app/api/admin/**`
  - `src/components/admin/**`, `src/lib/admin/**`
- **E, services:**
  - `src/lib/payments/**`, `src/lib/sms/**`, `src/lib/voice/**`, `src/lib/google/**`
  - `src/lib/email.ts`, `src/lib/automation.ts`, `src/lib/calendar.ts`
  - `src/app/api/payments/**`, `src/app/api/webhooks/**`, `src/app/api/google/**`, `src/app/api/calendar/**`
  - `n8n/**`

### Cross-workstream contracts

These stubs exist now; implement them in place and keep the signatures.

- `reviewCv()`: `src/lib/ai/agents/cv.ts` (A). Used by C for employer CV screening.
- `createCheckout()`, `verifyAndCredit()`: `src/lib/payments` (E). Used by A.
- `sendSms()`: `src/lib/sms` (E). Used by A for phone verification.
- `synthesize()`: `src/lib/voice` (E). Used by B's `/api/voice/tts`.
- `sendEmail()` (E): used by A, C, D.
- `emit()`: `src/lib/automation.ts` (E). Used by A (`application.created`), B (`interview.completed`), C (`application.shortlisted`), D (`employer.approved`).
- `bookingLinkFor()`: `src/lib/calendar.ts` (E). Used by C when shortlisting.
- `defaultPhases()`, `practiceLevel()`, `band()`: `src/lib/phases.ts`.
- `fileToText()`: `src/lib/files.ts`.

## Product rules

Summary; the designs show the details.

### Jobs

- **Dates:** posted date and close date. Closed jobs disable applying.
- **Practice:** a per-job switch. Practice is one level easier than live, and levels are never shown to candidates.
- **Domain:** any sector. The Analyst detects the domain, expert persona, key terms and must-verify items from the job description and the company profile.

### Interview

- **Phases:** conversation, MCQ (read aloud) and video (one video per role).
- **Questions:** generated per candidate for the same competency and rubric.
- **Mic:** always on; the agent never interrupts.
- **Between phases:** a 15 s countdown with no pause button. Finished or timed-out phases are locked.
- **Connection:** strength shown in the top bar; on drop, pause and reconnect.
- **Proctoring (live only):** verification before the start; continuous one-face and in-focus checks; external monitor blocked.

### Interviewer context layers

1. Platform rules
2. Company profile
3. Job pack: domain, persona, terms, must-verify
4. Phase competency
5. CV highlights
6. Rolling summary

### Reports

- **Employer report:** download the performance report as PDF, and the transcript as PDF or TXT. Choose sections and an anonymise option. Downloads are logged.
- **Share link:** an expiring, revocable link. The candidate view shows only the overall score and per-phase summaries: no questions, no transcript.

### Candidates

- **Free points:** 100 pts once, after verified email and phone. Nothing expires.
- **Point costs:** CV review 10 pts, practice 50 pts (70 for outside jobs).
- **Top-ups:** packs paid through the active payment provider.
- **Limits:** 2 attempts per job, 24 h cooldown.

### Employers

- **Approval:** approved by platform admins before publishing jobs or seeing candidates. There are two paths: self-serve sign-up, or a demo lead turned into a pre-approved workspace.
- **Plan limits:** hard limits with an upgrade prompt.
- **Connections:** employers connect only their calendar and Google account.

### Platform admin

- Integrations, including payments with one active provider.
- AI agents.
- Pricing: plans, point rates, packs and candidate limits.
- Clients and usage: cost, revenue and margin per client; the daily spend cap.

### PWA

- Manifest, service worker (app shell), offline page and install prompt.

## Progress

- [x] Foundation (lead): schema, seed, auth/role guards, crypto, AI gateway with cost metering and mocks, points, UI kit, contracts
- [x] A — Candidate and public
- [x] B — Interview runtime
- [x] C — Employer
- [x] D — Platform admin
- [x] E — Services
- [x] Integration pass: 8 end-to-end journeys pass, 12 seam bugs fixed
- [x] Security review: 10 issues fixed (see DECISIONS.md 11–15)
- [x] Production build passes; README, DEPLOY.md, DEMO_SCRIPT.md
- [x] Jobs from the web + paste a job (migration `20261226001100_web_jobs`, `src/lib/jobsources/*`): board shows "From the web" (Remotive, Himalayas, Arbeitnow) under native results when searching; Check my fit / Practise turn a listing into a job once (Analyst + phases on first use only); "Paste a job" on /practice and Check my CV (link or text, SSRF-guarded fetch, JSON-LD first); admin on/off + Refresh now under Integrations → Job sources. See DECISIONS 16–20
- [ ] Deploy (needs Thomas: `supabase login`, `vercel login`; see DEPLOY.md)
- [ ] Real keys in Admin → Integrations (DeepSeek, Smallest.ai, payment provider, Twilio, SMTP, Google, Cal.com, n8n)
- [ ] Manual test with a real mic and camera (speech turn-taking, barge-in, face check)
