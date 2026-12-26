"use client";
import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Drawer, Field, Modal, Pager, Select, useConfirm, usePager, useToast } from "@/components/ui";
import { setCostAlert, setDailyCap } from "@/app/admin/usage/actions";
import type { ClientRow, UsageData } from "@/lib/admin/usage";
import { Pill, usd } from "./bits";

const pct = (n: number | null) => (n == null ? "—" : `${Math.round(n)}%`);
const HEALTH = { ok: <Pill tone="ok">OK</Pill>, near: <Pill tone="warn">Near limit</Pill>, over: <Pill tone="bad">Over budget</Pill> };

export function UsageView({ data }: { data: UsageData }) {
  const router = useRouter();
  const path = usePathname();
  const [openId, setOpenId] = useState<string | null>(null);
  const [capOpen, setCapOpen] = useState(false);
  const pg = usePager(data.clients);
  const open = data.clients.find((c) => c.id === openId) ?? null;
  const { tiles, practice: cp, spend } = data;
  const capPct = spend.cap > 0 ? Math.min(100, (spend.today / spend.cap) * 100) : 0;

  return (
    <>
      <div className="au-head">
        <h1 className="tl-h1">Clients and usage</h1>
        <Select
          label="Period"
          value={data.period}
          onChange={(v) => router.push(`${path}?period=${v}`)}
          options={[
            { value: "this", label: "This month" },
            { value: "last", label: "Last month" },
            { value: "q", label: "Last 90 days" },
          ]}
        />
      </div>

      <div className="au-tiles">
        <div className="tl-card au-tile">
          <span>Plan revenue</span>
          <strong>{usd(tiles.revenue)}</strong>
        </div>
        <div className="tl-card au-tile">
          <span>AI and integration cost</span>
          <strong>{usd(tiles.cost)}</strong>
        </div>
        <div className="tl-card au-tile">
          <span>Gross margin</span>
          <strong>{pct(tiles.margin)}</strong>
        </div>
        <div className="tl-card au-tile">
          <span>Active clients</span>
          <strong>{tiles.active}</strong>
        </div>
      </div>

      <section className="tl-card au-cap" aria-label="Daily platform spend">
        <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="ad-sub">Platform spend today</span>
          <strong className="ad-num" style={{ fontSize: 18, color: "var(--ink)" }}>
            {usd(spend.today)} <span style={{ fontSize: 14, fontWeight: 500, color: "var(--muted)" }}>of {spend.cap > 0 ? usd(spend.cap) : "no cap"}</span>
          </strong>
        </span>
        <span className="ad-bar" role="img" aria-label={`${Math.round(capPct)}% of the daily cap`}>
          <span style={{ width: `${capPct}%`, background: capPct >= 100 ? "var(--bad-ink)" : capPct >= 85 ? "var(--warn-ink)" : undefined }} />
        </span>
        <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => setCapOpen(true)}>
          Edit daily cap
        </button>
      </section>

      <div className="tl-table-wrap">
        <div className="tl-table-scroll">
          <table className="tl-table" style={{ minWidth: 980 }}>
            <thead>
              <tr>
                <th>Client</th>
                <th className="tl-col-md">Industry</th>
                <th className="tl-col-md">Plan</th>
                <th className="tl-col-sm">Interviews</th>
                <th className="tl-col-md">CV screens</th>
                <th className="tl-col-md">Cost (USD)</th>
                <th className="tl-col-md">Revenue</th>
                <th className="tl-col-sm">Margin</th>
                <th>Status</th>
                <th>
                  <span className="tl-sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pg.rows.map((c) => {
                const p = c.included ? Math.round((c.used / c.included) * 100) : 0;
                return (
                  <tr key={c.id} className="ad-row-btn" aria-current={openId === c.id ? "true" : undefined} onClick={() => setOpenId(c.id)}>
                    <td style={{ fontWeight: 600, color: "var(--ink)" }}>{c.name}</td>
                    <td className="tl-col-md">{c.sector}</td>
                    <td className="tl-col-md">{c.plan}</td>
                    <td
                      className="ad-num tl-col-sm"
                      title={c.included ? `${p}% of included` : undefined}
                      style={{ color: p > 100 ? "var(--bad-ink)" : p >= 85 ? "var(--warn-ink)" : undefined, fontWeight: p >= 85 ? 600 : undefined }}
                    >
                      {c.used.toLocaleString("en-US")} / {c.included == null ? "∞" : c.included.toLocaleString("en-US")}
                    </td>
                    <td className="ad-num tl-col-md">{c.cv.toLocaleString("en-US")}</td>
                    <td className="ad-num tl-col-md">{usd(c.cost)}</td>
                    <td className="ad-num tl-col-md">{usd(c.revenue)}</td>
                    <td className="ad-num tl-col-sm">{pct(c.margin)}</td>
                    <td>{HEALTH[c.health]}</td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className="tl-btn tl-btn-secondary tl-btn-sm"
                        aria-label={`View ${c.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenId(c.id);
                        }}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {data.clients.length === 0 ? <div className="tl-empty">No approved clients yet.</div> : null}
        <Pager {...pg} />
      </div>

      <section className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 14 }} aria-labelledby="cp-title">
        <div style={{ display: "flex", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
          <h2 id="cp-title" className="tl-h2" style={{ flex: 1, minWidth: 180 }}>
            Candidate practice
          </h2>
          <div className="au-stats">
            <div>
              <span>Free-practice cost</span>
              <strong>{usd(cp.cost)}</strong>
            </div>
            <div>
              <span>Top-up revenue</span>
              <strong title={cp.topupOther.length ? `Also ${cp.topupOther.join(", ")}` : undefined}>
                {usd(cp.topup)}
                {cp.topupOther.length ? <span style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)" }}> + {cp.topupOther.join(" + ")}</span> : null}
              </strong>
            </div>
            <div>
              <span>Net (revenue − cost)</span>
              <strong>
                {cp.net >= 0 ? "+" : "−"}
                {usd(Math.abs(cp.net))}
              </strong>
            </div>
            <div>
              <span>Sessions</span>
              <strong>{cp.sessions.toLocaleString("en-US")}</strong>
            </div>
          </div>
        </div>
        <div>
          <div className="au-row au-cand au-row-h">
            <span>Top candidates</span>
            <span>Points used</span>
            <span className="au-sm">Purchased</span>
            <span className="au-sm">Sessions</span>
            <span>Cost</span>
          </div>
          {cp.top.map((u) => (
            <div key={u.id} className="au-row au-cand">
              <span className="au-mono">{u.id}</span>
              <span>{u.used.toLocaleString("en-US")}</span>
              <span className="au-sm">{u.paid.toLocaleString("en-US")}</span>
              <span className="au-sm">{u.sessions}</span>
              <span>{usd(u.cost)}</span>
            </div>
          ))}
          {cp.top.length === 0 ? (
            <p className="tl-muted" style={{ margin: 0, padding: "12px 0", fontSize: 14 }}>
              No free practice in this period.
            </p>
          ) : null}
        </div>
      </section>

      {open ? <ClientDrawer key={open.id} c={open} onClose={() => setOpenId(null)} /> : null}
      {capOpen ? <CapModal cap={spend.cap} onClose={() => setCapOpen(false)} /> : null}
    </>
  );
}

function ClientDrawer({ c, onClose }: { c: ClientRow; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [alert, setAlert] = useState(c.alert == null ? "" : String(c.alert));
  const [busy, start] = useTransition();
  const svcMax = Math.max(0.000001, ...c.svc.map((s) => s.amt));
  const svcSum = c.svc.reduce((a, s) => a + s.amt, 0);
  const peak = Math.max(0, ...c.days.map((d) => d.n));

  const save = () =>
    start(async () => {
      const r = await setCostAlert({ orgId: c.id, value: alert.trim() === "" ? null : Number(alert) });
      toast(r.ok ? (r.message ?? "Saved") : r.error);
      if (r.ok) router.refresh();
    });

  return (
    <Drawer
      open
      onClose={onClose}
      title={c.name}
      subtitle={
        <span style={{ display: "inline-flex", gap: 6 }}>
          <Pill tone="indigo">{c.plan}</Pill>
          {HEALTH[c.health]}
        </span>
      }
    >
      <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <h3 className="ad-sec" style={{ flex: 1 }}>
            Cost by service
          </h3>
          <span className="ad-num" style={{ fontWeight: 600, color: "var(--ink)" }}>
            {usd(c.cost)}
          </span>
        </div>
        {c.svc.length === 0 ? (
          <span className="tl-muted" style={{ fontSize: 14 }}>
            No usage in this period.
          </span>
        ) : null}
        {c.svc.map((s) => (
          <div key={s.label} className="au-svc">
            <span>{s.label}</span>
            <span className="ad-bar">
              <span style={{ width: `${Math.round((s.amt / svcMax) * 100)}%` }} />
            </span>
            <span>{usd(s.amt)}</span>
            <span>{svcSum > 0 ? Math.round((s.amt / svcSum) * 100) : 0}%</span>
          </div>
        ))}
      </section>
      <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <h3 className="ad-sec" style={{ flex: 1 }}>
            Interviews by day
          </h3>
          <span className="tl-help">Peak {peak}</span>
        </div>
        <div className="au-days" role="img" aria-label={`Interviews per day, last 14 days, peak ${peak}`}>
          {c.days.map((d) => (
            <span key={d.label} data-zero={d.n === 0} style={{ height: `${peak ? Math.max(3, Math.round((d.n / peak) * 100)) : 3}%` }} title={`${d.label}: ${d.n}`} />
          ))}
        </div>
        <div className="au-days-x">
          <span>{c.days[0]?.label}</span>
          <span>{c.days[c.days.length - 1]?.label}</span>
        </div>
      </section>
      <section>
        <h3 className="ad-sec">Top jobs by cost</h3>
        <div className="au-row au-row-h">
          <span>Job</span>
          <span>Interviews</span>
          <span>Cost</span>
        </div>
        {c.jobs.map((j) => (
          <div key={j.title} className="au-row">
            <span style={{ color: "var(--ink)" }}>{j.title}</span>
            <span>{j.n}</span>
            <span>{usd(j.cost)}</span>
          </div>
        ))}
        {c.jobs.length === 0 ? (
          <p className="tl-muted" style={{ margin: 0, padding: "8px 0", fontSize: 14 }}>
            No interviews in this period.
          </p>
        ) : null}
      </section>
      <div className="au-alert">
        <Field label="Monthly cost alert at (USD)">
          <input type="number" min={0} step={10} value={alert} placeholder="No alert" onChange={(e) => setAlert(e.target.value)} />
        </Field>
        <button type="button" className="tl-btn tl-btn-secondary" disabled={busy} aria-busy={busy} onClick={save}>
          Save
        </button>
      </div>
    </Drawer>
  );
}

function CapModal({ cap, onClose }: { cap: number; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  const [v, setV] = useState(String(cap));
  const [err, setErr] = useState("");
  const [busy, start] = useTransition();
  const save = async () => {
    const n = Number(v);
    if (v.trim() === "" || !Number.isFinite(n) || n < 0) return setErr("Enter 0 or more.");
    if (
      !(await ask({
        title: `Set the daily cap to ${usd(n)}?`,
        body: n === 0 ? "AI calls are no longer stopped by a daily limit." : "AI calls stop for everyone once today's spend reaches it.",
        confirmLabel: "Set cap",
      }))
    )
      return;
    start(async () => {
      const r = await setDailyCap(n);
      toast(r.ok ? (r.message ?? "Saved") : r.error);
      if (r.ok) {
        onClose();
        router.refresh();
      } else setErr(r.error);
    });
  };
  return (
    <>
      <Modal
        open
        onClose={onClose}
        title="Daily platform spend cap"
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="tl-btn tl-btn-primary" disabled={busy} aria-busy={busy} onClick={save}>
              Save
            </button>
          </>
        }
      >
        <Field label="Cap (USD per day)" help="0 turns the cap off" error={err || undefined}>
          <input type="number" min={0} step={1} value={v} onChange={(e) => (setV(e.target.value), setErr(""))} />
        </Field>
      </Modal>
      {ask.element}
    </>
  );
}
