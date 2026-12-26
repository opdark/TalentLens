import { json, oauthError, preflight } from "@/lib/oauth/http";
import { tokenRequest } from "@/lib/oauth/server";

function basicAuth(req: Request): { id: string; secret: string } | null {
  const h = req.headers.get("authorization") ?? "";
  if (!/^Basic\s+/i.test(h)) return null;
  const raw = Buffer.from(h.replace(/^Basic\s+/i, ""), "base64").toString("utf8");
  const i = raw.indexOf(":");
  if (i < 0) return null;
  return { id: decodeURIComponent(raw.slice(0, i)), secret: decodeURIComponent(raw.slice(i + 1)) };
}

export async function POST(req: Request) {
  try {
    const type = req.headers.get("content-type") ?? "";
    const form = type.includes("application/json") ? new URLSearchParams((await req.json().catch(() => ({}))) as Record<string, string>) : new URLSearchParams(await req.text());
    return json(await tokenRequest(form, basicAuth(req)));
  } catch (e) {
    return oauthError(e);
  }
}
export const OPTIONS = preflight;
