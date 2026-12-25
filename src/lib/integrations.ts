import "server-only";
import { db } from "@/lib/supabase/server";
import { decryptJson, encryptJson } from "@/lib/crypto";
import type { Json } from "@/lib/database.types";

export type Integration = {
  id: string;
  category: string;
  name: string;
  status: "connected" | "needs_key" | "off";
  is_active: boolean;
  config: Record<string, unknown>;
  monthly_budget_usd: number | null;
  updated_at: string;
};

/** Public view of an integration (never includes secrets). */
export async function listIntegrations(): Promise<(Integration & { has_secret: boolean })[]> {
  const { data } = await db().from("integrations").select("*").order("category").order("name");
  return ((data ?? []) as (Integration & { secret_ciphertext: string | null })[]).map(
    ({ secret_ciphertext, ...rest }) => ({ ...rest, has_secret: !!secret_ciphertext }),
  );
}

/** Server-only: config + decrypted secrets for one integration, or null if not connected. */
export async function getIntegration(
  id: string,
): Promise<{ config: Record<string, unknown>; secrets: Record<string, string>; status: string } | null> {
  const { data } = await db()
    .from("integrations")
    .select("config, secret_ciphertext, status")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const row = data as { config: Record<string, unknown>; secret_ciphertext: string | null; status: string };
  if (row.status !== "connected" || !row.secret_ciphertext) return null;
  return { config: row.config ?? {}, secrets: decryptJson(row.secret_ciphertext), status: row.status };
}

/** The active integration in a category (payments, sms). */
export async function getActive(category: "payments" | "sms") {
  const { data } = await db()
    .from("integrations")
    .select("id")
    .eq("category", category)
    .eq("is_active", true)
    .maybeSingle();
  const id = (data as { id: string } | null)?.id;
  if (!id) return null;
  const it = await getIntegration(id);
  return it ? { id, ...it } : { id, config: {}, secrets: {}, status: "needs_key" };
}

export async function saveIntegrationSecrets(id: string, secrets: Record<string, string>, config?: Record<string, unknown>) {
  await db()
    .from("integrations")
    .update({
      secret_ciphertext: encryptJson(secrets),
      status: "connected",
      updated_at: new Date().toISOString(),
      ...(config ? { config: config as NonNullable<Json> } : {}),
    })
    .eq("id", id);
}
