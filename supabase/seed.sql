-- Platform configuration seed (demo users, orgs and jobs come from scripts/seed-demo.ts)

insert into plans (slug, name, price_monthly_cents, price_annual_cents, limits, features, is_popular, sort) values
  ('trial', 'Free trial', 0, 0, '{"jobs":1,"interviews":5,"cv_screens":50,"seats":1}',
    array['1 active job','5 Assistant interviews','50 CV screens','14 days'], false, 0),
  ('starter', 'Starter', 4900, 3900, '{"jobs":3,"interviews":30,"cv_screens":300,"seats":2}',
    array['Per-candidate questions','Role expert interviewers','Email support'], false, 1),
  ('growth', 'Growth', 19900, 15900, '{"jobs":15,"interviews":300,"cv_screens":2000,"seats":5}',
    array['Everything in Starter','Proctoring','Video scenarios','Google Drive, Sheets and calendar'], true, 2),
  ('enterprise', 'Enterprise', null, null, '{"jobs":100,"interviews":3000,"cv_screens":20000,"seats":50}',
    array['Everything in Growth','Custom limits','Priority support','SSO'], false, 3);

insert into point_rates (action, points) values
  ('cv_review', 10),
  ('practice_interview', 50),
  ('practice_interview_external', 70)
on conflict (action) do update set points = excluded.points;

insert into point_packs (name, points, price_cents, best_value, sort) values
  ('Starter', 100, 300, false, 0),
  ('Plus', 300, 800, true, 1),
  ('Pro', 1000, 2400, false, 2);

insert into platform_settings (key, value) values
  ('candidate_free_points', '100'),
  ('attempts_per_job', '2'),
  ('practice_cooldown_hours', '24'),
  ('require_verification', 'true'),
  ('sponsored_practice_uses_employer_plan', 'true'),
  ('daily_spend_cap_usd', '15'),
  ('phase_pause_seconds', '15'),
  ('points_per_usd', '33'),
  ('job_sources', '{"remotive":true,"himalayas":true,"arbeitnow":true}'),
  ('job_sync_hours', '6')
on conflict (key) do update set value = excluded.value;

insert into integrations (id, category, name, status, is_active, config) values
  ('deepseek', 'ai', 'DeepSeek', 'needs_key', true, '{"base_url":"https://api.deepseek.com","default_model":"deepseek-chat"}'),
  ('openai', 'ai', 'OpenAI', 'needs_key', false, '{"base_url":"https://api.openai.com/v1","default_model":"gpt-5-mini"}'),
  ('anthropic', 'ai', 'Anthropic', 'needs_key', false, '{"default_model":"claude-haiku-5-5"}'),
  ('moonshot', 'ai', 'Moonshot', 'needs_key', false, '{"base_url":"https://api.moonshot.ai/v1","default_model":"kimi-k2-turbo-preview"}'),
  ('smallest', 'voice', 'Smallest.ai', 'needs_key', false, '{"voice_id":"emily","model":"lightning-v2"}'),
  ('gemini_live', 'voice', 'Gemini Live', 'needs_key', false, '{"model":"gemini-3.8-live","voice_name":"Zephyr","language_code":"en-GB","cost_per_min_usd":0.018}'),
  ('n8n', 'automation', 'n8n', 'needs_key', false, '{}'),
  ('calcom', 'calendar', 'Cal.com', 'needs_key', false, '{}'),
  ('google', 'storage', 'Google (Drive, Sheets, Calendar)', 'needs_key', false, '{}'),
  ('gemini', 'video', 'Gemini Flow', 'needs_key', false, '{}'),
  ('smtp', 'email', 'Email (SMTP)', 'needs_key', false, '{}'),
  ('paystack', 'payments', 'Paystack', 'needs_key', true, '{"mode":"test","currencies":["GHS","NGN","USD","KES","ZAR"]}'),
  ('flutterwave', 'payments', 'Flutterwave', 'needs_key', false, '{"mode":"test","currencies":["GHS","NGN","USD","KES"]}'),
  ('stripe', 'payments', 'Stripe', 'needs_key', false, '{"mode":"test","currencies":["USD","EUR","GBP"]}'),
  ('hubtel', 'payments', 'Hubtel', 'needs_key', false, '{"mode":"test","currencies":["GHS"]}'),
  ('twilio', 'sms', 'Twilio SMS', 'needs_key', true, '{}')
on conflict (id) do nothing;

insert into agent_configs (agent, model, practice_model, tone, temperature, rules) values
  ('analyst', 'deepseek-chat', null, 'neutral', 0.2,
    array['Read the job description and company profile','Detect the domain and the expert persona','List competencies, key terms and must-verify items']),
  ('interviewer', 'deepseek-chat', 'deepseek-chat', 'neutral', 0.5,
    array['Plain words, simple grammar','2–3 sentences per turn, max','One question at a time','Never interrupts: waits until the candidate finishes','Stops talking when the candidate starts','Respectful and calm','Asks new questions for each candidate, same competency']),
  ('evaluator', 'deepseek-chat', null, 'neutral', 0.1,
    array['Score only against the rubric','Quote evidence from the answers','No guessing beyond what was said']),
  ('reporter', 'deepseek-chat', null, 'neutral', 0.3,
    array['Short, plain feedback','Explain every score','People make the decision']),
  ('scenario_writer', 'deepseek-chat', null, 'neutral', 0.6,
    array['One realistic scenario per role','Under 60 seconds of video','No real people or brands']),
  ('jd_writer', 'deepseek-chat', null, 'neutral', 0.3,
    array['Use only what the employer said and the company profile','Never invent salary, location or benefits','List what is missing instead of guessing'])
on conflict (agent) do update set model = excluded.model;
