-- Which service does which AI job, chosen by the admin. Defaults are the cheapest options.
-- LLM agents keep their own rows in agent_configs; this table covers speech and voice.
create table if not exists ai_services (
  purpose text primary key,
  service text not null,
  fallback text,
  updated_at timestamptz not null default now()
);
alter table ai_services enable row level security;

insert into ai_services (purpose, service, fallback) values
  ('job_voice_stt', 'deepseek', 'browser'),  -- employer records a job: DeepSeek transcribes, the browser's own transcript is the fallback
  ('interview_stt', 'browser', null),        -- candidate answers: the browser transcribes (free)
  ('interview_tts', 'browser', null)         -- interviewer voice: the browser speaks (free); Smallest.ai can be chosen
on conflict (purpose) do nothing;

-- New agent: writes a job description from an employer's voice note.
insert into agent_configs (agent, provider, model, practice_model, tone, temperature, rules) values
  ('jd_writer', 'deepseek', 'deepseek-chat', null, 'neutral', 0.3,
    array['Use only what the employer said and the company profile','Never invent salary, location or benefits','List what is missing instead of guessing'])
on conflict (agent) do nothing;

-- Cheapest by default: the seeded reasoning-model defaults move to deepseek-chat (admins can switch back).
update agent_configs set model = 'deepseek-chat', updated_at = now() where provider = 'deepseek' and model = 'deepseek-reasoner';
