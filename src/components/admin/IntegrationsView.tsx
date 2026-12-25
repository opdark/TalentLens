"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Drawer, Field, useConfirm, useToast } from "@/components/ui";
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

function meta(it: IntegrationView) {
  const spec = specFor(it.id, it.category);
  if (it.status === "off") return "Not in use";
  if (it.status !== "connected") return spec.fields.some((f) => f.required && f.kind === "secret") ? "Add a key to use" : "Add details to use";
  if (spec.activatable) return it.is_active ? (it.uses ? `${it.uses.toLocaleString("en-US")} uses this month` : "Takes new payments") : "Standby";
  const unit = it.category === "ai" ? "calls" : it.category === "email" ? "emails" : it.category === "automation" ? "runs" : "uses";
  return it.uses ? `${it.uses.toLocaleString("en-US")} ${unit} this month` : "Connected, unused";
}

const initialOf = (name: string) => (name.startsWith("Email") ? "@" : name[0]?.toUpperCase() ?? "?");

export function IntegrationsView({ items, appUrl, mocks = false }: { items: IntegrationView[]; appUrl: string; mocks?: boolean }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const tiles = useMemo(
    () => items.filter((t) => (cat === "all" || t.category === cat) && (!q.trim() || t.name.toLowerCase().includes(q.trim().toLowerCase()))),
    [items, q, cat],
  );
  const activePay = items.find((i) => i.category === "payments" && i.is_active);
  const activeSms = items.find((i) => i.category === "sms" && i.is_active);
  const open = items.find((i) => i.id === openId) ?? null;

  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <h1 className="tl-h1">Integrations</h1>
        <span className="ad-sub">Clients never see these. Costs are included in their plan.</span>
      </div>

      <div className="ai-filter">
        <input type="search" aria-label="Search integrations" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">All categories</option>
          {CATS.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
      </div>

      <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--muted)", flexWrap: "wrap" }}>
        Active payment provider <Pill tone="indigo">{activePay?.name ?? "None"}</Pill>
        <span aria-hidden="true">·</span>
        SMS <Pill tone="indigo">{activeSms?.name ?? "None"}</Pill>
      </span>

      <div className="ai-grid">
        {tiles.map((t) => (
          <button key={t.id} type="button" className="tl-card ai-tile" aria-current={openId === t.id ? "true" : undefined} onClick={() => setOpenId(t.id)}>
            <span className="ai-top">
              <span className="ai-mark" aria-hidden="true">
                {initialOf(t.name)}
              </span>
              <StatusPill it={t} />
            </span>
            <span className="ai-name" title={t.name}>
              {t.name}
            </span>
            <span className="ai-meta">{meta(t)}</span>
          </button>
        ))}
      </div>
      {tiles.length === 0 ? <p style={{ margin: 0, padding: "32px 0", textAlign: "center", color: "var(--muted)", fontSize: 14 }}>No matches.</p> : null}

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
      toast(r.ok ? r.message ?? "Done" : r.error);
      if (r.ok) {
        router.refresh();
        onClose();
      }
    });
  };

  const disconnect = async () => {
    if (!(await ask({ title: `Disconnect ${it.name}?`, body: it.category === "ai" ? "Agents using it stop working until a key is added again." : "Its keys are deleted. Features using it stop until you reconnect.", confirmLabel: "Disconnect", danger: true }))) return;
    start(async () => {
      const r = await disconnectIntegration(it.id);
      toast(r.ok ? r.message ?? "Done" : r.error);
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
            <input type="password" autoComplete="off" placeholder={m ? "Paste new key" : f.required ? "Paste key" : "Optional"} value={secrets[f.key] ?? ""} onChange={(e) => setSecrets({ ...secrets, [f.key]: e.target.value })} />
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
                <button key={c} type="button" className="tl-chip" aria-pressed={on} onClick={() => setConfig({ ...config, [f.key]: on ? (v as string[]).filter((x) => x !== c) : [...(v as string[]), c] })}>
                  {c}
                </button>
              );
            })}
          </span>
        </div>
      );
    if (f.kind === "select") {
      const opts = f.key === "default_model" ? modelsFor(it.id, [v as string, ...Object.keys((it.config.prices as object) ?? {})]) : f.options ?? [];
      return (
        <Field key={f.key} label={f.label}>
          <select value={v as string} onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })}>
            {f.key !== "mode" && !v ? <option value="">Choose</option> : null}
            {opts.map((o) => (
              <option key={o} value={o}>
                {f.key === "mode" ? o[0].toUpperCase() + o.slice(1) : o}
              </option>
            ))}
          </select>
        </Field>
      );
    }
    if (f.kind === "json")
      return (
        <Field key={f.key} label={f.label} help={f.help}>
          <textarea rows={4} spellCheck={false} placeholder={f.placeholder} value={v as string} onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })} style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 13 }} />
        </Field>
      );
    return (
      <Field key={f.key} label={f.required ? f.label : `${f.label} (optional)`} help={f.help}>
        <input type={f.kind === "number" ? "number" : f.kind === "url" ? "url" : "text"} placeholder={f.placeholder} value={v as string} onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })} />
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
