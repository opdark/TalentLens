import { NextResponse } from "next/server";
import { handleRpc } from "@/lib/mcp/protocol";
import { profileForKey } from "@/lib/mcp/tokens";
import { contextFor, instructionsFor, toolsFor } from "@/lib/mcp/tools";

/**
 * MCP endpoint (Streamable HTTP, stateless, JSON responses). Auth: "Authorization: Bearer tl_…",
 * a key the user creates in their settings. Read-only tools, scoped to that user's role.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const WINDOW_MS = 60_000;
const MAX_CALLS = 120; // per key per minute (per server instance; best effort)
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

const unauthorized = () =>
  NextResponse.json(
    { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Add an access key: Authorization: Bearer <key>. Create one in your TalentLens settings." } },
    { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="TalentLens"' } },
  );

export async function POST(req: Request) {
  const key = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!key) return unauthorized();
  if (limited(key)) return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32002, message: "Too many requests. Wait a minute." } }, { status: 429 });
  const profile = await profileForKey(key);
  if (!profile) return unauthorized();
  const body = await req.json().catch(() => undefined);
  if (body === undefined) return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
  const ctx = await contextFor(profile);
  const tools = toolsFor(profile);
  const instructions = instructionsFor(ctx);
  const msgs = Array.isArray(body) ? body.slice(0, 20) : [body];
  const replies = (await Promise.all(msgs.map((m) => handleRpc(m, tools, ctx, instructions)))).filter((r) => r !== null);
  if (!replies.length) return new NextResponse(null, { status: 202 });
  return NextResponse.json(Array.isArray(body) ? replies : replies[0], { headers: { "Cache-Control": "no-store" } });
}

/** No server-initiated stream and no sessions in this stateless server. */
export function GET() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}
export function DELETE() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}
