/**
 * Agent files: an agent's settings, rules and custom context as one Markdown (or plain text) file,
 * so admins can keep agents in version control, edit them anywhere and upload them back.
 *
 *   ---
 *   agent: interviewer
 *   model: deepseek-chat
 *   temperature: 0.5
 *   tone: neutral
 *   turn_length: short
 *   ---
 *   # Rules
 *   - One question at a time
 *
 *   # Context
 *   Northwind's house style: ...
 *
 * Front matter and both headings are optional. A file without a Rules or Context heading is
 * treated as one layer: whichever the admin is uploading into.
 */

export const RULES_MAX = 20000;
export const CONTEXT_MAX = 40000;
export const AGENT_FILE_MAX_BYTES = 100_000;

export type AgentSettings = {
  provider?: string;
  model?: string;
  practice_model?: string;
  temperature?: number;
  tone?: "friendly" | "neutral" | "formal";
  turn_length?: "short" | "standard";
};

export type ParsedAgentFile = {
  agent?: string;
  settings: AgentSettings;
  rules_md?: string;
  context_md?: string;
  /** The body had no Rules/Context headings: the caller decides which layer it fills. */
  body?: string;
  warnings: string[];
};

const RULES_H = /^#{1,3}\s*(rules|instructions|admin rules)\s*:?\s*$/i;
const CONTEXT_H = /^#{1,3}\s*(context|custom context|context layers?|knowledge|background)\s*:?\s*$/i;

function frontMatter(text: string): { meta: Record<string, string>; body: string } {
  const m = text.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!m) return { meta: {}, body: text };
  const meta: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^\s*([A-Za-z_][\w-]*)\s*:\s*(.*?)\s*$/);
    if (kv) meta[kv[1].toLowerCase().replace(/-/g, "_")] = kv[2].replace(/^["']|["']$/g, "");
  }
  return { meta, body: text.slice(m[0].length) };
}

export function parseAgentFile(raw: string): ParsedAgentFile {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const { meta, body } = frontMatter(text);
  const warnings: string[] = [];
  const settings: AgentSettings = {};

  if (meta.provider) settings.provider = meta.provider.slice(0, 40);
  if (meta.model) settings.model = meta.model.slice(0, 80);
  if (meta.practice_model) settings.practice_model = meta.practice_model.slice(0, 80);
  if (meta.temperature !== undefined && meta.temperature !== "") {
    const t = Number(meta.temperature);
    if (Number.isFinite(t) && t >= 0 && t <= 1) settings.temperature = Math.round(t * 100) / 100;
    else warnings.push("Temperature must be between 0 and 1, so it was ignored.");
  }
  if (meta.tone) {
    const t = meta.tone.toLowerCase();
    if (t === "friendly" || t === "neutral" || t === "formal") settings.tone = t;
    else warnings.push(`Tone "${meta.tone}" isn't one of friendly, neutral or formal, so it was ignored.`);
  }
  if (meta.turn_length) {
    const t = meta.turn_length.toLowerCase();
    if (t === "short" || t === "standard") settings.turn_length = t;
    else warnings.push(`Turn length "${meta.turn_length}" isn't short or standard, so it was ignored.`);
  }

  // Split the body on Rules / Context headings. Other headings stay inside their section.
  const lines = body.split("\n");
  let section: "none" | "rules" | "context" = "none";
  const parts: Record<"none" | "rules" | "context", string[]> = { none: [], rules: [], context: [] };
  let sawHeading = false;
  for (const line of lines) {
    if (RULES_H.test(line.trim())) {
      section = "rules";
      sawHeading = true;
      continue;
    }
    if (CONTEXT_H.test(line.trim())) {
      section = "context";
      sawHeading = true;
      continue;
    }
    parts[section].push(line);
  }
  const clean = (l: string[]) => l.join("\n").trim();
  const out: ParsedAgentFile = { agent: meta.agent?.toLowerCase(), settings, warnings };
  if (sawHeading) {
    out.rules_md = clean(parts.rules);
    out.context_md = clean(parts.context);
    // A title or note before the first heading is kept with the rules rather than lost.
    const lead = clean(parts.none).replace(/<!--[\s\S]*?-->/g, "").replace(/^#\s+.*$/m, "").trim();
    if (lead) out.rules_md = [lead, out.rules_md].filter(Boolean).join("\n\n");
  } else {
    out.body = clean(parts.none);
  }
  if ((out.rules_md ?? "").length > RULES_MAX) {
    out.rules_md = out.rules_md!.slice(0, RULES_MAX);
    warnings.push(`Rules were longer than ${RULES_MAX.toLocaleString("en-GB")} characters and were cut.`);
  }
  if ((out.context_md ?? "").length > CONTEXT_MAX) {
    out.context_md = out.context_md!.slice(0, CONTEXT_MAX);
    warnings.push(`Context was longer than ${CONTEXT_MAX.toLocaleString("en-GB")} characters and was cut.`);
  }
  return out;
}

export function buildAgentFile(a: { agent: string; name: string; provider: string; model: string; practice_model?: string | null; temperature: number; tone: string; turn_length: string; rules_md: string; context_md: string }): string {
  return [
    "---",
    `agent: ${a.agent}`,
    `provider: ${a.provider}`,
    `model: ${a.model}`,
    ...(a.practice_model ? [`practice_model: ${a.practice_model}`] : []),
    `temperature: ${Number(a.temperature).toFixed(2)}`,
    `tone: ${a.tone}`,
    `turn_length: ${a.turn_length}`,
    "---",
    "",
    `<!-- TalentLens ${a.name} agent. Edit, then upload it in Admin → AI agents. -->`,
    "",
    "# Rules",
    "",
    a.rules_md.trim(),
    "",
    "# Context",
    "",
    a.context_md.trim(),
    "",
  ].join("\n");
}

/** Bullet and numbered lines of the rules, for the short rule list older code and the agent list use. */
export function rulesList(md: string): string[] {
  return md
    .split("\n")
    .map((l) => l.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*\S)\s*$/)?.[1] ?? "")
    .filter(Boolean)
    .slice(0, 40)
    .map((r) => r.slice(0, 300));
}

/** The system message the gateway adds to every call of an agent. Empty when there's nothing to add. */
export function agentLayers(name: string, rules_md: string, context_md: string): string {
  const rules = stripComments(rules_md).trim();
  const ctx = stripComments(context_md).trim();
  if (!rules && !ctx) return "";
  return [
    `Admin settings for the ${name} agent. Follow them, but never break the required output format, fairness or safety rules.`,
    rules ? `## Rules\n${rules}` : "",
    ctx ? `## Context\n${ctx}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

const stripComments = (s: string) => s.replace(/<!--[\s\S]*?-->/g, "");
