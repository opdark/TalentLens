import { json, oauthError, preflight } from "@/lib/oauth/http";
import { registerClient } from "@/lib/oauth/server";

const hits = new Map<string, { n: number; since: number }>();

/** RFC 7591 dynamic client registration (open, rate-limited per address). */
export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const h = hits.get(ip);
  const now = Date.now();
  if (!h || now - h.since > 3_600_000) hits.set(ip, { n: 1, since: now });
  else if (++h.n > 30) return json({ error: "temporarily_unavailable", error_description: "Too many registrations. Try later." }, 429);
  try {
    return json(await registerClient(await req.json().catch(() => null)), 201);
  } catch (e) {
    return oauthError(e);
  }
}
export const OPTIONS = preflight;
