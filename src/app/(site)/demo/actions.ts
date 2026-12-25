"use server";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/supabase/server";
import { emit } from "@/lib/automation";
import { env } from "@/lib/env";
import { sha256 } from "@/lib/crypto";

const MAX_PER_IP_PER_HOUR = 5;

/** A salted hash of the sender's IP: enough to rate-limit, without storing the address. */
async function ipHash(): Promise<string | null> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim();
  return ip ? sha256(`demo-ip:${env.encryptionKey}:${ip}`) : null;
}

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
  const ip = await ipHash();
  if (ip) {
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await db().from("demo_leads").select("id", { count: "exact", head: true }).eq("ip_hash", ip).gte("created_at", since);
    if ((count ?? 0) >= MAX_PER_IP_PER_HOUR) return { ok: false, error: "You have sent several requests already. Please try again in an hour." };
  }
  const notes = [d.hires ? `Hires per month: ${d.hires}` : null, d.role ? `Hiring for: ${d.role}` : null].filter(Boolean).join("\n") || null;
  const { data, error } = await db()
    .from("demo_leads")
    .insert({ name: d.name, email: d.email.toLowerCase(), company: d.company, company_size: d.company_size || null, job_title: null, phone: d.phone || null, preferred_at: d.preferred_at ?? null, notes, ip_hash: ip })
    .select("id")
    .single();
  if (error) {
    console.error("[demo]", error);
    return { ok: false, error: "We couldn't save your request. Please try again." };
  }
  await emit("demo.requested", { lead_id: data.id, name: d.name, email: d.email, company: d.company, company_size: d.company_size ?? null, preferred_at: d.preferred_at ?? null });
  return { ok: true };
}
