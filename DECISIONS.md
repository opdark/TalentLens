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
