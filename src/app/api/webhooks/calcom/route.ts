// Cal.com booking webhooks. Verifies X-Cal-Signature-256 (HMAC-SHA256 of the raw body) with the secret in the
// calcom integration, then maps BOOKING_CREATED / RESCHEDULED / CANCELLED to the bookings row via metadata.applicationId.
import { NextResponse } from "next/server";
import { getIntegration } from "@/lib/integrations";
import { db } from "@/lib/supabase/server";
import { decryptJson } from "@/lib/crypto";
import { field } from "@/lib/payments/fields";
import { verifyCalSignature } from "@/lib/payments/signatures";

export const dynamic = "force-dynamic";

type CalEvent = {
  triggerEvent?: string;
  payload?: {
    uid?: string;
    startTime?: string;
    location?: string;
    metadata?: { applicationId?: string; videoCallUrl?: string };
    videoCallData?: { url?: string };
  };
};

const STATUS: Record<string, "booked" | "cancelled"> = {
  BOOKING_CREATED: "booked",
  BOOKING_RESCHEDULED: "booked",
  BOOKING_CANCELLED: "cancelled",
};

/** Platform-wide secret (Admin → Integrations → Cal.com), plus the employer's own if they stored one. */
async function secretsFor(applicationId: string | undefined) {
  const out: string[] = [];
  const platform = field(await getIntegration("calcom"), "webhook_secret", "signing_secret", "secret", "api_key", "key");
  if (platform) out.push(platform);
  if (applicationId) {
    const { data } = await db().from("applications").select("jobs(org_id)").eq("id", applicationId).maybeSingle();
    const orgId = (data?.jobs as { org_id?: string } | null)?.org_id;
    if (orgId) {
      const { data: conn } = await db().from("org_connections").select("provider, secret_ciphertext").eq("org_id", orgId).eq("kind", "calendar").maybeSingle();
      if (conn?.provider === "calcom" && conn.secret_ciphertext) {
        try {
          const s = decryptJson(conn.secret_ciphertext).webhook_secret;
          if (s) out.push(s);
        } catch {}
      }
    }
  }
  return out;
}

export async function POST(req: Request) {
  const raw = await req.text();
  let evt: CalEvent;
  try {
    evt = JSON.parse(raw) as CalEvent;
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  // The body is parsed only to find whose secret applies; nothing is trusted until the signature checks out.
  const secrets = await secretsFor(evt.payload?.metadata?.applicationId);
  if (!secrets.length) return NextResponse.json({ error: "Calendar bookings are not set up" }, { status: 503 });
  const sig = req.headers.get("x-cal-signature-256");
  if (!secrets.some((s) => verifyCalSignature(raw, sig, s))) return NextResponse.json({ error: "invalid signature" }, { status: 401 });

  const status = STATUS[evt.triggerEvent ?? ""];
  const p = evt.payload ?? {};
  const applicationId = p.metadata?.applicationId;
  if (!status || !applicationId) return NextResponse.json({ ok: true, ignored: true });

  const { data: app } = await db().from("applications").select("id").eq("id", applicationId).maybeSingle();
  if (!app) return NextResponse.json({ ok: true, ignored: true });

  const meetingUrl = p.videoCallData?.url ?? p.metadata?.videoCallUrl ?? (p.location?.startsWith("http") ? p.location : null);
  const patch = {
    provider: "calcom",
    external_id: p.uid ?? null,
    status,
    ...(status === "booked" ? { starts_at: p.startTime ?? null, meeting_url: meetingUrl } : {}),
  };
  const { data: existing } = await db().from("bookings").select("id").eq("application_id", applicationId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (existing) await db().from("bookings").update(patch).eq("id", existing.id);
  else await db().from("bookings").insert({ application_id: applicationId, ...patch });
  return NextResponse.json({ ok: true, status });
}
