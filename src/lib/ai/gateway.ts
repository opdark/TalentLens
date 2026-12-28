import "server-only";
import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { db } from "@/lib/supabase/server";
import { getIntegration } from "@/lib/integrations";
import { env } from "@/lib/env";
import { assertUnderDailyCap, recordUsage, type UsageCtx } from "@/lib/usage";
import { tokenCost, type Price } from "@/lib/ai/pricing";
import { agentLayers } from "@/lib/ai/agent-file";

export type AgentName = "analyst" | "interviewer" | "evaluator" | "reporter" | "scenario_writer" | "jd_writer";
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ChatOptions<T> = {
  agent: AgentName;
  /** Short label for cost tracking, e.g. "interviewer.turn", "cv.review". */
  purpose: string;
  /**
   * Put stable context FIRST (platform rules, company, job pack) and changing context last,
   * so providers can reuse the cached prefix.
   */
  messages: ChatMessage[];
  json?: boolean;
  maxTokens?: number;
  practice?: boolean;
  ctx?: UsageCtx;
  /** Used when no provider key is configured (local dev) — return what the model would. */
  mock?: () => T | string;
};

export type ChatResult<T> = {
  text: string;
  data: T | null;
  provider: string;
  model: string;
  mocked: boolean;
  costUsd: number;
};

type AgentConfig = {
  provider: string;
  model: string;
  practice_model: string | null;
  temperature: number;
  rules: string[];
  rules_md: string;
  context_md: string;
  tone: string;
  turn_length: string;
};

const AGENT_NAME: Record<AgentName, string> = {
  analyst: "Analyst",
  interviewer: "Interviewer",
  evaluator: "Evaluator",
  reporter: "Reporter",
  scenario_writer: "Scenario Writer",
  jd_writer: "Job Writer",
};

export async function getAgentConfig(agent: AgentName): Promise<AgentConfig> {
  const { data } = await db().from("agent_configs").select("*").eq("agent", agent).maybeSingle();
  return (
    (data as AgentConfig | null) ?? {
      provider: "deepseek",
      model: "deepseek-chat",
      practice_model: null,
      temperature: 0.4,
      rules: [],
      rules_md: "",
      context_md: "",
      tone: "neutral",
      turn_length: "short",
    }
  );
}

function parseJson<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    const m = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]) as T;
    } catch {
      return null;
    }
  }
}

/**
 * Reasoning models (deepseek-reasoner, OpenAI o-series) count their hidden thinking against
 * max_tokens, so a budget sized for the answer gets used up before the answer is written. Give
 * them room to think on top of the answer budget.
 */
export const isReasoningModel = (model: string) => /reasoner|(^|\/)o\d|(^|[-/])r1\b/i.test(model);
const REASONING_HEADROOM = 8000;
const outputBudget = (model: string, answer: number) => (isReasoningModel(model) ? Math.min(32_000, answer + REASONING_HEADROOM) : answer);

export async function chat<T = unknown>(o: ChatOptions<T>): Promise<ChatResult<T>> {
  const cfg = await getAgentConfig(o.agent);
  // The admin's Markdown rules and context go first: they're stable, so providers cache them.
  const layers = agentLayers(AGENT_NAME[o.agent], cfg.rules_md ?? "", cfg.context_md ?? "");
  if (layers) o = { ...o, messages: [{ role: "system", content: layers }, ...o.messages] };
  const model = (o.practice && cfg.practice_model) || cfg.model;
  const integ = await getIntegration(cfg.provider);

  if (!integ?.secrets.api_key) {
    if (!env.allowMocks) throw new Error(`AI provider "${cfg.provider}" is not connected. Add its key in Admin → Integrations.`);
    const out = o.mock ? o.mock() : "Thank you. Could you tell me a little more about that?";
    const text = typeof out === "string" ? out : JSON.stringify(out);
    await recordUsage(o.ctx ?? {}, { service: "llm", provider: "mock", model, purpose: o.purpose, costUsd: 0 });
    return { text, data: o.json ? (typeof out === "string" ? parseJson<T>(out) : (out as T)) : null, provider: "mock", model, mocked: true, costUsd: 0 };
  }

  await assertUnderDailyCap();
  const prices = (integ.config.prices as Record<string, Price> | undefined) ?? undefined;
  let text = "";
  let usage = { input: 0, cached: 0, output: 0 };

  if (cfg.provider === "anthropic") {
    const client = new Anthropic({ apiKey: integ.secrets.api_key });
    const system = o.messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");
    const res = await client.messages.create({
      model,
      max_tokens: o.maxTokens ?? 800,
      system: [{ type: "text", text: system + (o.json ? "\n\nRespond with a single JSON object only." : ""), cache_control: { type: "ephemeral" } }],
      messages: o.messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
    });
    text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    usage = {
      input: res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0),
      cached: res.usage.cache_read_input_tokens ?? 0,
      output: res.usage.output_tokens,
    };
  } else {
    const client = new OpenAI({ apiKey: integ.secrets.api_key, baseURL: (integ.config.base_url as string) || undefined });
    const res = await client.chat.completions.create({
      model,
      messages: o.messages,
      // Reasoning models ignore temperature; sending it is harmless for the others.
      temperature: Number(cfg.temperature),
      max_tokens: outputBudget(model, o.maxTokens ?? 800),
      ...(o.json ? { response_format: { type: "json_object" as const } } : {}),
    });
    text = res.choices[0]?.message?.content ?? "";
    const u = res.usage as (typeof res.usage & { prompt_cache_hit_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } }) | undefined;
    usage = {
      input: u?.prompt_tokens ?? 0,
      cached: u?.prompt_cache_hit_tokens ?? u?.prompt_tokens_details?.cached_tokens ?? 0,
      output: u?.completion_tokens ?? 0,
    };
  }

  const costUsd = tokenCost(model, usage, prices);
  await recordUsage(o.ctx ?? {}, {
    service: "llm",
    provider: cfg.provider,
    model,
    purpose: o.purpose,
    units: { input_tokens: usage.input, cached_tokens: usage.cached, output_tokens: usage.output },
    costUsd,
  });
  return { text, data: o.json ? parseJson<T>(text) : null, provider: cfg.provider, model, mocked: false, costUsd };
}

/** Quick connectivity test for Admin → Integrations. */
export async function testProvider(id: string): Promise<{ ok: boolean; message: string }> {
  const integ = await getIntegration(id);
  if (!integ?.secrets.api_key) return { ok: false, message: "No key saved" };
  try {
    if (id === "anthropic") {
      const c = new Anthropic({ apiKey: integ.secrets.api_key });
      await c.messages.create({ model: (integ.config.default_model as string) || "claude-haiku-5-5", max_tokens: 5, messages: [{ role: "user", content: "ping" }] });
    } else {
      const c = new OpenAI({ apiKey: integ.secrets.api_key, baseURL: (integ.config.base_url as string) || undefined });
      await c.models.list();
    }
    return { ok: true, message: "Connected" };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message.slice(0, 160) : "Failed" };
  }
}
