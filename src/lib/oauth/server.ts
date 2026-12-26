import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import type { Profile } from "@/lib/auth";

/**
 * OAuth 2.1 authorization server for MCP clients (MCP authorization spec): authorization code +
 * PKCE (S256 only), refresh token rotation, dynamic client registration (RFC 7591) and client ID
 * metadata documents. Everything secret is stored as a SHA-256 hash.
 */

export const ACCESS_TTL_S = 3600;
export const REFRESH_TTL_S = 30 * 86_400;
const CODE_TTL_S = 600;
export const SCOPES = ["read", "write"] as const;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const token = (prefix: string) => prefix + randomBytes(32).toString("base64url");
export const issuer = () => env.appUrl.replace(/\/+$/, "");
export const resourceUrl = () => `${issuer()}/api/mcp`;

export class OAuthError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/* ---------- discovery ---------- */

export function protectedResourceMetadata() {
  return {
    resource: resourceUrl(),
    authorization_servers: [issuer()],
    scopes_supported: [...SCOPES],
    bearer_methods_supported: ["header"],
    resource_name: "TalentLens",
  };
}

export function authorizationServerMetadata() {
  const i = issuer();
  return {
    issuer: i,
    authorization_endpoint: `${i}/oauth/authorize`,
    token_endpoint: `${i}/api/oauth/token`,
    registration_endpoint: `${i}/api/oauth/register`,
    revocation_endpoint: `${i}/api/oauth/revoke`,
    scopes_supported: [...SCOPES],
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
    revocation_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
    client_id_metadata_document_supported: true,
  };
}

/* ---------- clients ---------- */

export type Client = { id: string; name: string; redirect_uris: string[]; secret_hash: string | null; logo_uri: string | null; client_uri: string | null };

/** https anywhere, or http on a loopback address (native apps, RFC 8252). No fragments. */
export function validRedirect(u: string): boolean {
  try {
    const x = new URL(u);
    if (x.hash) return false;
    if (x.protocol === "https:") return true;
    return x.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(x.hostname);
  } catch {
    return false;
  }
}

const cleanName = (v: unknown, fallback: string) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 80) : fallback);
const cleanUrl = (v: unknown) => (typeof v === "string" && /^https:\/\//.test(v) && v.length < 500 ? v : null);

/** RFC 7591 dynamic registration. Public clients (auth method "none") get no secret. */
export async function registerClient(body: unknown) {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  if (!uris.length || uris.length > 10 || !uris.every(validRedirect)) throw new OAuthError("invalid_redirect_uri", "redirect_uris must be https URLs (or http on localhost).");
  const method = typeof b.token_endpoint_auth_method === "string" ? b.token_endpoint_auth_method : "none";
  if (!["none", "client_secret_post", "client_secret_basic"].includes(method)) throw new OAuthError("invalid_client_metadata", "Unsupported token_endpoint_auth_method.");
  const grants = Array.isArray(b.grant_types) ? b.grant_types : ["authorization_code", "refresh_token"];
  if (grants.some((g) => !["authorization_code", "refresh_token"].includes(g as string))) throw new OAuthError("invalid_client_metadata", "Unsupported grant_types.");
  const id = token("tlc_");
  const secret = method === "none" ? null : token("tls_");
  const row = {
    id,
    name: cleanName(b.client_name, "Chat app"),
    redirect_uris: uris,
    secret_hash: secret ? sha(secret) : null,
    logo_uri: cleanUrl(b.logo_uri),
    client_uri: cleanUrl(b.client_uri),
  };
  const { error } = await db().from("oauth_clients").insert(row);
  if (error) throw new OAuthError("server_error", "Couldn't register the client.", 500);
  return {
    client_id: id,
    ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: row.name,
    redirect_uris: uris,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: method,
  };
}

function privateAddress(ip: string): boolean {
  if (ip.includes(":")) return /^(::1?$|fc|fd|fe80|::ffff:(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.))/i.test(ip);
  return /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip);
}

/** Client ID metadata document: the client_id is an https URL serving the client's metadata. Cached for a day. */
async function clientFromMetadataUrl(url: string): Promise<Client> {
  const u = new URL(url);
  if (u.protocol !== "https:" || u.username || u.password || isIP(u.hostname) || u.hostname === "localhost" || !u.pathname || u.pathname === "/")
    throw new OAuthError("invalid_client", "Client id URL not allowed.");
  const addrs = await lookup(u.hostname, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => privateAddress(a.address))) throw new OAuthError("invalid_client", "Client id URL not allowed.");
  const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(5000), headers: { Accept: "application/json" } }).catch(() => null);
  if (!res?.ok) throw new OAuthError("invalid_client", "Couldn't read the client's metadata.");
  const text = await res.text();
  if (text.length > 20_000) throw new OAuthError("invalid_client", "Client metadata too large.");
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(text);
  } catch {
    throw new OAuthError("invalid_client", "Client metadata isn't JSON.");
  }
  const uris = Array.isArray(m.redirect_uris) ? m.redirect_uris.filter((x): x is string => typeof x === "string") : [];
  if (m.client_id !== url || !uris.length || !uris.every(validRedirect)) throw new OAuthError("invalid_client", "Client metadata is invalid.");
  const row = {
    id: url,
    name: cleanName(m.client_name, u.hostname),
    redirect_uris: uris.slice(0, 10),
    secret_hash: null,
    logo_uri: cleanUrl(m.logo_uri),
    client_uri: cleanUrl(m.client_uri),
  };
  await db()
    .from("oauth_clients")
    .upsert({ ...row, refreshed_at: new Date().toISOString() });
  return row;
}

export async function getClient(id: string): Promise<Client> {
  if (typeof id !== "string" || !id || id.length > 500) throw new OAuthError("invalid_client", "Unknown client.");
  const { data } = await db().from("oauth_clients").select("id, name, redirect_uris, secret_hash, logo_uri, client_uri, refreshed_at").eq("id", id).maybeSingle();
  if (id.startsWith("https://")) {
    if (data && Date.now() - Date.parse(data.refreshed_at) < 86_400_000) return data;
    return clientFromMetadataUrl(id);
  }
  if (!data) throw new OAuthError("invalid_client", "Unknown client.");
  return data;
}

/* ---------- authorize ---------- */

export type AuthRequest = { client: Client; redirect_uri: string; state: string | null; code_challenge: string; resource: string; scope: string };

/**
 * Checks an authorization request. Errors before the redirect URI is trusted are thrown with
 * `redirect: false` (shown on the page); later ones can go back to the client.
 */
export async function checkAuthorize(q: Record<string, string | undefined>): Promise<AuthRequest> {
  const client = await getClient(q.client_id ?? "");
  const redirect_uri = q.redirect_uri ?? (client.redirect_uris.length === 1 ? client.redirect_uris[0] : "");
  if (!client.redirect_uris.includes(redirect_uri)) throw new OAuthError("invalid_request", "This app's return address isn't registered.");
  const fail = (code: string, msg: string) => Object.assign(new OAuthError(code, msg), { redirect_uri, state: q.state ?? null });
  if (q.response_type !== "code") throw fail("unsupported_response_type", "Only response_type=code is supported.");
  if (!q.code_challenge || !/^[A-Za-z0-9_-]{43,128}$/.test(q.code_challenge)) throw fail("invalid_request", "PKCE code_challenge is required.");
  if ((q.code_challenge_method ?? "") !== "S256") throw fail("invalid_request", "code_challenge_method must be S256.");
  const resource = q.resource ?? resourceUrl();
  if (resource.replace(/\/+$/, "") !== resourceUrl()) throw fail("invalid_target", "Unknown resource.");
  const asked = (q.scope ?? "").split(/\s+/).filter(Boolean);
  if (asked.some((s) => !(SCOPES as readonly string[]).includes(s))) throw fail("invalid_scope", "Unknown scope.");
  return { client, redirect_uri, state: q.state ?? null, code_challenge: q.code_challenge, resource: resourceUrl(), scope: asked.includes("write") ? "read write" : "read" };
}

export function redirectWith(uri: string, params: Record<string, string | null | undefined>): string {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  u.searchParams.set("iss", issuer());
  return u.toString();
}

export async function issueCode(r: AuthRequest, profileId: string, scope: string): Promise<string> {
  const code = token("tla_");
  await db()
    .from("oauth_codes")
    .insert({
      code_hash: sha(code),
      client_id: r.client.id,
      profile_id: profileId,
      redirect_uri: r.redirect_uri,
      code_challenge: r.code_challenge,
      resource: r.resource,
      scope,
      expires_at: new Date(Date.now() + CODE_TTL_S * 1000).toISOString(),
    });
  return code;
}

/* ---------- token ---------- */

function authenticateClient(client: Client, secret: string | null) {
  if (!client.secret_hash) return; // public client: PKCE proves possession
  if (!secret || sha(secret) !== client.secret_hash) throw new OAuthError("invalid_client", "Client authentication failed.", 401);
}

async function newTokens(grantId: string, scope: string) {
  const access = token("tlo_");
  const refresh = token("tlr_");
  const now = Date.now();
  await db()
    .from("oauth_grants")
    .update({
      access_hash: sha(access),
      access_expires_at: new Date(now + ACCESS_TTL_S * 1000).toISOString(),
      refresh_hash: sha(refresh),
      refresh_expires_at: new Date(now + REFRESH_TTL_S * 1000).toISOString(),
    })
    .eq("id", grantId);
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL_S, refresh_token: refresh, scope };
}

export async function tokenRequest(form: URLSearchParams, basic: { id: string; secret: string } | null) {
  const grant = form.get("grant_type");
  const clientId = basic?.id ?? form.get("client_id") ?? "";
  const client = await getClient(clientId).catch(() => {
    throw new OAuthError("invalid_client", "Unknown client.", 401);
  });
  authenticateClient(client, basic?.secret ?? form.get("client_secret"));
  const resource = form.get("resource");
  if (resource && resource.replace(/\/+$/, "") !== resourceUrl()) throw new OAuthError("invalid_target", "Unknown resource.");

  if (grant === "authorization_code") {
    const code = form.get("code") ?? "";
    const verifier = form.get("code_verifier") ?? "";
    // Single use: claim the code atomically.
    const { data: rows } = await db().from("oauth_codes").update({ used_at: new Date().toISOString() }).eq("code_hash", sha(code)).is("used_at", null).select("*");
    const c = rows?.[0];
    if (!c || c.client_id !== client.id || Date.parse(c.expires_at) < Date.now()) throw new OAuthError("invalid_grant", "The code is invalid or expired.");
    if (form.get("redirect_uri") && form.get("redirect_uri") !== c.redirect_uri) throw new OAuthError("invalid_grant", "redirect_uri doesn't match.");
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || createHash("sha256").update(verifier).digest("base64url") !== c.code_challenge)
      throw new OAuthError("invalid_grant", "PKCE verification failed.");
    const { data: g } = await db().from("oauth_grants").insert({ client_id: client.id, profile_id: c.profile_id, scope: c.scope, resource: c.resource }).select("id").single();
    if (!g) throw new OAuthError("server_error", "Couldn't create the grant.", 500);
    return newTokens(g.id, c.scope);
  }

  if (grant === "refresh_token") {
    const rt = form.get("refresh_token") ?? "";
    const { data: g } = await db().from("oauth_grants").select("id, client_id, scope, refresh_expires_at, revoked_at").eq("refresh_hash", sha(rt)).maybeSingle();
    if (!g || g.revoked_at || g.client_id !== client.id || !g.refresh_expires_at || Date.parse(g.refresh_expires_at) < Date.now())
      throw new OAuthError("invalid_grant", "The refresh token is invalid or expired.");
    const asked = (form.get("scope") ?? "").split(/\s+/).filter(Boolean);
    if (asked.some((s) => !g.scope.split(" ").includes(s))) throw new OAuthError("invalid_scope", "Can't widen the scope on refresh.");
    return newTokens(g.id, g.scope);
  }

  throw new OAuthError("unsupported_grant_type", "Use authorization_code or refresh_token.");
}

/** RFC 7009: revoke the grant behind an access or refresh token. Always succeeds from the caller's view. */
export async function revokeToken(t: string) {
  const h = sha(t);
  await db().from("oauth_grants").update({ revoked_at: new Date().toISOString() }).or(`access_hash.eq.${h},refresh_hash.eq.${h}`);
}

/* ---------- resource server ---------- */

export async function verifyAccessToken(t: string): Promise<{ profile: Profile; scope: string } | null> {
  if (!t.startsWith("tlo_") || t.length > 80) return null;
  const { data: g } = await db()
    .from("oauth_grants")
    .select("id, profile_id, scope, resource, access_expires_at, revoked_at, last_used_at")
    .eq("access_hash", sha(t))
    .maybeSingle();
  if (!g || g.revoked_at || !g.access_expires_at || Date.parse(g.access_expires_at) < Date.now() || g.resource !== resourceUrl()) return null;
  const { data: p } = await db()
    .from("profiles")
    .select("id, email, full_name, phone, phone_verified_at, email_verified_at, role, headline, location")
    .eq("id", g.profile_id)
    .maybeSingle();
  if (!p) return null;
  if (!g.last_used_at || Date.now() - Date.parse(g.last_used_at) > 60_000) await db().from("oauth_grants").update({ last_used_at: new Date().toISOString() }).eq("id", g.id);
  return { profile: p as Profile, scope: g.scope };
}

/* ---------- connections (for the Chat apps list) ---------- */

export type ConnectionRow = { id: string; app: string; scope: string; created_at: string; last_used_at: string | null };

export async function listConnections(profileId: string): Promise<ConnectionRow[]> {
  const { data } = await db()
    .from("oauth_grants")
    .select("id, scope, created_at, last_used_at, refresh_expires_at, oauth_clients(name)")
    .eq("profile_id", profileId)
    .is("revoked_at", null)
    .gt("refresh_expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  return (data ?? []).map((g) => ({
    id: g.id,
    app: (g.oauth_clients as { name: string } | null)?.name ?? "Chat app",
    scope: g.scope,
    created_at: g.created_at,
    last_used_at: g.last_used_at,
  }));
}

export async function disconnect(profileId: string, grantId: string): Promise<boolean> {
  const { data } = await db()
    .from("oauth_grants")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", grantId)
    .eq("profile_id", profileId)
    .is("revoked_at", null)
    .select("id");
  return !!data?.length;
}
