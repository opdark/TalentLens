/**
 * Sample hiring activity for Northwind Payments, so the employer pages have realistic data:
 * candidates with CVs, screened applications, shortlists, bookings, finished interviews
 * with transcripts, scores, evidence and reports, and the matching usage costs.
 * Uses its own candidate accounts (@sample.example); never touches the recording accounts.
 * Safe to re-run: it removes its own sample records first.
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/seed-sample-activity.ts
 */
import { createClient } from "@supabase/supabase-js";
import { PDFDocument, StandardFonts } from "pdf-lib";

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL!;
const sb = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const PASSWORD = "TalentLens!2026";
const ORG = "Northwind Payments";
const MIN = 60000;
const DAY = 86400000;
const band = (s: number) => (s >= 80 ? "Strong" : s >= 65 ? "Good" : s >= 50 ? "Partial" : "Low");

type Tier = "strong" | "good" | "weak";
type QA = { q: string; a: Record<Tier, string> };
type Bank = { matched: string[]; gaps: string[]; phases: Record<string, QA[]>; mcq: { q: string; options: string[]; answer: number }[] };

const BANKS: Record<string, Bank> = {
  "Data Analyst": {
    matched: ["SQL", "Dashboards", "Reporting"],
    gaps: ["Python", "Experiment design"],
    mcq: [
      { q: "Which join keeps every row from the left table?", options: ["INNER JOIN", "LEFT JOIN", "CROSS JOIN", "RIGHT JOIN"], answer: 1 },
      { q: "Which clause filters after GROUP BY?", options: ["WHERE", "HAVING", "ORDER BY", "LIMIT"], answer: 1 },
      { q: "COUNT(column) ignores which values?", options: ["Zeros", "NULLs", "Duplicates", "Negatives"], answer: 1 },
      { q: "Which function returns the first non-null value?", options: ["COALESCE", "NULLIF", "ISNULL", "CAST"], answer: 0 },
    ],
    phases: {
      Background: [
        {
          q: "Tell me about an analysis you did that changed a decision.",
          a: {
            strong: "At Brightpay I found that 18% of failed payments came from one bank's timeout. I built a weekly dashboard in Power BI, we added a retry rule, and failed payments dropped by 11% in a month.",
            good: "I built monthly sales reports in Excel and SQL for my team. One report showed a region falling behind and the manager moved two people there.",
            weak: "I mostly made reports that other people asked for. I used Excel and some SQL to pull the numbers.",
          },
        },
      ],
      "Telling the story": [
        {
          q: "Weekly payment volume fell 6%. How would you explain it to the head of product?",
          a: {
            strong: "First I'd split the drop by merchant, channel and country to find where it sits. If it's one merchant going quiet, that's a sales issue, not a product one. I'd lead with one chart and the decision: what we should do this week, then the detail.",
            good: "I'd check whether it's seasonal by comparing with last year, then break it down by merchant. I'd show a chart and say which merchants caused it.",
            weak: "I'd send the numbers and a chart showing the drop, and say we should keep watching it.",
          },
        },
      ],
      "Wrap-up": [{ q: "Anything you'd like to ask us?", a: { strong: "Yes: how does the team decide which questions to answer first each week?", good: "What tools does the team use day to day?", weak: "No, I think that's everything." } }],
    },
  },
  "Senior Backend Engineer": {
    matched: ["Go or Java", "PostgreSQL", "Distributed systems"],
    gaps: ["Kafka", "Kubernetes"],
    mcq: [
      { q: "Which isolation level prevents non-repeatable reads in PostgreSQL?", options: ["Read uncommitted", "Read committed", "Repeatable read", "None"], answer: 2 },
      { q: "What does SELECT ... FOR UPDATE do?", options: ["Locks selected rows", "Creates an index", "Copies the table", "Commits early"], answer: 0 },
      { q: "Which index type suits equality and range queries on a number?", options: ["GIN", "B-tree", "Hash only", "BRIN only"], answer: 1 },
      { q: "An idempotency key mainly protects against…", options: ["Slow queries", "Duplicate requests", "Disk failure", "Schema drift"], answer: 1 },
      { q: "What does a unique constraint on (key) give a ledger?", options: ["Faster scans", "At most one row per key", "Automatic retries", "Partitioning"], answer: 1 },
      { q: "Where should money amounts be stored?", options: ["float", "integer minor units", "text", "real"], answer: 1 },
    ],
    phases: {
      Background: [
        {
          q: "Tell me about a system you owned end to end.",
          a: {
            strong: "I owned the payouts service at Finlo: Go, PostgreSQL, about 40 million pounds a month. I moved it from cron jobs to an outbox pattern, which removed duplicate payouts and cut on-call pages by two thirds.",
            good: "I worked on the order service at a retailer in Java and Postgres. I owned the refunds module and its on-call rota.",
            weak: "I've mostly worked on features in a large Java monolith. Other teams handled the database and deployments.",
          },
        },
      ],
      "System design": [
        {
          q: "Design a ledger that never double-charges when a client retries.",
          a: {
            strong: "Every write carries an idempotency key with a unique constraint. The request and the ledger entries go in one transaction, double-entry so debits equal credits. A retry with the same key returns the stored result. Reconciliation runs nightly against the bank file and alerts on any difference.",
            good: "I'd store an idempotency key per request and check it before writing. Entries would be double-entry, and I'd add a reconciliation job.",
            weak: "I'd check if the payment already exists before inserting it, and use retries with a delay.",
          },
        },
        {
          q: "How do you handle the bank timing out after you sent the transfer?",
          a: {
            strong: "Mark it pending, never failed. Query the bank's status endpoint with the same reference; only retry once the bank says it doesn't know the reference.",
            good: "I'd mark it pending and check its status later before retrying.",
            weak: "I'd retry the transfer a few times.",
          },
        },
      ],
      "Incident scenario": [
        {
          q: "Payments are failing at 2 a.m. and you're on call. Walk me through it.",
          a: {
            strong: "Declare the incident, open a channel, check the dashboard for which provider and when it started. If a deploy matches, roll back first and investigate after. Post updates every 15 minutes and write a blameless review the next day.",
            good: "I'd check the logs and recent deploys, roll back if needed, and tell my manager.",
            weak: "I'd look at the logs to find the error and try to fix it.",
          },
        },
      ],
      Leadership: [
        {
          q: "How do you mentor a junior engineer through code review?",
          a: {
            strong: "I separate must-fix from suggestions, explain the why, and pair on the first few reviews. I ask them to review my code too.",
            good: "I leave clear comments and explain the reasons, and pair when something is tricky.",
            weak: "I point out what needs changing in the review.",
          },
        },
      ],
      "Wrap-up": [{ q: "Any questions for us?", a: { strong: "How do you balance new payment features with reliability work?", good: "What does the on-call rota look like?", weak: "No questions, thanks." } }],
    },
  },
  "Customer Success Lead": {
    matched: ["Account management", "Churn reduction"],
    gaps: ["Fintech"],
    mcq: [],
    phases: {
      Background: [
        {
          q: "Tell me about an account you grew.",
          a: {
            strong: "I took over a retailer paying £4k a month that was about to leave. I ran a quarterly review, fixed their settlement delays with ops, and a year later they paid £11k after adding two brands.",
            good: "I managed 40 SME accounts and grew renewals to 92% by holding regular check-ins.",
            weak: "I handled customer tickets and helped clients when they had problems.",
          },
        },
      ],
      "Unhappy client": [
        {
          q: "A large merchant says they'll leave because settlements were late twice. What do you do?",
          a: {
            strong: "Call them the same day, own the problem, and give them the cause and a date. Bring ops onto a call, agree a credit if our terms allow, and send a written plan. Then check in weekly until two clean settlement cycles.",
            good: "I'd apologise, find out why it happened, and offer them a discount to stay.",
            weak: "I'd escalate it to my manager and the operations team.",
          },
        },
      ],
      "Team leadership": [
        {
          q: "How do you coach a success manager whose accounts keep churning?",
          a: {
            strong: "Look at the data together first: which accounts, at what stage. Usually it's onboarding. I'd shadow two calls, agree one change, and review the health scores after a month.",
            good: "I'd review their accounts with them and give them training.",
            weak: "I'd set them a target and check in on it.",
          },
        },
      ],
      "Wrap-up": [{ q: "Anything you'd like to ask?", a: { strong: "How is customer success measured here: net revenue retention or logo churn?", good: "How big is the team?", weak: "No, that's all." } }],
    },
  },
  Accountant: {
    matched: ["ACCA or CPA", "IFRS"],
    gaps: ["Payments industry"],
    mcq: [
      { q: "Under IFRS 15, revenue is recognised when…", options: ["Cash is received", "Performance obligations are met", "The invoice is sent", "The year ends"], answer: 1 },
      { q: "A bank reconciliation compares the ledger with…", options: ["The budget", "The bank statement", "Payroll", "The forecast"], answer: 1 },
      { q: "Prepaid expenses are shown as…", options: ["Liabilities", "Assets", "Revenue", "Equity"], answer: 1 },
      { q: "An accrual records an expense…", options: ["When paid", "When incurred", "When approved", "At year end only"], answer: 1 },
      { q: "Which statement shows cash in and out?", options: ["Balance sheet", "Cash flow statement", "Income statement", "Equity statement"], answer: 1 },
    ],
    phases: {
      Background: [
        {
          q: "Tell me about your experience with month-end close.",
          a: {
            strong: "I ran a five-day close at a fintech with 30 bank accounts. I cut it to three days by automating the bank reconciliations and moving accruals to a checklist with owners.",
            good: "I've done month-end for three years: journals, accruals and reconciliations at an accounting firm.",
            weak: "I helped with month-end by posting some journals.",
          },
        },
      ],
      "Role depth": [
        {
          q: "The bank balance and the ledger differ by £12,400 at month end. What do you do?",
          a: {
            strong: "List the reconciling items: timing differences, unpresented payments, bank charges. Match by amount and date, then by reference. Anything left after two days I escalate with the evidence, never a suspense journal without a reason.",
            good: "I'd go through the transactions to find what's missing and post the correcting journals.",
            weak: "I'd post an adjustment so it balances and look into it later.",
          },
        },
      ],
      "Video scenario": [{ q: "A manager asks you to move an expense into next month. How do you respond?", a: { strong: "I'd explain it was incurred this month, so under accruals it belongs here, and offer to show the impact on their budget instead.", good: "I'd say I can't do that because it breaks the rules.", weak: "I'd ask my supervisor what to do." } }],
      Teamwork: [{ q: "How do you work with teams who send you late information?", a: { strong: "I agree a calendar with deadlines up front and send a reminder two days before. If something's late I accrue an estimate and tell them.", good: "I remind them early and follow up.", weak: "I wait for them to send it." } }],
      "Wrap-up": [{ q: "Any questions?", a: { strong: "Which close tasks would you most like to automate first?", good: "What system do you use?", weak: "No questions." } }],
    },
  },
};

// [name, job, status, fit, tier, interview: [days ago, correct mcq ratio, flags]]
type Cand = { name: string; job: string; status: "applied" | "screened" | "shortlisted" | "invited" | "interviewed" | "rejected" | "hired"; fit: number; tier: Tier; daysAgo: number; interview?: { mcq: number; flags?: string[] }; booking?: "invited" | "booked" };
const CANDS: Cand[] = [
  { name: "Arjun Mehta", job: "Senior Backend Engineer", status: "interviewed", fit: 91, tier: "strong", daysAgo: 6, interview: { mcq: 6 } },
  { name: "Sophie Turner", job: "Senior Backend Engineer", status: "interviewed", fit: 78, tier: "good", daysAgo: 5, interview: { mcq: 5, flags: ["tab_hidden"] } },
  { name: "Daniel Kim", job: "Senior Backend Engineer", status: "rejected", fit: 66, tier: "weak", daysAgo: 5, interview: { mcq: 3 } },
  { name: "Rahul Verma", job: "Senior Backend Engineer", status: "invited", fit: 84, tier: "strong", daysAgo: 2, booking: "booked" },
  { name: "Hannah Lee", job: "Senior Backend Engineer", status: "screened", fit: 58, tier: "good", daysAgo: 1 },
  { name: "Mark Johnson", job: "Senior Backend Engineer", status: "rejected", fit: 34, tier: "weak", daysAgo: 3 },
  { name: "Ananya Iyer", job: "Data Analyst", status: "interviewed", fit: 86, tier: "strong", daysAgo: 1, interview: { mcq: 4 } },
  { name: "Oliver Smith", job: "Data Analyst", status: "interviewed", fit: 71, tier: "good", daysAgo: 1, interview: { mcq: 3 } },
  { name: "Chloe Martin", job: "Data Analyst", status: "invited", fit: 79, tier: "good", daysAgo: 1, booking: "invited" },
  { name: "Vikram Rao", job: "Data Analyst", status: "screened", fit: 68, tier: "good", daysAgo: 0 },
  { name: "Lucy Brown", job: "Data Analyst", status: "screened", fit: 44, tier: "weak", daysAgo: 0 },
  { name: "Priya Nair", job: "Customer Success Lead", status: "hired", fit: 88, tier: "strong", daysAgo: 0, interview: { mcq: 0 } },
  { name: "Jack Wilson", job: "Customer Success Lead", status: "interviewed", fit: 69, tier: "weak", daysAgo: 0, interview: { mcq: 0 } },
  { name: "Meera Kapoor", job: "Customer Success Lead", status: "shortlisted", fit: 82, tier: "good", daysAgo: 0 },
  { name: "Ethan Clarke", job: "Customer Success Lead", status: "screened", fit: 63, tier: "good", daysAgo: 0 },
  { name: "Neha Gupta", job: "Accountant", status: "interviewed", fit: 83, tier: "good", daysAgo: 1, interview: { mcq: 4 } },
  { name: "Thomas Wright", job: "Accountant", status: "invited", fit: 76, tier: "good", daysAgo: 1, booking: "invited" },
  { name: "Isabella Davies", job: "Accountant", status: "screened", fit: 52, tier: "weak", daysAgo: 0 },
];

const TIER_SCORE: Record<Tier, number> = { strong: 88, good: 72, weak: 48 };
const email = (n: string) => `${n.toLowerCase().replace(/[^a-z]+/g, ".")}@sample.example`;

async function cvPdf(name: string, job: string, b: Bank, tier: Tier) {
  const pdf = await PDFDocument.create();
  const f = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([595, 842]);
  let y = 780;
  const put = (t: string, size = 11, font = f) => {
    page.drawText(t, { x: 56, y, size, font });
    y -= size + 8;
  };
  const years = tier === "strong" ? 6 : tier === "good" ? 4 : 2;
  const lines = [
    `${job} · ${years} years' experience · London and remote`,
    "",
    "Skills",
    ...(tier === "weak" ? b.matched.slice(0, 1) : b.matched).map((m) => `- ${m}`),
    "",
    "Experience",
    `- ${job}, Brightpay Ltd (${2026 - years}–present)`,
    `- Graduate analyst, Harrow Retail (${2026 - years - 2}–${2026 - years})`,
    "",
    "Education",
    "- BSc, University of Manchester",
  ];
  put(name, 20, bold);
  for (const l of lines) put(l, l === "Skills" || l === "Experience" || l === "Education" ? 13 : 11, ["Skills", "Experience", "Education"].includes(l) ? bold : f);
  return { bytes: await pdf.save(), text: [name, ...lines].join("\n") };
}

async function main() {
  const { data: org } = await sb.from("organizations").select("id").eq("name", ORG).single();
  const { data: jobs } = await sb.from("jobs").select("id, title, shortlist_threshold, published_at, phases(position, kind, name, duration_sec, question_count)").eq("org_id", org!.id);
  const jobBy = new Map((jobs ?? []).map((j) => [j.title, j]));

  // Remove earlier sample records (cascades to sessions, turns, evaluations, reports).
  const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000 });
  for (const u of list.users.filter((x) => x.email?.endsWith("@sample.example"))) {
    const { data: cvs } = await sb.from("cvs").select("file_path").eq("owner_id", u.id);
    if (cvs?.length) await sb.storage.from("cvs").remove(cvs.map((c) => c.file_path));
    await sb.from("usage_events").delete().eq("user_id", u.id);
    await sb.from("interview_sessions").delete().eq("candidate_id", u.id);
    await sb.from("applications").delete().eq("candidate_id", u.id);
    await sb.from("cvs").delete().eq("owner_id", u.id);
    await sb.auth.admin.deleteUser(u.id);
  }

  for (const c of CANDS) {
    const job = jobBy.get(c.job);
    if (!job) throw new Error(`Missing job ${c.job}`);
    const bank = BANKS[c.job];
    const { data: u, error } = await sb.auth.admin.createUser({ email: email(c.name), password: PASSWORD, email_confirm: true, user_metadata: { full_name: c.name, role: "candidate" } });
    if (error) throw error;
    const uid = u.user!.id;
    // Every date sits between the job's posting and now: applied, then booked, then interviewed.
    const pub = new Date(job.published_at ?? Date.now() - 3 * DAY).getTime();
    const span = Math.max(4 * 3600000, Date.now() - pub - 3600000);
    const idx = CANDS.filter((x) => x.job === c.job).indexOf(c);
    const frac = c.interview ? 0.05 + idx * 0.04 : c.booking || c.status === "shortlisted" ? 0.35 + idx * 0.03 : 0.55 + idx * 0.06;
    const applied = new Date(pub + span * Math.min(frac, 0.9));
    const later = (f: number) => new Date(applied.getTime() + (Date.now() - applied.getTime()) * f);
    await sb.from("profiles").update({ full_name: c.name, role: "candidate", email_verified_at: applied.toISOString(), phone: "+447700900000", phone_verified_at: applied.toISOString(), created_at: applied.toISOString() }).eq("id", uid);

    const cv = await cvPdf(c.name, c.job, bank, c.tier);
    const path = `${uid}/sample-${c.name.replace(/\s+/g, "_")}_CV.pdf`;
    await sb.storage.from("cvs").upload(path, cv.bytes, { contentType: "application/pdf", upsert: true });
    const { data: cvRow } = await sb.from("cvs").insert({ owner_id: uid, file_name: `${c.name} CV.pdf`, file_path: path, text: cv.text, is_default: true, created_at: applied.toISOString() }).select("id").single();

    const fitBand = band(c.fit);
    const matched = c.fit >= 65 ? bank.matched : bank.matched.slice(0, 1);
    const gaps = c.fit >= 80 ? bank.gaps.slice(0, 1) : bank.gaps;
    const screening = {
      score: c.fit,
      band: fitBand,
      summary: c.fit >= 80 ? `Strong match for ${c.job}: meets every must-have.` : c.fit >= 65 ? `Good match for ${c.job}, with a few gaps to check.` : c.fit >= 50 ? `Partial match: some must-haves are not shown in the CV.` : `Low match: most must-haves are missing from the CV.`,
      matched,
      gaps,
      suggestions: [],
      requirements: [...bank.matched.map((m) => ({ name: m, status: matched.includes(m) ? "Met" : "Missing", evidence: matched.includes(m) ? `Listed under skills and experience` : "Not mentioned" }))],
    };
    const { data: app } = await sb
      .from("applications")
      .insert({ job_id: job.id, candidate_id: uid, cv_id: cvRow!.id, fit_score: c.fit, fit_band: fitBand, screening, status: c.status, created_at: applied.toISOString() })
      .select("id")
      .single();
    const usage = [{ org_id: org!.id, user_id: uid, service: "llm", provider: "deepseek", model: "deepseek-chat", purpose: "cv.review", units: { input_tokens: 540 + cv.text.length / 4, cached_tokens: 0, output_tokens: 700 }, cost_usd: 0.00092, created_at: applied.toISOString() }];

    if (c.booking) {
      await sb.from("bookings").insert({ application_id: app!.id, provider: "calcom", status: c.booking, starts_at: c.booking === "booked" ? new Date(Date.now() + 2 * DAY).toISOString() : null, created_at: later(0.3).toISOString() });
    }

    if (c.interview) {
      const phases = [...job.phases].sort((a, b) => a.position - b.position);
      const start = later(0.5);
      let t = start.getTime();
      const turns: { phase_position: number; role: string; content: string; created_at: string }[] = [];
      const evals: { phase_position: number; score: number; rubric_level: number; evidence: { quote: string; note?: string }[]; feedback: string }[] = [];
      const jitter = (n: number) => Math.max(0, Math.min(100, n + ((c.name.length * 7 + n) % 9) - 4));
      for (const p of phases) {
        if (p.kind === "mcq") {
          const items = bank.mcq.slice(0, Math.max(1, Math.min(bank.mcq.length, p.question_count)));
          const total = items.length;
          const correct = Math.min(total, c.interview.mcq);
          const stepM = (p.duration_sec * 850) / (2 * items.length);
          items.forEach((it, i) => {
            turns.push({ phase_position: p.position, role: "interviewer", content: `${it.q} ${it.options.map((o, k) => `${"ABCD"[k]}) ${o}`).join("  ")}`, created_at: new Date((t += stepM)).toISOString() });
            const pick = i < correct ? it.answer : (it.answer + 1) % it.options.length;
            turns.push({ phase_position: p.position, role: "candidate", content: `${"ABCD"[pick]}) ${it.options[pick]}`, created_at: new Date((t += stepM)).toISOString() });
          });
          const s = Math.round((correct / total) * 100);
          const wrong = items.slice(correct, correct + 2);
          evals.push({ phase_position: p.position, score: s, rubric_level: s >= 85 ? 4 : s >= 65 ? 3 : s >= 45 ? 2 : 1, evidence: wrong.map((w) => ({ quote: w.q, note: `Correct answer: ${w.options[w.answer]}` })), feedback: `${correct} of ${total} correct` });
          continue;
        }
        const qas = bank.phases[p.name] ?? [];
        const stepC = (p.duration_sec * 850) / Math.max(1, 2 * qas.length);
        for (const qa of qas) {
          turns.push({ phase_position: p.position, role: "interviewer", content: qa.q, created_at: new Date((t += stepC * 0.3)).toISOString() });
          turns.push({ phase_position: p.position, role: "candidate", content: qa.a[c.tier], created_at: new Date((t += stepC * 1.7)).toISOString() });
        }
        const s = p.name === "Wrap-up" ? jitter(TIER_SCORE[c.tier] + 4) : jitter(TIER_SCORE[c.tier]);
        const first = qas[0]?.a[c.tier] ?? "";
        const quote = first.split(/(?<=\.)\s/)[0];
        evals.push({
          phase_position: p.position,
          score: s,
          rubric_level: s >= 85 ? 4 : s >= 65 ? 3 : s >= 45 ? 2 : 1,
          evidence: quote ? [{ quote, note: c.tier === "strong" ? "Specific example with a measured result" : c.tier === "good" ? "Relevant, but light on detail and results" : "General answer without a concrete example" }] : [],
          feedback:
            c.tier === "strong"
              ? `Clear, specific answers with real results. Meets the bar for ${p.name.toLowerCase()}.`
              : c.tier === "good"
                ? `Solid answers that cover the basics; more detail on results would lift the score.`
                : `Answers stayed general; the interview did not show enough depth here.`,
        });
      }
      const end = new Date(t + 60000);
      const weight = phases.reduce((n, p) => n + p.duration_sec, 0) || 1;
      const overall = Math.round(phases.reduce((n, p) => n + (evals.find((e) => e.phase_position === p.position)?.score ?? 0) * p.duration_sec, 0) / weight);
      const runs = Object.fromEntries(phases.map((p) => [String(p.position), { status: "done" }]));
      const { data: sess } = await sb
        .from("interview_sessions")
        .insert({ kind: "live", job_id: job.id, candidate_id: uid, application_id: app!.id, status: "completed", current_phase: phases.length - 1, phase_state: { phases: runs }, proctoring_verified_at: start.toISOString(), started_at: start.toISOString(), ended_at: end.toISOString(), created_at: start.toISOString() })
        .select("id")
        .single();
      await sb.from("session_turns").insert(turns.map((x) => ({ ...x, session_id: sess!.id })));
      await sb.from("evaluations").insert(evals.map((e) => ({ ...e, session_id: sess!.id, created_at: end.toISOString() })));
      const flags = c.interview.flags ?? [];
      if (flags.length) await sb.from("proctor_events").insert(flags.map((k) => ({ session_id: sess!.id, kind: k, detail: { seconds: 8 }, at: new Date(start.getTime() + 9 * MIN).toISOString() })));

      const b = band(overall);
      const sorted = [...evals].filter((e) => e.evidence.length && !bank.mcq.length ? true : e.evidence.length).sort((a, z) => z.score - a.score);
      const conv = evals.filter((e) => !phases.find((p) => p.position === e.phase_position && p.kind === "mcq"));
      const strengths = conv.filter((e) => e.score >= 70).slice(0, 3).map((e) => ({ title: `${phases.find((p) => p.position === e.phase_position)!.name}: ${e.evidence[0]?.note ?? "clear answers"}`, quote: e.evidence[0]?.quote ?? "" }));
      const gapsQ = conv.filter((e) => e.score < 70).slice(0, 3).map((e) => ({ title: `${phases.find((p) => p.position === e.phase_position)!.name}: needs more depth`, quote: e.evidence[0]?.quote ?? "" }));
      if (!gapsQ.length && sorted.length) gapsQ.push({ title: "Could quantify results more often", quote: sorted[sorted.length - 1].evidence[0]?.quote ?? "" });
      const weakest = conv.sort((a, z) => a.score - z.score)[0];
      const weakPhase = phases.find((p) => p.position === weakest?.phase_position);
      const weakQ = weakPhase ? bank.phases[weakPhase.name]?.[0] : undefined;
      const recommendation =
        overall >= job.shortlist_threshold
          ? `Recommended for the next round: ${b.toLowerCase()} result across the interview, with specific evidence for the key skills.`
          : `Below your bar of ${job.shortlist_threshold}: the answers did not show enough depth for this role.`;
      const phaseSummaries = phases.map((p) => {
        const e = evals.find((x) => x.phase_position === p.position);
        return { position: p.position, name: p.name, kind: p.kind, score: e?.score ?? null, feedback: e?.feedback ?? "", note: p.kind === "mcq" ? e?.feedback : undefined, status: "Completed" };
      });
      await sb.from("reports").insert({
        session_id: sess!.id,
        overall_score: overall,
        band: b,
        recommendation,
        summary: overall >= 70 ? "You gave clear, specific answers. Keep backing up your points with numbers." : "You covered the basics. Use a real example with a result for each answer next time.",
        phase_summaries: phaseSummaries,
        strengths: strengths.map((s) => s.title),
        risks: gapsQ.map((s) => s.title),
        next_steps: overall >= job.shortlist_threshold ? "Invite to a final interview with the hiring manager and check references." : "No further rounds suggested; a person should review before deciding.",
        integrity: { proctored: true, verified_at: start.toISOString(), counts: Object.fromEntries(flags.map((k) => [k, 1])), flags: flags.length, connection_drops: 0, connection_drop_seconds: 0, note: flags.length ? `${flags.length} integrity flag for a person to review. Flags never reject a candidate.` : "No integrity flags.", connection_note: null },
        details: {
          strengths,
          gaps: gapsQ,
          model_answer: weakQ ? { question: weakQ.q, parts: [{ label: "Situation", text: "Set the scene in one sentence: the team, the system or the client." }, { label: "Action", text: weakQ.a.strong }, { label: "Result", text: "Finish with the measured outcome and what you learned." }] } : null,
        },
        created_at: new Date(end.getTime() + 2 * MIN).toISOString(),
      });
      const n = turns.filter((x) => x.role === "candidate").length;
      usage.push(
        { org_id: org!.id, user_id: uid, service: "llm", provider: "deepseek", model: "deepseek-chat", purpose: "interviewer.next", units: { input_tokens: 2400 * n, cached_tokens: 1800 * n, output_tokens: 160 * n }, cost_usd: Number((0.00045 * n).toFixed(6)), created_at: end.toISOString() },
        { org_id: org!.id, user_id: uid, service: "llm", provider: "deepseek", model: "deepseek-chat", purpose: "evaluator.phase", units: { input_tokens: 3000 * phases.length, cached_tokens: 0, output_tokens: 300 * phases.length }, cost_usd: Number((0.0011 * phases.length).toFixed(6)), created_at: end.toISOString() },
        { org_id: org!.id, user_id: uid, service: "llm", provider: "deepseek", model: "deepseek-chat", purpose: "reporter.final", units: { input_tokens: 4200, cached_tokens: 0, output_tokens: 900 }, cost_usd: 0.00215, created_at: end.toISOString() },
      );
      for (const u2 of usage) (u2 as { session_id?: string }).session_id = sess!.id;
      usage[0] = { ...usage[0], session_id: undefined } as (typeof usage)[number];
      console.log(`${c.name.padEnd(16)} ${c.job.padEnd(24)} ${c.status.padEnd(12)} fit ${c.fit}  interview ${overall} ${b}`);
    } else {
      console.log(`${c.name.padEnd(16)} ${c.job.padEnd(24)} ${c.status.padEnd(12)} fit ${c.fit}`);
    }
    const { error: ue } = await sb.from("usage_events").insert(usage.map((x) => ({ ...x, units: x.units })));
    if (ue) throw ue;
  }
  console.log(`Done. ${CANDS.length} sample candidates on ${ORG}. Password: ${PASSWORD}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
