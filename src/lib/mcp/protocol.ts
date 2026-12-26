/**
 * Minimal MCP server over Streamable HTTP, stateless (pure; no I/O here).
 * Each POST carries one JSON-RPC message (or a batch); responses are plain JSON.
 * Supports initialize, ping, tools/list and tools/call. Tools are read-only.
 */

export const SUPPORTED_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
export const SERVER_INFO = { name: "talentlens", title: "TalentLens", version: "1.0.0" };

export type JsonSchema = { type: "object"; properties: Record<string, unknown>; required?: string[]; additionalProperties?: boolean };

export type Tool<C> = {
  name: string;
  title: string;
  description: string;
  inputSchema: JsonSchema;
  /** Changes data (offered only with the "write" scope). */
  write?: boolean;
  /** Hard to undo (reject, close). */
  destructive?: boolean;
  run: (args: Record<string, unknown>, ctx: C) => Promise<unknown>;
};

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
type Reply = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

/** A message the caller should show as a tool error (bad input, not found) rather than a protocol error. */
export class ToolError extends Error {}

const err = (id: Rpc["id"], code: number, message: string): Reply => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Handles one message. Returns null for notifications (no reply). */
export async function handleRpc<C>(msg: unknown, tools: Tool<C>[], ctx: C, instructions: string): Promise<Reply | null> {
  const m = (msg && typeof msg === "object" ? msg : {}) as Rpc;
  if (m.jsonrpc !== "2.0" || typeof m.method !== "string") return err(m.id, -32600, "Invalid request");
  const isNote = m.id === undefined || m.id === null;
  if (isNote) return null; // notifications/initialized, cancelled… nothing to do in a stateless server
  const id = m.id as string | number;
  const ok = (result: unknown): Reply => ({ jsonrpc: "2.0", id, result });
  switch (m.method) {
    case "initialize": {
      const asked = typeof m.params?.protocolVersion === "string" ? m.params.protocolVersion : "";
      return ok({
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({
        tools: tools.map((t) => ({
          name: t.name,
          title: t.title,
          description: t.description,
          inputSchema: t.inputSchema,
          annotations: t.write
            ? { readOnlyHint: false, destructiveHint: !!t.destructive, idempotentHint: false, openWorldHint: false }
            : { readOnlyHint: true, openWorldHint: false },
        })),
      });
    case "tools/call": {
      const name = m.params?.name;
      const tool = tools.find((t) => t.name === name);
      if (!tool) return err(id, -32602, `Unknown tool: ${String(name)}`);
      const args = (m.params?.arguments && typeof m.params.arguments === "object" ? m.params.arguments : {}) as Record<string, unknown>;
      try {
        const data = await tool.run(args, ctx);
        return ok({ content: [{ type: "text", text: JSON.stringify(data, null, 1) }], structuredContent: wrap(data), isError: false });
      } catch (e) {
        const message = e instanceof ToolError ? e.message : "Something went wrong reading that. Try again.";
        if (!(e instanceof ToolError)) console.error("mcp tool failed", name, e);
        return ok({ content: [{ type: "text", text: message }], isError: true });
      }
    }
    default:
      return err(id, -32601, `Method not found: ${m.method}`);
  }
}

/** structuredContent must be an object. */
const wrap = (d: unknown) => (d && typeof d === "object" && !Array.isArray(d) ? d : { items: d });

/* ---------- argument helpers (throw ToolError with a plain message) ---------- */

export function argStr(a: Record<string, unknown>, k: string, o: { required?: boolean; oneOf?: readonly string[] } = {}): string | undefined {
  const v = a[k];
  if (v === undefined || v === null || v === "") {
    if (o.required) throw new ToolError(`"${k}" is required.`);
    return undefined;
  }
  if (typeof v !== "string") throw new ToolError(`"${k}" must be text.`);
  if (o.oneOf && !o.oneOf.includes(v)) throw new ToolError(`"${k}" must be one of: ${o.oneOf.join(", ")}.`);
  return v;
}

export function argInt(a: Record<string, unknown>, k: string, d: number, min: number, max: number): number {
  const v = a[k];
  if (v === undefined || v === null) return d;
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n)) throw new ToolError(`"${k}" must be a number.`);
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function argId(a: Record<string, unknown>, k: string): string {
  const v = argStr(a, k, { required: true })!;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) throw new ToolError(`"${k}" is not a valid id.`);
  return v;
}
