-- Personal access keys for connecting chat apps (Claude, ChatGPT…) to an account over MCP.
-- Only a SHA-256 hash is stored; the key is shown once when created.
create table if not exists api_tokens (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  token_hash text not null unique,
  prefix text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists api_tokens_profile on api_tokens(profile_id);
alter table api_tokens enable row level security;
