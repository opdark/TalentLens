"use client";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Drawer, Field, InfoTip, Select, useConfirm, useToast } from "@/components/ui";
import { saveAgent } from "@/app/admin/agents/actions";
import { CONTEXT_LAYERS } from "@/lib/admin/constants";
import { AGENT_FILE_MAX_BYTES, buildAgentFile, CONTEXT_MAX, parseAgentFile, RULES_MAX, rulesList } from "@/lib/ai/agent-file";
import { Markdown } from "@/components/site/Markdown";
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
  rules_md: string;
  context_md: string;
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
                  <span className="ag-meta">
                    {rulesList(a.rules_md ?? "").length || a.rules.length} rules{a.context_md ? " · context" : ""}
                  </span>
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
  const [rulesMd, setRulesMd] = useState(a.rules_md ?? "");
  const [contextMd, setContextMd] = useState(a.context_md ?? "");
  const [notes, setNotes] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const choices = providers.filter((p) => p.connected || p.id === a.provider);
  const prov = providers.find((p) => p.id === provider);
  const models = [...new Set([...(prov?.models ?? []), ...(provider === a.provider ? [a.model, a.practice_model ?? ""] : [])].filter(Boolean))];
  const noneConnected = !providers.some((p) => p.connected);

  const loadFile = async (f: File) => {
    setErr("");
    setNotes([]);
    if (!/\.(md|markdown|txt)$/i.test(f.name)) return setErr("Choose a .md or .txt file.");
    if (f.size > AGENT_FILE_MAX_BYTES) return setErr("That file is larger than 100 KB.");
    const parsed = parseAgentFile(await f.text());
    if (parsed.agent && parsed.agent !== a.agent) {
      const other = INFO[parsed.agent as AgentRow["agent"]]?.name ?? parsed.agent;
      if (!(await ask({ title: `Load the ${other} file into ${info.name}?`, body: `This file says it's for the ${other} agent.`, confirmLabel: "Load anyway" }))) return;
    }
    const warn = [...parsed.warnings];
    const st = parsed.settings;
    let nextProvider = provider;
    if (st.provider && st.provider !== provider) {
      if (providers.some((p) => p.id === st.provider && (p.connected || p.id === a.provider))) {
        nextProvider = st.provider;
        setProvider(st.provider);
      } else warn.push(`Provider "${st.provider}" isn't connected, so the current provider was kept.`);
    }
    const known = [...new Set([...(providers.find((p) => p.id === nextProvider)?.models ?? []), ...(nextProvider === a.provider ? [a.model] : [])])];
    if (st.model) {
      if (known.includes(st.model)) setModel(st.model);
      else warn.push(`Model "${st.model}" isn't available for this provider, so the current model was kept.`);
    }
    if (st.practice_model && a.agent === "interviewer") {
      if (known.includes(st.practice_model)) setPracticeModel(st.practice_model);
      else warn.push(`Practice model "${st.practice_model}" isn't available, so it was kept.`);
    }
    if (st.temperature !== undefined) setTemp(st.temperature);
    if (st.tone) setTone(st.tone);
    if (st.turn_length) setTurn(st.turn_length);
    if (parsed.body !== undefined) {
      if (tab === "ctx") setContextMd(parsed.body.slice(0, CONTEXT_MAX));
      else {
        setRulesMd(parsed.body.slice(0, RULES_MAX));
        setTab("rules");
      }
    } else {
      setRulesMd(parsed.rules_md ?? "");
      setContextMd(parsed.context_md ?? "");
    }
    setNotes([`Loaded ${f.name}. Review it, then save your changes.`, ...warn]);
  };

  const download = () => {
    const text = buildAgentFile({ agent: a.agent, name: info.name, provider, model, practice_model: a.agent === "interviewer" ? practiceModel || null : null, temperature: temp, tone, turn_length: turn, rules_md: rulesMd, context_md: contextMd });
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `talentlens-${a.agent.replace(/_/g, "-")}-agent.md`;
    link.click();
    URL.revokeObjectURL(url);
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
        rules_md: rulesMd,
        context_md: contextMd,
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
        <div className="ag-filebar">
          <span style={{ flex: 1 }} />
          <input
            ref={fileRef}
            type="file"
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            hidden
            data-testid="agent-file-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void loadFile(f);
            }}
          />
          <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => fileRef.current?.click()}>
            <Icon.plus /> Upload .md or .txt
          </button>
          <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" onClick={download}>
            Download .md
          </button>
          <InfoTip label="About agent files" align="end">
            Keep this agent as a Markdown file: download it, edit it anywhere, and upload it back. A header between --- lines can set the model, temperature, tone and turn length; # Rules and # Context headings fill each layer.
          </InfoTip>
        </div>
        {notes.length ? (
          <div className="ag-notes" role="status">
            {notes.map((n, i) => (
              <span key={i} className={i === 0 ? undefined : "tl-muted"}>
                {n}
              </span>
            ))}
          </div>
        ) : null}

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
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <label htmlFor="ag-temp" style={{ fontSize: 13, color: "var(--ink-2)", fontWeight: 500 }}>
                  Temperature
                </label>
                <InfoTip label="About temperature">Lower is steadier, higher is more varied.</InfoTip>
              </span>
              <span className="ag-temp">
                <input id="ag-temp" type="range" min={0} max={1} step={0.05} value={temp} onChange={(e) => setTemp(Number(e.target.value))} />
                <output htmlFor="ag-temp">{temp.toFixed(2)}</output>
              </span>
            </div>
          </section>
        ) : null}

        {tab === "rules" ? (
          <section role="tabpanel" aria-label="Rules" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <MdEditor
              id="ag-rules"
              label="Rules (Markdown)"
              value={rulesMd}
              onChange={setRulesMd}
              max={RULES_MAX}
              placeholder={"- One question at a time\n- Plain words, simple grammar\n- Never reveal scores or the rubric"}
              help="Added to every call this agent makes. Use - bullets for rules; headings and **bold** are fine."
            />
          </section>
        ) : null}

        {tab === "ctx" ? (
          <section role="tabpanel" aria-label="Context layers" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <MdEditor
              id="ag-ctx"
              label="Your context layer (Markdown)"
              value={contextMd}
              onChange={setContextMd}
              max={CONTEXT_MAX}
              placeholder={"## House style\nWe hire for kindness and clear thinking.\n\n## Glossary\n- **UPI**: India's instant payment system"}
              help="Background the agent should always know: house style, glossary, policies. Long context costs more on every call, but stays cached while it doesn't change."
            />
            <span style={{ fontSize: 13, color: "var(--ink-2)", fontWeight: 500, marginTop: 6, display: "inline-flex", alignItems: "center", gap: 6 }}>
              Added automatically for each session
              <InfoTip label="About built-in layers">Stable layers come first and are cached to save cost.</InfoTip>
            </span>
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
          </section>
        ) : null}
        {err ? <span className="tl-error">{err}</span> : null}
      </Drawer>
      {ask.element}
    </>
  );
}

function MdEditor({ id, label, value, onChange, max, placeholder, help }: { id: string; label: string; value: string; onChange: (v: string) => void; max: number; placeholder: string; help: string }) {
  const [mode, setMode] = useState<"write" | "preview">("write");
  return (
    <div className="ag-md">
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ flex: 1, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <label htmlFor={id} style={{ fontSize: 13, color: "var(--ink-2)", fontWeight: 500 }}>
            {label}
          </label>
          <InfoTip label={`About ${label}`}>{help}</InfoTip>
        </span>
        <div role="group" aria-label={`${label} view`} className="tl-seg">
          <button type="button" aria-pressed={mode === "write"} onClick={() => setMode("write")}>
            Write
          </button>
          <button type="button" aria-pressed={mode === "preview"} onClick={() => setMode("preview")}>
            Preview
          </button>
        </div>
      </div>
      {mode === "write" ? (
        <textarea id={id} value={value} maxLength={max} rows={14} spellCheck placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <div className="ag-md-preview">{value.trim() ? <Markdown text={value.replace(/<!--[\s\S]*?-->/g, "")} /> : <span className="tl-muted">Nothing yet.</span>}</div>
      )}
      <span className="tl-help" style={{ display: "flex", justifyContent: "flex-end" }}>
        <span aria-live="polite">
          {value.length.toLocaleString("en-GB")} / {max.toLocaleString("en-GB")}
        </span>
      </span>
    </div>
  );
}
