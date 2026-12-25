import "server-only";
import { randomInt } from "node:crypto";
import { db } from "@/lib/supabase/server";
import { sha256, safeEqual } from "@/lib/crypto";
import { sendSms } from "@/lib/sms";
import { env } from "@/lib/env";
import { ensureMonthlyFree } from "@/lib/points";
import type { Profile } from "@/lib/auth";
import { UserError } from "@/lib/candidate/cvs";

const CODE_TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_HOUR = 5;

/** Normalises to +<digits>. Accepts spaces, dashes and brackets. */
export function normalizePhone(raw: string): string | null {
  const t = raw.trim().replace(/[\s\-().]/g, "");
  const digits = t.startsWith("+") ? t.slice(1) : t.startsWith("00") ? t.slice(2) : null;
  if (!digits || !/^\d{8,15}$/.test(digits)) return null;
  return `+${digits}`;
}

const hashCode = (userId: string, phone: string, code: string) => sha256(`${userId}:${phone}:${code}`);

export async function sendPhoneCode(profile: Profile, rawPhone: string): Promise<{ phone: string; devCode?: string }> {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new UserError("Enter your number with the country code, e.g. +233 24 555 0142");

  const { data: taken } = await db().from("profiles").select("id").eq("phone", phone).not("phone_verified_at", "is", null).neq("id", profile.id).limit(1);
  if (taken?.length) throw new UserError("This number is already verified on another account");

  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await db().from("phone_verifications").select("id", { count: "exact", head: true }).eq("user_id", profile.id).gte("created_at", since);
  if ((count ?? 0) >= MAX_SENDS_PER_HOUR) throw new UserError("Too many codes sent. Try again in an hour.");

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db()
    .from("phone_verifications")
    .insert({ user_id: profile.id, phone, code_hash: hashCode(profile.id, phone, code), expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString() });

  let mocked = false;
  try {
    const r = await sendSms(phone, `Your TalentLens code is ${code}. It expires in 10 minutes.`);
    mocked = r.mocked;
    if (!r.ok && !r.mocked) throw new Error("send failed");
  } catch (e) {
    if (!env.allowMocks) {
      console.error("[phone] SMS failed", e);
      throw new UserError("We couldn't send a text right now. Try again in a minute.");
    }
    mocked = true;
  }
  if (mocked) console.log(`[phone] mock SMS to ${phone}: ${code}`);
  return { phone, devCode: mocked && env.allowMocks ? code : undefined };
}

export async function verifyPhoneCode(profile: Profile, code: string): Promise<{ granted: boolean }> {
  const clean = code.replace(/\D/g, "");
  if (clean.length !== 6) throw new UserError("Enter the 6-digit code");
  const { data: v } = await db()
    .from("phone_verifications")
    .select("id, phone, code_hash, attempts, expires_at")
    .eq("user_id", profile.id)
    .is("verified_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!v || new Date(v.expires_at).getTime() < Date.now()) throw new UserError("This code has expired. Send a new one.");
  if (v.attempts >= MAX_ATTEMPTS) throw new UserError("Too many tries. Send a new code.");
  if (!safeEqual(hashCode(profile.id, v.phone, clean), v.code_hash)) {
    await db().from("phone_verifications").update({ attempts: v.attempts + 1 }).eq("id", v.id);
    throw new UserError("That code is not right. Check it and try again.");
  }
  const now = new Date().toISOString();
  await db().from("phone_verifications").update({ verified_at: now }).eq("id", v.id);
  await db().from("profiles").update({ phone: v.phone, phone_verified_at: now }).eq("id", profile.id);
  const before = await db().from("points_ledger").select("id", { count: "exact", head: true }).eq("user_id", profile.id).eq("reason", "monthly_free");
  await ensureMonthlyFree({ ...profile, phone: v.phone, phone_verified_at: now });
  const after = await db().from("points_ledger").select("id", { count: "exact", head: true }).eq("user_id", profile.id).eq("reason", "monthly_free");
  return { granted: (after.count ?? 0) > (before.count ?? 0) };
}
