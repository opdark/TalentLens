import { NextResponse } from "next/server";
import { CORS, preflight } from "@/lib/oauth/http";
import { revokeToken } from "@/lib/oauth/server";

/** RFC 7009: always 200, whether or not the token existed. */
export async function POST(req: Request) {
  const form = new URLSearchParams(await req.text());
  const t = form.get("token");
  if (t && t.length < 100) await revokeToken(t).catch(() => {});
  return new NextResponse(null, { status: 200, headers: CORS });
}
export const OPTIONS = preflight;
