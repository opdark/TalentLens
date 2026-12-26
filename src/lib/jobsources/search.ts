import "server-only";
import { db } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { SOURCES, sourceById } from "./index";
import { locationOr, parseLocations } from "@/lib/location";
import { ensureFresh, oldestPosted } from "./sync";

export type WebJob = {
  id: string;
  source: string;
  sourceName: string;
  sourceHome: string;
  title: string;
  company: string;
  location: string | null;
  remote: boolean;
  url: string;
  posted_at: string | null;
};

/** Strip characters that have meaning in PostgREST filter strings. */
const clean = (s: string) =>
  s
    .replace(/[,()*%\\:"'{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

/**
 * Cached web listings matching the board's role/location search, newest first, one per title+company.
 * Refreshes stale sources in the background; never throws (the board must keep working).
 */
export async function searchWebJobs(f: { q?: string; loc?: string; page?: number; size?: number }): Promise<{ jobs: WebJob[]; total: number }> {
  const q = clean(f.q ?? "");
  const locOr = locationOr(parseLocations(f.loc), { location: "location", remote: "remote.is.true" });
  if (!q && !locOr) return { jobs: [], total: 0 };
  const size = Math.min(100, Math.max(1, f.size ?? 10));
  const page = Math.max(1, f.page ?? 1);
  try {
    await ensureFresh().catch((e) => console.error("[jobsources] refresh failed", e));
    const settings = await getSettings();
    const on = SOURCES.filter((s) => settings.job_sources?.[s.id] !== false).map((s) => s.id);
    if (!on.length) return { jobs: [], total: 0 };
    const nowIso = new Date().toISOString();
    let query = db()
      .from("external_listings")
      .select("id, source, title, company, location, remote, url, posted_at, dedupe_key")
      .in("source", on)
      .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
      .or(`posted_at.is.null,posted_at.gt.${oldestPosted()}`);
    if (q) {
      const words = q
        .split(" ")
        .filter((w) => w.length > 1)
        .slice(0, 4);
      // Every word must appear in the title, company or tags.
      for (const w of words.length ? words : [q]) {
        const tag = w.replace(/\b\w/g, (c) => c.toUpperCase());
        query = query.or(`title.ilike.%${w}%,company.ilike.%${w}%,tags.cs.{"${w}"},tags.cs.{"${tag}"}`);
      }
    }
    // One place or several ("Accra, Lagos, remote"): a listing matches any of them.
    if (locOr) query = query.or(locOr);
    // Over-fetch a little so duplicates across feeds can be dropped without short pages.
    const { data, error } = await query.order("posted_at", { ascending: false, nullsFirst: false }).limit(500);
    if (error) throw error;
    const seen = new Set<string>();
    const rows = (data ?? []).filter((r) => (r.dedupe_key && seen.has(r.dedupe_key) ? false : (seen.add(r.dedupe_key), true)));
    const from = (page - 1) * size;
    return {
      total: rows.length,
      jobs: rows.slice(from, from + size).map((r) => {
        const src = sourceById(r.source);
        return {
          id: r.id,
          source: r.source,
          sourceName: src?.name ?? r.source,
          sourceHome: src?.homepage ?? r.url,
          title: r.title,
          company: r.company,
          location: r.location,
          remote: r.remote,
          url: r.url,
          posted_at: r.posted_at,
        };
      }),
    };
  } catch (e) {
    console.error("[jobsources] search failed", e);
    return { jobs: [], total: 0 };
  }
}
