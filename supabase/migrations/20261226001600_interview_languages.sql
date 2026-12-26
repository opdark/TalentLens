-- Multilingual interviews (when Gemini Live is the interviewer voice).
alter table interview_sessions add column if not exists language text not null default 'en-GB';
-- Languages an employer allows for its live interviews on a job (practice allows any).
alter table jobs add column if not exists interview_languages text[] not null default '{en-GB}';
