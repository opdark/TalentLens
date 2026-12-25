-- Workstream B: richer candidate feedback on reports.
-- details = { strengths: [{ title, quote }], gaps: [{ title, quote }], model_answer: { question, parts: [{ label, text }] } }
alter table reports add column if not exists details jsonb not null default '{}'::jsonb;
