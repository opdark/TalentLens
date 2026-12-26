# n8n workflows

TalentLens sends platform events to n8n. n8n then calls TalentLens back to write to the employer's Google Drive and Sheets. n8n has no Google login of its own: the platform endpoints use the Google account the employer connected in **Settings → Connected**.

| File | Trigger | What it does |
|---|---|---|
| `application-created.json` | `application.created` | Copies the CV into the job's Drive folder (`/api/google/drive-upload`), then adds a row to the job's tab in the "TalentLens applicants" sheet (`/api/google/sheet-row`): date, name, email, fit score, fit band (Strong ≥80, Good 65–79, Partial 50–64, Low <50), CV link. |
| `interview-completed.json` | `interview.completed` (live interviews only) | Writes the interview score and "Interviewed" status on the applicant's row. |

## Setup

Works on n8n Cloud and self-hosted n8n. No environment variables are needed.

1. **Import** both files: Workflows → Import from file (or paste the JSON onto the canvas).
2. In each workflow, open the **Settings** node (second node) and set:
   - `talentlens_url`: your TalentLens address, no trailing slash, e.g. `https://talentlens-beta-dusky.vercel.app`.
   - `shared_secret`: a long random string (`openssl rand -hex 32`). Use the same value in both workflows.
3. **Publish/activate** both workflows. Open the webhook node, switch to **Production URL**, and copy the part before `/application.created`, e.g. `https://you.app.n8n.cloud/webhook`.
4. **TalentLens → Admin → Integrations → n8n**:
   - `webhook_base_url`: the address from step 3. The platform posts to `<base>/<event>`, for example `…/webhook/application.created`.
   - `shared_secret`: the same value as in the Settings nodes.
5. **Google**: the platform needs the Google OAuth client (Admin → Integrations → Google). Each employer connects their own account in Settings → Connected.

The Code nodes use Node's `crypto` module, which n8n Cloud allows. Self-hosted n8n needs `NODE_FUNCTION_ALLOW_BUILTIN=crypto`.

## Signing

- **Platform → n8n:** `X-TalentLens-Signature: sha256=<hex HMAC-SHA256(raw body, shared secret)>`. The body is compact JSON `{"event","id","ts","org_id","data"}`. The "Verify signature" Code node drops anything unsigned, or older than 5 minutes.
- **n8n → platform:** two headers:
  - `X-TalentLens-Timestamp: <unix seconds>`
  - `X-TalentLens-Signature: sha256=<hex HMAC-SHA256("<timestamp>.<raw body>", shared secret)>`

  The Code nodes sign the exact string sent as the raw body. The platform rejects (`401`) a call with a missing timestamp, or one more than 5 minutes from its clock, so a captured call can't be replayed.

## Responses

The endpoints return these statuses:

- `200` when the call worked.
- `401` for a bad signature or a stale timestamp.
- `409` when the employer has not connected Google. The workflow carries on.
- `503` when Google or n8n is not set up on the platform.

Rows are keyed by application id, so retries update the existing row instead of adding a new one.
