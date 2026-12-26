-- Jobs from the web and pasted jobs.
-- Candidates can search public job feeds (cached here) and practise or check their CV for any job,
-- including one they paste. Non-native jobs live in `jobs` under one system organisation so every
-- existing foreign key (phases, interview_sessions, cv_reviews) keeps working.

create extension if not exists pg_trgm with schema extensions;

-- ---------- cached listings from public job feeds ----------
create table external_listings (
  id uuid primary key default gen_random_uuid(),
  source text not null,                 -- adapter id: arbeitnow | remotive | himalayas
  external_id text not null,
  title text not null,
  company text not null default '',
  location text,
  remote boolean not null default false,
  url text not null,                    -- the original listing (apply there)
  excerpt text not null default '',     -- short plain text shown on the board
  description_text text,                -- plain text, only where the source's terms allow storing it
  tags text[] not null default '{}',
  dedupe_key text not null default '',  -- normalised title + company, for cross-source duplicates
  posted_at timestamptz,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz,
  unique (source, external_id)
);
alter table external_listings enable row level security;
create index external_listings_live_idx on external_listings (expires_at, posted_at desc);
create index external_listings_title_trgm on external_listings using gin (title extensions.gin_trgm_ops);
create index external_listings_company_trgm on external_listings using gin (company extensions.gin_trgm_ops);
create index external_listings_dedupe_idx on external_listings (dedupe_key);

-- One row per source: when it last ran, and a short lock so concurrent searches don't stampede.
create table job_source_state (
  source text primary key,
  last_run_at timestamptz,
  last_ok_at timestamptz,
  last_count int not null default 0,
  last_error text,
  locked_until timestamptz
);
alter table job_source_state enable row level security;

-- Claims a source for a sync when it hasn't run for p_min_seconds and nobody holds the lock.
create or replace function claim_job_source(p_source text, p_min_seconds int, p_lock_seconds int)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into job_source_state (source) values (p_source) on conflict (source) do nothing;
  update job_source_state
     set locked_until = now() + make_interval(secs => p_lock_seconds), last_run_at = now()
   where source = p_source
     and (locked_until is null or locked_until < now())
     and (last_run_at is null or last_run_at < now() - make_interval(secs => p_min_seconds));
  return found;
end $$;
revoke all on function claim_job_source from public, anon, authenticated;

-- ---------- the system organisation for non-native jobs ----------
alter table organizations add column is_system boolean not null default false;

insert into organizations (id, name, status, source, is_system, defaults)
values ('0000000a-0000-4000-8000-000000000001', 'Jobs from the web', 'approved', 'self_serve', true,
        '{"tone":"neutral","turn_length":"short","practice":true,"level":"intermediate"}'::jsonb)
on conflict (id) do nothing;

-- ---------- jobs: where a job came from ----------
alter table jobs
  add column source text not null default 'native' check (source in ('native', 'web', 'pasted')),
  add column source_name text,
  add column source_url text,
  add column company_name text,
  add column listing_id uuid references external_listings (id) on delete set null,
  add column owner_id uuid references profiles (id) on delete cascade;

create index jobs_source_idx on jobs (source);
create unique index jobs_listing_uidx on jobs (listing_id) where listing_id is not null;
create index jobs_owner_idx on jobs (owner_id, created_at desc) where owner_id is not null;

-- Web and pasted jobs always belong to the system organisation, and pasted ones always have an owner.
alter table jobs add constraint jobs_source_shape check (
  (source = 'native' and owner_id is null)
  or (source = 'web' and owner_id is null)
  or (source = 'pasted' and owner_id is not null)
);
