"use server";
import { z } from "zod";
import { db } from "@/lib/supabase/server";
import { emit } from "@/lib/automation";

const Lead = z.object({
  name: z.string().trim().min(2, "Enter your name").max(100),
  email: z.string().trim().email("Enter a valid work email").max(160),
  company: z.string().trim().min(2, "Enter your company").max(120),
  company_size: z.string().trim().max(40).optional(),
  hires: z.string().trim().max(40).optional(),
  role: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  preferred_at: z.string().datetime().optional(),
});

export type DemoInput = z.input<typeof Lead>;

export async function requestDemoAction(input: DemoInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = Lead.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (d.preferred_at && new Date(d.preferred_at).getTime() < Date.now()) return { ok: false, error: "Pick a time in the future" };
  const notes = [d.hires ? `Hires per month: ${d.hires}` : null, d.role ? `Hiring for: ${d.role}` : null].filter(Boolean).join("\n") || null;
  const { data, error } = await db()
    .from("demo_leads")
    .insert({ name: d.name, email: d.email.toLowerCase(), company: d.company, company_size: d.company_size || null, job_title: null, phone: d.phone || null, preferred_at: d.preferred_at ?? null, notes })
    .select("id")
    .single();
  if (error) {
    console.error("[demo]", error);
    return { ok: false, error: "We couldn't save your request. Please try again." };
  }
  await emit("demo.requested", { lead_id: data.id, name: d.name, email: d.email, company: d.company, company_size: d.company_size ?? null, preferred_at: d.preferred_at ?? null });
  return { ok: true };
}
