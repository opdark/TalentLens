"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db, supabaseAuth } from "@/lib/supabase/server";
import { deleteCv, saveCv, setDefaultCv, UserError } from "@/lib/candidate/cvs";
import { sendPhoneCode, verifyPhoneCode } from "@/lib/candidate/phone";
import { createCheckout, verifyAndCredit } from "@/lib/payments";
import { parseCheckout } from "@/lib/payments/credit";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const fail = (e: unknown): { ok: false; error: string } => {
  if (e instanceof UserError) return { ok: false, error: e.message };
  if (e instanceof Error && e.name === "PaymentConfigError") return { ok: false, error: e.message };
  console.error("[account]", e);
  return { ok: false, error: "Something went wrong. Please try again." };
};

const me = () => requireRole("candidate", "/account");

const ProfileIn = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(100),
  headline: z.string().trim().max(120, "Keep your headline under 120 characters"),
  location: z.string().trim().max(80, "Keep the location short"),
});

export async function saveProfileAction(fd: FormData): Promise<Result> {
  const p = await me();
  const parsed = ProfileIn.safeParse({ full_name: fd.get("full_name"), headline: fd.get("headline") ?? "", location: fd.get("location") ?? "" });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await db()
    .from("profiles")
    .update({ full_name: parsed.data.full_name, headline: parsed.data.headline || null, location: parsed.data.location || null })
    .eq("id", p.id);
  revalidatePath("/account");
  return { ok: true };
}

export async function sendCodeAction(phone: string): Promise<Result<{ devCode?: string; phone: string }>> {
  try {
    const p = await me();
    const r = await sendPhoneCode(p, String(phone ?? ""));
    return { ok: true, ...r };
  } catch (e) {
    return fail(e);
  }
}

export async function verifyCodeAction(code: string): Promise<Result<{ granted: boolean }>> {
  try {
    const p = await me();
    const r = await verifyPhoneCode(p, String(code ?? ""));
    revalidatePath("/account");
    return { ok: true, ...r };
  } catch (e) {
    return fail(e);
  }
}

export async function uploadCvAction(fd: FormData): Promise<Result<{ id: string; file_name: string }>> {
  try {
    const p = await me();
    const r = await saveCv(p.id, fd.get("file") as File);
    revalidatePath("/account");
    return { ok: true, ...r };
  } catch (e) {
    return fail(e);
  }
}

export async function setDefaultCvAction(cvId: string): Promise<Result> {
  try {
    const p = await me();
    await setDefaultCv(p.id, String(cvId));
    revalidatePath("/account");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteCvAction(cvId: string): Promise<Result> {
  try {
    const p = await me();
    await deleteCv(p.id, String(cvId));
    revalidatePath("/account");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Creates a checkout with the active payment provider and sends the candidate there.
 * Takes a pack ({ packId }) or a custom amount ({ amount } in USD); the server works out the points.
 */
export async function checkoutAction(input: unknown): Promise<Result> {
  let url: string;
  try {
    const p = await me();
    const parsed = parseCheckout(input);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const r = await createCheckout({ userId: p.id, email: p.email, ...parsed.data });
    url = r.url;
  } catch (e) {
    return fail(e);
  }
  redirect(url);
}

/** Called when the provider sends the candidate back to /account?tab=points&paid=<ref>. */
export async function confirmPaymentAction(reference: string): Promise<Result<{ status: string; points?: number }>> {
  try {
    const p = await me();
    const { data: pay } = await db().from("payments").select("user_id, points").eq("reference", String(reference)).maybeSingle();
    if (!pay || pay.user_id !== p.id) return { ok: false, error: "We couldn't find that payment." };
    const r = await verifyAndCredit(String(reference));
    revalidatePath("/account");
    return { ok: true, status: r.status, points: pay.points };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteAccountAction(): Promise<Result> {
  try {
    const p = await me();
    const { data: files } = await db().from("cvs").select("file_path").eq("owner_id", p.id);
    if (files?.length) await db().storage.from("cvs").remove(files.map((f) => f.file_path));
    const supa = await supabaseAuth();
    await supa.auth.signOut();
    const { error } = await db().auth.admin.deleteUser(p.id);
    if (error) throw error;
  } catch (e) {
    return fail(e);
  }
  redirect("/");
}
