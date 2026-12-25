"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { runCvCheck } from "@/lib/candidate/cvcheck";
import { UserError } from "@/lib/candidate/cvs";

export async function cvCheckAction(cvId: string, jobId: string | null): Promise<{ ok: false; error: string }> {
  let id: string;
  try {
    const p = await requireRole("candidate", "/cv-check");
    id = await runCvCheck(p, String(cvId), jobId ? String(jobId) : null);
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    console.error("[cv-check]", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
  redirect(`/cv-check/${id}`);
}
