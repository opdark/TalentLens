"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireEmployer } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/email";
import { getReportBundle } from "@/lib/employer/data";
import { longDate, type ActionResult } from "@/lib/employer/format";

const ShareInput = z.object({
  reportId: z.string().uuid(),
  days: z.union([z.literal(7), z.literal(14), z.literal(30)]),
  note: z.string().trim().max(500).optional().default(""),
  email: z.boolean(),
});

export type ShareInfo = { id: string; url: string; expires_at: string; view_count: number };

export async function createShare(input: z.input<typeof ShareInput>): Promise<ActionResult<ShareInfo>> {
  const ctx = await requireEmployer();
  if (ctx.org.status !== "approved") return { ok: false, error: "Candidates open after approval." };
  const p = ShareInput.safeParse(input);
  if (!p.success) return { ok: false, error: "Check the form" };
  const b = await getReportBundle(ctx.org.id, p.data.reportId);
  if (!b) return { ok: false, error: "Report not found" };
  const expires = new Date(Date.now() + p.data.days * 86400000).toISOString();
  const { data, error } = await db()
    .from("report_shares")
    .insert({ report_id: b.report.id, note: p.data.note || null, expires_at: expires, created_by: ctx.profile.id })
    .select("id, token, expires_at, view_count")
    .single();
  if (error || !data) return { ok: false, error: "Could not create the link. Please try again." };
  const url = `${env.appUrl}/r/${data.token}`;
  if (p.data.email && b.candidate.email) {
    await sendEmail({
      to: b.candidate.email,
      subject: `Your interview feedback from ${ctx.org.name}`,
      text: [
        `Hi ${b.candidate.name.split(" ")[0] || "there"},`,
        "",
        `${ctx.org.name} has shared feedback from your interview for the ${b.job.title} role.`,
        p.data.note ? `\nA note from them:\n${p.data.note}\n` : "",
        `View it here: ${url}`,
        `The link works until ${longDate(expires)}.`,
        "",
        "TalentLens",
      ].join("\n"),
    });
  }
  revalidatePath(`/employer/reports/${b.report.id}`);
  return { ok: true, data: { id: data.id, url, expires_at: data.expires_at, view_count: data.view_count }, message: p.data.email ? "Link created and emailed" : "Link created" };
}

export async function revokeShare(shareId: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (!z.string().uuid().safeParse(shareId).success) return { ok: false, error: "Link not found" };
  const { data: share } = await db().from("report_shares").select("id, report_id").eq("id", shareId).maybeSingle();
  if (!share) return { ok: false, error: "Link not found" };
  const b = await getReportBundle(ctx.org.id, share.report_id);
  if (!b) return { ok: false, error: "Link not found" };
  await db().from("report_shares").update({ revoked_at: new Date().toISOString() }).eq("id", shareId);
  revalidatePath(`/employer/reports/${share.report_id}`);
  return { ok: true, message: "Link revoked" };
}
