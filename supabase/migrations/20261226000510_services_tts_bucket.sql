-- Services (E): private cache for synthesized interview speech.
-- Objects are keyed by sha256(voice|model|text) so repeated questions reuse audio instead of spending credits.
insert into storage.buckets (id, name, public) values ('tts-cache', 'tts-cache', false)
on conflict (id) do nothing;
