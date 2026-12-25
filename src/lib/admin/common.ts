import "server-only";
import { db } from "@/lib/supabase/server";
import type { Json } from "@/lib/database.types";

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

/** Write an audit_log row. Never throws: auditing must not block an admin action. */
export async function audit(actorId: string, action: string, target: string | null, detail: Record<string, unknown> = {}) {
  try {
    await db()
      .from("audit_log")
      .insert({ actor_id: actorId, action, target, detail: detail as NonNullable<Json> });
  } catch {
    /* ignore */
  }
}

/** Fetch every row of a PostgREST query in pages of 1000 (the server's max). */
export async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, cap = 50000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < cap; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error || !data) break;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

export const firstError = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? "Check the form and try again.";
