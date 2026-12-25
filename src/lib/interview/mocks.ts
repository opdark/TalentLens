// Realistic local stand-ins for the AI agents (used when no AI key is configured).
// Domain-aware: built from the job title, domain, key terms and must-haves, and varied per candidate.
import type { McqItem } from "./types";

export type MockJob = { title: string; domain: string; key_terms: string[]; must_haves: string[]; must_verify: string[]; persona: string | null };
export type MockPhase = { name: string; kind: string; competency: string; position: number };

/** Small deterministic RNG so each session gets its own (stable) mix of questions. */
export function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, xs: T[]): T => xs[Math.floor(r() * xs.length) % xs.length];
function shuffle<T>(r: () => number, xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function themeOf(p: MockPhase): "background" | "depth" | "team" | "lead" | "wrap" | "video" {
  const n = `${p.name} ${p.competency}`.toLowerCase();
  if (p.kind === "video") return "video";
  if (/wrap|closing|your questions/.test(n)) return "wrap";
  if (/background|experience and motivation|motivation/.test(n)) return "background";
  if (/lead/.test(n)) return "lead";
  if (/team|working with/.test(n)) return "team";
  return "depth";
}

function topics(job: MockJob): string[] {
  const t = [...job.key_terms, ...job.must_haves].map((x) => x.trim()).filter(Boolean);
  return t.length ? t : [job.domain.toLowerCase() + " work"];
}

/** Opening line or a new main question for a phase. */
export function mockQuestion(o: { job: MockJob; orgName: string; phase: MockPhase; q: number; firstName: string; seed: string; first: boolean; brief?: string | null }): string {
  const r = rng(`${o.seed}:${o.phase.position}:${o.q}`);
  const th = themeOf(o.phase);
  const tps = shuffle(rng(`${o.seed}:topics`), topics(o.job));
  const topic = tps[(o.q + o.phase.position) % tps.length];
  const lead = o.first && o.phase.position === 0 ? `Hi ${o.firstName}, thanks for joining. I'll be your interviewer for the ${o.job.title} role at ${o.orgName}. ` : o.q === 0 ? pick(r, ["Let's move on. ", "Thanks. Next part. ", "Good. Let's continue. "]) : pick(r, ["Thanks. ", "Got it. ", "That's helpful. ", "Okay. "]);
  const bank: Record<typeof th, string[]> = {
    background: [
      `To start, tell me about your path so far and what draws you to this ${o.job.title} role.`,
      `Which part of your experience fits ${lc(topic)} best? Give me one real example.`,
      `What is one piece of work you are proud of, and what was your part in it?`,
      `Why this role, and why now?`,
    ],
    depth: [
      `Let's talk about ${lc(topic)}. Walk me through a time you handled it in real work. What did you do?`,
      `What is a common mistake people make with ${lc(topic)}, and how do you avoid it?`,
      `Imagine ${lc(topic)} goes wrong on a busy day. What are your first three steps?`,
      `How would you explain ${lc(topic)} to a new colleague in your first week together?`,
      `Tell me about a hard decision you made about ${lc(topic)}. What did you weigh up?`,
    ],
    team: [
      `Tell me about a time you disagreed with a colleague about how to do the work. What happened?`,
      `Describe a time a teammate was struggling. What did you do?`,
      `How do you keep others updated when plans change at short notice?`,
    ],
    lead: [
      `Tell me about a time you had to give hard feedback to someone on your team. How did it go?`,
      `Describe a decision you made that not everyone agreed with. How did you bring people along?`,
      `How do you help a new team member get up to speed quickly?`,
    ],
    wrap: [`We are nearly done. What questions do you have for me about the role or the team?`],
    video: o.brief
      ? [
          `Based on the scenario you just saw, what would you do first, and why?`,
          `Who would you tell about this, and what exactly would you say to them?`,
          `What could have prevented this situation? What would you change afterwards?`,
        ]
      : [`What would you do first in that situation, and why?`],
  };
  const list = bank[th];
  const base = th === "wrap" || th === "video" ? list[o.q % list.length] : list[(o.q + Math.floor(r() * list.length)) % list.length];
  return (lead + base).trim();
}

/** A follow-up built from what the candidate just said. */
export function mockFollowUp(o: { job: MockJob; answer: string; seed: string; n: number }): string {
  const r = rng(`${o.seed}:f:${o.n}:${o.answer.length}`);
  const words = o.answer.trim().split(/\s+/).filter(Boolean);
  if (words.length < 12) return pick(r, ["Could you give me a specific example? What did you do, and what was the result?", "Can you say a bit more? Take me through one real case."]);
  const hit = topics(o.job).find((t) => o.answer.toLowerCase().includes(t.toLowerCase()));
  const phrase = hit ?? phraseFrom(o.answer);
  return pick(r, [
    `You mentioned ${phrase}. What was the outcome, and how did you know it worked?`,
    `Why did you choose that approach over the other options?`,
    `Looking back, what would you do differently next time?`,
    `You mentioned ${phrase}. What was the hardest part of that for you?`,
  ]);
}

function phraseFrom(answer: string): string {
  const sentence = answer.split(/[.!?]/).map((s) => s.trim()).filter(Boolean)[0] ?? answer;
  const w = sentence.split(/\s+/).filter((x) => x.length > 2);
  const idx = w.reduce((best, x, i) => (x.length > w[best].length ? i : best), 0);
  const chunk = w.slice(Math.max(0, idx - 1), idx + 2).join(" ").replace(/[,;:"']/g, "");
  return `"${chunk.toLowerCase()}"`;
}

export function mockClosing(firstName: string): string {
  return `Thank you, ${firstName}. That's the end of the interview. Your answers are saved.`;
}

export function mockTransitionLine(o: { firstName: string; nextName: string; nextKind: string }): string {
  if (o.nextKind === "mcq") return `Thanks, ${o.firstName}. Next, a quick knowledge check. I'll read each question aloud.`;
  if (o.nextKind === "video") return `Thanks, ${o.firstName}. Next, a short scenario from the role. Then a few questions about it.`;
  return `Thanks, ${o.firstName}. Next, let's talk about ${o.nextName.toLowerCase()}.`;
}

/* ---------- multiple choice ---------- */
type Raw = [string, string, string[]]; // question, correct, wrong[]
const BANK: Record<string, Raw[]> = {
  Technology: [
    ["Two requests try to charge the same order at the same moment. What best stops a double charge?", "An idempotency key checked before the charge", ["Retrying the request faster", "A bigger database server", "Logging both requests"]],
    ["Which practice makes a production incident easiest to learn from?", "A blameless review with a timeline and actions", ["Finding the person who caused it", "Closing the ticket quickly", "Restarting all services"]],
    ["A query is slow on a large table filtered by customer. What is the best first step?", "Check the query plan and add a suitable index", ["Add more memory", "Cache every page", "Rewrite the app in another language"]],
    ["What is the main benefit of an append-only ledger for balances?", "Every change is kept, so balances can be rebuilt and audited", ["It uses less storage", "It never needs backups", "It removes the need for tests"]],
    ["A new release raises errors for 5% of users. What should happen first?", "Roll back or switch off the change, then investigate", ["Wait to see if it settles", "Ask users to clear their cache", "Ship another release on top"]],
    ["Which is the safest way to store user passwords?", "A slow salted hash such as bcrypt or Argon2", ["Encrypted with one shared key", "Plain text in a private table", "Base64 encoded"]],
  ],
  Healthcare: [
    ["A patient's early warning score rises sharply. What should you do first?", "Assess the patient and escalate following the protocol", ["Record it and check again next shift", "Wait for the doctor's round", "Give extra fluids without review"]],
    ["What is the most effective single step to prevent cross-infection?", "Hand hygiene before and after patient contact", ["Wearing a mask at all times", "Opening the windows", "Using gloves for every task"]],
    ["Two patients have similar names on the same ward. What reduces the risk of error?", "Check two identifiers before every procedure", ["Use bed numbers only", "Ask the patient to remember", "Put them in the same bay"]],
    ["A quality control result is out of range. What do you do with patient results?", "Hold them, find the cause and rerun the control", ["Release them with a note", "Rerun only the patient samples", "Ignore one result out of range"]],
    ["Which sign most suggests sepsis in an adult?", "New confusion with fast breathing and low blood pressure", ["A mild headache", "A slow, steady pulse", "Normal temperature and alert"]],
    ["You are unsure about a medicine dose on a chart. What is the right action?", "Stop and check with the prescriber or pharmacist", ["Give half the dose", "Give it and check later", "Ask the patient"]],
  ],
  Finance: [
    ["Bank and ledger balances differ at month end. What is the first step?", "Reconcile item by item to find the difference", ["Post an adjustment for the difference", "Wait for next month", "Change the bank balance"]],
    ["Under accrual accounting, when is revenue usually recognised?", "When it is earned, not when cash arrives", ["Only when cash is received", "When the invoice is paid in full", "At the end of the year"]],
    ["Which control best reduces payment fraud?", "Two people approve payments above a limit", ["One trusted person approves all", "Paying only on Fridays", "Keeping invoices in email"]],
    ["A supplier asks to change bank details by email. What should you do?", "Verify by phone using a number you already hold", ["Update it straight away", "Reply to the email to confirm", "Pay half to each account"]],
    ["What does a cash flow forecast mainly help with?", "Seeing when money will be short or spare", ["Calculating tax owed", "Valuing the company", "Recording past sales"]],
  ],
  Logistics: [
    ["A container is held at the port past its free days. What cost builds up?", "Demurrage", ["Insurance excess", "Import duty", "Freight discount"]],
    ["Which document proves the carrier received the goods and sets who can collect them?", "The bill of lading", ["The packing list", "The purchase order", "The delivery note"]],
    ["A shipment will miss the vessel. What should you do first?", "Tell the customer early and agree a new plan", ["Wait to see if it is delayed too", "Send it by air without approval", "Cancel the order"]],
    ["What best reduces errors in customs declarations?", "Checking HS codes and values against the documents", ["Declaring a lower value", "Using last month's form", "Leaving fields blank"]],
    ["Which measure shows on-time delivery performance?", "Deliveries on time divided by total deliveries", ["Trucks in the fleet", "Fuel used per day", "Orders received"]],
  ],
  Agriculture: [
    ["Before applying fertiliser, what gives the best guide to how much is needed?", "A soil test", ["Last year's amount", "The neighbour's field", "The colour of the sky"]],
    ["What is the main aim of integrated pest management?", "Combine methods and use chemicals only when needed", ["Spray every week", "Remove all insects", "Plant one crop only"]],
    ["Cocoa pods show black rot after heavy rain. What helps most?", "Remove infected pods and improve airflow", ["Water the trees more", "Harvest everything at once", "Add more shade"]],
    ["Why rotate crops on the same land?", "To protect soil health and break pest cycles", ["To use more seed", "To make harvesting faster", "To avoid weeding"]],
    ["An outgrower's yield drops sharply. What is the best first step?", "Visit the farm and check soil, pests and practices", ["Cancel their contract", "Send more seed", "Lower the price paid"]],
  ],
  Sales: [
    ["A distributor's orders fall for two months. What should you do first?", "Meet them to understand why, using the sales data", ["Cut their credit straight away", "Offer a big discount", "Replace them"]],
    ["What makes a sales target most useful?", "It is specific, measurable and has a date", ["It is as high as possible", "It changes every week", "It is only known by the manager"]],
    ["A customer says your price is too high. What is the best response?", "Ask questions to understand the value they need", ["Drop the price at once", "End the call", "Criticise the competitor"]],
    ["Which number best shows how well a route performs?", "Sales per outlet visited", ["Kilometres driven", "Number of calls made", "Hours worked"]],
    ["What is the purpose of trade marketing?", "Help products sell through shops and distributors", ["Advertise on TV only", "Train the finance team", "Set factory prices"]],
  ],
  Business: [
    ["A key customer is unhappy with onboarding. What should you do first?", "Listen, agree the problem and set a clear next step", ["Send them the user guide", "Pass it to another team", "Offer a refund straight away"]],
    ["What does a falling NPS score most likely suggest?", "Fewer customers would recommend you", ["Revenue is rising", "Costs are falling", "More staff are needed"]],
    ["Which is the best early sign that an account may churn?", "Usage drops and they stop replying", ["They ask for an invoice", "They add a new user", "They attend a webinar"]],
    ["What makes a good meeting with a customer?", "A clear goal, an agenda and agreed actions", ["As many attendees as possible", "No notes, to save time", "Only talking about price"]],
    ["Two priorities clash and both are urgent. What should you do?", "Agree the order with your manager and tell those affected", ["Do both halfway", "Pick the easier one", "Wait until one goes away"]],
  ],
};

function genericMcqs(job: MockJob): Raw[] {
  const t = topics(job);
  return t.slice(0, 6).map((x, i) => {
    const forms: Raw[] = [
      [`A ${lc(x)} task is running late and your manager is away. What is the best first step?`, "Tell the people affected and agree a new plan", ["Wait for your manager to return", "Hide the delay and work overtime", "Hand it to a colleague without telling anyone"]],
      [`You notice a mistake in ${lc(x)} work done by a colleague. What do you do?`, "Raise it with them privately and help fix it", ["Ignore it", "Report them straight away", "Fix it without telling anyone"]],
      [`What is the best way to get better at ${lc(x)}?`, "Practise, ask for feedback and learn from results", ["Avoid tasks that use it", "Only read about it", "Wait for formal training"]],
    ];
    return forms[i % forms.length];
  });
}

export function mockMcqs(o: { job: MockJob; count: number; seed: string }): McqItem[] {
  const r = rng(`${o.seed}:mcq`);
  const pool = shuffle(r, [...(BANK[o.job.domain] ?? []), ...genericMcqs(o.job)]);
  const out: McqItem[] = [];
  for (let i = 0; i < Math.min(o.count, pool.length); i++) {
    const [q, right, wrong] = pool[i];
    const options = shuffle(r, [right, ...wrong.slice(0, 3)]);
    out.push({ q, options, answer: options.indexOf(right) });
  }
  return out;
}

/* ---------- video scenario ---------- */
export function mockScenario(o: { job: MockJob; orgName: string }): string {
  const t = topics(o.job);
  const a = t[0];
  const b = t[1] ?? t[0];
  const byDomain: Record<string, string> = {
    Technology: `It is the 9:05 stand-up at ${o.orgName}. Payments are failing for 4% of customers in one region. The on-call engineer is new and unsure. Support has 40 open tickets, and the product manager wants an update for merchants in 15 minutes. The last change to ${lc(a)} went out last night.`,
    Healthcare: `It is 2 a.m. on a busy ward. A patient's breathing is getting faster and they seem confused. The doctor on call is in theatre for the next 30 minutes. A family member is asking you questions, and a new colleague needs help with ${lc(a)}.`,
    Finance: `It is the last day of the month-end close. The bank balance and the ledger differ by 18,400. The finance director wants the numbers by 5 p.m., and a supplier has just emailed asking to change their bank details for an urgent payment.`,
    Logistics: `A container of medical supplies is held at the port. Its free days end tomorrow, and the customs entry has a wrong HS code. The customer calls asking for a delivery date, and the truck you booked is now needed for another job.`,
    Agriculture: `After two weeks of heavy rain, several outgrower farms report black pods and falling yields. The buyer wants a harvest forecast by Friday, and two field officers disagree on whether to spray now or wait.`,
    Sales: `Your biggest distributor has missed two orders in a row. A competitor is offering shops a lower price, your monthly target is due in ten days, and a key sales rep has just resigned.`,
    Business: `A large customer has had a poor start with your product. Their manager has emailed your CEO, the renewal is in six weeks, and your team is already stretched with three new accounts.`,
  };
  return byDomain[o.job.domain] ?? `It is a busy Monday at ${o.orgName}. A key ${lc(a)} task is behind schedule, a customer is unhappy about ${lc(b)}, and two team members disagree on what to do first. Your manager is away and asks you to take charge.`;
}

/* ---------- scoring ---------- */
export function mockScore(o: { answers: string[]; job: MockJob; skipped: number }): { score: number; level: number; evidence: string[]; feedback: string } {
  const answers = o.answers.filter((a) => a.trim());
  if (!answers.length) return { score: 20, level: 1, evidence: [], feedback: "No answers were given in this section." };
  const words = answers.map((a) => a.split(/\s+/).length);
  const avg = words.reduce((x, y) => x + y, 0) / words.length;
  const text = answers.join(" ").toLowerCase();
  const terms = topics(o.job).filter((t) => text.includes(t.toLowerCase())).length;
  let s = 42 + Math.min(avg, 80) / 80 * 26 + Math.min(terms, 3) * 5;
  if (/\d/.test(text)) s += 5;
  if (/\b(i|we) (led|built|fixed|decided|changed|cut|improved|reduced|made|set up|trained)\b/.test(text)) s += 6;
  s -= o.skipped * 8;
  const score = Math.max(15, Math.min(94, Math.round(s)));
  const level = score >= 80 ? 4 : score >= 65 ? 3 : score >= 50 ? 2 : 1;
  const evidence = [...answers]
    .sort((a, b) => b.length - a.length)
    .slice(0, 2)
    .map((a) => {
      const first = a.split(/(?<=[.!?])\s/)[0] ?? a;
      return first.length > 140 ? first.slice(0, 137) + "…" : first;
    });
  const feedback =
    level >= 4
      ? "Clear, specific answers with real results."
      : level === 3
        ? "Good examples. Add numbers and outcomes to make them stronger."
        : level === 2
          ? "Some useful points. Use one real example and say what you did and what happened."
          : "Answers were short or general. Pick a real situation and walk through it step by step.";
  return { score, level, evidence, feedback };
}
