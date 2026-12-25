// Runs against the local Supabase database (npx supabase start). Uses the mock provider (TL_ALLOW_MOCKS).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { verifyAndCredit, newReference } from "../index";

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
let userId = "";

beforeAll(async () => {
  const { data, error } = await sb.auth.admin.createUser({ email: `pay-${Date.now()}@test.example`, password: "x-Test-12345", email_confirm: true });
  if (error) throw error;
  userId = data.user!.id;
});

afterAll(async () => {
  if (userId) await sb.auth.admin.deleteUser(userId);
});

const purchased = async () => {
  const { data } = await sb.from("point_balances").select("purchased_balance").eq("user_id", userId).maybeSingle();
  return data?.purchased_balance ?? 0;
};

async function payment(raw: Record<string, unknown>, amount = 300, currency = "USD") {
  const reference = newReference();
  const { error } = await sb.from("payments").insert({ user_id: userId, provider: "mock", reference, points: 100, amount_cents: amount, currency, status: "pending", raw });
  if (error) throw error;
  return reference;
}

describe("verifyAndCredit", () => {
  it("leaves an unpaid payment pending", async () => {
    const ref = await payment({});
    expect(await verifyAndCredit(ref)).toEqual({ ok: false, status: "pending" });
    expect(await purchased()).toBe(0);
  });

  it("credits a paid payment exactly once, even when called repeatedly and concurrently", async () => {
    const ref = await payment({ mock_paid: true });
    expect(await verifyAndCredit(ref)).toEqual({ ok: true, status: "success" });
    expect(await verifyAndCredit(ref)).toEqual({ ok: true, status: "success" });
    await Promise.all(Array.from({ length: 5 }, () => verifyAndCredit(ref)));
    expect(await purchased()).toBe(100);
    const { data } = await sb.from("points_ledger").select("delta").eq("ref_id", ref);
    expect(data).toEqual([{ delta: 100 }]);
    const { data: pay } = await sb.from("payments").select("status, paid_at").eq("reference", ref).single();
    expect(pay?.status).toBe("success");
    expect(pay?.paid_at).toBeTruthy();
  });

  it("marks a cancelled payment failed and credits nothing", async () => {
    const before = await purchased();
    const ref = await payment({ mock_cancelled: true });
    expect(await verifyAndCredit(ref)).toEqual({ ok: false, status: "failed" });
    expect(await purchased()).toBe(before);
  });

  it("returns not_found for an unknown reference", async () => {
    expect(await verifyAndCredit("tl-nope")).toEqual({ ok: false, status: "not_found" });
  });
});
