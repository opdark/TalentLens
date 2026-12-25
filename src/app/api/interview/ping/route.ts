import { after, NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Round-trip probe for the connection indicator. With ?s=<session>, also records a heartbeat. */
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("s");
  if (s && /^[0-9a-f-]{36}$/i.test(s)) {
    after(async () => {
      const p = await getProfile();
      if (!p) return;
      const { data } = await db().from("interview_sessions").select("phase_state, status").eq("id", s).eq("candidate_id", p.id).maybeSingle();
      const row = data as { phase_state: { v?: number; heartbeat_at?: string }; status: string } | null;
      if (!row || row.status !== "in_progress" || !row.phase_state?.v) return;
      const next = { ...row.phase_state, heartbeat_at: new Date().toISOString() };
      await db().from("interview_sessions").update({ phase_state: next as never }).eq("id", s).eq("phase_state->>v", String(row.phase_state.v));
    });
  }
  return NextResponse.json({ t: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}
