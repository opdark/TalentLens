// Runs against the local Supabase database (npx supabase start).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
let userId = "";

beforeAll(async () => {
  const { data, error } = await sb.auth.admin.createUser({ email: `points-${Date.now()}@test.example`, password: "x-Test-12345", email_confirm: true });
  if (error) throw error;
  userId = data.user!.id;
});

afterAll(async () => {
  if (userId) await sb.auth.admin.deleteUser(userId);
});

const balance = async () => {
  const { data } = await sb.from("point_balances").select("*").eq("user_id", userId).maybeSingle();
  return { total: data?.balance ?? 0, free: data?.free_balance ?? 0, paid: data?.purchased_balance ?? 0 };
};

describe("points ledger", () => {
  it("grants the welcome points once, ever", async () => {
    expect((await sb.rpc("grant_welcome_points", { p_user: userId, p_amount: 100 })).data).toBe(true);
    expect((await sb.rpc("grant_welcome_points", { p_user: userId, p_amount: 100 })).data).toBe(false);
    expect(await balance()).toEqual({ total: 100, free: 100, paid: 0 });
  });

  it("spends free points before purchased ones", async () => {
    await sb.from("points_ledger").insert({ user_id: userId, delta: 100, bucket: "purchased", reason: "topup", ref_id: "t1" });
    const { data } = await sb.rpc("spend_points", { p_user: userId, p_amount: 50, p_reason: "practice_interview", p_ref: "s1" });
    expect(data).toBe(150);
    expect(await balance()).toEqual({ total: 150, free: 50, paid: 100 });
    await sb.rpc("spend_points", { p_user: userId, p_amount: 70, p_reason: "practice_interview", p_ref: "s2" });
    expect(await balance()).toEqual({ total: 80, free: 0, paid: 80 });
  });

  it("gives no welcome points again once the free points are spent", async () => {
    expect((await sb.rpc("grant_welcome_points", { p_user: userId, p_amount: 100 })).data).toBe(false);
    expect(await balance()).toEqual({ total: 80, free: 0, paid: 80 });
  });

  it("refuses to spend more than the balance", async () => {
    const { error } = await sb.rpc("spend_points", { p_user: userId, p_amount: 500, p_reason: "cv_review", p_ref: "x" });
    expect(error?.message).toContain("insufficient_points");
    expect((await balance()).total).toBe(80);
  });

  it("never double-spends under concurrency", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => sb.rpc("spend_points", { p_user: userId, p_amount: 10, p_reason: "cv_review", p_ref: `c${i}` })));
    expect(results.filter((r) => !r.error).length).toBe(8);
    expect((await balance()).total).toBe(0);
  });

  it("skips the welcome grant for anyone who had the old monthly grant, and expires nothing", async () => {
    const { data, error } = await sb.auth.admin.createUser({ email: `points-old-${Date.now()}@test.example`, password: "x-Test-12345", email_confirm: true });
    if (error) throw error;
    const old = data.user!.id;
    try {
      await sb.from("points_ledger").insert({ user_id: old, delta: 80, bucket: "free", reason: "monthly_free", ref_id: "2026-11" });
      expect((await sb.rpc("grant_welcome_points", { p_user: old, p_amount: 100 })).data).toBe(false);
      const { data: b } = await sb.from("point_balances").select("balance, free_balance").eq("user_id", old).maybeSingle();
      expect(b).toEqual({ balance: 80, free_balance: 80 });
    } finally {
      await sb.auth.admin.deleteUser(old);
    }
  });

  it("credits a payment exactly once", async () => {
    const ref = `pay-${Date.now()}`;
    await sb.from("payments").insert({ user_id: userId, provider: "mock", reference: ref, points: 300, amount_cents: 800, currency: "USD" });
    expect((await sb.rpc("credit_payment", { p_reference: ref, p_raw: {} })).data).toBe(true);
    expect((await sb.rpc("credit_payment", { p_reference: ref, p_raw: {} })).data).toBe(false);
    expect((await balance()).total).toBe(300);
  });
});
