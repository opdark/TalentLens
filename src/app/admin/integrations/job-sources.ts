"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { getSettings, setSetting } from "@/lib/settings";
import { SOURCES } from "@/lib/jobsources";
import { syncSources } from "@/lib/jobsources/sync";
import { audit, type ActionResult } from "@/lib/admin/common";

const Toggle = z.object({ id: z.enum(SOURCES.map((s) => s.id) as [string, ...string[]]), on: z.boolean() });

/** Turns one public job feed on or off for the "From the web" results. */
export async function setJobSource(input: z.input<typeof Toggle>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = Toggle.safeParse(input);
  if (!p.success) return { ok: false, error: "Unknown source." };
  const s = await getSettings();
  await setSetting("job_sources", { ...(s.job_sources ?? {}), [p.data.id]: p.data.on });
  await audit(admin.id, "job_source.toggle", p.data.id, { on: p.data.on });
  revalidatePath("/admin/integrations");
  return { ok: true, message: p.data.on ? "Source on" : "Source off" };
}

/** Refreshes every enabled feed now (each feed's own minimum interval still applies). */
export async function refreshJobSources(): Promise<ActionResult> {
  const admin = await requireAdmin();
  const res = await syncSources({ force: true });
  await audit(admin.id, "job_source.refresh", null, { res });
  revalidatePath("/admin/integrations");
  const ran = res.filter((r) => r.ran);
  const failed = ran.filter((r) => r.error);
  if (!ran.length) return { ok: true, message: "Already up to date" };
  if (failed.length) return { ok: false, error: `Could not refresh ${failed.map((f) => f.id).join(", ")}` };
  return { ok: true, message: `Refreshed ${ran.length} ${ran.length === 1 ? "source" : "sources"}` };
}
