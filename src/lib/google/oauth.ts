import "server-only";
// Google OAuth 2.0 (web server flow): https://accounts.google.com/o/oauth2/v2/auth → https://oauth2.googleapis.com/token.
// The platform's OAuth client id/secret live in the 'google' integration; each employer's tokens are encrypted
// into org_connections (kind 'google' → provider 'google'; kind 'calendar' → provider 'google_calendar').
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { getIntegration } from "@/lib/integrations";
import { field } from "@/lib/payments/fields";
import { signState, verifyState, type OAuthState } from "./state";

export class GoogleNotConfigured extends Error {
  constructor() {
    super("Google is not set up on this platform yet. Add the Google OAuth client in Admin → Integrations.");
  }
}
export class GoogleNotConnected extends Error {
  constructor(kind: "google" | "calendar") {
    super(kind === "google" ? "This employer has not connected a Google account." : "This employer has not connected a Google calendar.");
  }
}

/** Least privilege per connection: Drive/Sheets for the Google account, events for the calendar. */
export const SCOPES: Record<OAuthState["kind"], string[]> = {
  google: ["openid", "email", "https://www.googleapis.com/auth/drive.file", "https://www.googleapis.com/auth/spreadsheets"],
  calendar: ["openid", "email", "https://www.googleapis.com/auth/calendar.events"],
};

export const redirectUri = () => `${env.appUrl}/api/google/oauth/callback`;

export async function googleClient() {
  const it = await getIntegration("google").catch(() => null);
  const clientId = field(it, "client_id");
  const clientSecret = field(it, "client_secret");
  if (!clientId || !clientSecret) throw new GoogleNotConfigured();
  return { clientId, clientSecret };
}

export const makeState = (p: Omit<OAuthState, "n" | "exp">) => signState(p, env.encryptionKey);
export const readState = (s: string | null) => verifyState(s, env.encryptionKey);

export async function authUrl(state: string, kind: OAuthState["kind"], loginHint?: string) {
  const { clientId } = await googleClient();
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPES[kind].join(" "),
    access_type: "offline",
    prompt: "consent", // always return a refresh token
    include_granted_scopes: "true",
    state,
  });
  if (loginHint) q.set("login_hint", loginHint);
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

type TokenResponse = { access_token: string; expires_in: number; refresh_token?: string; scope?: string; id_token?: string; error?: string; error_description?: string };

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  const json = (await res.json()) as TokenResponse;
  if (!res.ok || !json.access_token) throw new Error(`Google token error: ${json.error_description ?? json.error ?? res.status}`);
  return json;
}

export async function exchangeCode(code: string) {
  const { clientId, clientSecret } = await googleClient();
  const t = await tokenRequest({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri(), grant_type: "authorization_code" });
  let email: string | null = null;
  const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${t.access_token}` } });
  if (info.ok) email = ((await info.json()) as { email?: string }).email ?? null;
  return { tokens: t, email };
}

export type StoredTokens = { access_token: string; refresh_token: string; expires_at: string; scope: string };

export async function saveConnection(orgId: string, kind: OAuthState["kind"], t: TokenResponse, email: string | null) {
  // Keep the old refresh token if Google did not send a new one.
  const prev = await loadTokens(orgId, kind).catch(() => null);
  const { data: existing } = await db().from("org_connections").select("config").eq("org_id", orgId).eq("kind", kind).maybeSingle();
  const stored: StoredTokens = {
    access_token: t.access_token,
    refresh_token: t.refresh_token ?? prev?.tokens.refresh_token ?? "",
    expires_at: String(Date.now() + (t.expires_in - 60) * 1000),
    scope: t.scope ?? SCOPES[kind].join(" "),
  };
  const { error } = await db()
    .from("org_connections")
    .upsert({
      org_id: orgId,
      kind,
      provider: kind === "google" ? "google" : "google_calendar",
      account_email: email,
      secret_ciphertext: encryptJson(stored),
      config: (existing?.config ?? {}) as never,
      connected_at: new Date().toISOString(),
    });
  if (error) throw error;
}

async function loadTokens(orgId: string, kind: OAuthState["kind"]) {
  const { data } = await db().from("org_connections").select("provider, secret_ciphertext, config").eq("org_id", orgId).eq("kind", kind).maybeSingle();
  const want = kind === "google" ? "google" : "google_calendar";
  if (!data || data.provider !== want || !data.secret_ciphertext) return null;
  return { tokens: decryptJson(data.secret_ciphertext) as unknown as StoredTokens, config: (data.config ?? {}) as Record<string, unknown> };
}

/** A valid access token for the org's connection, refreshing (and re-saving) it when expired. */
export async function accessToken(orgId: string, kind: OAuthState["kind"], force = false): Promise<string> {
  const row = await loadTokens(orgId, kind);
  if (!row) throw new GoogleNotConnected(kind);
  const { tokens } = row;
  if (!force && tokens.access_token && Number(tokens.expires_at) > Date.now()) return tokens.access_token;
  if (!tokens.refresh_token) throw new GoogleNotConnected(kind);
  const { clientId, clientSecret } = await googleClient();
  const t = await tokenRequest({ client_id: clientId, client_secret: clientSecret, refresh_token: tokens.refresh_token, grant_type: "refresh_token" });
  const next: StoredTokens = {
    access_token: t.access_token,
    refresh_token: t.refresh_token ?? tokens.refresh_token,
    expires_at: String(Date.now() + (t.expires_in - 60) * 1000),
    scope: t.scope ?? tokens.scope,
  };
  await db().from("org_connections").update({ secret_ciphertext: encryptJson(next) }).eq("org_id", orgId).eq("kind", kind);
  return next.access_token;
}

/** fetch() against a Google API with the org's token; retries once with a refreshed token on 401. */
export async function gfetch(orgId: string, kind: OAuthState["kind"], url: string, init: RequestInit = {}): Promise<Response> {
  const call = async (token: string) => fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` } });
  let res = await call(await accessToken(orgId, kind));
  if (res.status === 401) res = await call(await accessToken(orgId, kind, true));
  return res;
}

export async function gjson<T = Record<string, unknown>>(orgId: string, kind: OAuthState["kind"], url: string, init: RequestInit = {}): Promise<T> {
  const res = await gfetch(orgId, kind, url, init);
  const text = await res.text();
  if (!res.ok) throw new Error(`Google API ${res.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

/** Merge keys into the connection's non-secret config (folder ids, sheet id, tabs). */
export async function patchConfig(orgId: string, kind: OAuthState["kind"], patch: Record<string, unknown>) {
  const { data } = await db().from("org_connections").select("config").eq("org_id", orgId).eq("kind", kind).maybeSingle();
  const config = { ...((data?.config ?? {}) as Record<string, unknown>), ...patch };
  await db().from("org_connections").update({ config: config as never }).eq("org_id", orgId).eq("kind", kind);
  return config;
}

export async function connectionConfig(orgId: string, kind: OAuthState["kind"]) {
  const row = await loadTokens(orgId, kind);
  if (!row) throw new GoogleNotConnected(kind);
  return row.config;
}
