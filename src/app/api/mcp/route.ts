import { NextResponse } from "next/server";
import { actingAs } from "@/lib/acting";
import { handleRpc } from "@/lib/mcp/protocol";
import { profileForKey } from "@/lib/mcp/tokens";
import { contextFor, instructionsFor, toolsFor } from "@/lib/mcp/tools";
import { CORS, preflight } from "@/lib/oauth/http";
import { issuer, verifyAccessToken } from "@/lib/oauth/server";

/**
 * MCP endpoint (Streamable HTTP, stateless, JSON responses).
 * Auth: "Authorization: Bearer …" with an OAuth access token (Claude.ai, ChatGPT connectors) or a
 * personal key created under Chat apps. Tools are scoped to that user's role; tools that change
 * things only with the "write" scope. Tool calls run as that user, through the app's own actions.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const WINDOW_MS = 60_000;
const MAX_CALLS = 120; // per token per minute (per server instance; best effort)
const hits = new Map<string, { n: number; since: number }>();

function limited(key: string): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || now - h.since > WINDOW_MS) {
    hits.set(key, { n: 1, since: now });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  h.n++;
  return h.n > MAX_CALLS;
}

const reply = (body: unknown, status = 200, extra: Record<string, string> = {}) => NextResponse.json(body, { status, headers: { ...CORS, "Cache-Control": "no-store", ...extra } });

const unauthorized = (expired = false) =>
  reply({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Sign in to TalentLens to connect, or use an access key from Chat apps in your settings." } }, 401, {
    "WWW-Authenticate": `Bearer realm="TalentLens", resource_metadata="${issuer()}/.well-known/oauth-protected-resource/api/mcp"${expired ? ', error="invalid_token"' : ""}`,
  });

export async function POST(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return unauthorized();
  if (limited(token)) return reply({ jsonrpc: "2.0", id: null, error: { code: -32002, message: "Too many requests. Wait a minute." } }, 429);
  const who = token.startsWith("tlo_") ? await verifyAccessToken(token) : await profileForKey(token);
  if (!who) return unauthorized(true);
  const body = await req.json().catch(() => undefined);
  if (body === undefined) return reply({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  const ctx = await contextFor(who.profile, who.scope);
  const tools = toolsFor(who.profile, who.scope);
  const instructions = instructionsFor(ctx);
  const msgs = Array.isArray(body) ? body.slice(0, 20) : [body];
  // Sequential: write tools may depend on each other's results within a batch.
  const replies = await actingAs(who.profile, async () => {
    const out = [];
    for (const m of msgs) {
      const r = await handleRpc(m, tools, ctx, instructions);
      if (r) out.push(r);
    }
    return out;
  });
  if (!replies.length) return new NextResponse(null, { status: 202, headers: CORS });
  return reply(Array.isArray(body) ? replies : replies[0]);
}

/** No server-initiated stream and no sessions in this stateless server. */
export function GET() {
  return new NextResponse(null, { status: 405, headers: { ...CORS, Allow: "POST" } });
}
export function DELETE() {
  return new NextResponse(null, { status: 405, headers: { ...CORS, Allow: "POST" } });
}
export const OPTIONS = preflight;
