import "server-only";
import { chat } from "@/lib/ai/gateway";
import { band } from "@/lib/phases";

// CONTRACT (owned by the candidate workstream; also used by employer screening).
export type CvReview = {
  score: number; // 0..100 fit against the job (or general quality if no job)
  band: "Strong" | "Good" | "Partial" | "Low";
  summary: string; // one plain sentence
  matched: string[]; // must-haves / skills found
  gaps: string[]; // missing or weak
  suggestions: { section: string; before?: string; after: string; why: string; impact?: "High" | "Medium" | "Low" }[];
  /** Optional per-requirement breakdown (added by A; older rows may not have it). */
  requirements?: { name: string; status: "Met" | "Partial" | "Missing"; evidence: string; nice?: boolean }[];
};

export type CvJob = {
  title: string;
  domain: string;
  summary: string | null;
  must_haves: string[];
  nice_to_haves: string[];
  key_terms: string[];
};

const MAX_CV_CHARS = 14_000;

const RULES = `You review CVs for TalentLens, a hiring platform. Be fair, specific and kind.
- Judge only skills, experience and evidence in the CV. Ignore name, age, gender, nationality, photos and other personal traits.
- Use plain words and short sentences. No jargon. Write for the candidate.
- Quote the CV exactly for evidence (max 15 words). If something is not in the CV, say "Not mentioned."
- Suggestions must be concrete edits the candidate can make today. Never invent experience: write "after" as a template with the candidate's real details in brackets where you don't know them.
Return one JSON object only:
{"score":0-100,"summary":"one sentence","matched":[string],"gaps":[string],
 "requirements":[{"name":string,"status":"Met"|"Partial"|"Missing","evidence":string,"nice":boolean}],
 "suggestions":[{"section":string,"before":string,"after":string,"why":string,"impact":"High"|"Medium"|"Low"}]}
Give 2 to 5 suggestions, most useful first.`;

function jobPack(job: CvJob) {
  return [
    `Job: ${job.title} (${job.domain})`,
    job.summary ? `Summary: ${job.summary}` : "",
    `Must-haves: ${job.must_haves.join("; ") || "none listed"}`,
    `Nice-to-haves: ${job.nice_to_haves.join("; ") || "none listed"}`,
    `Key terms: ${job.key_terms.join("; ") || "none listed"}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function reviewCv(o: {
  cvText: string;
  job?: CvJob | null;
  ctx?: { orgId?: string | null; userId?: string | null };
}): Promise<CvReview> {
  const cvText = (o.cvText || "").slice(0, MAX_CV_CHARS);
  const job = o.job ?? null;
  const fallback = () => mockReview(cvText, job);
  const messages = [
    { role: "system" as const, content: RULES },
    {
      role: "system" as const,
      content: job ? jobPack(job) : "No job given. Score general CV quality: clarity, structure, evidence of results and relevant skills.",
    },
    { role: "user" as const, content: `CV:\n${cvText || "(empty)"}` },
  ];
  const res = await chat<CvReview>({
    agent: "analyst",
    purpose: "cv.review",
    messages,
    json: true,
    maxTokens: 1400,
    ctx: { orgId: o.ctx?.orgId ?? null, userId: o.ctx?.userId ?? null },
    mock: fallback,
  });
  return normalize(res.data, fallback);
}

function normalize(d: Partial<CvReview> | null, fallback: () => CvReview): CvReview {
  if (!d || typeof d.score !== "number" || !Number.isFinite(d.score)) return fallback();
  const score = Math.max(0, Math.min(100, Math.round(d.score)));
  const strs = (a: unknown) => (Array.isArray(a) ? a.filter((x): x is string => typeof x === "string").slice(0, 12) : []);
  const reqs = Array.isArray(d.requirements)
    ? d.requirements
        .filter((r) => r && typeof r.name === "string")
        .map((r) => ({
          name: r.name,
          status: (["Met", "Partial", "Missing"].includes(r.status) ? r.status : "Missing") as "Met" | "Partial" | "Missing",
          evidence: typeof r.evidence === "string" ? r.evidence : "",
          nice: !!r.nice,
        }))
    : undefined;
  const sugg = Array.isArray(d.suggestions)
    ? d.suggestions
        .filter((s) => s && typeof s.after === "string")
        .slice(0, 6)
        .map((s) => ({
          section: typeof s.section === "string" ? s.section : "CV",
          before: typeof s.before === "string" ? s.before : undefined,
          after: s.after,
          why: typeof s.why === "string" ? s.why : "",
          impact: (["High", "Medium", "Low"].includes(s.impact ?? "") ? s.impact : "Medium") as "High" | "Medium" | "Low",
        }))
    : [];
  return {
    score,
    band: band(score),
    summary: typeof d.summary === "string" && d.summary ? d.summary : fallback().summary,
    matched: strs(d.matched),
    gaps: strs(d.gaps),
    suggestions: sugg,
    requirements: reqs,
  };
}

/* ---------------- Deterministic local review (mock + fallback) ---------------- */

const STOP = new Set(
  "and or the for with of in on to a an at by from as is are be any you your our we who will can into per years year experience strong good deep real using use skills skill knowledge ability work working".split(" "),
);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#.\s-]/g, " ").replace(/\s+/g, " ").trim();
const words = (s: string) => norm(s).split(" ").filter((w) => w.length >= 2 && !STOP.has(w));

function lines(cv: string) {
  return cv
    .split(/\n|(?<=[.!?])\s+/)
    .map((l) => l.replace(/^[\s•\-*·]+/, "").trim())
    .filter((l) => l.length > 3);
}

function hasWord(hay: string, w: string) {
  const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).test(hay);
}

function quote(line: string) {
  const ws = line.split(/\s+/);
  const short = ws.length > 15 ? ws.slice(0, 15).join(" ") + "…" : line;
  return `"${short.replace(/"/g, "'")}"`;
}

function assess(req: string, cvNorm: string, cvLines: string[]): { status: "Met" | "Partial" | "Missing"; evidence: string } {
  const alts = req.split(/\s+or\s+|\//i).map((a) => a.trim()).filter(Boolean);
  let best: { status: "Met" | "Partial" | "Missing"; evidence: string; rank: number } = { status: "Missing", evidence: "Not mentioned.", rank: 0 };
  for (const alt of alts) {
    const ws = words(alt);
    if (!ws.length) continue;
    const phrase = norm(alt);
    const found = ws.filter((w) => hasWord(cvNorm, w));
    const ratio = found.length / ws.length;
    const full = cvNorm.includes(phrase) || ratio === 1;
    const status = full ? "Met" : ratio >= 0.5 ? "Partial" : "Missing";
    const rank = full ? 2 : ratio >= 0.5 ? 1 : 0;
    if (rank > best.rank) {
      const key = found[0] ?? ws[0];
      const line = cvLines.find((l) => hasWord(norm(l), key));
      best = { status, evidence: line ? quote(line) : "Mentioned briefly.", rank };
    }
  }
  if (best.status === "Partial" && best.evidence === "Mentioned briefly.") best.evidence = "Mentioned, with little detail.";
  return { status: best.status, evidence: best.evidence };
}

const pts = (s: "Met" | "Partial" | "Missing") => (s === "Met" ? 1 : s === "Partial" ? 0.5 : 0);

export function mockReview(cvText: string, job: CvJob | null): CvReview {
  const cvNorm = norm(cvText);
  const cvLines = lines(cvText);
  const numbers = (cvText.match(/\d+(\.\d+)?\s?(%|k|m|ms|x|\+)?/gi) ?? []).length;
  const wordCount = cvNorm ? cvNorm.split(" ").length : 0;

  if (!cvNorm) {
    return {
      score: 5,
      band: "Low",
      summary: "We could not read any text in this CV.",
      matched: [],
      gaps: ["Readable text"],
      suggestions: [{ section: "File", after: "Upload a PDF or Word file with selectable text (not a scan or photo).", why: "We need readable text to check your fit.", impact: "High" }],
      requirements: [],
    };
  }

  if (!job) {
    const sections = ["experience", "education", "skills", "summary", "projects"].filter((s) => cvNorm.includes(s));
    const score = Math.max(20, Math.min(92, Math.round(30 + sections.length * 8 + Math.min(numbers, 10) * 2.5 + Math.min(wordCount / 60, 10))));
    const suggestions: CvReview["suggestions"] = [];
    if (numbers < 5) suggestions.push({ section: "Experience", before: cvLines.find((l) => /work|help|manag|led|built/i.test(l)) ?? undefined, after: "[Action] [what] for [who], which [result with a number, e.g. cut costs 15%].", why: "Numbers make your impact easy to see.", impact: "High" });
    if (!cvNorm.includes("summary")) suggestions.push({ section: "Summary", after: "Two lines at the top: your role, years of experience and your best result.", why: "Readers decide in seconds.", impact: "Medium" });
    if (!cvNorm.includes("skills")) suggestions.push({ section: "Skills", after: "A short Skills list with the tools and methods you use most.", why: "It helps people match you to roles.", impact: "Medium" });
    suggestions.push({ section: "Layout", after: "Keep it to two pages, newest role first, one idea per bullet.", why: "Short, clear CVs are read in full.", impact: "Low" });
    return {
      score,
      band: band(score),
      summary: score >= 65 ? "A clear CV with good structure." : "A good start that needs more evidence of results.",
      matched: sections.map((s) => s[0].toUpperCase() + s.slice(1)),
      gaps: suggestions.map((s) => s.section),
      suggestions: suggestions.slice(0, 4),
      requirements: [],
    };
  }

  const must = job.must_haves.map((name) => ({ name, ...assess(name, cvNorm, cvLines), nice: false }));
  const nice = job.nice_to_haves.map((name) => ({ name, ...assess(name, cvNorm, cvLines), nice: true }));
  const terms = job.key_terms.filter((t) => assess(t, cvNorm, cvLines).status === "Met");

  const mustScore = must.length ? must.reduce((a, r) => a + pts(r.status), 0) / must.length : 0.6;
  const niceScore = nice.length ? nice.reduce((a, r) => a + pts(r.status), 0) / nice.length : 0.5;
  const termScore = job.key_terms.length ? terms.length / job.key_terms.length : 0.5;
  const evidence = Math.min(numbers, 8) / 8;
  const score = Math.max(8, Math.min(97, Math.round(12 + 58 * mustScore + 12 * niceScore + 10 * termScore + 8 * evidence)));

  const matched = [...must, ...nice].filter((r) => r.status === "Met").map((r) => r.name);
  const gaps = [...must, ...nice].filter((r) => r.status !== "Met").map((r) => r.name);

  const suggestions: CvReview["suggestions"] = [];
  for (const r of must.filter((x) => x.status !== "Met")) {
    suggestions.push({
      section: `Show ${r.name.toLowerCase()}`,
      before: r.status === "Partial" ? r.evidence.replace(/^"|"$/g, "") : "Not mentioned.",
      after: `[Role], [dates]: used ${r.name} to [task], which [result, e.g. a number or time saved].`,
      why: `${job.title} roles need ${r.name}. Make it easy to find.`,
      impact: r.status === "Missing" ? "High" : "Medium",
    });
  }
  if (numbers < 4) {
    suggestions.push({
      section: "Quantify your results",
      before: cvLines.find((l) => /work|help|manag|led|built|responsib/i.test(l)) ?? "Duties without numbers.",
      after: "[Action] [what], which [result with a number, e.g. served 40 patients a day or cut delays by 20%].",
      why: "Numbers show the size of your impact.",
      impact: "High",
    });
  }
  for (const r of nice.filter((x) => x.status === "Missing").slice(0, 2)) {
    suggestions.push({
      section: `Mention ${r.name.toLowerCase()}`,
      before: "Not mentioned.",
      after: `If you have it, add one line: where you used ${r.name} and what came of it.`,
      why: "A nice-to-have that can set you apart.",
      impact: "Low",
    });
  }
  if (!suggestions.length) {
    suggestions.push({ section: "Lead with your best result", after: "Open your summary with the result most relevant to this role.", why: "Your fit is strong; make it obvious in the first lines.", impact: "Medium" });
  }

  const metMust = must.filter((r) => r.status === "Met").map((r) => r.name);
  const summary =
    metMust.length >= 2
      ? `Strong on ${metMust.slice(0, 2).join(" and ")}.`
      : metMust.length === 1
        ? `Shows ${metMust[0]}, with gaps elsewhere.`
        : must.some((r) => r.status === "Partial")
          ? "Some relevant experience, but key requirements need clearer evidence."
          : "Your CV does not yet show the key requirements for this role.";

  return {
    score,
    band: band(score),
    summary,
    matched,
    gaps,
    suggestions: suggestions.slice(0, 5),
    requirements: [...must, ...nice],
  };
}
