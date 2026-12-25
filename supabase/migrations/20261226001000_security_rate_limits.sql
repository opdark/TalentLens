-- Security review: rate limits.
-- Demo form: a salted hash of the sender's IP (never the IP itself), counted per hour.
alter table demo_leads add column ip_hash text;
create index demo_leads_ip_idx on demo_leads (ip_hash, created_at desc);

-- Interview voice: text-to-speech calls per session, capped atomically.
alter table interview_sessions add column tts_calls int not null default 0;

create or replace function bump_tts_calls(p_session uuid, p_max int)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update interview_sessions set tts_calls = tts_calls + 1 where id = p_session and tts_calls < p_max;
  return found;
end $$;

revoke all on function bump_tts_calls from public, anon, authenticated;
