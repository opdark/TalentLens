"use server";
import net from "node:net";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { saveIntegrationSecrets } from "@/lib/integrations";
import { testProvider } from "@/lib/ai/gateway";
import type { Json } from "@/lib/database.types";
import { audit, type ActionResult } from "@/lib/admin/common";
import { specFor } from "@/lib/admin/integration-specs";

async function loadRow(id: string) {
  const { data } = await db().from("integrations").select("id, category, name, status, is_active, config, secret_ciphertext").eq("id", id).maybeSingle();
  return data as { id: string; category: string; name: string; status: string; is_active: boolean; config: Record<string, unknown>; secret_ciphertext: string | null } | null;
}

const saveSchema = z.object({
  id: z.string().min(1).max(40),
  config: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
  secrets: z.record(z.string(), z.string()),
  budget: z.number().min(0).max(1_000_000).nullable().optional(),
});

export async function saveIntegration(input: z.input<typeof saveSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = saveSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Check the form and try again." };
  const row = await loadRow(p.data.id);
  if (!row) return { ok: false, error: "Unknown integration." };
  const spec = specFor(row.id, row.category);

  const config: Record<string, unknown> = { ...(row.config ?? {}) };
  for (const f of spec.fields) {
    if (f.kind === "secret" || !(f.key in p.data.config)) continue;
    const raw = p.data.config[f.key];
    if (f.kind === "currencies") {
      config[f.key] = (Array.isArray(raw) ? raw : []).filter((c) => f.options?.includes(c));
      continue;
    }
    const v = (Array.isArray(raw) ? raw.join(",") : raw).trim();
    if (!v) {
      delete config[f.key];
      continue;
    }
    if (f.kind === "url") {
      try {
        const u = new URL(v);
        if (!/^https?:$/.test(u.protocol)) throw new Error();
      } catch {
        return { ok: false, error: `${f.label} must be a full http(s) URL.` };
      }
      config[f.key] = v.replace(/\/+$/, "");
    } else if (f.kind === "number") {
      const n = Number(v);
      if (!Number.isInteger(n) || n <= 0 || n > 65535) return { ok: false, error: `${f.label} must be a whole number.` };
      config[f.key] = n;
    } else if (f.kind === "json") {
      try {
        const parsed = JSON.parse(v);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
        config[f.key] = parsed;
      } catch {
        return { ok: false, error: `${f.label} must be a JSON object.` };
      }
    } else if (f.kind === "select") {
      if (f.options?.length && !f.options.includes(v) && f.key !== "default_model") return { ok: false, error: `Choose a ${f.label.toLowerCase()}.` };
      config[f.key] = v;
    } else config[f.key] = v;
  }

  // Merge new secrets into the stored ones; empty input keeps the old value.
  const stored = decryptJson(row.secret_ciphertext);
  const secretKeys = new Set(spec.fields.filter((f) => f.kind === "secret").map((f) => f.key));
  const merged: Record<string, string> = {};
  for (const k of secretKeys) {
    const nv = p.data.secrets[k]?.trim();
    if (nv) merged[k] = nv;
    else if (stored[k]) merged[k] = stored[k];
  }

  const missing = spec.fields.filter((f) => f.required && (f.kind === "secret" ? !merged[f.key] : config[f.key] == null || config[f.key] === ""));
  const sb = db();
  if (missing.length === 0) {
    await saveIntegrationSecrets(row.id, merged, config);
  } else {
    await sb
      .from("integrations")
      .update({
        config: config as NonNullable<Json>,
        secret_ciphertext: Object.keys(merged).length ? encryptJson(merged) : null,
        status: "needs_key",
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id);
  }
  if (spec.budget && p.data.budget !== undefined) await sb.from("integrations").update({ monthly_budget_usd: p.data.budget }).eq("id", row.id);

  await audit(admin.id, "integration.save", row.id, {
    config_keys: Object.keys(config),
    secrets_replaced: Object.keys(p.data.secrets).filter((k) => secretKeys.has(k) && p.data.secrets[k]?.trim()),
  });
  revalidatePath("/admin/integrations");
  revalidatePath("/admin/agents");
  return missing.length
    ? { ok: true, message: `${row.name} saved. Still needs: ${missing.map((m) => m.label.toLowerCase()).join(", ")}` }
    : { ok: true, message: `${row.name} saved` };
}

export async function disconnectIntegration(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const row = await loadRow(id);
  if (!row) return { ok: false, error: "Unknown integration." };
  if (row.category === "payments" && row.is_active) return { ok: false, error: "Make another provider active first." };
  const { error } = await db().from("integrations").update({ secret_ciphertext: null, status: "needs_key", updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: "Could not disconnect. Try again." };
  await audit(admin.id, "integration.disconnect", id);
  revalidatePath("/admin/integrations");
  revalidatePath("/admin/agents");
  return { ok: true, message: `${row.name} disconnected` };
}

export async function makeActive(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const row = await loadRow(id);
  if (!row) return { ok: false, error: "Unknown integration." };
  if (!specFor(row.id, row.category).activatable) return { ok: false, error: "Only payment and SMS providers have an active one." };
  if (row.status !== "connected" && !env.allowMocks) return { ok: false, error: `Add ${row.name}'s keys first.` };
  const sb = db();
  // The partial unique index allows one active row per category: clear the others first.
  const { error: e1 } = await sb.from("integrations").update({ is_active: false }).eq("category", row.category).neq("id", id);
  if (e1) return { ok: false, error: "Could not switch. Try again." };
  const { error: e2 } = await sb.from("integrations").update({ is_active: true, updated_at: new Date().toISOString() }).eq("id", id);
  if (e2) return { ok: false, error: "Could not switch. Try again." };
  await audit(admin.id, "integration.activate", id, { category: row.category });
  revalidatePath("/admin/integrations");
  return { ok: true, message: `${row.name} is now active` };
}

const timed = async (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(6000), cache: "no-store" });

function tcp(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = net.connect({ host, port, timeout: 5000 });
    const done = (ok: boolean) => {
      s.destroy();
      resolve(ok);
    };
    s.once("connect", () => done(true));
    s.once("timeout", () => done(false));
    s.once("error", () => done(false));
  });
}

/** AI: a real provider call. Others: a light check where one exists, otherwise required-field presence. */
export async function testIntegration(id: string): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  const row = await loadRow(id);
  if (!row) return { ok: false, message: "Unknown integration" };
  const spec = specFor(row.id, row.category);
  const secrets = decryptJson(row.secret_ciphertext);
  const config = row.config ?? {};
  const missing = spec.fields.filter((f) => f.required && (f.kind === "secret" ? !secrets[f.key] : config[f.key] == null || config[f.key] === ""));
  if (missing.length) return { ok: false, message: `Missing: ${missing.map((m) => m.label.toLowerCase()).join(", ")}` };

  const started = Date.now();
  const ms = () => `${Date.now() - started} ms`;
  const fromStatus = (res: Response, okMsg = "Connected") =>
    res.ok
      ? { ok: true, message: `${okMsg} in ${ms()}` }
      : { ok: false, message: res.status === 401 || res.status === 403 ? "The key was rejected" : `Provider answered ${res.status}` };

  try {
    if (row.category === "ai") {
      if (row.status !== "connected") return { ok: false, message: "Save the key first" };
      const r = await testProvider(id);
      return r.ok ? { ok: true, message: `Connected in ${ms()}` } : r;
    }
    switch (id) {
      case "paystack":
        return fromStatus(await timed("https://api.paystack.co/balance", { headers: { Authorization: `Bearer ${secrets.secret_key}` } }));
      case "flutterwave":
        return fromStatus(await timed("https://api.flutterwave.com/v3/balances", { headers: { Authorization: `Bearer ${secrets.secret_key}` } }));
      case "stripe":
        return fromStatus(await timed("https://api.stripe.com/v1/balance", { headers: { Authorization: `Bearer ${secrets.secret_key}` } }));
      case "twilio":
        return fromStatus(
          await timed(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(String(config.account_sid))}.json`, {
            headers: { Authorization: "Basic " + Buffer.from(`${config.account_sid}:${secrets.auth_token}`).toString("base64") },
          }),
        );
      case "gemini":
      case "gemini_live":
        return fromStatus(await timed(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(secrets.api_key)}`));
      case "calcom":
        if (!secrets.api_key) return { ok: true, message: "No key needed for booking links" };
        return fromStatus(await timed("https://api.cal.com/v2/me", { headers: { Authorization: `Bearer ${secrets.api_key}` } }));
      case "n8n": {
        const res = await timed(String(config.webhook_base_url), { method: "HEAD" });
        return res.status < 500 ? { ok: true, message: `Reachable in ${ms()}` } : { ok: false, message: `Answered ${res.status}` };
      }
      case "smtp": {
        const ok = await tcp(String(config.host), Number(config.port));
        return ok ? { ok: true, message: `Mail server reachable in ${ms()}` } : { ok: false, message: `Can't reach ${config.host}:${config.port}` };
      }
      default:
        return { ok: true, message: "All required fields are set" };
    }
  } catch {
    return { ok: false, message: "No answer from the provider" };
  }
}
