"use server";
import { getProfile } from "@/lib/auth";
import { disconnect, listConnections, type ConnectionRow } from "@/lib/oauth/server";
import { canWrite } from "./tools";
import { createKey, listKeys, revokeKey, type KeyRow } from "./tokens";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const SIGN_IN = { ok: false as const, error: "Please sign in again." };

export async function myAccess(): Promise<Result<{ keys: KeyRow[]; connections: ConnectionRow[]; canWrite: boolean }>> {
  const p = await getProfile();
  if (!p) return SIGN_IN;
  const [keys, connections] = await Promise.all([listKeys(p.id), listConnections(p.id)]);
  return { ok: true, data: { keys, connections, canWrite: canWrite(p.role) } };
}

export async function newKey(name: string, allowChanges = false): Promise<Result<{ key: string }>> {
  const p = await getProfile();
  if (!p) return SIGN_IN;
  const n = typeof name === "string" ? name.trim().slice(0, 60) : "";
  if (!n) return { ok: false, error: "Give the key a name, like the app you'll use it in." };
  const r = await createKey(p.id, n, allowChanges === true && canWrite(p.role) ? "read write" : "read");
  return "error" in r ? { ok: false, error: r.error } : { ok: true, data: { key: r.key } };
}

export async function removeKey(id: string): Promise<Result<null>> {
  const p = await getProfile();
  if (!p) return SIGN_IN;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "Key not found." };
  return (await revokeKey(p.id, id)) ? { ok: true, data: null } : { ok: false, error: "Key not found." };
}

export async function disconnectApp(id: string): Promise<Result<null>> {
  const p = await getProfile();
  if (!p) return SIGN_IN;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "Connection not found." };
  return (await disconnect(p.id, id)) ? { ok: true, data: null } : { ok: false, error: "Connection not found." };
}
