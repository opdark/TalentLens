/**
 * Demo data: accounts for every role, three organisations across sectors, and open jobs
 * with interview designs. Idempotent-ish: run after `supabase db reset`.
 *   npm run seed
 * Demo password for every account: TalentLens!2026
 */
import { createClient } from "@supabase/supabase-js";
import { defaultPhases, type Level, type PhasePlan } from "../src/lib/phases";

// Role-specific interview plans, so demo jobs differ like real employer designs do.
// [kind, name, competency, minutes, live level, questions]
type Row = [PhasePlan["kind"], string, string, number, Level, number];
const PLANS: Record<string, Row[]> = {
  "Registered Nurse, ICU": [
    ["conversation", "Background", "ICU experience and motivation", 4, "intermediate", 2],
    ["conversation", "Clinical judgement", "Recognising and acting on deterioration", 8, "advanced", 3],
    ["mcq", "Patient safety", "Medication and infection safety facts", 4, "intermediate", 6],
    ["video", "Bedside scenario", "Handling a crashing patient", 6, "advanced", 2],
    ["conversation", "Wrap-up", "Questions and closing", 2, "foundation", 1],
  ],
  "Medical Laboratory Scientist": [
    ["conversation", "Lab background", "Bench experience", 4, "intermediate", 2],
    ["mcq", "Quality control", "QC rules and test accuracy", 6, "intermediate", 8],
    ["conversation", "Problem solving", "Handling a failed run", 7, "advanced", 3],
    ["conversation", "Wrap-up", "Questions and closing", 2, "foundation", 1],
  ],
  "Senior Backend Engineer": [
    ["conversation", "Background", "Systems you have owned", 5, "intermediate", 2],
    ["conversation", "System design", "Designing an idempotent payment ledger", 12, "expert", 3],
    ["mcq", "Databases", "PostgreSQL and consistency", 5, "advanced", 6],
    ["video", "Incident scenario", "Leading through a production outage", 6, "advanced", 2],
    ["conversation", "Leadership", "Mentoring and code review", 5, "advanced", 2],
    ["conversation", "Wrap-up", "Questions and closing", 2, "foundation", 1],
  ],
  "Customer Success Lead": [
    ["conversation", "Background", "Accounts you have grown", 4, "intermediate", 2],
    ["video", "Unhappy client", "Saving an account at risk", 6, "advanced", 2],
    ["conversation", "Team leadership", "Coaching a success team", 6, "advanced", 2],
    ["conversation", "Wrap-up", "Questions and closing", 2, "foundation", 1],
  ],
  "Data Analyst": [
    ["conversation", "Background", "Analysis you have done", 4, "foundation", 2],
    ["mcq", "SQL basics", "Joins, grouping and filters", 6, "intermediate", 8],
    ["conversation", "Telling the story", "Turning numbers into a decision", 6, "intermediate", 2],
    ["conversation", "Wrap-up", "Questions and closing", 2, "foundation", 1],
  ],
  "Logistics Coordinator": [
    ["conversation", "Background", "Port and shipping experience", 4, "intermediate", 2],
    ["mcq", "Shipping documents", "Bills of lading and customs steps", 5, "intermediate", 6],
    ["video", "Delayed container", "Handling demurrage and a late vessel", 6, "advanced", 2],
    ["conversation", "Wrap-up", "Questions and closing", 2, "foundation", 1],
  ],
  "Farm Operations Manager": [
    ["conversation", "Background", "Farms you have run", 5, "intermediate", 2],
    ["conversation", "Crop planning", "Planning a season for yield", 8, "advanced", 3],
    ["video", "Dry season", "Protecting the crop when rain is late", 6, "advanced", 2],
    ["conversation", "Leading people", "Managing 80 farm staff", 6, "advanced", 2],
    ["conversation", "Wrap-up", "Questions and closing", 2, "foundation", 1],
  ],
  Agronomist: [
    ["conversation", "Background", "Field experience", 4, "intermediate", 2],
    ["mcq", "Soil and crops", "Soil tests and fertiliser use", 5, "intermediate", 6],
    ["conversation", "Advising farmers", "Explaining advice to outgrowers", 6, "intermediate", 2],
    ["conversation", "Wrap-up", "Questions and closing", 2, "foundation", 1],
  ],
  "Regional Sales Manager (FMCG)": [
    ["conversation", "Track record", "Targets you have hit", 5, "intermediate", 2],
    ["video", "Price objection", "Holding price with a big distributor", 6, "advanced", 2],
    ["conversation", "Route to market", "Growing distributor coverage", 7, "advanced", 3],
    ["conversation", "Wrap-up", "Questions and closing", 2, "foundation", 1],
  ],
};
const planFor = (title: string): PhasePlan[] | null =>
  PLANS[title]?.map(([kind, name, competency, min, live_level, question_count], position) => ({
    position,
    kind,
    name,
    competency,
    duration_sec: min * 60,
    live_level,
    follow_ups: kind === "mcq" ? 0 : name === "Wrap-up" ? 0 : 2,
    question_count,
    rubric: [
      { score: 1, label: "Limited", descriptor: `Little evidence of ${competency.toLowerCase()}.` },
      { score: 2, label: "Developing", descriptor: `Some evidence of ${competency.toLowerCase()}, with gaps.` },
      { score: 3, label: "Strong", descriptor: `Clear, specific evidence of ${competency.toLowerCase()}.` },
      { score: 4, label: "Exceptional", descriptor: `Deep, well-reasoned evidence of ${competency.toLowerCase()}, with results.` },
    ],
  })) ?? null;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const sb = createClient(url, key, { auth: { persistSession: false } });
const PASSWORD = "TalentLens!2026";

async function user(email: string, full_name: string, role: "candidate" | "employer" | "platform_admin", phoneVerified = true) {
  const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000 });
  let u = list.users.find((x) => x.email === email);
  if (!u) {
    const { data, error } = await sb.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name, role: role === "platform_admin" ? "candidate" : role },
    });
    if (error) throw error;
    u = data.user!;
  }
  await sb
    .from("profiles")
    .update({
      full_name,
      role,
      email_verified_at: new Date().toISOString(),
      phone: phoneVerified ? "+233200000000" : null,
      phone_verified_at: phoneVerified ? new Date().toISOString() : null,
    })
    .eq("id", u.id);
  return u.id;
}

const day = 86400000;
const iso = (d: number) => new Date(Date.now() + d * day).toISOString();

type J = { title: string; domain: string; seniority: string; location: string; work_mode: "onsite" | "remote" | "hybrid"; persona: string; summary: string; must: string[]; nice: string[]; terms: string[]; verify: string[]; posted: number; closes: number; practice: boolean };

const ORGS: { name: string; industry: string; about: string; email: string; owner: string; jobs: J[] }[] = [
  {
    name: "Brightwater Health",
    industry: "Healthcare",
    about: "A hospital group running three teaching hospitals and twelve clinics in Greater London.",
    email: "hr@brightwaterhealth.example",
    owner: "Sarah Thompson",
    jobs: [
      { title: "Registered Nurse, ICU", domain: "Healthcare", seniority: "Mid-level", location: "London", work_mode: "onsite", persona: "Senior ICU nurse manager", summary: "Care for critically ill adults in a 20-bed ICU.", must: ["Nursing licence", "BLS", "ICU experience"], nice: ["ACLS", "Ventilator care"], terms: ["Critical care", "Ventilators", "Sepsis"], verify: ["Nursing licence"], posted: -1, closes: 2, practice: true },
      { title: "Medical Laboratory Scientist", domain: "Healthcare", seniority: "Mid-level", location: "London", work_mode: "onsite", persona: "Laboratory quality lead", summary: "Run haematology and microbiology tests to strict quality standards.", must: ["Lab science degree", "QC routines"], nice: ["ISO 15189"], terms: ["Haematology", "Microbiology", "QC"], verify: ["Professional registration"], posted: -4, closes: 12, practice: true },
      { title: "Pharmacist", domain: "Healthcare", seniority: "Senior", location: "Manchester", work_mode: "onsite", persona: "Chief pharmacist", summary: "Lead a hospital pharmacy team and medicine safety.", must: ["Pharmacy licence", "Dispensing"], nice: ["Team leadership"], terms: ["Dispensing", "Medicine safety"], verify: ["Pharmacy licence"], posted: -6, closes: 20, practice: false },
    ],
  },
  {
    name: "Northwind Payments",
    industry: "Technology",
    about: "A payments company moving money for 2 million people across the UK and India.",
    email: "hiring@northwind.example",
    owner: "Michael Reed",
    jobs: [
      { title: "Senior Backend Engineer", domain: "Technology", seniority: "Senior", location: "London · Hybrid", work_mode: "hybrid", persona: "Senior backend engineer, payments", summary: "Own payment ledger services end to end and mentor two engineers.", must: ["Go or Java", "PostgreSQL", "Distributed systems"], nice: ["Kafka", "Kubernetes"], terms: ["Ledger", "Idempotency", "Reconciliation", "Mobile money"], verify: ["On-call experience"], posted: -3, closes: 18, practice: true },
      { title: "Customer Success Lead", domain: "Business", seniority: "Lead", location: "Remote", work_mode: "remote", persona: "Head of customer success", summary: "Keep merchants successful and growing.", must: ["Account management", "Churn reduction"], nice: ["Fintech"], terms: ["Onboarding", "NPS", "Renewals"], verify: [], posted: 0, closes: 25, practice: true },
      { title: "Accountant", domain: "Finance", seniority: "Mid-level", location: "London", work_mode: "onsite", persona: "Finance controller", summary: "Monthly close, reconciliations and reporting.", must: ["ACCA or CPA", "IFRS"], nice: ["Payments industry"], terms: ["Month-end close", "Reconciliation", "IFRS"], verify: ["ACCA or CPA membership"], posted: -2, closes: 14, practice: false },
      { title: "Data Analyst", domain: "Technology", seniority: "Graduate", location: "Remote", work_mode: "remote", persona: "Analytics lead", summary: "Turn payment data into weekly insights.", must: ["SQL", "Dashboards"], nice: ["Python"], terms: ["SQL", "Power BI", "Reporting"], verify: [], posted: 0, closes: 17, practice: true },
    ],
  },
  {
    name: "Harbourline Freight",
    industry: "Logistics",
    about: "Freight forwarding and agribusiness supply chains between Europe and India.",
    email: "jobs@harbourline.example",
    owner: "Daniel Hughes",
    jobs: [
      { title: "Logistics Coordinator", domain: "Logistics", seniority: "Mid-level", location: "Felixstowe Port", work_mode: "onsite", persona: "Port operations manager", summary: "Coordinate container moves and customs paperwork.", must: ["Customs clearance", "Shipping documents"], nice: ["UK customs (CDS)"], terms: ["Bill of lading", "Demurrage", "Customs"], verify: [], posted: -2, closes: 4, practice: true },
      { title: "Fleet Supervisor", domain: "Transport", seniority: "Senior", location: "Birmingham", work_mode: "onsite", persona: "Fleet operations director", summary: "Run a fleet of 60 trucks safely and on time.", must: ["Fleet maintenance", "Driver safety"], nice: ["Telematics"], terms: ["Route planning", "Preventive maintenance"], verify: ["Driving licence class C"], posted: 0, closes: 18, practice: false },
      { title: "Farm Operations Manager", domain: "Agriculture", seniority: "Lead", location: "Punjab, India", work_mode: "onsite", persona: "Farm operations director", summary: "Run 400 hectares of wheat and rice with 80 staff.", must: ["Crop planning", "Team leadership"], nice: ["Certification schemes"], terms: ["Wheat", "Rice", "Yield", "Pest control"], verify: [], posted: -4, closes: -1, practice: true },
      { title: "Agronomist", domain: "Agriculture", seniority: "Mid-level", location: "Nashik, India", work_mode: "onsite", persona: "Senior agronomist", summary: "Advise outgrower farmers on soil and crops.", must: ["Agronomy degree", "Soil testing"], nice: ["Extension work"], terms: ["Soil health", "Fertiliser", "Outgrowers"], verify: [], posted: -1, closes: 22, practice: true },
      { title: "Regional Sales Manager (FMCG)", domain: "Sales", seniority: "Senior", location: "Mumbai", work_mode: "onsite", persona: "Regional sales director, FMCG", summary: "Grow distributor sales across Maharashtra.", must: ["Distributor management", "Sales targets"], nice: ["FMCG"], terms: ["Route to market", "Distributors", "Trade marketing"], verify: [], posted: -5, closes: 10, practice: true },
    ],
  },
];

async function main() {
  const admin = await user("admin@talentlens.example", "Platform Admin", "platform_admin");
  const cand = await user("emily@candidate.example", "Emily Carter", "candidate");
  await user("james@candidate.example", "James Walker", "candidate");
  await user("new@candidate.example", "New Candidate", "candidate", false);
  const { data: growth } = await sb.from("plans").select("id").eq("slug", "growth").single();

  for (const [i, o] of ORGS.entries()) {
    const owner = await user(o.email, o.owner, "employer");
    let { data: org } = await sb.from("organizations").select("id").eq("name", o.name).maybeSingle();
    if (!org) {
      const ins = await sb
        .from("organizations")
        .insert({ name: o.name, industry: o.industry, about: o.about, country: "United Kingdom", size: "201-1000", status: "approved", plan_id: growth!.id, created_by: owner, approved_by: admin, approved_at: new Date().toISOString() })
        .select("id")
        .single();
      org = ins.data!;
      await sb.from("org_members").insert({ org_id: org.id, user_id: owner, role: "owner" });
    }
    for (const j of o.jobs) {
      const { data: exists } = await sb.from("jobs").select("id").eq("org_id", org.id).eq("title", j.title).maybeSingle();
      if (exists) continue;
      const { data: job } = await sb
        .from("jobs")
        .insert({
          org_id: org.id, title: j.title, domain: j.domain, persona: j.persona, seniority: j.seniority, location: j.location, work_mode: j.work_mode,
          summary: j.summary, description_md: `## About the role\n\n${j.summary}\n\n## Must-haves\n\n${j.must.map((m) => `- ${m}`).join("\n")}\n`,
          must_haves: j.must, nice_to_haves: j.nice, key_terms: j.terms, must_verify: j.verify, practice_enabled: j.practice,
          status: j.closes < 0 ? "closed" : "open", opens_at: iso(j.posted), published_at: iso(j.posted), closes_at: iso(j.closes), created_by: owner,
        })
        .select("id")
        .single();
      const phases = (planFor(j.title) ?? defaultPhases({ domain: j.domain, title: j.title, seniority: j.seniority })).map((p) => ({ ...p, job_id: job!.id }));
      await sb.from("phases").insert(phases);
    }
    if (i === 0) continue;
  }

  // A pending employer for the approvals queue
  const pendingOwner = await user("owner@atlaslogistics.example", "Ryan Cooper", "employer");
  const { data: pend } = await sb.from("organizations").select("id").eq("name", "Atlas Logistics").maybeSingle();
  if (!pend) {
    const { data: org } = await sb.from("organizations").insert({ name: "Atlas Logistics", industry: "Logistics", country: "United States", size: "51-200", status: "pending", created_by: pendingOwner, registration_no: "RC-1840221" }).select("id").single();
    await sb.from("org_members").insert({ org_id: org!.id, user_id: pendingOwner, role: "owner" });
  }
  await sb.from("demo_leads").insert({ name: "Olivia Bennett", email: "olivia@summitretail.example", company: "Summit Retail", company_size: "51-200", job_title: "HR Manager", preferred_at: iso(2), status: "booked" });

  // Emily gets her one-time welcome points
  await sb.rpc("grant_welcome_points", { p_user: cand, p_amount: 100 });
  console.log("Seeded. Password for all demo accounts:", PASSWORD);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
