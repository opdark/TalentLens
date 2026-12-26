-- OAuth 2.1 for MCP clients (Claude.ai, ChatGPT…). Secrets, codes and tokens are stored as SHA-256 hashes.
create table if not exists oauth_clients (
  id text primary key,                 -- "tlc_…" (registered) or an https URL (client metadata document)
  name text not null,
  redirect_uris text[] not null,
  secret_hash text,                    -- null for public clients (PKCE only)
  logo_uri text,
  client_uri text,
  created_at timestamptz not null default now(),
  refreshed_at timestamptz not null default now()
);
alter table oauth_clients enable row level security;

create table if not exists oauth_codes (
  code_hash text primary key,
  client_id text not null references oauth_clients(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  redirect_uri text not null,
  code_challenge text not null,
  resource text not null,
  scope text not null,
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table oauth_codes enable row level security;

-- One row per app connection; tokens rotate on refresh.
create table if not exists oauth_grants (
  id uuid primary key default gen_random_uuid(),
  client_id text not null references oauth_clients(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  scope text not null,
  resource text not null,
  access_hash text unique,
  access_expires_at timestamptz,
  refresh_hash text unique,
  refresh_expires_at timestamptz,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists oauth_grants_profile on oauth_grants(profile_id);
alter table oauth_grants enable row level security;

-- Personal keys can also be allowed to make changes.
alter table api_tokens add column if not exists scope text not null default 'read';
