-- Pricing and free points, per the owner's decision (26 Dec):
-- 1. Practice for outside jobs (web and pasted) costs more because it uses more Assistant work.
-- 2. Free points are a one-time welcome grant, not a monthly top-up. Nothing expires.

insert into point_rates (action, points) values ('practice_interview_external', 70)
  on conflict (action) do nothing;
update point_rates set points = 50, updated_at = now() where action = 'practice_interview' and points <> 50;

insert into platform_settings (key, value) values ('candidate_free_points', '100')
  on conflict (key) do update set value = excluded.value, updated_at = now();

-- One welcome grant per candidate, ever. Anyone who already had a monthly grant has had theirs.
-- Old 'monthly_free' and 'monthly_reset' rows stay as history.
create or replace function grant_welcome_points(p_user uuid, p_amount int)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_amount <= 0 then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  if exists (select 1 from points_ledger where user_id = p_user and reason in ('welcome_free', 'monthly_free')) then
    return false;
  end if;
  insert into points_ledger (user_id, delta, bucket, reason, ref_id) values (p_user, p_amount, 'free', 'welcome_free', 'welcome');
  return true;
end $$;

create unique index if not exists ledger_welcome_once on points_ledger (user_id) where reason = 'welcome_free';

revoke all on function grant_welcome_points from public, anon, authenticated;

drop function if exists grant_monthly_free(uuid, int);

comment on column points_ledger.reason is
  'welcome_free | topup | cv_review | practice_interview | refund | adjust (history only: monthly_free, monthly_reset)';
