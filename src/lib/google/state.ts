// Signed OAuth state: base64url(JSON payload) + "." + base64url(HMAC-SHA256). Pure, so it is unit-testable.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type OAuthState = { org: string; uid: string; kind: "calendar" | "google"; next?: string; n: string; exp: number };

const b64u = (b: Buffer) => b.toString("base64url");
const mac = (key: string, data: string) => createHmac("sha256", Buffer.from(`google-oauth-state:${key}`)).update(data).digest();

export function signState(p: Omit<OAuthState, "n" | "exp">, key: string, ttlSec = 600, nowMs = Date.now()): string {
  const payload: OAuthState = { ...p, n: b64u(randomBytes(9)), exp: Math.floor(nowMs / 1000) + ttlSec };
  const body = b64u(Buffer.from(JSON.stringify(payload)));
  return `${body}.${b64u(mac(key, body))}`;
}

export function verifyState(state: string | null | undefined, key: string, nowMs = Date.now()): OAuthState | null {
  if (!state) return null;
  const [body, sig] = state.split(".");
  if (!body || !sig) return null;
  const want = mac(key, body);
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as OAuthState;
    if (!p.exp || p.exp < Math.floor(nowMs / 1000)) return null;
    if (p.kind !== "calendar" && p.kind !== "google") return null;
    return p;
  } catch {
    return null;
  }
}
