// Points-for-money rules shared by the checkout (server) and the Buy credit modal (browser).
// No server-only imports: the modal uses the same maths to show points live, the server recomputes.
import { z } from "zod";

/** Custom top-ups are charged in USD, the same currency as the default packs. */
export const CUSTOM_CURRENCY = "USD";
export const CUSTOM_MIN = 1;
export const CUSTOM_MAX = 200;
export const DEFAULT_POINTS_PER_USD = 33;

/** Points a custom amount buys: floor(amount × rate). Works in cents so 0.1 + 0.2 style errors can't add a point. */
export function pointsForCents(amountCents: number, pointsPerUnit: number): number {
  if (!Number.isFinite(amountCents) || !Number.isFinite(pointsPerUnit) || amountCents <= 0 || pointsPerUnit <= 0) return 0;
  return Math.floor((Math.round(amountCents) * pointsPerUnit + 1e-9) / 100);
}

/** Amount typed by the candidate (e.g. "12.5") to cents, or null when it isn't a valid money amount. */
export function toCents(input: string | number): number | null {
  const s = String(input).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** What the checkout accepts: a live pack, or a custom amount within the limits. */
const PackIn = z.object({ packId: z.string().uuid("Choose a pack.") }).strict();
const AmountIn = z
  .object({
    amount: z
      .number({ message: "Enter an amount." })
      .finite("Enter an amount.")
      .min(CUSTOM_MIN, `The smallest amount is $${CUSTOM_MIN}.`)
      .max(CUSTOM_MAX, `The largest amount is $${CUSTOM_MAX}.`)
      .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "Use at most 2 decimal places."),
  })
  .strict();
export const CheckoutInput = z.union([PackIn, AmountIn]);
export type CheckoutInput = z.infer<typeof CheckoutInput>;

/** Validates checkout input with a readable first error (a plain union only says "Invalid input"). */
export function parseCheckout(input: unknown): { ok: true; data: CheckoutInput } | { ok: false; error: string } {
  const isPack = !!input && typeof input === "object" && "packId" in input;
  const r = (isPack ? PackIn : AmountIn).safeParse(input);
  return r.success ? { ok: true, data: r.data } : { ok: false, error: r.error.issues[0]?.message ?? "Choose an amount." };
}

/** Rough value of a points total, e.g. "≈ 2 practices or 6 CV checks". Empty when it buys nothing. */
export function pointsWorth(points: number, rates: { practice: number; cv: number }): string {
  const parts: string[] = [];
  const pr = rates.practice > 0 ? Math.floor(points / rates.practice) : 0;
  const cv = rates.cv > 0 ? Math.floor(points / rates.cv) : 0;
  if (pr > 0) parts.push(`${pr.toLocaleString("en-US")} ${pr === 1 ? "practice" : "practices"}`);
  if (cv > 0) parts.push(`${cv.toLocaleString("en-US")} ${cv === 1 ? "CV check" : "CV checks"}`);
  return parts.length ? `≈ ${parts.join(" or ")}` : "";
}
