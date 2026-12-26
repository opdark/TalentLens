"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Drawer, Field, Select, useConfirm, useToast } from "@/components/ui";
import { saveAgent } from "@/app/admin/agents/actions";
import { CONTEXT_LAYERS } from "@/lib/admin/constants";
import { Icon, Pill } from "./bits";
import { ServicesView, type ServicesState } from "./ServicesView";

export type AgentRow = {
  agent: "analyst" | "interviewer" | "evaluator" | "reporter" | "scenario_writer" | "jd_writer";
  provider: string;
  model: string;
  practice_model: string | null;
  tone: string;
  turn_length: string;
  temperature: number;
  rules: string[];
};
type Provider = { id: string; name: string; connected: boolean; models: string[] };

const INFO: Record<AgentRow["agent"], { name: string; initial: string; job: string }> = {
  analyst: { name: "Analyst", initial: "An", job: "Reads job descriptions and CVs, scores fit." },
  interviewer: { name: "Interviewer", initial: "In", job: "Speaks with the candidate, asks and follows up." },
  evaluator: { name: "Evaluator", initial: "Ev", job: "Scores each answer silently and picks the next move." },
  reporter: { name: "Reporter", initial: "Re", job: "Writes reports for employers and feedback for candidates." },
  scenario_writer: { name: "Scenario Writer", initial: "Sw", job: "Writes the video scenario and its questions." },
  jd_writer: { name: "Job Writer", initial: "Jw", job: "Writes a job description from an employer's voice note." },
};
const FLOW: { label: string; arrow: string; main: boolean }[] = [
  { label: "Analyst", arrow: "→", main: true },
  { label: "Interviewer", arrow: "⇄", main: true },
  { label: "Evaluator", arrow: "→", main: true },
  { label: "Reporter", arrow: "·", main: true },
  { label: "Scenario Writer → video", arrow: "·", main: false },
  { label: "Job Writer", arrow: "", main: false },
];

export function AgentsView({ agents, providers, services, connected }: { agents: AgentRow[]; providers: Provider[]; services: ServicesState; connected: Record<string, boolean> }) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [tab, setTab] = useState<"agents" | "services">("agents");
  const open = agents.find((a) => a.agent === openKey) ?? null;
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <h1 className="tl-h1">AI agents</h1>
        <span className="ad-sub">Apply to every client. New sessions only.</span>
      </div>

      <div role="tablist" aria-label="AI settings" className="tl-tabs">
        <button type="button" role="tab" className="tl-tab" aria-selected={tab === "agents"} onClick={() => setTab("agents")}>
          Agents
        </button>
        <button type="button" role="tab" className="tl-tab" aria-selected={tab === "services"} onClick={() => setTab("services")}>
          Speech and voice
        </button>
      </div>

      {tab === "services" ? (
        <ServicesView services={services} connected={connected} />
      ) : (
        <>
          <div aria-label="How the agents work together" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13 }}>
            {FLOW.map((f) => (
              <span key={f.label} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Pill tone={f.main ? "indigo" : "grey"}>{f.label}</Pill>
                {f.arrow ? (
                  <span aria-hidden="true" style={{ color: "var(--muted)" }}>
                    {f.arrow}
                  </span>
                ) : null}
              </span>
            ))}
          </div>

          <div className="tl-card ag-list">
            {agents.map((a) => {
              const info = INFO[a.agent];
              return (
                <button key={a.agent} type="button" className="ag-row" aria-current={openKey === a.agent ? "true" : undefined} onClick={() => setOpenKey(a.agent)}>
                  <span className="ag-mark" aria-hidden="true">
                    {info?.initial ?? a.agent.slice(0, 2)}
                  </span>
                  <span className="ag-main">
                    <span className="ag-name">{info?.name ?? a.agent}</span>
                    <span className="ag-job">{info?.job}</span>
                  </span>
                  <span className="ag-meta">{a.rules.length} rules</span>
                  <Pill tone="indigo">{a.model}</Pill>
                  <span style={{ color: "var(--muted)", display: "inline-flex" }}>
                    <Icon.chevron />
                  </span>
                </button>
              );
            })}
          </div>

          {open ? <AgentDrawer key={open.agent} a={open} providers={providers} onClose={() => setOpenKey(null)} /> : null}
        </>
      )}
    </>
  );
}

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 13, color: "var(--ink-2)", fontWeight: 500 }}>{label}</span>
      <div role="group" aria-label={label} className="tl-seg" style={{ alignSelf: "flex-start", maxWidth: "100%" }}>
        {options.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function AgentDrawer({ a, providers, onClose }: { a: AgentRow; providers: Provider[]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  const [busy, start] = useTransition();
  const info = INFO[a.agent];
  const [tab, setTab] = useState<"model" | "rules" | "ctx">("model");
  const [provider, setProvider] = useState(a.provider);
  const [model, setModel] = useState(a.model);
  const [practiceModel, setPracticeModel] = useState(a.practice_model ?? "");
  const [tone, setTone] = useState<"friendly" | "neutral" | "formal">(
    (["friendly", "neutral", "formal"].includes(a.tone) ? a.tone : "neutral") as "friendly" | "neutral" | "formal",
  );
  const [turn, setTurn] = useState<"short" | "standard">(a.turn_length === "standard" ? "standard" : "short");
  const [temp, setTemp] = useState(Number(a.temperature));
  const [rules, setRules] = useState<string[]>(a.rules);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState("");

  const choices = providers.filter((p) => p.connected || p.id === a.provider);
  const prov = providers.find((p) => p.id === provider);
  const models = [...new Set([...(prov?.models ?? []), ...(provider === a.provider ? [a.model, a.practice_model ?? ""] : [])].filter(Boolean))];
  const noneConnected = !providers.some((p) => p.connected);

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= rules.length) return;
    const next = [...rules];
    [next[i], next[j]] = [next[j], next[i]];
    setRules(next);
  };
  const add = () => {
    const t = draft.trim();
    if (!t) return;
    setRules([...rules, t]);
    setDraft("");
  };

  const save = async () => {
    setErr("");
    if (!(await ask({ title: `Save ${info.name} changes?`, body: "Applies to every client's new sessions.", confirmLabel: "Save" }))) return;
    start(async () => {
      const r = await saveAgent({
        agent: a.agent,
        provider,
        model,
        practice_model: a.agent === "interviewer" ? practiceModel || null : null,
        tone,
        turn_length: turn,
        temperature: temp,
        rules: rules.map((x) => x.trim()).filter(Boolean),
      });
      if (!r.ok) return setErr(r.error);
      toast(`${info.name} saved`);
      router.refresh();
      onClose();
    });
  };

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={info.name}
        subtitle={info.job}
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="tl-btn tl-btn-primary" disabled={busy} aria-busy={busy} onClick={save}>
              Save changes
            </button>
          </>
        }
      >
        <div role="tablist" aria-label="Agent settings" className="tl-tabs">
          {(
            [
              ["model", "Behaviour"],
              ["rules", "Rules"],
              ["ctx", "Context layers"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" role="tab" className="tl-tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>

        {tab === "model" ? (
          <section role="tabpanel" aria-label="Behaviour" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 160px" }}>
                <Field group label="Provider">
                  <Select
                    label="Provider"
                    fullWidth
                    value={provider}
                    onChange={(v) => {
                      const p = providers.find((x) => x.id === v);
                      setProvider(v);
                      if (p?.models[0]) {
                        setModel(p.models[0]);
                        if (practiceModel) setPracticeModel(p.models[0]);
                      }
                    }}
                    options={choices.map((p) => ({ value: p.id, label: `${p.name}${p.connected ? "" : " (needs key)"}` }))}
                  />
                </Field>
              </div>
              <div style={{ flex: "1 1 160px" }}>
                <Field group label="Model">
                  <Select label="Model" fullWidth value={model} onChange={setModel} options={models.map((m) => ({ value: m, label: m }))} />
                </Field>
              </div>
            </div>
            {noneConnected ? (
              <span className="tl-help">
                No AI provider is connected yet. <Link href="/admin/integrations">Add a key in Integrations</Link>.
              </span>
            ) : null}
            {a.agent === "interviewer" ? (
              <Field group label="Practice model" help="Used for candidate practice to keep its cost down">
                <Select
                  label="Practice model"
                  fullWidth
                  value={practiceModel}
                  onChange={setPracticeModel}
                  options={[{ value: "", label: "Same as live" }, ...models.map((m) => ({ value: m, label: m }))]}
                />
              </Field>
            ) : null}
            <Seg
              label="Tone"
              value={tone}
              onChange={setTone}
              options={[
                ["friendly", "Friendly"],
                ["neutral", "Neutral"],
                ["formal", "Formal"],
              ]}
            />
            <Seg
              label="Turn length"
              value={turn}
              onChange={setTurn}
              options={[
                ["short", "Short (≤ 20 s)"],
                ["standard", "Standard (≤ 40 s)"],
              ]}
            />
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label htmlFor="ag-temp" style={{ fontSize: 13, color: "var(--ink-2)", fontWeight: 500 }}>
                Temperature
              </label>
              <span className="ag-temp">
                <input id="ag-temp" type="range" min={0} max={1} step={0.05} value={temp} onChange={(e) => setTemp(Number(e.target.value))} />
                <output htmlFor="ag-temp">{temp.toFixed(2)}</output>
              </span>
              <span className="tl-help">Lower is steadier, higher is more varied.</span>
            </div>
          </section>
        ) : null}

        {tab === "rules" ? (
          <section role="tabpanel" aria-label="Rules" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {rules.map((r, i) => (
              <div key={i} className="ag-rule">
                <input type="text" value={r} aria-label={`Rule ${i + 1}`} onChange={(e) => setRules(rules.map((x, j) => (j === i ? e.target.value : x)))} />
                <button type="button" className="tl-icon-btn" aria-label={`Move rule ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                  <Icon.up />
                </button>
                <button type="button" className="tl-icon-btn" aria-label={`Move rule ${i + 1} down`} disabled={i === rules.length - 1} onClick={() => move(i, 1)}>
                  <Icon.down />
                </button>
                <button type="button" className="tl-icon-btn" aria-label={`Remove rule ${i + 1}`} onClick={() => setRules(rules.filter((_, j) => j !== i))}>
                  <Icon.x />
                </button>
              </div>
            ))}
            {rules.length === 0 ? (
              <span className="tl-muted" style={{ fontSize: 14 }}>
                No rules yet.
              </span>
            ) : null}
            <div className="ag-rule" style={{ borderTop: "1px solid var(--line)", paddingTop: 12, marginTop: 4 }}>
              <input
                type="text"
                value={draft}
                placeholder="Add a rule"
                aria-label="New rule"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    add();
                  }
                }}
              />
              <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" disabled={!draft.trim()} onClick={add}>
                <Icon.plus />
                Add
              </button>
            </div>
          </section>
        ) : null}

        {tab === "ctx" ? (
          <section role="tabpanel" aria-label="Context layers" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <ol aria-label="Context layers" className="ag-ctx">
              {CONTEXT_LAYERS.map(([label, note], i) => (
                <li key={label}>
                  <span className="ag-n" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span style={{ fontWeight: 500 }}>{label}</span>
                  <span style={{ color: "var(--muted)", fontSize: 13, minWidth: 0 }}>{note}</span>
                </li>
              ))}
            </ol>
            <span className="tl-help">Stable layers are cached to save cost</span>
          </section>
        ) : null}
        {err ? <span className="tl-error">{err}</span> : null}
      </Drawer>
      {ask.element}
    </>
  );
}
