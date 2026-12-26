-- Gemini 3.8 Live as a voice option for the interviewer (alongside Smallest.ai and the browser).
insert into integrations (id, category, name, status, is_active, config) values
  ('gemini_live', 'voice', 'Gemini Live', 'needs_key', false, '{"model":"gemini-3.8-live","voice_name":"Zephyr","language_code":"en-GB","cost_per_min_usd":0.018}')
on conflict (id) do nothing;
