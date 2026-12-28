"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Drawer, Field, Select, useConfirm, useToast } from "@/components/ui";
import { disconnectIntegration, makeActive, saveIntegration, testIntegration } from "@/app/admin/integrations/actions";
import { CATEGORY_LABEL } from "@/lib/admin/constants";
import { modelsFor, specFor, type FieldSpec } from "@/lib/admin/integration-specs";
import type { IntegrationView } from "@/lib/admin/integrations";
import { Pill, usd } from "./bits";

const CATS = ["ai", "voice", "automation", "calendar", "storage", "video", "email", "payments", "sms"];

function StatusPill({ it }: { it: IntegrationView }) {
  if (it.is_active && specFor(it.id, it.category).activatable) return <Pill tone="indigo">Active</Pill>;
  if (it.status === "connected") return <Pill tone="ok">Connected</Pill>;
  if (it.status === "off") return <Pill tone="grey">Off</Pill>;
  return <Pill tone="warn">Needs key</Pill>;
}

function toneOf(it: IntegrationView) {
  if (it.is_active && specFor(it.id, it.category).activatable) return "indigo";
  if (it.status === "connected") return "ok";
  if (it.status === "off") return "grey";
  return "warn";
}

/** One short line under the name: status, and use when there is any. */
function statusText(it: IntegrationView) {
  const m = meta(it);
  if (it.is_active && specFor(it.id, it.category).activatable) return it.status === "connected" ? `Active · ${m}` : "Active · test mode";
  return m;
}

function meta(it: IntegrationView) {
  const spec = specFor(it.id, it.category);
  if (it.status === "off") return "Not in use";
  if (it.status !== "connected") return spec.fields.some((f) => f.required && f.kind === "secret") ? "Needs a key" : "Needs details";
  if (spec.activatable) return it.is_active ? (it.uses ? `${it.uses.toLocaleString("en-US")} uses this month` : "Takes new payments") : "Standby";
  const unit = it.category === "ai" ? "calls" : it.category === "email" ? "emails" : it.category === "automation" ? "runs" : "uses";
  return it.uses ? `${it.uses.toLocaleString("en-US")} ${unit} this month` : "Connected";
}

/** Where each provider's key or credentials are created. Opens in a new tab. */
const KEY_PAGE: Record<string, { url: string; what: string }> = {
  deepseek: { url: "https://platform.deepseek.com/api_keys", what: "Create an API key in DeepSeek" },
  openai: { url: "https://platform.openai.com/api-keys", what: "Create an API key in OpenAI" },
  anthropic: { url: "https://console.anthropic.com/settings/keys", what: "Create an API key in the Claude Console" },
  moonshot: { url: "https://platform.moonshot.ai/console/api-keys", what: "Create an API key in Moonshot" },
  n8n: { url: "https://app.n8n.cloud/", what: "Open n8n to copy your webhook URL" },
  calcom: { url: "https://app.cal.com/settings/developer/api-keys", what: "Create an API key in Cal.com" },
  google: { url: "https://console.cloud.google.com/apis/credentials", what: "Create an OAuth client in Google Cloud" },
  gemini: { url: "https://aistudio.google.com/apikey", what: "Create an API key in Google AI Studio" },
  gemini_live: { url: "https://aistudio.google.com/apikey", what: "Create an API key in Google AI Studio" },
  smallest: { url: "https://app.smallest.ai/", what: "Get an API key from Smallest.ai" },
  twilio: { url: "https://console.twilio.com/", what: "Copy your Account SID and token from Twilio" },
  paystack: { url: "https://dashboard.paystack.com/#/settings/developers", what: "Copy your keys from Paystack" },
  flutterwave: { url: "https://app.flutterwave.com/dashboard/settings/apis/live", what: "Copy your keys from Flutterwave" },
  stripe: { url: "https://dashboard.stripe.com/apikeys", what: "Copy your keys from Stripe" },
  hubtel: { url: "https://unity.hubtel.com/", what: "Get your API keys from Hubtel" },
};

/** Official marks in /public/integrations (Simple Icons, CC0, or the provider's own site icon). */
const LOGO: Record<string, string> = {
  anthropic: "svg",
  deepseek: "svg",
  moonshot: "svg",
  openai: "svg",
  n8n: "svg",
  calcom: "svg",
  google: "svg",
  gemini: "svg",
  gemini_live: "svg",
  stripe: "svg",
  smallest: "svg",
  twilio: "png",
  flutterwave: "png",
  hubtel: "png",
  paystack: "png",
};

/** Wordmarks need more width to read at tile size. */
const WIDE: Record<string, number> = { calcom: 28 };

export function IntegrationLogo({ id, size = 20 }: { id: string; size?: number }) {
  const ext = LOGO[id];
  const w = WIDE[id] ?? size;
  return (
    <span className="ai-mark" aria-hidden="true">
      {ext ? (
        // eslint-disable-next-line @next/next/no-img-element -- tiny static marks; next/image adds nothing here
        <img src={`/integrations/${id}.${ext}`} alt="" width={w} height={size} />
      ) : (
        <svg width={size - 2} height={size - 2} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
      )}
    </span>
  );
}

export function IntegrationsView({ items, appUrl, mocks = false }: { items: IntegrationView[]; appUrl: string; mocks?: boolean }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const tiles = useMemo(() => items.filter((t) => (cat === "all" || t.category === cat) && (!q.trim() || t.name.toLowerCase().includes(q.trim().toLowerCase()))), [items, q, cat]);
  const connected = tiles.filter((t) => t.status === "connected");
  const available = tiles.filter((t) => t.status !== "connected");
  const activePay = items.find((i) => i.category === "payments" && i.is_active);
  const open = items.find((i) => i.id === openId) ?? null;

  return (
    <>
      <div className="ai-page-head" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <h1 className="tl-h1">Integrations</h1>
        <span className="ad-sub">Clients never see these. Costs are included in their plan.</span>
      </div>

      <div className="ai-filter">
        <input type="search" aria-label="Search integrations" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select
          label="Category"
          value={cat}
          onChange={setCat}
          options={[{ value: "all", label: "All categories" }, ...CATS.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))]}
        />
      </div>

      {(
        [
          ["Connected", connected, "Nothing connected matches. Add a key to any integration below."],
          ["Available", available, "Every integration that matches is connected."],
        ] as const
      ).map(([label, list, empty]) => (
        <section key={label} aria-labelledby={`ai-${label}`} style={{ display: "flex", flexDirection: "column", gap: 10 }} data-testid={`integrations-${label.toLowerCase()}`}>
          <h2 id={`ai-${label}`} className="tl-h2" style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            {label} <span style={{ color: "var(--muted)", fontWeight: 500, fontSize: 15 }}>{list.length}</span>
          </h2>
          {label === "Available" ? <span className="ad-sub" style={{ marginTop: -6 }}>Supported, but not set up yet. Open one to add its key.</span> : null}
          {list.length ? (
            <div className="ai-grid">
              {list.map((t) => (
                <button key={t.id} type="button" className="tl-card ai-tile" aria-current={openId === t.id ? "true" : undefined} onClick={() => setOpenId(t.id)}>
                  <IntegrationLogo id={t.id} />
                  <span className="ai-name" title={t.name}>
                    {t.name}
                  </span>
                  <span className="ai-meta">
                    <span className="ai-dot" data-tone={toneOf(t)} aria-hidden="true" />
                    <span>{statusText(t)}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, padding: "12px 0", color: "var(--muted)", fontSize: 14 }}>{tiles.length === 0 ? "No matches." : empty}</p>
          )}
        </section>
      ))}

      {open ? <IntegrationDrawer key={open.id} it={open} appUrl={appUrl} mocks={mocks} activePayName={activePay?.name} onClose={() => setOpenId(null)} /> : null}
    </>
  );
}

function IntegrationDrawer({ it, appUrl, mocks, activePayName, onClose }: { it: IntegrationView; appUrl: string; mocks: boolean; activePayName?: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  const spec = specFor(it.id, it.category);
  const [busy, start] = useTransition();
  const [testing, startTest] = useTransition();
  const [err, setErr] = useState("");
  const [replacing, setReplacing] = useState<Record<string, boolean>>({});
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [config, setConfig] = useState<Record<string, string | string[]>>(() => {
    const out: Record<string, string | string[]> = {};
    for (const f of spec.fields) {
      if (f.kind === "secret") continue;
      const v = it.config[f.key];
      if (f.kind === "currencies") out[f.key] = Array.isArray(v) ? (v as string[]) : [];
      else if (f.kind === "json") out[f.key] = v && typeof v === "object" ? JSON.stringify(v, null, 2) : "";
      else out[f.key] = v == null ? (f.kind === "select" && f.options?.length && f.key === "mode" ? f.options[0] : "") : String(v);
    }
    return out;
  });
  const [budget, setBudget] = useState(it.budget == null ? "" : String(it.budget));
  const hasSecret = Object.keys(it.masks).length > 0;
  // Local test mode: a provider without keys can be made active; it uses test payments/texts until keys are added.
  const canActivate = spec.activatable && (it.status === "connected" || mocks) && !it.is_active;
  const isActivePay = it.category === "payments" && it.is_active;
  const canDisconnect = (hasSecret || it.status === "connected") && !isActivePay;

  const payload = () => ({
    id: it.id,
    config,
    secrets: Object.fromEntries(Object.entries(secrets).filter(([, v]) => v.trim())),
    budget: spec.budget ? (budget.trim() === "" ? null : Number(budget)) : undefined,
  });

  const save = (after?: () => void) =>
    start(async () => {
      setErr("");
      const r = await saveIntegration(payload());
      if (!r.ok) return setErr(r.error);
      toast(r.message ?? "Saved");
      setSecrets({});
      setReplacing({});
      router.refresh();
      (after ?? onClose)();
    });

  const activate = async () => {
    const what = it.category === "payments" ? "payment" : "SMS";
    if (
      !(await ask({
        title: `Make ${it.name} the active ${what} provider?`,
        body: `${it.category === "payments" ? `New payments will use it${activePayName ? `; pending ones finish on ${activePayName}` : ""}.` : "New text messages will use it."}${it.status === "connected" ? "" : " Until its keys are added, test mode is used."}`,
        confirmLabel: "Make active",
      }))
    )
      return;
    start(async () => {
      const r = await makeActive(it.id);
      toast(r.ok ? (r.message ?? "Done") : r.error);
      if (r.ok) {
        router.refresh();
        onClose();
      }
    });
  };

  const disconnect = async () => {
    if (
      !(await ask({
        title: `Disconnect ${it.name}?`,
        body: it.category === "ai" ? "Agents using it stop working until a key is added again." : "Its keys are deleted. Features using it stop until you reconnect.",
        confirmLabel: "Disconnect",
        danger: true,
      }))
    )
      return;
    start(async () => {
      const r = await disconnectIntegration(it.id);
      toast(r.ok ? (r.message ?? "Done") : r.error);
      if (r.ok) {
        router.refresh();
        onClose();
      }
    });
  };

  const test = () =>
    startTest(async () => {
      const r = await testIntegration(it.id);
      toast(r.ok ? `${it.name}: ${r.message}` : `${it.name}: ${r.message}`);
    });

  const field = (f: FieldSpec) => {
    if (f.kind === "secret") {
      const m = it.masks[f.key];
      if (m && !replacing[f.key])
        return (
          <Field key={f.key} label={f.label} help="Keys are never shown">
            <span className="ad-inline">
              <input type="text" readOnly value={m} aria-label={`${f.label} (saved)`} />
              <button type="button" className="tl-btn tl-btn-secondary" onClick={() => setReplacing({ ...replacing, [f.key]: true })}>
                Replace key
              </button>
            </span>
          </Field>
        );
      return (
        <Field key={f.key} label={m ? `New ${f.label.toLowerCase()}` : f.label} help={m ? "Replaces the old key on save" : f.help}>
          <span className="ad-inline">
            <input
              type="password"
              autoComplete="off"
              placeholder={m ? "Paste new key" : f.required ? "Paste key" : "Optional"}
              value={secrets[f.key] ?? ""}
              onChange={(e) => setSecrets({ ...secrets, [f.key]: e.target.value })}
            />
            {m ? (
              <button
                type="button"
                className="tl-btn tl-btn-ghost"
                onClick={() => {
                  setReplacing({ ...replacing, [f.key]: false });
                  setSecrets({ ...secrets, [f.key]: "" });
                }}
              >
                Cancel
              </button>
            ) : null}
          </span>
        </Field>
      );
    }
    const v = config[f.key];
    if (f.kind === "currencies")
      return (
        <div key={f.key} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="tl-label">{f.label}</span>
          <span className="ai-chips" role="group" aria-label={f.label}>
            {(f.options ?? []).map((c) => {
              const on = (v as string[]).includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  className="tl-chip"
                  aria-pressed={on}
                  onClick={() => setConfig({ ...config, [f.key]: on ? (v as string[]).filter((x) => x !== c) : [...(v as string[]), c] })}
                >
                  {c}
                </button>
              );
            })}
          </span>
        </div>
      );
    if (f.kind === "select") {
      const opts = f.key === "default_model" ? modelsFor(it.id, [v as string, ...Object.keys((it.config.prices as object) ?? {})]) : (f.options ?? []);
      return (
        <Field group key={f.key} label={f.label}>
          <Select
            label={f.label}
            fullWidth
            value={v as string}
            onChange={(nv) => setConfig({ ...config, [f.key]: nv })}
            placeholder="Choose"
            options={[
              ...(f.key !== "mode" && !v ? [{ value: "", label: "Choose" }] : []),
              ...opts.map((o) => ({ value: o, label: f.key === "mode" ? o[0].toUpperCase() + o.slice(1) : o })),
            ]}
          />
        </Field>
      );
    }
    if (f.kind === "json")
      return (
        <Field key={f.key} label={f.label} help={f.help}>
          <textarea
            rows={4}
            spellCheck={false}
            placeholder={f.placeholder}
            value={v as string}
            onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })}
            style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 13 }}
          />
        </Field>
      );
    return (
      <Field key={f.key} label={f.required ? f.label : `${f.label} (optional)`} help={f.help}>
        <input
          type={f.kind === "number" ? "number" : f.kind === "url" ? "url" : "text"}
          placeholder={f.placeholder}
          value={v as string}
          onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })}
        />
      </Field>
    );
  };

  const budgetN = Number(budget) || 0;
  const spentPct = budgetN > 0 ? Math.min(100, Math.round((it.spent / budgetN) * 100)) : 0;

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={it.name}
        subtitle={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <IntegrationLogo id={it.id} size={16} />
            <StatusPill it={it} />
            {CATEGORY_LABEL[it.category] ?? it.category}
          </span>
        }
        footer={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", width: "100%" }}>
            {canDisconnect ? (
              <button type="button" className="tl-btn tl-btn-danger-outline" style={{ marginRight: "auto" }} disabled={busy} onClick={disconnect}>
                Disconnect
              </button>
            ) : (
              <span style={{ marginRight: "auto" }} />
            )}
            <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className={canActivate ? "tl-btn tl-btn-secondary" : "tl-btn tl-btn-primary"} disabled={busy} aria-busy={busy} onClick={() => save()}>
              Save
            </button>
            {canActivate ? (
              <button type="button" className="tl-btn tl-btn-primary" disabled={busy} onClick={activate}>
                Make active
              </button>
            ) : null}
          </div>
        }
      >
        {KEY_PAGE[it.id] ? (
          <a href={KEY_PAGE[it.id].url} target="_blank" rel="noopener noreferrer" className="ai-keylink" data-testid="key-page-link">
            {KEY_PAGE[it.id].what}
            <span aria-hidden="true"> ↗</span>
            <span className="tl-sr-only"> (opens in a new tab)</span>
          </a>
        ) : null}
        {spec.fields.map(field)}
        {(spec.readonly ?? []).map((r) => {
          const value = r.value.replace("{app}", appUrl);
          return (
            <Field key={r.label} label={r.label} help={r.help}>
              <span className="ad-inline">
                <input type="text" readOnly value={value} />
                <button
                  type="button"
                  className="tl-btn tl-btn-secondary"
                  onClick={() => {
                    navigator.clipboard?.writeText(value).catch(() => null);
                    toast(`${r.label} copied`);
                  }}
                >
                  Copy
                </button>
              </span>
            </Field>
          );
        })}
        {spec.budget ? (
          <>
            <Field label="Monthly budget (USD)" help="Optional">
              <input type="number" min={0} step={10} value={budget} placeholder="No budget" onChange={(e) => setBudget(e.target.value)} />
            </Field>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--muted)" }}>
                <span>This month</span>
                <span className="ad-num" style={{ color: "var(--ink)", fontWeight: 600 }}>
                  {usd(it.spent)}
                  {budgetN > 0 ? ` of ${usd(budgetN)}` : ""}
                </span>
              </span>
              {budgetN > 0 ? (
                <div className="ad-bar" style={{ height: 6 }}>
                  <span style={{ width: `${spentPct}%`, background: spentPct >= 100 ? "var(--bad-ink)" : spentPct >= 85 ? "var(--warn-ink)" : undefined }} />
                </div>
              ) : null}
            </div>
          </>
        ) : null}
        {err ? <span className="tl-error">{err}</span> : null}
        <div style={{ paddingTop: 4 }}>
          <button type="button" className="tl-btn tl-btn-secondary" aria-busy={testing} disabled={testing} onClick={test}>
            {testing ? "Testing…" : "Test connection"}
          </button>
        </div>
        {isActivePay ? <span className="tl-help">The active payment provider can&apos;t be disconnected. Make another one active first.</span> : null}
      </Drawer>
      {ask.element}
    </>
  );
}
