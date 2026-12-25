import "server-only";
import { NextResponse } from "next/server";
import { HttpError } from "@/lib/auth";
import { SpendCapError } from "@/lib/usage";
import { requireOwnSession, type Loaded } from "./context";
import { sync, viewOf } from "./engine";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Route handler wrapper: authorises the session's candidate, syncs timers, runs the action,
 * and answers with the fresh session view. Errors become { error } with a status code.
 */
export function sessionRoute(fn: (l: Loaded, body: Record<string, unknown>) => Promise<unknown>, opts: { view?: boolean; heartbeat?: boolean } = {}) {
  return async (req: Request, ctx: Ctx) => {
    let loaded: Loaded | null = null;
    try {
      const { id } = await ctx.params;
      loaded = (await requireOwnSession(id)).loaded;
      const body = req.method === "POST" ? ((await req.json().catch(() => ({}))) as Record<string, unknown>) : {};
      await sync(loaded, { heartbeat: opts.heartbeat });
      await fn(loaded, body);
      if (opts.view === false) return new NextResponse(null, { status: 204 });
      return NextResponse.json(await viewOf(loaded), { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : e instanceof SpendCapError ? 503 : 500;
      if (status === 500) console.error(e);
      const message = e instanceof HttpError || e instanceof SpendCapError ? e.message : "Something went wrong. Please try again.";
      const view = loaded && status === 409 ? await viewOf(loaded).catch(() => null) : null;
      return NextResponse.json({ error: message, view }, { status });
    }
  };
}

export const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
