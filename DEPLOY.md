# Deploy TalentLens (Supabase Cloud + Vercel)

Takes about 15 minutes. Two logins are needed from you; everything else is commands.

## 1. Supabase project

1. Create a project at https://supabase.com/dashboard (region close to your users, e.g. `eu-west-2`). Save the database password.
2. In this folder, link it and push the schema plus the config seed:
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push --include-seed
   ```
3. Project Settings → API: copy the **Project URL**, the **anon** key and the **service_role** key.
4. Authentication → URL Configuration:
   - Site URL: `https://<your-vercel-domain>`.
   - Redirect URLs: `https://<your-vercel-domain>/**`.
5. Authentication → Email: for the demo, turn **Confirm email** off, or set up SMTP so confirmation emails arrive.

## 2. Vercel

```bash
npx vercel login
npx vercel link            # create the project "talentlens"
npx vercel env add NEXT_PUBLIC_SUPABASE_URL production
npx vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production
npx vercel env add SUPABASE_SERVICE_ROLE_KEY production
npx vercel env add APP_ENCRYPTION_KEY production     # node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
npx vercel env add NEXT_PUBLIC_APP_URL production    # https://<your-vercel-domain>
npx vercel env add TL_ALLOW_MOCKS production         # "true" for the hackathon demo until real keys are in; "false" after
npx vercel --prod
```

Or connect the GitHub repo in the Vercel dashboard and add the same variables there.

## 3. Demo data for judges

```bash
NEXT_PUBLIC_SUPABASE_URL=<url> SUPABASE_SERVICE_ROLE_KEY=<service key> npx tsx scripts/seed-demo.ts
```

Every demo account uses the password `TalentLens!2026` (see BUILD_PLAN.md). Change the passwords after the hackathon.

## 4. Keys (Admin → Integrations, signed in as admin@talentlens.example)

| Integration | What to enter | Notes |
|---|---|---|
| DeepSeek | API key | Default AI. Check the model names in Admin → AI agents |
| Smallest.ai | API key, voice id | Without it, the browser voice is used |
| Paystack (or another) | Secret key | Webhook URL: `https://<domain>/api/webhooks/paystack`. Make one provider Active |
| Twilio | Account SID, auth token, from number | Phone verification codes |
| SMTP | Host, port, user, password, from | Invites and notifications |
| Google | OAuth client id and secret | Redirect `https://<domain>/api/google/oauth/callback`; scopes Drive (file), Sheets, Calendar events |
| Cal.com | Webhook secret | Webhook `https://<domain>/api/webhooks/calcom` |
| n8n | Webhook base URL, shared secret | Import the workflows in `n8n/` (see `n8n/README.md`) |

Keys are encrypted at rest and never shown again in full.
