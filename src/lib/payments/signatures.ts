// Pure webhook signature checks (no I/O), so they can be unit-tested with known vectors.
import { createHmac, timingSafeEqual } from "node:crypto";

function eq(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const hmacHex = (algo: "sha256" | "sha512", key: string, data: string) => createHmac(algo, key).update(data, "utf8").digest("hex");

/** Paystack: x-paystack-signature = hex HMAC-SHA512 of the raw body, keyed with the secret key. */
export function verifyPaystackSignature(raw: string, header: string | null, secretKey: string) {
  if (!header || !secretKey) return false;
  return eq(hmacHex("sha512", secretKey, raw), header.trim().toLowerCase());
}

/** Flutterwave (v3): verif-hash header equals the secret hash set in the dashboard. */
export function verifyFlutterwaveHash(header: string | null, secretHash: string) {
  if (!header || !secretHash) return false;
  return eq(header.trim(), secretHash);
}

/**
 * Stripe: Stripe-Signature "t=<unix>,v1=<hex>[,v1=...]"; v1 = HMAC-SHA256 of "<t>.<raw body>" keyed with
 * the endpoint's whsec_ secret. Rejects timestamps older than `toleranceSec` (default 5 minutes).
 */
export function verifyStripeSignature(
  raw: string,
  header: string | null,
  webhookSecret: string,
  opts: { nowSec?: number; toleranceSec?: number } = {},
) {
  if (!header || !webhookSecret) return false;
  let t = "";
  const sigs: string[] = [];
  for (const part of header.split(",")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === "t") t = v;
    else if (k === "v1") sigs.push(v);
  }
  if (!t || !sigs.length || !/^\d+$/.test(t)) return false;
  const now = opts.nowSec ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(t)) > (opts.toleranceSec ?? 300)) return false;
  const expected = hmacHex("sha256", webhookSecret, `${t}.${raw}`);
  return sigs.some((s) => eq(expected, s));
}

/** Cal.com: X-Cal-Signature-256 = hex HMAC-SHA256 of the raw body, keyed with the webhook secret. */
export function verifyCalSignature(raw: string, header: string | null, secret: string) {
  if (!header || !secret) return false;
  return eq(hmacHex("sha256", secret, raw), header.trim().toLowerCase());
}

/** Our own platform HMAC (n8n ↔ TalentLens): hex HMAC-SHA256 of the raw body with the shared secret. */
export const signBody = (raw: string, secret: string) => hmacHex("sha256", secret, raw);
export function verifyBodySignature(raw: string, header: string | null, secret: string) {
  if (!header || !secret) return false;
  const h = header.trim().replace(/^sha256=/i, "").toLowerCase();
  return eq(signBody(raw, secret), h);
}

/**
 * n8n → TalentLens: X-TalentLens-Timestamp = unix seconds, and the signature covers "<timestamp>.<raw body>",
 * so a captured call can't be replayed after `toleranceSec`.
 */
export function verifyTimedBodySignature(raw: string, header: string | null, timestamp: string | null, secret: string, toleranceSec = 300, nowMs = Date.now()) {
  if (!timestamp || !/^\d{9,12}$/.test(timestamp.trim())) return false;
  const ts = timestamp.trim();
  if (Math.abs(nowMs / 1000 - Number(ts)) > toleranceSec) return false;
  return verifyBodySignature(`${ts}.${raw}`, header, secret);
}
