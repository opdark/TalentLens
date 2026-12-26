import "server-only";
import { db } from "@/lib/supabase/server";
import { getPointRate, getSettings } from "@/lib/settings";
import type { Profile } from "@/lib/auth";
import type { PointAction } from "@/lib/rates";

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
 * Grants the one-time welcome points if the candidate qualifies (verified when required).
 * Safe to call on every visit: the SQL function grants at most once per candidate, ever.
 * Returns true only when this call added the points.
 */
export async function ensureWelcomePoints(p: Profile): Promise<boolean> {
  if (p.role !== "candidate") return false;
  const s = await getSettings();
  if (s.require_verification && !isVerified(p)) return false;
  const { data } = await db().rpc("grant_welcome_points", { p_user: p.id, p_amount: s.candidate_free_points });
  return data === true;
}

export class InsufficientPointsError extends Error {
  constructor(public needed: number) {
    super(`Not enough points. You need ${needed}.`);
  }
}

/**
 * Spends points atomically at the action's rate. Throws InsufficientPointsError. Returns the new balance.
 * Both practice rates are recorded as "practice_interview" in the ledger.
 */
export async function spend(userId: string, action: PointAction, refId: string): Promise<{ spent: number; balance: number }> {
  const cost = await getPointRate(action);
  const reason = action === "practice_interview_external" ? "practice_interview" : action;
  const { data, error } = await db().rpc("spend_points", { p_user: userId, p_amount: cost, p_reason: reason, p_ref: refId });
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
