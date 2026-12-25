"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { applyWithCv } from "@/lib/candidate/apply";
import { saveCv, UserError } from "@/lib/candidate/cvs";

export type ApplyResult = { ok: true; applicationId: string } | { ok: false; error: string };

/** Apply with an existing CV (cvId) or a new upload (file). */
export async function applyAction(jobId: string, fd: FormData): Promise<ApplyResult> {
  try {
    const p = await requireRole("candidate", `/jobs/${jobId}`);
    let cvId = String(fd.get("cvId") ?? "");
    const file = fd.get("file");
    if (file && typeof file !== "string" && file.size > 0) cvId = (await saveCv(p.id, file)).id;
    if (!cvId) return { ok: false, error: "Choose a CV or upload one" };
    const r = await applyWithCv(p, String(jobId), cvId);
    revalidatePath(`/jobs/${jobId}`);
    revalidatePath("/account");
    return { ok: true, applicationId: r.applicationId };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    console.error("[apply]", e);
    return { ok: false, error: "We couldn't send your application. Please try again." };
  }
}
