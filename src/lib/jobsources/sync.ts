import "server-only";
import { after } from "next/server";
import { db } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { SOURCES } from "./index";
import type { JobSource, Listing } from "./types";
import { dedupeKey, dedupeListings } from "./text";

/** Listings older than this are hidden even if the feed still has them. */
export const MAX_AGE_DAYS = 30;
const LOCK_SECONDS = 60;

export type SourceState = { source: string; last_run_at: string | null; last_ok_at: string | null; last_count: number; last_error: string | null };

export async function sourceStates(): Promise<SourceState[]> {
  const { data } = await db().from("job_source_state").select("source, last_run_at, last_ok_at, last_count, last_error");
  return (data ?? []) as SourceState[];
}

/** Hours between runs for a source: the admin setting, never below the source's own floor. */
export const intervalHours = (src: JobSource, configured: number) => Math.max(src.minIntervalHours, Number(configured) || 6);

async function enabledSources(): Promise<{ list: JobSource[]; hours: number }> {
  const s = await getSettings();
  const on = s.job_sources ?? {};
  return { list: SOURCES.filter((x) => on[x.id] !== false), hours: s.job_sync_hours };
}

/** Upserts one source's listings and expires the ones it no longer lists. */
async function store(src: JobSource, items: Listing[]) {
  const now = new Date().toISOString();
  const rows = dedupeListings(items).map((l) => ({ ...l, dedupe_key: dedupeKey(l.title, l.company), fetched_at: now }));
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db()
      .from("external_listings")
      .upsert(rows.slice(i, i + 200), { onConflict: "source,external_id" });
    if (error) throw error;
  }
  // Not seen in this fetch: gone from the feed.
  await db().from("external_listings").update({ expires_at: now }).eq("source", src.id).lt("fetched_at", now).or(`expires_at.is.null,expires_at.gt.${now}`);
}

/**
 * Runs one source if its interval has passed (or `force`, still respecting the source's floor)
 * and nobody else holds its lock. Never throws: failures are logged and recorded.
 */
async function runSource(src: JobSource, hours: number, force: boolean): Promise<{ id: string; ran: boolean; count?: number; error?: string }> {
  const minSeconds = Math.round((force ? src.minIntervalHours : intervalHours(src, hours)) * 3600);
  const { data: claimed } = await db().rpc("claim_job_source", { p_source: src.id, p_min_seconds: minSeconds, p_lock_seconds: LOCK_SECONDS });
  if (!claimed) return { id: src.id, ran: false };
  try {
    const items = await src.fetch();
    await store(src, items);
    await db().from("job_source_state").update({ last_ok_at: new Date().toISOString(), last_count: items.length, last_error: null, locked_until: null }).eq("source", src.id);
    return { id: src.id, ran: true, count: items.length };
  } catch (e) {
    const msg = e instanceof Error ? e.message.slice(0, 300) : "Failed";
    console.error(`[jobsources] ${src.id} sync failed:`, msg);
    await db().from("job_source_state").update({ last_error: msg, locked_until: null }).eq("source", src.id);
    return { id: src.id, ran: true, error: msg };
  }
}

/** Refreshes every enabled source that is due. `force` (admin "Refresh now") ignores the admin interval. */
export async function syncSources(opts: { force?: boolean } = {}) {
  const { list, hours } = await enabledSources();
  const results = await Promise.all(list.map((s) => runSource(s, hours, !!opts.force)));
  if (results.some((r) => r.ran && !r.error)) await syncWebJobs().catch((e) => console.error("[jobsources] web job status failed", e));
  return results;
}

/**
 * Web jobs follow their listing: closed once the source stops listing it (or its closing date
 * passes), reopened if it comes back. Closed jobs keep their sessions and feedback.
 */
export async function syncWebJobs() {
  const { data, error } = await db().from("jobs").select("id, status, listing:external_listings(expires_at)").eq("source", "web").in("status", ["open", "closed"]);
  if (error) throw error;
  const now = Date.now();
  const close: string[] = [];
  const reopen: string[] = [];
  for (const j of (data ?? []) as unknown as { id: string; status: string; listing: { expires_at: string | null } | null }[]) {
    const live = !!j.listing && (!j.listing.expires_at || Date.parse(j.listing.expires_at) > now);
    if (!live && j.status === "open") close.push(j.id);
    else if (live && j.status === "closed") reopen.push(j.id);
  }
  for (let i = 0; i < close.length; i += 200)
    await db()
      .from("jobs")
      .update({ status: "closed" })
      .in("id", close.slice(i, i + 200));
  for (let i = 0; i < reopen.length; i += 200)
    await db()
      .from("jobs")
      .update({ status: "open" })
      .in("id", reopen.slice(i, i + 200));
  return { closed: close.length, reopened: reopen.length };
}

/**
 * Called when a search runs: refreshes due sources after the response is sent. When the cache is
 * completely empty (first ever search) it waits for the refresh, bounded by the fetch timeouts.
 * No AI calls happen here.
 */
export async function ensureFresh() {
  const [{ list, hours }, states] = await Promise.all([enabledSources(), sourceStates()]);
  if (!list.length) return;
  const byId = new Map(states.map((s) => [s.source, s]));
  const due = list.some((s) => {
    const last = byId.get(s.id)?.last_run_at;
    return !last || Date.now() - Date.parse(last) > intervalHours(s, hours) * 3600_000;
  });
  if (!due) return;
  const neverRan = list.every((s) => !byId.get(s.id)?.last_ok_at);
  if (neverRan) {
    await Promise.race([syncSources(), new Promise((r) => setTimeout(r, 12_000))]);
    return;
  }
  after(() => syncSources().then(() => undefined));
}

/** ISO cut-off for listings too old to show. */
export const oldestPosted = () => new Date(Date.now() - MAX_AGE_DAYS * 86400_000).toISOString();
