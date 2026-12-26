# Deploy TalentLens (Supabase Cloud + Vercel)

**Current production**

| | |
|---|---|
| App | https://talentlens-beta-dusky.vercel.app (Vercel project `opdark/talentlens`, functions in Dublin `dub1`) |
| Database | Supabase project `odlvsmwjfxyfdfghxinx` (eu-west-1) |
| MCP server | https://talentlens-beta-dusky.vercel.app/api/mcp |

## Redeploy (after new commits)

Run from the repo folder, which is linked to both projects (`supabase/.temp` and `.vercel`, both git-ignored).

1. **Check locally first:**
   ```bash
   npx tsc --noEmit -p . && npx eslint src && npm test
   ```
2. **Database: only if `supabase/migrations/` changed.**
   ```bash
   npx supabase db push --remote --dry-run   # lists the new migrations
   npx supabase db push --remote
   ```
   - Supabase CLI v3 needs `--remote`. Without it the command targets the local stack.
   - Don't add `--include-seed` again: the seed is for a fresh database.
   - Never run `db reset` against production.
   - Migrations must work on hosted Supabase: call extension functions with their schema, e.g. `extensions.gen_random_bytes(…)`.
3. **App:**
   ```bash
   git push origin main
   npx vercel --prod
   ```
   The Vercel project was created from the CLI, so pushing to GitHub alone doesn't deploy. Connecting the repo under Vercel → Settings → Git would enable automatic deploys.
4. **If you changed an environment variable:** run `npx vercel --prod` again. `NEXT_PUBLIC_*` values are fixed at build time, so they only take effect in a new deployment.
5. **Check:**
   ```bash
   curl -s https://talentlens-beta-dusky.vercel.app/.well-known/oauth-authorization-server | head -c 120   # issuer = production URL
   ```
   Then sign in as admin and open a practice interview.

**Rollback:** in Vercel → Deployments, open the previous deployment's ⋯ menu and choose **Promote to Production**. That's instant. Database migrations don't roll back automatically: write a new migration that reverses the change.

## First-time setup (already done for production)

### 1. Supabase
1. Create a project at https://supabase.com/dashboard and save the database password.
2. Link the folder, then push the schema and the platform config seed:
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push --remote --include-seed
   ```
3. Load the demo data. This takes the service key from the CLI without printing it:
   ```bash
   SRK="$(npx supabase projects api-keys --project-ref <project-ref> -o json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).find(k=>k.name==="service_role").api_key))')"
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY="$SRK" npx tsx --env-file=.env.local scripts/seed-demo.ts
   unset SRK
   ```
4. **Authentication → URL Configuration:**
   - Site URL: `https://<your-vercel-domain>`
   - Redirect URLs: `https://<your-vercel-domain>/**`
5. **Authentication → Email:** the built-in mailer only sends a few emails an hour. Set up SMTP for real sign-ups, or turn **Confirm email** off for a demo.

### 2. Vercel
In the dashboard (Import Git Repository) or with the CLI:
```bash
npx vercel login
npx vercel link --scope opdark --project talentlens
npx vercel env add NEXT_PUBLIC_SUPABASE_URL production
npx vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production   # Supabase → Project Settings → API Keys → Legacy → anon
npx vercel env add SUPABASE_SERVICE_ROLE_KEY production       # … → service_role (mark as sensitive)
npx vercel env add APP_ENCRYPTION_KEY production              # node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
npx vercel env add TL_ALLOW_MOCKS production                  # "true" for the demo until real keys are in
npx vercel --prod
npx vercel env add NEXT_PUBLIC_APP_URL production             # the production domain, no trailing slash
npx vercel --prod                                             # rebuild so the URL is used
```
Then set **Settings → Functions → Region** to the one closest to the database (Dublin `dub1` for eu-west-1).

If a Hobby team won't deploy from the dashboard, the CLI route above works.

### 3. After the first deploy
1. Sign in as `admin@talentlens.example` (password `TalentLens!2026`) and change the password: Supabase → Authentication → Users.
2. Add keys in **Admin → Integrations**. Keys saved locally don't carry over, because each environment has its own `APP_ENCRYPTION_KEY`.

| Integration | What to enter | Notes |
|---|---|---|
| DeepSeek | API key | Default AI for all agents and for job-by-voice transcription. Without it, mocks are used (if allowed) |
| Gemini 3.8 Live | Google AI Studio key | Optional interviewer voice, and needed for multilingual interviews. Select it in Admin → AI agents → Speech and voice |
| Smallest.ai | API key, voice id | Optional interviewer voice. Without one, the browser voice is used |
| Paystack (or another) | Secret key | Webhook `https://<domain>/api/webhooks/paystack`. Make one provider Active |
| Twilio | Account SID, auth token, from number | Phone verification codes |
| SMTP | Host, port, user, password, from | Invites and notifications |
| Google | OAuth client id and secret | Redirect `https://<domain>/api/google/oauth/callback`. Scopes: Drive (file), Sheets, Calendar events |
| Cal.com | Webhook secret | Webhook `https://<domain>/api/webhooks/calcom` |
| n8n | Webhook base URL, shared secret | Import the workflows in `n8n/` (see `n8n/README.md`) |

Keys are encrypted at rest and never shown again in full.

3. **Optional:** connect Claude.ai to check the MCP server. See "Connect a chat app" in the README.
