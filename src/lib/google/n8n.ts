import "server-only";
// Authenticates calls from n8n to /api/google/*: X-TalentLens-Timestamp = <unix seconds, within 5 minutes> and
// X-TalentLens-Signature = sha256=<hex HMAC-SHA256("<timestamp>.<raw body>", n8n shared secret)>.
import { getIntegration } from "@/lib/integrations";
import { field } from "@/lib/payments/fields";
import { verifyTimedBodySignature } from "@/lib/payments/signatures";

export async function verifyN8nRequest(req: Request): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  const secret = field(await getIntegration("n8n").catch(() => null), "shared_secret", "secret", "api_key", "key");
  if (!secret) return { ok: false, status: 503, error: "Automation is not set up: add the n8n shared secret in Admin → Integrations." };
  const raw = await req.text();
  if (!verifyTimedBodySignature(raw, req.headers.get("x-talentlens-signature"), req.headers.get("x-talentlens-timestamp"), secret)) return { ok: false, status: 401, error: "invalid signature" };
  try {
    return { ok: true, body: JSON.parse(raw) as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: "bad json" };
  }
}
