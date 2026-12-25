import "server-only";
import { db } from "@/lib/supabase/server";
import { getPointRate, getSettings } from "@/lib/settings";
import type { Profile } from "@/lib/auth";

export type Balance = { balance: number; free: number; purchased: number };

export async function getBalance(userId: string): Promise<Balance> {
  const { data } = await db().from("point_balances").select("*").eq("user_id", userId).maybeSingle();
  const r = data as { balance: number; free_balance: number; purchased_balance: number } | null;
  return { balance: r?.balance ?? 0, free: r?.free_balance ?? 0, purchased: r?.purchased_balance ?? 0 };
}

export function isVerified(p: Profile) {
  return !!p.email_verified_at && !!p.phone_verified_at;
}

/**
 * Grants this month's free points if the candidate qualifies (verified when required).
 * Safe to call on every visit: the SQL function grants once per month.
 */
export async function ensureMonthlyFree(p: Profile) {
  if (p.role !== "candidate") return;
  const s = await getSettings();
  if (s.require_verification && !isVerified(p)) return;
  await db().rpc("grant_monthly_free", { p_user: p.id, p_amount: s.candidate_free_points });
}

export class InsufficientPointsError extends Error {
  constructor(public needed: number) {
    super(`Not enough points. You need ${needed}.`);
  }
}

/** Spends points atomically. Throws InsufficientPointsError. Returns the new balance. */
export async function spend(userId: string, action: "cv_review" | "practice_interview", refId: string): Promise<{ spent: number; balance: number }> {
  const cost = await getPointRate(action);
  const { data, error } = await db().rpc("spend_points", { p_user: userId, p_amount: cost, p_reason: action, p_ref: refId });
  if (error) {
    if (error.message.includes("insufficient_points")) throw new InsufficientPointsError(cost);
    throw error;
  }
  return { spent: cost, balance: Number(data) };
}

/** Return points for a failed action. */
export async function refund(userId: string, points: number, refId: string) {
  if (points <= 0) return;
  await db().from("points_ledger").insert({ user_id: userId, delta: points, bucket: "purchased", reason: "refund", ref_id: refId });
}
