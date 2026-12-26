"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { SpendCapError } from "@/lib/usage";
import { confirmPasted, createPastedDraft, materialiseListing, MaterialiseError, MAX_JOB_TEXT } from "./materialise";
import { FetchRefused, safeFetchHtml } from "./safefetch";
import { extractJob, looksUnreadable } from "./extract";
import { siteFromJobUrl, siteRoot } from "./company";
import { oneLine } from "./text";

export type PasteResult = { ok: true; job: { id: string; title: string; company: string; location: string | null; website: string | null } } | { ok: false; error: string };
type Target = "practice" | "cv";

/** Pasted jobs a candidate can add per 24 hours. */
const PASTES_PER_DAY = 10;

const dest = (to: Target, id: string) => (to === "cv" ? `/cv-check?job=${id}` : `/practice/${id}`);

function friendly(e: unknown): string {
  if (e instanceof SpendCapError || e instanceof MaterialiseError) return e.message;
  if (e instanceof Error && /budget|limit/i.test(e.message)) return e.message;
  console.error("[jobsources]", e);
  return "The Assistant could not read this job right now. Please try again.";
}

async function candidate() {
  const p = await getProfile();
  return p?.role === "candidate" ? p : null;
}

const WebInput = z.object({ listing: z.string().uuid(), to: z.enum(["practice", "cv"]), back: z.string().max(500).optional() });

/** "Check my fit" / "Practise" on a web listing: make it a job once, then open the CV check or practice. */
export async function openWebJob(form: FormData): Promise<void> {
  const p = WebInput.safeParse({ listing: form.get("listing"), to: form.get("to"), back: form.get("back") ?? undefined });
  if (!p.success) redirect("/");
  const back = p.data.back && p.data.back.startsWith("/") && !p.data.back.startsWith("//") ? p.data.back : "/";
  const profile = await candidate();
  if (!profile) redirect(`/sign-in?next=${encodeURIComponent(back)}`);
  let id: string;
  try {
    id = await materialiseListing(p.data.listing, profile.id, p.data.to === "practice");
  } catch (e) {
    const code = e instanceof SpendCapError ? "cap" : e instanceof MaterialiseError ? "gone" : (friendly(e), "fail");
    const [path, hash] = back.split("#");
    redirect(`${path}${path.includes("?") ? "&" : "?"}weberr=${code}${hash ? `#${hash}` : ""}`);
  }
  redirect(dest(p.data.to, id));
}

/** Light company guess for pasted text (the confirm step lets the candidate fix it). */
function guessCompany(text: string): string | null {
  const m =
    /(?:^|\n)\s*(?:company|employer|organi[sz]ation|hiring company)\s*[:\-–]\s*(.{2,80})/i.exec(text) ??
    /\bat\s+([A-Z][\w&.' -]{1,40}?)(?:[,.\n]|\s+(?:is|we|in|as)\b)/.exec(text.slice(0, 600));
  return m ? oneLine(m[1], 80) || null : null;
}

const PasteInput = z.object({ value: z.string().trim().min(1, "Paste a job link or the job text").max(60_000, "That is too long. Paste just the job description.") });

/** Step 1 of "Paste a job": read a link or the text, and keep it as a private draft. */
export async function readPastedJob(input: { value: string }): Promise<PasteResult> {
  const profile = await candidate();
  if (!profile) return { ok: false, error: "Please sign in as a candidate." };
  const p = PasteInput.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Check what you pasted" };

  const dayAgo = new Date(Date.now() - 86400_000).toISOString();
  // Drafts that were never confirmed are cleared after a day.
  await db().from("jobs").delete().eq("owner_id", profile.id).eq("source", "pasted").eq("status", "draft").lt("created_at", dayAgo);
  const { count } = await db().from("jobs").select("id", { count: "exact", head: true }).eq("owner_id", profile.id).eq("source", "pasted").gte("created_at", dayAgo);
  if ((count ?? 0) >= PASTES_PER_DAY) return { ok: false, error: `You can add ${PASTES_PER_DAY} jobs a day. Try again tomorrow.` };

  const value = p.data.value;
  const isLink = /^https?:\/\/\S+$/i.test(value) && !/\s/.test(value);
  let text = value.slice(0, MAX_JOB_TEXT);
  let title: string | null = null;
  let company: string | null = null;
  let location: string | null = null;
  let remote = false;
  let url: string | null = null;
  let website: string | null = null;
  const unreadable = "We couldn't read that page. Open the job, copy its text and paste it here instead.";
  if (isLink) {
    if (/(^|\.)(linkedin\.com|indeed\.[a-z.]+|glassdoor\.[a-z.]+)$/i.test(safeHost(value))) return { ok: false, error: unreadable };
    try {
      const page = await safeFetchHtml(value);
      const job = extractJob(page.html);
      if (looksUnreadable(job)) return { ok: false, error: unreadable };
      ({ title, company, location, remote } = job);
      text = job.text.slice(0, MAX_JOB_TEXT);
      url = page.url;
      // The page's own company link first; else the job link's host when it's the company's site.
      website = siteRoot(job.companyUrl) ?? siteFromJobUrl(page.url);
    } catch (e) {
      if (e instanceof FetchRefused) return { ok: false, error: `${e.message}. You can paste the job text instead.` };
      return { ok: false, error: unreadable };
    }
  } else {
    if (text.length < 80) return { ok: false, error: "That looks too short. Paste the whole job description." };
    company = guessCompany(text);
  }
  try {
    const job = await createPastedDraft({ userId: profile.id, text, title, company, location, remote, url, website });
    return { ok: true, job: { id: job.id, title: job.title, company: job.company_name ?? "", location: job.location, website: job.company_website } };
  } catch (e) {
    return { ok: false, error: friendly(e) };
  }
}

function safeHost(u: string): string {
  try {
    return new URL(u).hostname;
  } catch {
    return "";
  }
}

const ConfirmInput = z.object({
  jobId: z.string().uuid(),
  title: z.string().trim().min(2, "Add the job title").max(120),
  company: z.string().trim().max(120).default(""),
  website: z
    .string()
    .trim()
    .max(200)
    .default("")
    .refine((v) => !v || siteRoot(v) !== null, "Check the company website, e.g. acme.com"),
  to: z.enum(["practice", "cv"]),
});

/** Step 2: save the confirmed title and company, design the interview once, and go on. */
export async function confirmPastedJob(input: z.input<typeof ConfirmInput>): Promise<{ ok: false; error: string }> {
  const profile = await candidate();
  if (!profile) return { ok: false, error: "Please sign in as a candidate." };
  const p = ConfirmInput.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Check the details" };
  let id: string;
  try {
    id = await confirmPasted({
      userId: profile.id,
      jobId: p.data.jobId,
      title: p.data.title,
      company: p.data.company,
      website: p.data.website || null,
      phasesNow: p.data.to === "practice",
    });
  } catch (e) {
    return { ok: false, error: friendly(e) };
  }
  revalidatePath("/practice");
  redirect(dest(p.data.to, id));
}

/**
 * Removes one of the candidate's pasted jobs. Jobs with practice history are closed instead of
 * deleted, so past feedback stays available.
 */
export async function removePastedJob(jobId: string): Promise<{ ok: boolean; error?: string }> {
  const profile = await candidate();
  if (!profile) return { ok: false, error: "Please sign in." };
  if (!z.string().uuid().safeParse(jobId).success) return { ok: false, error: "Job not found" };
  const { data: job } = await db().from("jobs").select("id").eq("id", jobId).eq("owner_id", profile.id).eq("source", "pasted").maybeSingle();
  if (!job) return { ok: false, error: "Job not found" };
  const [{ count: sessions }, { count: reviews }] = await Promise.all([
    db().from("interview_sessions").select("id", { count: "exact", head: true }).eq("job_id", jobId),
    db().from("cv_reviews").select("id", { count: "exact", head: true }).eq("job_id", jobId),
  ]);
  if ((sessions ?? 0) > 0 || (reviews ?? 0) > 0) await db().from("jobs").update({ status: "closed" }).eq("id", jobId).eq("owner_id", profile.id);
  else await db().from("jobs").delete().eq("id", jobId).eq("owner_id", profile.id);
  revalidatePath("/practice");
  revalidatePath("/account");
  return { ok: true };
}
