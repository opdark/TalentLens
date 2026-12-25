// Approximate list prices in USD per 1M tokens. Admins can override per model in the
// integration config ({ "prices": { "<model>": { "in": 0.27, "cached": 0.07, "out": 1.1 } } }).
// Verify against each provider's current pricing page before going live.
export type Price = { in: number; cached: number; out: number };

export const DEFAULT_PRICES: Record<string, Price> = {
  "deepseek-chat": { in: 0.27, cached: 0.07, out: 1.1 },
  "deepseek-reasoner": { in: 0.55, cached: 0.14, out: 2.19 },
  "gpt-5-mini": { in: 0.25, cached: 0.025, out: 2.0 },
  "gpt-5": { in: 1.25, cached: 0.125, out: 10.0 },
  "claude-haiku-5-5": { in: 1.0, cached: 0.1, out: 5.0 },
  "claude-sonnet-5-5": { in: 3.0, cached: 0.3, out: 15.0 },
  "kimi-k2-turbo-preview": { in: 0.6, cached: 0.15, out: 2.5 },
};

const FALLBACK: Price = { in: 1.0, cached: 0.25, out: 4.0 };

export function tokenCost(model: string, u: { input: number; cached: number; output: number }, overrides?: Record<string, Price>) {
  const p = overrides?.[model] ?? DEFAULT_PRICES[model] ?? FALLBACK;
  const fresh = Math.max(0, u.input - u.cached);
  return (fresh * p.in + u.cached * p.cached + u.output * p.out) / 1_000_000;
}
