import { NextResponse } from "next/server";
import { OAuthError } from "./server";

/** Bearer-token endpoints use no cookies, so any origin may call them (browser-based MCP clients). */
export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
};

export const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...CORS, "Cache-Control": "no-store", Pragma: "no-cache", ...extra } });

export const preflight = () => new NextResponse(null, { status: 204, headers: CORS });

export function oauthError(e: unknown) {
  if (e instanceof OAuthError) return json({ error: e.code, error_description: e.message }, e.status, e.status === 401 ? { "WWW-Authenticate": 'Basic realm="TalentLens"' } : {});
  console.error("oauth", e);
  return json({ error: "server_error", error_description: "Something went wrong." }, 500);
}
