import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/supabase/server";
import type { Profile } from "@/lib/auth";

/** Keys look like tl_<43 chars>. Only the SHA-256 hash is stored. */
export const KEY_PREFIX = "tl_";
export const MAX_KEYS = 10;

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export type KeyRow = { id: string; name: string; prefix: string; scope: string; created_at: string; last_used_at: string | null };

export async function listKeys(profileId: string): Promise<KeyRow[]> {
  const { data } = await db()
    .from("api_tokens")
    .select("id, name, prefix, scope, created_at, last_used_at")
    .eq("profile_id", profileId)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  return data ?? [];
}

export async function createKey(profileId: string, name: string, scope: "read" | "read write" = "read"): Promise<{ id: string; key: string } | { error: string }> {
  const { count } = await db().from("api_tokens").select("id", { count: "exact", head: true }).eq("profile_id", profileId).is("revoked_at", null);
  if ((count ?? 0) >= MAX_KEYS) return { error: `You can have up to ${MAX_KEYS} keys. Remove one first.` };
  const key = KEY_PREFIX + randomBytes(32).toString("base64url");
  const { data, error } = await db()
    .from("api_tokens")
    .insert({ profile_id: profileId, name, scope, token_hash: hashKey(key), prefix: key.slice(0, 7) })
    .select("id")
    .single();
  if (error || !data) return { error: "Couldn't create the key. Try again." };
  return { id: data.id, key };
}

export async function revokeKey(profileId: string, id: string): Promise<boolean> {
  const { data } = await db().from("api_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("profile_id", profileId).is("revoked_at", null).select("id");
  return !!data?.length;
}

/** The profile behind a bearer key, or null. Marks the key used (at most once a minute). */
export async function profileForKey(key: string): Promise<{ profile: Profile; scope: string } | null> {
  if (!key.startsWith(KEY_PREFIX) || key.length < 40 || key.length > 80) return null;
  const { data: tok } = await db().from("api_tokens").select("id, profile_id, scope, last_used_at").eq("token_hash", hashKey(key)).is("revoked_at", null).maybeSingle();
  if (!tok) return null;
  const { data: p } = await db()
    .from("profiles")
    .select("id, email, full_name, phone, phone_verified_at, email_verified_at, role, headline, location")
    .eq("id", tok.profile_id)
    .maybeSingle();
  if (!p) return null;
  if (!tok.last_used_at || Date.now() - Date.parse(tok.last_used_at) > 60_000) await db().from("api_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", tok.id);
  return { profile: p as Profile, scope: tok.scope };
}
