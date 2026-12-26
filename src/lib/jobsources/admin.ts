import "server-only";
import { db } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { SOURCES } from "./index";
import { intervalHours, sourceStates } from "./sync";
import type { JobSourceRow } from "@/components/admin/JobSourcesView";

/** Rows for the admin "Job sources" table. */
export async function loadJobSources(): Promise<{ rows: JobSourceRow[]; hours: number }> {
  const [settings, states] = await Promise.all([getSettings(), sourceStates()]);
  const nowIso = new Date().toISOString();
  const counts = await Promise.all(
    SOURCES.map((s) =>
      db()
        .from("external_listings")
        .select("id", { count: "exact", head: true })
        .eq("source", s.id)
        .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
        .then((r) => r.count ?? 0),
    ),
  );
  const byId = new Map(states.map((s) => [s.source, s]));
  return {
    hours: settings.job_sync_hours,
    rows: SOURCES.map((s, i) => ({
      id: s.id,
      name: s.name,
      homepage: s.homepage,
      on: settings.job_sources?.[s.id] !== false,
      minHours: intervalHours(s, settings.job_sync_hours),
      lastOk: byId.get(s.id)?.last_ok_at ?? null,
      error: byId.get(s.id)?.last_error ?? null,
      live: counts[i],
    })),
  };
}
