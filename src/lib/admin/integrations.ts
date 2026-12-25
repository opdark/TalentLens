import "server-only";
import { db } from "@/lib/supabase/server";
import { decryptJson, mask } from "@/lib/crypto";
import { listIntegrations } from "@/lib/integrations";
import { fetchAll } from "@/lib/admin/common";
import { INTEGRATION_FIELDS } from "@/lib/payments/fields";
import { specFor } from "@/lib/admin/integration-specs";

/** Dev guard: the admin drawers must collect every key the services read (src/lib/payments/fields.ts). */
function checkFieldNames(list: { id: string; category: string }[]) {
  if (process.env.NODE_ENV === "production") return;
  for (const { id, category } of list) {
    const want = INTEGRATION_FIELDS[id];
    if (!want) continue;
    const have = new Set(specFor(id, category).fields.map((f) => f.key));
    const optional = new Set(["secure", "messaging_service_sid", "cost_per_sms_usd", "cost_per_1k_chars_usd"]);
    const missing = [...want.secrets, ...want.config].filter((k) => !have.has(k) && !optional.has(k));
    if (missing.length) console.warn(`[admin] ${id} drawer is missing fields the services read: ${missing.join(", ")}`);
  }
}

export type IntegrationView = {
  id: string;
  category: string;
  name: string;
  status: "connected" | "needs_key" | "off";
  is_active: boolean;
  config: Record<string, unknown>;
  budget: number | null;
  /** Masked secret values by field key (never the real value). */
  masks: Record<string, string>;
  uses: number;
  spent: number;
};

export async function loadIntegrations(): Promise<IntegrationView[]> {
  const sb = db();
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const [list, { data: secrets }, usage] = await Promise.all([
    listIntegrations(),
    sb.from("integrations").select("id, secret_ciphertext"),
    fetchAll<{ provider: string; cost_usd: number }>((a, b) => sb.from("usage_events").select("provider, cost_usd").gte("created_at", monthStart).order("id").range(a, b)),
  ]);
  checkFieldNames(list);
  const masks = new Map<string, Record<string, string>>();
  for (const r of secrets ?? []) {
    if (!r.secret_ciphertext) continue;
    try {
      const s = decryptJson(r.secret_ciphertext);
      masks.set(r.id, Object.fromEntries(Object.entries(s).filter(([, v]) => !!v).map(([k, v]) => [k, mask(v)])));
    } catch {
      masks.set(r.id, {});
    }
  }
  const agg = new Map<string, { n: number; cost: number }>();
  for (const u of usage) {
    const a = agg.get(u.provider) ?? { n: 0, cost: 0 };
    a.n += 1;
    a.cost += Number(u.cost_usd);
    agg.set(u.provider, a);
  }
  return list.map((i) => ({
    id: i.id,
    category: i.category,
    name: i.name,
    status: i.status,
    is_active: i.is_active,
    config: i.config ?? {},
    budget: i.monthly_budget_usd == null ? null : Number(i.monthly_budget_usd),
    masks: masks.get(i.id) ?? {},
    uses: agg.get(i.id)?.n ?? 0,
    spent: agg.get(i.id)?.cost ?? 0,
  }));
}
