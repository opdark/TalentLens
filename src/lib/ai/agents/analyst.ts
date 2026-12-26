import "server-only";
import { chat } from "@/lib/ai/gateway";
import { defaultPhases, externalDefaultPhases, fitToTime, LEVELS, type Level, type PhasePlan } from "@/lib/phases";
import type { CompanyResearch } from "@/lib/jobsources/company";
import { normaliseDomain, SENIORITIES, SERVER_DOMAINS, type Seniority } from "@/lib/employer/domains";

/** The Analyst's reading of a job description: the job pack every interview is built from. */
export type JobPack = {
  title: string;
  domain: string;
  persona: string;
  seniority: Seniority;
  summary: string;
  location: string | null;
  work_mode: "onsite" | "remote" | "hybrid";
  must_haves: string[];
  nice_to_haves: string[];
  red_flags: string[];
  key_terms: string[];
  must_verify: string[];
  shortlist_threshold: number;
  /** Responsibilities, tools and success measures in ≤ 900 chars, for the interviewer. */
  brief?: string;
  /** The hiring company's industry and what it does, as far as the text says (no extra call). */
  company_industry?: string | null;
  company_about?: string | null;
};

export type CompanyProfile = { name: string; industry: string | null; about: string | null };

const PLATFORM_RULES = [
  "You are the Analyst for TalentLens, a hiring platform for any sector.",
  "You read a job description and the employer's company profile and return a job pack as JSON.",
  "Write in plain words. Lists hold short phrases (2 to 6 words), never sentences.",
  `domain must be exactly one of: ${SERVER_DOMAINS.join(", ")}.`,
  `seniority must be exactly one of: ${SENIORITIES.join(", ")}.`,
  "persona is the expert who should run the interview, e.g. 'Senior ICU nurse manager'.",
  "key_terms: 3 to 6 role-specific terms the interviewer must understand.",
  "must_verify: licences, registrations or claims a person must check (may be empty).",
  "red_flags: 2 to 4 things to probe in answers.",
  "shortlist_threshold: an integer 50 to 90 (default 70).",
  "brief: up to 120 words on what the person will actually do: responsibilities, team, tools, how success is measured.",
  "company_industry and company_about: the hiring company's industry and one sentence on what it does, from the text (null if the text doesn't say).",
  'Return: {"title","domain","persona","seniority","summary","location","work_mode","must_haves","nice_to_haves","red_flags","key_terms","must_verify","shortlist_threshold","brief","company_industry","company_about"}',
].join("\n");

export async function analyseJobDescription(o: { text: string; company: CompanyProfile; ctx?: { orgId?: string | null; userId?: string | null } }): Promise<JobPack> {
  const jd = o.text.slice(0, 24_000);
  const res = await chat<Partial<JobPack>>({
    agent: "analyst",
    purpose: "analyst.jd",
    json: true,
    maxTokens: 1500,
    ctx: o.ctx,
    messages: [
      { role: "system", content: PLATFORM_RULES },
      { role: "system", content: `Company: ${o.company.name}\nIndustry: ${o.company.industry ?? "Not given"}\nWhat they do: ${o.company.about ?? "Not given"}` },
      { role: "user", content: `Job description:\n\n${jd}` },
    ],
    mock: () => mockAnalyse(jd, o.company),
  });
  return normalisePack(res.data, jd, o.company);
}

/** Phase plan for a job. AI drafts it when connected; otherwise (or on bad output) the default plan. */
export async function designPhases(o: {
  job: { title: string; domain: string; seniority: string | null; persona: string | null; must_haves: string[]; key_terms: string[] };
  ctx?: { orgId?: string | null; userId?: string | null };
}): Promise<PhasePlan[]> {
  const fallback = defaultPhases({ domain: o.job.domain, title: o.job.title, seniority: o.job.seniority });
  try {
    const res = await chat<{ phases: PhasePlan[] }>({
      agent: "analyst",
      purpose: "analyst.phases",
      json: true,
      maxTokens: 1600,
      ctx: o.ctx,
      messages: [
        {
          role: "system",
          content: [
            'You design structured interviews for TalentLens. Return JSON {"phases": [...]}.',
            "Each phase: kind (conversation|mcq|video), name, competency, duration_sec (120-900), live_level (foundation|intermediate|advanced|expert), follow_ups (0-3), question_count (1-8), rubric: 4 items {score 1-4, label, descriptor}.",
            "Start with a background conversation, include exactly one mcq knowledge check and at most one video scenario, end with a short wrap-up. 5 to 7 phases.",
          ].join("\n"),
        },
        { role: "user", content: JSON.stringify(o.job) },
      ],
      mock: () => ({ phases: fallback }),
    });
    return cleanPlan(res.data?.phases, fallback);
  } catch {
    return fallback;
  }
}

/** Model phases → a valid plan (or the fallback when the output is unusable). */
function cleanPlan(list: PhasePlan[] | undefined, fallback: PhasePlan[]): PhasePlan[] {
  if (!Array.isArray(list) || list.length < 2) return fallback;
  const kinds = ["conversation", "mcq", "video"] as const;
  return list.slice(0, 10).map((p, i) => {
    const kind = kinds.includes(p.kind) ? p.kind : "conversation";
    const lvl: Level = LEVELS.includes(p.live_level) ? p.live_level : "intermediate";
    const comp = String(p.competency || p.name || "Role skills").slice(0, 160);
    const rubric =
      Array.isArray(p.rubric) && p.rubric.length === 4
        ? p.rubric.map((r, j) => ({ score: j + 1, label: String(r.label || "").slice(0, 40), descriptor: String(r.descriptor || "").slice(0, 240) }))
        : fallback[Math.min(i, fallback.length - 1)].rubric;
    return {
      position: i,
      kind,
      name: String(p.name || `Phase ${i + 1}`).slice(0, 80),
      competency: comp,
      duration_sec: clamp(Number(p.duration_sec) || 300, 60, 1800),
      live_level: lvl,
      follow_ups: clamp(Number(p.follow_ups) || 0, 0, 3),
      question_count: clamp(Number(p.question_count) || 2, 1, 10),
      rubric,
    };
  });
}

type ExternalJob = {
  title: string;
  domain: string;
  seniority: string | null;
  persona: string | null;
  must_haves: string[];
  nice_to_haves: string[];
  key_terms: string[];
  red_flags: string[];
  brief: string | null;
  company: string;
};

/**
 * The interview a specific outside company would run for this role, from the job description and
 * the company research: phases chosen for this role and company (communication, values, core
 * skills, cases...), demanding, about 45 minutes and never over 90 with breaks.
 */
export async function designExternalPhases(o: { job: ExternalJob; research: CompanyResearch | null; pauseSec: number; ctx?: { userId?: string | null } }): Promise<PhasePlan[]> {
  const fallback = externalDefaultPhases({ domain: o.job.domain, title: o.job.title, seniority: o.job.seniority });
  const senior = /senior|lead|manager|head|principal|staff|director|specialist/i.test(`${o.job.title} ${o.job.seniority ?? ""}`);
  let plan = fallback;
  try {
    const res = await chat<{ phases: PhasePlan[] }>({
      agent: "analyst",
      purpose: "analyst.phases",
      json: true,
      maxTokens: 2200,
      ctx: o.ctx,
      messages: [
        {
          role: "system",
          content: [
            "You design the interview a specific real company would run for this role. It is a practice for a candidate, and the employer is not on TalentLens, so make it as close to the company's real process as you can, and demanding.",
            "Choose the phases from the job description and the company: e.g. communication, the company's stated values and culture, core technical or role skills, problem solving or a case, a role-play with a client or stakeholder, leadership. Only what this company and role would really test, each tied to the job description or the company profile.",
            "Rules: 4 to 7 phases. Start with a short background and motivation conversation tied to this company. End with a short wrap-up where the candidate asks questions. At most one mcq (facts the role needs) and at most one video (a realistic scenario). Most phases are conversations.",
            `Difficulty: ${senior ? "expert for the core phases, advanced otherwise" : "advanced, expert for the hardest core phase"}; the wrap-up may be intermediate.`,
            "Time: the sum of duration_sec should be about 2700 (45 minutes) and never more than 5000. Each phase 180 to 900 seconds.",
            "Each phase: kind (conversation|mcq|video), name (2 to 4 plain words), competency (what it tests, specific to this company and role), duration_sec, live_level (foundation|intermediate|advanced|expert), follow_ups (1 to 3; 0 for mcq), question_count (1 to 4; mcq 5 to 8), rubric: 4 items {score 1-4, label, descriptor}.",
            'Return JSON {"phases":[...]}',
          ].join("\n"),
        },
        { role: "user", content: JSON.stringify({ job: o.job, company: o.research ?? { known: false } }).slice(0, 9000) },
      ],
      mock: () => ({ phases: fallback }),
    });
    plan = cleanPlan(res.data?.phases, fallback);
  } catch {
    plan = fallback;
  }
  // House rules whatever the model returned: one mcq and one video at most, high difficulty, the time cap.
  let mcq = 0;
  let video = 0;
  const last = plan.length - 1;
  plan = plan.map((p, i) => {
    let kind = p.kind;
    if (kind === "mcq" && mcq++ > 0) kind = "conversation";
    if (kind === "video" && video++ > 0) kind = "conversation";
    const floor: Level = i === last ? "intermediate" : "advanced";
    const live_level = LEVELS.indexOf(p.live_level) < LEVELS.indexOf(floor) ? floor : p.live_level;
    return { ...p, kind, live_level, follow_ups: kind === "mcq" ? 0 : Math.max(1, p.follow_ups), duration_sec: clamp(p.duration_sec, 120, 900) };
  });
  return fitToTime(plan, o.pauseSec);
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));

/* ------------------------------------------------------------------ */
/* Normalising model output                                            */
/* ------------------------------------------------------------------ */

function list(v: unknown, max = 8): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    const s = String(x ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80);
    if (s && !out.some((y) => y.toLowerCase() === s.toLowerCase())) out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

function normalisePack(d: Partial<JobPack> | null, jd: string, company: CompanyProfile): JobPack {
  const base = mockAnalyse(jd, company);
  if (!d) return base;
  const sen = SENIORITIES.find((s) => s.toLowerCase() === String(d.seniority ?? "").toLowerCase()) ?? base.seniority;
  const domain = normaliseDomain(d.domain);
  const mode = (["onsite", "remote", "hybrid"] as const).find((m) => m === d.work_mode) ?? base.work_mode;
  return {
    title: String(d.title || base.title).slice(0, 120),
    domain: domain === "Other" && base.domain !== "Other" ? base.domain : domain,
    persona: String(d.persona || base.persona).slice(0, 120),
    seniority: sen,
    summary: String(d.summary || base.summary).slice(0, 600),
    location: d.location ? String(d.location).slice(0, 120) : base.location,
    work_mode: mode,
    must_haves: list(d.must_haves).length ? list(d.must_haves) : base.must_haves,
    nice_to_haves: list(d.nice_to_haves),
    red_flags: list(d.red_flags, 5).length ? list(d.red_flags, 5) : base.red_flags,
    key_terms: list(d.key_terms, 8).length ? list(d.key_terms, 8) : base.key_terms,
    must_verify: list(d.must_verify, 5),
    shortlist_threshold: clamp(Number(d.shortlist_threshold) || 70, 40, 95),
    brief: d.brief ? String(d.brief).replace(/\s+/g, " ").trim().slice(0, 900) : base.brief,
    company_industry: d.company_industry ? String(d.company_industry).slice(0, 80) : null,
    company_about: d.company_about ? String(d.company_about).replace(/\s+/g, " ").slice(0, 300) : null,
  };
}

/* ------------------------------------------------------------------ */
/* Local mock: keyword heuristics, good enough for any sector          */
/* ------------------------------------------------------------------ */

type DomainHint = { words: string[]; title?: RegExp; persona: (title: string, sen: Seniority) => string; flags: string[] };

const DOMAIN_HINTS: Record<string, DomainHint> = {
  Healthcare: {
    words: [
      "nurse",
      "nursing",
      "patient",
      "clinical",
      "hospital",
      "ward",
      "icu",
      "midwife",
      "pharmac",
      "medical",
      "doctor",
      "physician",
      "triage",
      "medication",
      "bls",
      "acls",
      "sepsis",
      "care plan",
      "infection control",
      "laboratory",
      "radiograph",
      "theatre",
      "health",
    ],
    title: /nurse|midwife|doctor|physician|pharmac|clinic|medical|health|lab(oratory)? scientist|radiograph|therapist/i,
    persona: (t) =>
      /nurse|nursing|midwife/i.test(t)
        ? `Senior ${/icu|intensive|critical/i.test(t) ? "ICU " : ""}nurse manager`
        : /pharmac/i.test(t)
          ? "Chief pharmacist"
          : "Senior clinical lead",
    flags: ["Vague on patient safety", "No real clinical examples", "Unclear licence status"],
  },
  Sales: {
    words: [
      "sales",
      "quota",
      "target",
      "pipeline",
      "prospect",
      "closing",
      "crm",
      "revenue",
      "account executive",
      "distributor",
      "territory",
      "b2b",
      "lead generation",
      "cold call",
      "upsell",
      "commission",
      "route to market",
      "fmcg",
      "key account",
      "negotiat",
    ],
    title: /sales|account executive|business development|bdr|sdr|key account/i,
    persona: (_t, s) => (s === "Lead" || s === "Senior" ? "Regional sales director" : "Sales manager"),
    flags: ["Targets with no numbers", "Blames the market for misses", "No pipeline discipline"],
  },
  Agriculture: {
    words: [
      "farm",
      "crop",
      "harvest",
      "agronom",
      "soil",
      "livestock",
      "irrigation",
      "fertiliser",
      "fertilizer",
      "yield",
      "pest",
      "cocoa",
      "maize",
      "poultry",
      "outgrower",
      "seed",
      "hectare",
      "agribusiness",
      "planting",
      "agricultur",
    ],
    title: /farm|agronom|agricultur|crop|livestock|poultry|plantation/i,
    persona: (t) => (/agronom/i.test(t) ? "Senior agronomist" : "Farm operations director"),
    flags: ["No hands-on farm work", "Vague on yields and costs", "Weak on safety with chemicals"],
  },
  Logistics: {
    words: [
      "logistics",
      "warehouse",
      "shipment",
      "shipping",
      "freight",
      "customs",
      "inventory",
      "supply chain",
      "dispatch",
      "container",
      "bill of lading",
      "procurement",
      "fulfilment",
      "fulfillment",
      "3pl",
      "demurrage",
      "clearing",
      "forwarding",
      "stock",
      "last mile",
    ],
    title: /logistic|warehouse|supply chain|freight|shipping|procure|inventory|dispatch/i,
    persona: () => "Logistics operations manager",
    flags: ["No numbers on delays or costs", "Unclear on customs steps", "Avoids owning mistakes"],
  },
  Technology: {
    words: [
      "software",
      "engineer",
      "developer",
      "backend",
      "frontend",
      "api",
      "javascript",
      "typescript",
      "python",
      "java",
      "golang",
      " go ",
      "react",
      "node",
      "sql",
      "postgres",
      "kubernetes",
      "docker",
      "cloud",
      "aws",
      "microservice",
      "devops",
      "data",
      "code",
      "git",
      "distributed systems",
    ],
    title: /engineer|developer|software|devops|data (scientist|analyst|engineer)|architect|programmer|it support|sre/i,
    persona: (t, s) =>
      `${s === "Graduate" || s === "Mid-level" ? "Senior" : "Principal"} ${/data/i.test(t) ? "data" : /front/i.test(t) ? "frontend" : /back/i.test(t) ? "backend" : "software"} engineer`,
    flags: ["Scale claims with no numbers", "Never owned production", "Vague on trade-offs"],
  },
  Finance: {
    words: [
      "accounting",
      "accountant",
      "ifrs",
      "audit",
      "ledger",
      "reconciliation",
      "tax",
      "budget",
      "financial",
      "acca",
      "icag",
      "cpa",
      "payroll",
      "treasury",
      "month-end",
      "balance sheet",
      "credit",
    ],
    title: /account|finance|audit|tax|treasur|controller|payroll|credit analyst/i,
    persona: () => "Finance controller",
    flags: ["Unclear on controls", "No examples of closing errors", "Membership not current"],
  },
  Education: {
    words: ["teacher", "teaching", "curriculum", "lesson", "students", "pupils", "classroom", "school", "learning outcomes", "assessment", "tutor", "lecturer", "pedagog"],
    title: /teacher|tutor|lecturer|instructor|headteacher|educat/i,
    persona: () => "Head of department",
    flags: ["No classroom examples", "Vague on safeguarding", "No measure of learning"],
  },
  Engineering: {
    words: ["mechanical", "electrical", "civil", "autocad", "maintenance", "plant", "commissioning", "hvac", "structural", "schematics", "technician", "calibration"],
    title: /mechanical|electrical|civil|structural|maintenance|technician|process engineer/i,
    persona: () => "Chief engineer",
    flags: ["Weak on safety rules", "No hands-on fault finding", "Unclear on standards"],
  },
  Construction: {
    words: ["construction", "site", "contractor", "building", "foreman", "quantity surveyor", "scaffold", "concrete", "health and safety", "project site", "bill of quantities"],
    title: /construction|site (manager|engineer)|foreman|quantity surveyor|builder/i,
    persona: () => "Construction project director",
    flags: ["Vague on site safety", "No budget ownership", "Unclear on programme delays"],
  },
  Hospitality: {
    words: ["hotel", "guest", "restaurant", "chef", "kitchen", "front desk", "housekeeping", "food and beverage", "hospitality", "catering", "reservations"],
    title: /chef|hotel|restaurant|front (desk|office)|housekeep|waiter|barista|hospitality/i,
    persona: () => "Hotel general manager",
    flags: ["No guest complaint examples", "Weak on food safety", "Unclear on shift pressure"],
  },
  Retail: {
    words: ["store", "retail", "shop", "merchandising", "cashier", "point of sale", "footfall", "shrinkage", "stock count", "customers", "visual merchandising"],
    title: /store|retail|shop|cashier|merchandis/i,
    persona: () => "Retail area manager",
    flags: ["No sales numbers", "Vague on stock losses", "Weak on team cover"],
  },
  Manufacturing: {
    words: ["production", "manufacturing", "factory", "assembly", "lean", "six sigma", "quality control", "shift", "machine", "oee", "line"],
    title: /production|manufactur|factory|plant (manager|supervisor)|quality (control|assurance)/i,
    persona: () => "Plant manager",
    flags: ["No output numbers", "Weak on safety", "Unclear on quality issues"],
  },
  Legal: {
    words: ["legal", "lawyer", "solicitor", "barrister", "contract", "litigation", "compliance", "counsel", "regulatory", "court", "bar"],
    title: /lawyer|legal|counsel|solicitor|barrister|paralegal|compliance/i,
    persona: () => "Senior legal counsel",
    flags: ["Vague on risk calls", "No contract examples", "Unclear bar status"],
  },
  Marketing: {
    words: ["marketing", "brand", "campaign", "seo", "content", "social media", "digital marketing", "advertising", "growth", "copywriting", "market research"],
    title: /marketing|brand|content|seo|social media|growth|communications/i,
    persona: () => "Head of marketing",
    flags: ["Campaigns with no results", "No budget ownership", "Only vanity metrics"],
  },
  Media: {
    words: ["journalist", "editor", "broadcast", "video production", "newsroom", "reporter", "producer", "film", "radio"],
    title: /journalist|editor|reporter|producer|presenter|videograph/i,
    persona: () => "Managing editor",
    flags: ["No published work", "Weak on fact checks", "Unclear on deadlines"],
  },
  Energy: {
    words: ["energy", "solar", "power plant", "grid", "renewable", "oil", "gas", "utility", "substation"],
    title: /energy|solar|power|grid|oil|gas/i,
    persona: () => "Energy operations manager",
    flags: ["Weak on safety", "No outage examples"],
  },
  Mining: {
    words: ["mining", "mine", "geolog", "excavation", "blasting", "ore", "drilling"],
    title: /mining|mine|geolog|drill/i,
    persona: () => "Mine operations manager",
    flags: ["Weak on safety", "No production numbers"],
  },
  "Public sector": {
    words: ["government", "public sector", "ministry", "civil service", "municipal", "policy", "public service"],
    title: /officer|policy|civil serv|municipal/i,
    persona: () => "Senior civil servant",
    flags: ["Vague on outcomes", "Weak on process"],
  },
  NGO: {
    words: ["ngo", "non-profit", "nonprofit", "donor", "programme", "beneficiar", "humanitarian", "grant", "monitoring and evaluation"],
    title: /programme|program officer|m&e|grant/i,
    persona: () => "Programme director",
    flags: ["No impact measures", "Vague on donor reporting"],
  },
  Telecoms: {
    words: ["telecom", "network", "rf", "fibre", "fiber", "base station", "mobile network", "4g", "5g"],
    title: /telecom|network|rf engineer|fibre/i,
    persona: () => "Network operations lead",
    flags: ["No outage handling", "Weak on standards"],
  },
  Transport: {
    words: ["fleet", "driver", "vehicle", "route planning", "transport", "trucks", "haulage", "bus", "driving licence"],
    title: /fleet|driver|transport|haulage/i,
    persona: () => "Fleet operations director",
    flags: ["Weak on driver safety", "No maintenance plan"],
  },
  "Real estate": {
    words: ["property", "real estate", "tenant", "lease", "letting", "facilities", "estate agent"],
    title: /property|estate|leasing|facilit/i,
    persona: () => "Property portfolio manager",
    flags: ["No deal numbers", "Weak on tenant issues"],
  },
  Business: {
    words: [
      "operations",
      "customer success",
      "stakeholder",
      "project management",
      "strategy",
      "business analyst",
      "kpi",
      "process improvement",
      "office manager",
      "administration",
      "hr",
      "human resources",
      "recruitment",
    ],
    title: /operations|customer success|project manager|business analyst|hr|human resources|office manager|administrator/i,
    persona: (_t, s) => (s === "Lead" ? "Head of operations" : "Operations manager"),
    flags: ["Vague on outcomes", "No stakeholder examples"],
  },
};

function countHits(hay: string, w: string): number {
  let n = 0;
  let i = hay.indexOf(w);
  while (i >= 0 && n < 6) {
    n++;
    i = hay.indexOf(w, i + w.length);
  }
  return n;
}

export function detectDomain(text: string, title: string, industry: string | null): string {
  const hay = ` ${text.toLowerCase().replace(/[^a-z0-9&+\- ]+/g, " ")} `;
  let best = "Other";
  let bestScore = 0;
  for (const [domain, h] of Object.entries(DOMAIN_HINTS)) {
    let score = 0;
    for (const w of h.words) score += countHits(hay, w) * (w.length > 6 ? 1.5 : 1);
    if (h.title?.test(title)) score += 8;
    if (industry && industry.toLowerCase() === domain.toLowerCase()) score += 2;
    if (score > bestScore) {
      bestScore = score;
      best = domain;
    }
  }
  if (bestScore < 3) return normaliseDomain(industry) !== "Other" ? normaliseDomain(industry) : best;
  return best;
}

function detectTitle(text: string): string {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const labelled = text.match(/(?:job title|position|role)\s*[:\-–]\s*(.+)/i);
  if (labelled) return tidy(labelled[1]);
  const heading = lines.find((l) => /^#\s+/.test(l));
  if (heading) return tidy(heading.replace(/^#+\s*/, ""));
  const first = lines[0] ?? "New role";
  return tidy(first.length < 90 ? first : "New role");
}

const tidy = (s: string) =>
  s
    .replace(/[*_#`]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^(job description|jd)\s*[:\-–]\s*/i, "")
    .trim()
    .slice(0, 100) || "New role";

function detectSeniority(title: string, text: string): Seniority {
  if (/\b(head of|lead|principal|director|chief)\b/i.test(title)) return "Lead";
  if (/\b(senior|sr\.?|manager|supervisor)\b/i.test(title)) return "Senior";
  if (/\b(graduate|junior|intern|trainee|entry)\b/i.test(title)) return "Graduate";
  const yrs = text.match(/(\d{1,2})\+?\s*(?:years|yrs)/i);
  if (yrs) {
    const y = Number(yrs[1]);
    if (y >= 8) return "Lead";
    if (y >= 5) return "Senior";
    if (y <= 1) return "Graduate";
  }
  return "Mid-level";
}

const SECTION_WORDS =
  /^(about (you|the role|us)|(key )?requirements?|essential|desirable|nice to haves?|bonus|qualifications?|(key )?responsibilities|duties|what you('|’)ll (do|need|bring)|what we('|’)re looking for|you have|who you are|skills( and experience)?|experience required|benefits|we offer|how to apply|the role|key tasks|criteria|preferred)\b/i;

/** Items under the first heading whose text matches `re`. Works for Markdown bullets and plain Word paragraphs. */
function section(text: string, re: RegExp): string[] {
  const lines = text.split("\n");
  const out: string[] = [];
  let inside = false;
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) continue;
    const bullet = /^([-*•]|\d+[.)])\s+/.test(l);
    const isHeading = !bullet && (/^#{1,6}\s/.test(l) || (l.split(/\s+/).length <= 6 && SECTION_WORDS.test(l) && !/[.,;]$/.test(l)) || /^[A-Z][^.]{2,50}:$/.test(l));
    if (isHeading) {
      if (inside && out.length) break;
      inside = re.test(l);
      continue;
    }
    if (!inside) continue;
    if (bullet) out.push(shorten(l.replace(/^([-*•]|\d+[.)])\s+/, "")));
    else if (l.length <= 110) out.push(shorten(l));
  }
  return out.filter(Boolean).slice(0, 8);
}

function shorten(s: string): string {
  const clean = s.replace(/[*_`]/g, "").replace(/\.$/, "").trim();
  const cut = clean.split(/;|\.\s|, and |, with | including /i)[0];
  const words = cut.split(/\s+/);
  return words.length > 9 ? words.slice(0, 9).join(" ") : cut;
}

function detectVerify(text: string, domain: string): string[] {
  const out: string[] = [];
  const add = (s: string) => !out.includes(s) && out.push(s);
  const t = text.toLowerCase();
  if (/nursing (and midwifery )?(council|licen[cs]e|registration)|registered nurse|\brn\b/.test(t)) add("Nursing licence");
  if (/\bbls\b|basic life support/.test(t)) add("BLS certificate");
  if (/pharmacy (council|licen[cs]e)/.test(t)) add("Pharmacy licence");
  if (/driving licen[cs]e|driver'?s licen[cs]e/.test(t)) add("Driving licence");
  if (/\b(acca|icag|cpa|cima|ca)\b/.test(t) && domain === "Finance") add("Accounting membership");
  if (/bar (admission|council)|called to the bar/.test(t)) add("Bar admission");
  if (/\bdegree\b/.test(t) && out.length < 2) add("Degree certificate");
  if (/on-?call/.test(t)) add("On-call experience");
  if (/references?/.test(t) && out.length === 0) add("References");
  return out.slice(0, 4);
}

const ACRONYMS = new Set([
  "bls",
  "acls",
  "icu",
  "sql",
  "api",
  "crm",
  "ifrs",
  "fmcg",
  "hr",
  "kpi",
  "oee",
  "rf",
  "3pl",
  "aws",
  "ngo",
  "acca",
  "icag",
  "cpa",
  "seo",
  "hvac",
  "b2b",
  "4g",
  "5g",
]);

function detectTerms(text: string, title: string, domain: string): string[] {
  const h = DOMAIN_HINTS[domain];
  const t = ` ${text.toLowerCase()} `;
  const titleWords = title.toLowerCase();
  const scored: { term: string; n: number }[] = [];
  for (const w of h?.words ?? []) {
    const stem = w.trim();
    if (stem.length < 2) continue;
    const m = t.match(new RegExp(`\\b${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[a-z]*`, "g"));
    if (!m) continue;
    const word = m[0];
    if (titleWords.includes(word) || titleWords.includes(stem)) continue;
    const acr = ACRONYMS.has(word) ? word.toUpperCase() : ACRONYMS.has(word.replace(/s$/, "")) ? `${word.slice(0, -1).toUpperCase()}s` : null;
    const term = acr ?? word.charAt(0).toUpperCase() + word.slice(1);
    if (!scored.some((x) => x.term.toLowerCase() === term.toLowerCase())) scored.push({ term, n: m.length });
  }
  const terms = scored.sort((a, b) => b.n - a.n).map((x) => x.term);
  return terms.slice(0, 5);
}

function detectLocation(text: string): { location: string | null; mode: "onsite" | "remote" | "hybrid" } {
  const mode = /\bhybrid\b/i.test(text) ? "hybrid" : /\bremote\b/i.test(text) ? "remote" : "onsite";
  const m = text.match(/(?:^|\n|\.\s)\s*(?:location|based in|place of work)\s*[:\-–]?\s*([A-Za-z][A-Za-z' -]{2,40})/i);
  const loc = m ? m[1].trim() : null;
  return { location: loc && !/^(remote|hybrid)$/i.test(loc) ? loc.charAt(0).toUpperCase() + loc.slice(1) : null, mode };
}

export function mockAnalyse(text: string, company: CompanyProfile): JobPack {
  const title = detectTitle(text);
  const domain = detectDomain(`${title}\n${text}`, title, company.industry);
  const seniority = detectSeniority(title, text);
  const hint = DOMAIN_HINTS[domain];
  const must = section(text, /require|must|essential|qualification|what you('|’)ll need|you have|skills|experience|about you|criteria/i);
  const nice = section(text, /nice|desirabl|bonus|preferred|plus|advantage/i);
  const resp = section(text, /responsib|what you('|’)ll do|duties|the role|key tasks/i);
  const terms = detectTerms(text, title, domain);
  const { location, mode } = detectLocation(text);
  const firstPara = text
    .split("\n\n")
    .map((p) => p.replace(/^#.*$/gm, "").replace(/[*_`]/g, "").trim())
    .find((p) => p.length > 40 && !/^[-*•]/.test(p));
  const summary = (firstPara ?? (resp.length ? `${resp.slice(0, 2).join(", ")}.` : `${title} at ${company.name}.`)).replace(/\s+/g, " ").slice(0, 280);
  return {
    title,
    domain,
    persona: hint ? hint.persona(title, seniority) : `Experienced ${title.toLowerCase()} hiring manager`,
    seniority,
    summary,
    location,
    work_mode: mode,
    must_haves: must.length ? must.slice(0, 6) : terms.slice(0, 3),
    nice_to_haves: nice.slice(0, 5),
    red_flags: (hint?.flags ?? ["Vague answers with no examples", "Claims with no numbers"]).slice(0, 3),
    key_terms: terms.length ? terms : [title],
    must_verify: detectVerify(text, domain),
    shortlist_threshold: 70,
    brief: (resp.length ? resp.slice(0, 6).join("; ") : summary).slice(0, 900),
    company_industry: null,
    company_about: null,
  };
}
