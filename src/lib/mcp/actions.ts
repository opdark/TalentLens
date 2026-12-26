"use server";
import { getProfile } from "@/lib/auth";
import { createKey, listKeys, revokeKey, type KeyRow } from "./tokens";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export async function myKeys(): Promise<Result<KeyRow[]>> {
  const p = await getProfile();
  if (!p) return { ok: false, error: "Please sign in again." };
  return { ok: true, data: await listKeys(p.id) };
}

export async function newKey(name: string): Promise<Result<{ key: string }>> {
  const p = await getProfile();
  if (!p) return { ok: false, error: "Please sign in again." };
  const n = typeof name === "string" ? name.trim().slice(0, 60) : "";
  if (!n) return { ok: false, error: "Give the key a name, like the app you'll use it in." };
  const r = await createKey(p.id, n);
  return "error" in r ? { ok: false, error: r.error } : { ok: true, data: { key: r.key } };
}

export async function removeKey(id: string): Promise<Result<null>> {
  const p = await getProfile();
  if (!p) return { ok: false, error: "Please sign in again." };
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "Key not found." };
  return (await revokeKey(p.id, id)) ? { ok: true, data: null } : { ok: false, error: "Key not found." };
}
