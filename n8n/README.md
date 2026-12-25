# n8n workflows

TalentLens sends platform events to n8n. n8n then calls TalentLens back to write to the employer's Google Drive and Sheets. n8n has no Google login of its own: the platform endpoints use the Google account the employer connected in **Settings → Connected**.

| File | Trigger | What it does |
|---|---|---|
| `application-created.json` | `application.created` | Copies the CV into the job's Drive folder (`/api/google/drive-upload`), then adds a row to the job's tab in the "TalentLens applicants" sheet (`/api/google/sheet-row`): date, name, email, fit score, fit band (Strong ≥80, Good 65–79, Partial 50–64, Low <50), CV link. |
| `interview-completed.json` | `interview.completed` (live interviews only) | Writes the interview score and "Interviewed" status on the applicant's row. |

## Setup

1. **n8n environment** (self-hosted; on n8n Cloud, use Variables instead):
   ```
   TALENTLENS_URL=https://your-talentlens-domain      # no trailing slash
   TALENTLENS_SHARED_SECRET=<long random string>
   NODE_FUNCTION_ALLOW_BUILTIN=crypto                 # Code nodes use HMAC
   N8N_BLOCK_ENV_ACCESS_IN_NODE=false                 # Code nodes read $env
   ```
2. **Import** both files: Workflows → Import from file. Activate them.
3. **TalentLens → Admin → Integrations → n8n**:
   - `webhook_base_url`: the production webhook base URL, e.g. `https://n8n.example.com/webhook`. The platform posts to `<base>/<event>`, for example `…/webhook/application.created`.
   - `shared_secret`: the same value as `TALENTLENS_SHARED_SECRET`.
4. **Google**: the platform needs the Google OAuth client set up (Admin → Integrations → Google). Each employer connects their own account in Settings → Connected.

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
