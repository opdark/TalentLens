-- Company research for jobs from outside TalentLens (web listings and pasted jobs).

alter table jobs
  add column company_website text,
  add column company_industry text,
  add column company_about text,
  -- Compact company context for the interviewer: values, culture, what the real interview probes.
  add column company_brief text,
  -- Short brief of the job description (responsibilities, tools, success measures) for the interviewer.
  add column jd_brief text;

-- One research result per company, reused by every job and candidate (saves AI calls).
-- key: the website host (acme.com) or 'name:<lower-case company name>' when no site is known.
create table company_profiles (
  key text primary key,
  name text not null,
  website text,
  profile jsonb not null,
  sources text[] not null default '{}',
  created_at timestamptz not null default now()
);
alter table company_profiles enable row level security;
