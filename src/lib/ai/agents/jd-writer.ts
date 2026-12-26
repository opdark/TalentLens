import "server-only";
import { chat } from "@/lib/ai/gateway";
import type { CompanyProfile } from "@/lib/ai/agents/analyst";

export type WrittenJd = { title: string; markdown: string; missing: string[] };

const RULES = [
  "You write job descriptions for TalentLens employers from a spoken voice note (a transcript, so expect filler words and repetition).",
  "Use only what the employer said and the company profile. Never invent salary, location, benefits, team size or dates.",
  "Write in plain, inclusive English. Second person for the candidate ('You will…').",
  "Markdown with these sections, leaving out any you have nothing for: a one-paragraph overview; ## What you'll do; ## What you'll need; ## Nice to have; ## Location and hours; ## Pay and benefits.",
  "Bullet points are short. 150 to 450 words.",
  "missing: short labels for important things the employer did not say (e.g. 'Location', 'Salary range', 'Seniority', 'Closing date'). At most 5.",
  'Return JSON: {"title","markdown","missing"}',
].join("\n");

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");

/** Drafts a job description from an employer's voice note. */
export async function writeJdFromNotes(o: { transcript: string; company: CompanyProfile; ctx?: { orgId?: string | null; userId?: string | null } }): Promise<WrittenJd> {
  const notes = o.transcript.slice(0, 12_000);
  const res = await chat<Partial<WrittenJd>>({
    agent: "jd_writer",
    purpose: "jd_writer.voice",
    json: true,
    maxTokens: 1400,
    ctx: o.ctx,
    messages: [
      { role: "system", content: RULES },
      { role: "system", content: `Company: ${o.company.name}\nIndustry: ${o.company.industry ?? "Not given"}\nWhat they do: ${o.company.about ?? "Not given"}` },
      { role: "user", content: `Voice note transcript:\n\n${notes}` },
    ],
    mock: () => mockJd(notes, o.company),
  });
  const d = res.data ?? {};
  const markdown = clean(d.markdown, 8000);
  if (markdown.length < 40) return mockJd(notes, o.company);
  const missing = Array.isArray(d.missing)
    ? d.missing
        .map((m) => clean(m, 40))
        .filter(Boolean)
        .slice(0, 5)
    : [];
  return { title: clean(d.title, 120) || "New role", markdown, missing };
}

/** Without a model: tidy the notes into a simple description so the flow still works. */
export function mockJd(notes: string, company: CompanyProfile): WrittenJd {
  const sentences = notes
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
  const title = /(?:hiring|looking for|need) (?:an? )?([A-Z]?[\w &/-]{3,60}?)(?: to | who |[,.]|$)/i.exec(notes)?.[1]?.trim() ?? "New role";
  const markdown = [`${company.name} is hiring.`, "", "## What you'll do", ...sentences.slice(0, 8).map((s) => `- ${s}`)].join("\n");
  const missing = [
    !/remote|hybrid|office|on-?site|based in|location/i.test(notes) && "Location",
    !/salary|pay|\$|ghs|cedi|naira|per (year|month)/i.test(notes) && "Salary range",
  ].filter(Boolean) as string[];
  return { title: title.replace(/^\w/, (c) => c.toUpperCase()), markdown, missing };
}
