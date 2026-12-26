import "server-only";
import { chat } from "@/lib/ai/gateway";
import { db } from "@/lib/supabase/server";
import type { Loaded, PhaseRow } from "@/lib/interview/context";
import { mockScenario } from "@/lib/interview/mocks";

/**
 * The scenario text for a video phase. One per role: uses the phase's brief if the employer wrote one,
 * otherwise writes one and caches it on the phase so every candidate sees the same scenario.
 */
export async function scenarioFor(l: Loaded, phase: PhaseRow): Promise<string> {
  if (phase.video_brief?.trim()) return phase.video_brief.trim();
  const res = await chat<string>({
    agent: "scenario_writer",
    purpose: "scenario.write",
    ctx: { orgId: l.job.org_id, sessionId: l.session.id },
    maxTokens: 300,
    messages: [
      {
        role: "system",
        content:
          "You write one short, realistic workplace scenario for a job interview. Under 70 words, present tense, plain words. No real people or brands. End with a situation the candidate must act on, not a question.",
      },
      { role: "system", content: `Company: ${l.org.name}${l.org.industry ? ` (${l.org.industry})` : ""}${l.job.company_brief ? `\n${l.job.company_brief}` : ""}` },
      { role: "user", content: `Role: ${l.job.title}. Domain: ${l.job.domain}. Key terms: ${l.job.key_terms.join(", ") || "none"}. Competency: ${phase.competency}.` },
    ],
    mock: () =>
      mockScenario({
        job: { title: l.job.title, domain: l.job.domain, key_terms: l.job.key_terms, must_haves: l.job.must_haves, must_verify: l.job.must_verify, persona: l.job.persona },
        orgName: l.org.name,
      }),
  });
  const brief = res.text.trim();
  // Cache on the phase only if nobody else wrote one meanwhile.
  await db().from("phases").update({ video_brief: brief }).eq("id", phase.id).is("video_brief", null);
  const { data } = await db().from("phases").select("video_brief").eq("id", phase.id).single();
  return (data as { video_brief: string | null } | null)?.video_brief || brief;
}
