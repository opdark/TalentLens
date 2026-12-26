# Decision log

Choices made while Thomas was away, following "go with your recommendations". Each one can be changed.

| # | Decision | Why |
|---|---|---|
| 1 | Plain CSS from the approved design library instead of Tailwind + shadcn | Pixel-faithful to the approved canvas, and faster than re-skinning a component library |
| 2 | Browser never reads tables (RLS denies all); server code checks roles, then uses the service role | Fewer policy bugs under deadline; one place for authorization |
| 3 | Local Supabase in Docker for development | Real Postgres/Auth/Storage locally without cloud keys |
| 4 | Local mocks for AI, voice, SMS and payments when no key is set (dev only) | The full flow is testable tonight; turned off in production |
| 5 | Model names are admin-editable; defaults `deepseek-chat` (fast turns) and `deepseek-reasoner` (analysis, reports) | Verify current DeepSeek model names when adding the key |
| 6 | Phone verification uses our own 6-digit code through the active SMS provider (Twilio default), not Supabase phone auth | Works with any SMS provider and with email sign-in |
| 7 | Speech-to-text uses the browser (Web Speech API); text-to-speech uses Smallest.ai with caching, falling back to the browser voice | Conserves Smallest.ai credits; always-on mic needs no per-utterance API calls |
| 8 | Face checks run in the browser (MediaPipe face detector); an external monitor is detected with the Window Management API where supported | No video leaves the device; "never records video" stays true |
| 9 | Monthly free points reset (no rollover) | Keeps free cost predictable |
| 10 | Approximate token prices in `src/lib/ai/pricing.ts` | Used for the cost dashboard; overridable per model in admin |
| 11 | Read-aloud (TTS) only speaks the caller's own active interview text, capped at 600 characters and 120 calls a session | Stops the voice credits from being used as a free TTS service |
| 12 | Connection drops pause the phase clock for at most 3 minutes in total per phase | Fair to candidates with weak internet, without letting the clock be frozen |
| 13 | Employers awaiting approval can draft jobs with AI analysis, capped at 5 a day | Lets them explore without running up AI cost |
| 14 | The demo form is limited to 5 requests per hour per address; n8n calls carry a signed timestamp (5-minute window) | Basic abuse and replay protection |
| 15 | Employer reports cover live interviews only; practice stays private to the candidate | Practice is for learning, not screening |
| 16 | Web jobs come from Remotive, Himalayas and Arbeitnow (free, no key). Each row says "via <source>" with a link to the source, the title and Apply go to the original listing (Himalayas: its `applicationLink`), and web results are visible without signing in (Remotive forbids gating listings behind sign-up) | Their published terms: credit + link back; nothing is passed on to other boards. Arbeitnow asks commercial users to agree a fee: switch it off in Admin → Integrations → Job sources before commercial launch, or contact them |
| 17 | Feeds are cached in `external_listings` and refreshed lazily on search (default every 6 h, never faster than a source's floor: Remotive 6 h = max 4/day, Himalayas 2 h, Arbeitnow 1 h), with a per-source DB lock (`claim_job_source`). Listings not in the latest fetch or older than 30 days are hidden. Only a short excerpt is shown on the board; plain-text descriptions are stored (none of the terms forbid it) and used only to prepare practice | No stampedes, no AI during search or sync, and the board keeps working when a feed is down |
| 18 | Web and pasted jobs are rows in `jobs` (`source` = web/pasted) owned by a system organisation (`organizations.is_system`, hidden from admin approvals and client usage); `company_name` is shown instead of the organisation everywhere. Every public/employer list filters `source = 'native'`; applying through TalentLens is impossible for them | All existing foreign keys (phases, sessions, CV reviews, reports) keep working unchanged. Added `is_system` (not in the original plan) so admin lists can skip it |
| 19 | A listing becomes a job on the first Check my fit / Practise (Analyst + phase design, the same steps employers use), then is reused by everyone. Pasted jobs are analysed once when read (private draft), opened on confirm, visible only to their owner, 10 a day per candidate, removed = deleted (or closed when it has history). Practice on them is always paid with points | AI cost only on first use; respects the daily spend cap and mocks |
| 20 | Pasted links are fetched server-side with SSRF protection: http(s) on ports 80/443 only, no credentials, private/loopback/link-local/metadata/IPv6-mapped addresses refused at DNS-connect time (so DNS rebinding can't bypass it), redirects followed by hand (max 3, each re-checked), 8 s, 1.5 MB, HTML only. LinkedIn/Indeed/Glassdoor links are not fetched: candidates are asked to paste the text | Safe by default; we never scrape sites that forbid it |
