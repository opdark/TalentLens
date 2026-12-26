-- TalentLens core schema
-- Access model: the browser never queries tables directly. All reads and writes go through
-- Next.js server code that checks the signed-in user's role, then uses the service-role client.
-- RLS is enabled on every table with no policies, so the anon/authenticated keys can read nothing.

create extension if not exists pgcrypto with schema extensions;

-- ---------- enums ----------
create type user_role as enum ('candidate', 'employer', 'platform_admin');
create type org_status as enum ('pending', 'approved', 'rejected', 'info_requested');
create type member_role as enum ('owner', 'admin', 'recruiter', 'hiring_manager');
create type job_status as enum ('draft', 'open', 'closed');
create type level as enum ('foundation', 'intermediate', 'advanced', 'expert');
create type phase_kind as enum ('conversation', 'mcq', 'video');
create type session_kind as enum ('practice', 'live');
create type session_status as enum ('ready', 'in_progress', 'paused', 'completed', 'abandoned');
create type application_status as enum ('applied', 'screened', 'shortlisted', 'invited', 'interviewed', 'rejected', 'hired');

-- ---------- people ----------
create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  phone_verified_at timestamptz,
  email_verified_at timestamptz,
  role user_role not null default 'candidate',
  headline text,
  location text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table phone_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  phone text not null,
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- plans & organisations ----------
create table plans (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  currency text not null default 'USD',
  price_monthly_cents int,             -- null = custom / contact us
  price_annual_cents int,
  limits jsonb not null default '{}'::jsonb, -- { jobs, interviews, cv_screens, seats }
  features text[] not null default '{}',
  is_public boolean not null default true,
  is_popular boolean not null default false,
  status text not null default 'live' check (status in ('live', 'draft')),
  sort int not null default 0,
  updated_at timestamptz not null default now()
);

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  industry text,
  about text,
  website text,
  country text,
  size text,
  registration_no text,
  status org_status not null default 'pending',
  source text not null default 'self_serve' check (source in ('self_serve', 'demo')),
  plan_id uuid references plans (id),
  trial_ends_at timestamptz,
  reject_reason text,
  info_request text,
  approved_at timestamptz,
  approved_by uuid references profiles (id),
  created_by uuid references profiles (id),
  defaults jsonb not null default '{"tone":"neutral","turn_length":"short","practice":true,"level":"intermediate"}'::jsonb,
  data_retention_days int not null default 180,
  cost_alert_usd numeric(10, 2),
  created_at timestamptz not null default now()
);

create table org_members (
  org_id uuid not null references organizations (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  role member_role not null default 'recruiter',
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table org_invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  email text not null,
  role member_role not null default 'recruiter',
  token text unique not null default encode(extensions.gen_random_bytes(24), 'hex'),
  pre_approved boolean not null default false,
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

-- Calendar and Google account an employer connects (the only connections employers manage)
create table org_connections (
  org_id uuid not null references organizations (id) on delete cascade,
  kind text not null check (kind in ('calendar', 'google')),
  provider text not null,               -- google_calendar | outlook | calcom | google
  account_email text,
  secret_ciphertext text,               -- encrypted OAuth tokens / API key
  config jsonb not null default '{}'::jsonb, -- { booking_url, drive_folder_id, sheet_id, ... }
  connected_at timestamptz not null default now(),
  primary key (org_id, kind)
);

create table demo_leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  company text not null,
  company_size text,
  job_title text,
  phone text,
  preferred_at timestamptz,
  notes text,
  status text not null default 'new' check (status in ('new', 'booked', 'done', 'converted', 'lost')),
  org_id uuid references organizations (id),
  created_at timestamptz not null default now()
);

-- ---------- jobs & interview design ----------
create table jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  title text not null,
  domain text not null default 'Other',
  persona text,
  seniority text,
  location text,
  work_mode text not null default 'onsite' check (work_mode in ('onsite', 'remote', 'hybrid')),
  employment_type text default 'Full-time',
  salary text,
  summary text,
  description_md text,
  must_haves text[] not null default '{}',
  nice_to_haves text[] not null default '{}',
  red_flags text[] not null default '{}',
  key_terms text[] not null default '{}',
  must_verify text[] not null default '{}',
  shortlist_threshold int not null default 70,
  practice_enabled boolean not null default true,
  status job_status not null default 'draft',
  opens_at timestamptz not null default now(),
  closes_at timestamptz,
  jd_file_path text,
  created_by uuid references profiles (id),
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index jobs_status_idx on jobs (status, opens_at desc);

create table phases (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs (id) on delete cascade,
  position int not null,
  kind phase_kind not null default 'conversation',
  name text not null,
  competency text not null,
  duration_sec int not null default 360,
  live_level level not null default 'intermediate',
  follow_ups int not null default 2,
  question_count int not null default 3,
  rubric jsonb not null default '[]'::jsonb,   -- [{ score: 1..4, label, descriptor }]
  video_url text,                                -- video phase: one video per role
  video_brief text,
  unique (job_id, position)
);

-- ---------- candidates ----------
create table cvs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles (id) on delete cascade,
  file_name text not null,
  file_path text not null,
  text text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create table cv_reviews (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references profiles (id) on delete cascade,
  cv_id uuid not null references cvs (id) on delete cascade,
  job_id uuid references jobs (id) on delete set null,
  score int,
  band text,
  result jsonb not null default '{}'::jsonb,  -- { summary, matched[], gaps[], suggestions[] }
  points_spent int not null default 0,
  created_at timestamptz not null default now()
);

create table applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs (id) on delete cascade,
  candidate_id uuid not null references profiles (id) on delete cascade,
  cv_id uuid references cvs (id) on delete set null,
  fit_score int,
  fit_band text,
  screening jsonb not null default '{}'::jsonb,
  status application_status not null default 'applied',
  created_at timestamptz not null default now(),
  unique (job_id, candidate_id)
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references applications (id) on delete cascade,
  provider text not null default 'calcom',
  external_id text,
  starts_at timestamptz,
  meeting_url text,
  status text not null default 'invited' check (status in ('invited', 'booked', 'cancelled', 'done')),
  created_at timestamptz not null default now()
);

-- ---------- interview sessions ----------
create table interview_sessions (
  id uuid primary key default gen_random_uuid(),
  kind session_kind not null,
  job_id uuid not null references jobs (id) on delete cascade,
  candidate_id uuid not null references profiles (id) on delete cascade,
  application_id uuid references applications (id) on delete set null,
  status session_status not null default 'ready',
  current_phase int not null default 0,
  phase_state jsonb not null default '{}'::jsonb, -- per phase: { started_at, ended_at, ended_by, questions[] }
  sponsored boolean not null default false,
  points_spent int not null default 0,
  proctoring_verified_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create index sessions_candidate_idx on interview_sessions (candidate_id, created_at desc);

create table session_turns (
  id bigint generated always as identity primary key,
  session_id uuid not null references interview_sessions (id) on delete cascade,
  phase_position int not null,
  role text not null check (role in ('interviewer', 'candidate', 'system')),
  content text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index turns_session_idx on session_turns (session_id, id);

create table session_summaries (
  session_id uuid not null references interview_sessions (id) on delete cascade,
  phase_position int not null,
  summary text not null,
  updated_at timestamptz not null default now(),
  primary key (session_id, phase_position)
);

create table evaluations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references interview_sessions (id) on delete cascade,
  phase_position int not null,
  score int not null,                 -- 0..100
  rubric_level int,                   -- 1..4
  evidence jsonb not null default '[]'::jsonb,
  feedback text,
  created_at timestamptz not null default now(),
  unique (session_id, phase_position)
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  session_id uuid unique not null references interview_sessions (id) on delete cascade,
  overall_score int not null,
  band text not null,
  recommendation text,
  summary text,
  phase_summaries jsonb not null default '[]'::jsonb, -- [{ position, name, score, feedback }]
  strengths text[] not null default '{}',
  risks text[] not null default '{}',
  next_steps text,
  integrity jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table report_shares (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references reports (id) on delete cascade,
  token text unique not null default encode(extensions.gen_random_bytes(18), 'hex'),
  note text,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  view_count int not null default 0,
  created_by uuid references profiles (id),
  created_at timestamptz not null default now()
);

create table download_logs (
  id bigint generated always as identity primary key,
  report_id uuid not null references reports (id) on delete cascade,
  user_id uuid references profiles (id),
  kind text not null,
  options jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table proctor_events (
  id bigint generated always as identity primary key,
  session_id uuid not null references interview_sessions (id) on delete cascade,
  kind text not null,  -- no_face | multiple_faces | out_of_focus | external_monitor | tab_hidden | connection_drop
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

-- ---------- points (candidates) ----------
create table point_rates (
  action text primary key,            -- cv_review | practice_interview
  points int not null check (points >= 0),
  updated_at timestamptz not null default now()
);

create table point_packs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  points int not null check (points > 0),
  price_cents int not null check (price_cents > 0),
  currency text not null default 'USD',
  best_value boolean not null default false,
  live boolean not null default true,
  sort int not null default 0
);

create table points_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles (id) on delete cascade,
  delta int not null,
  bucket text not null default 'purchased' check (bucket in ('free', 'purchased')),
  reason text not null,  -- monthly_free | topup | cv_review | practice_interview | refund | adjust
  ref_id text,
  created_at timestamptz not null default now()
);
create index ledger_user_idx on points_ledger (user_id, created_at desc);

create table payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  provider text not null,
  reference text unique not null,
  pack_id uuid references point_packs (id),
  points int not null,
  amount_cents int not null,
  currency text not null,
  status text not null default 'pending' check (status in ('pending', 'success', 'failed')),
  raw jsonb,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

-- ---------- platform configuration (platform admins only) ----------
create table integrations (
  id text primary key,                -- deepseek | openai | anthropic | moonshot | smallest | n8n | calcom | google | gemini | smtp | paystack | flutterwave | stripe | hubtel | twilio
  category text not null,             -- ai | voice | automation | calendar | storage | video | email | payments | sms
  name text not null,
  status text not null default 'needs_key' check (status in ('connected', 'needs_key', 'off')),
  is_active boolean not null default false,  -- payments/sms: exactly one active per category
  config jsonb not null default '{}'::jsonb, -- non-secret: base_url, default_model, mode, currencies, webhook_url
  secret_ciphertext text,                    -- AES-256-GCM, never returned to the browser
  monthly_budget_usd numeric(10, 2),
  updated_at timestamptz not null default now()
);
create unique index integrations_one_active_payment on integrations (category) where is_active and category in ('payments', 'sms');

create table agent_configs (
  agent text primary key,             -- analyst | interviewer | evaluator | reporter | scenario_writer
  provider text not null default 'deepseek',
  model text not null,
  practice_model text,
  tone text not null default 'neutral',
  turn_length text not null default 'short',
  temperature numeric(3, 2) not null default 0.4,
  rules text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table usage_events (
  id bigint generated always as identity primary key,
  org_id uuid references organizations (id) on delete set null,
  user_id uuid references profiles (id) on delete set null,
  session_id uuid references interview_sessions (id) on delete set null,
  service text not null,              -- llm | voice | video | automation | storage | sms | email
  provider text not null,
  model text,
  purpose text,                       -- e.g. interviewer.turn, analyst.jd, cv.review
  units jsonb not null default '{}'::jsonb, -- { input_tokens, cached_tokens, output_tokens, chars, seconds }
  cost_usd numeric(12, 6) not null default 0,
  created_at timestamptz not null default now()
);
create index usage_org_idx on usage_events (org_id, created_at desc);
create index usage_day_idx on usage_events (created_at);

create table audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references profiles (id),
  action text not null,
  target text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------- helpers ----------
create view point_balances as
  select user_id,
         coalesce(sum(delta), 0)::int as balance,
         coalesce(sum(delta) filter (where bucket = 'free'), 0)::int as free_balance,
         coalesce(sum(delta) filter (where bucket = 'purchased'), 0)::int as purchased_balance
  from points_ledger group by user_id;

-- New auth user -> profile row (role from signup metadata; never platform_admin)
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role, email_verified_at)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when new.raw_user_meta_data ->> 'role' = 'employer' then 'employer'::user_role else 'candidate'::user_role end,
    new.email_confirmed_at
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ---------- lock everything down ----------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Storage buckets (private; served through signed URLs from the server)
insert into storage.buckets (id, name, public) values
  ('cvs', 'cvs', false),
  ('job-files', 'job-files', false),
  ('videos', 'videos', false)
on conflict (id) do nothing;
