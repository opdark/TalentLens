-- Atomic points spend: locks the user's ledger, spends free points first, then purchased.
-- Returns the new balance, or raises 'insufficient_points'.
create or replace function spend_points(p_user uuid, p_amount int, p_reason text, p_ref text)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_free int;
  v_paid int;
  v_from_free int;
begin
  if p_amount <= 0 then
    return (select coalesce(sum(delta), 0) from points_ledger where user_id = p_user);
  end if;
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  select coalesce(sum(delta) filter (where bucket = 'free'), 0),
         coalesce(sum(delta) filter (where bucket = 'purchased'), 0)
    into v_free, v_paid
    from points_ledger where user_id = p_user;
  if v_free + v_paid < p_amount then
    raise exception 'insufficient_points';
  end if;
  v_from_free := least(v_free, p_amount);
  if v_from_free > 0 then
    insert into points_ledger (user_id, delta, bucket, reason, ref_id) values (p_user, -v_from_free, 'free', p_reason, p_ref);
  end if;
  if p_amount - v_from_free > 0 then
    insert into points_ledger (user_id, delta, bucket, reason, ref_id) values (p_user, -(p_amount - v_from_free), 'purchased', p_reason, p_ref);
  end if;
  return v_free + v_paid - p_amount;
end $$;

-- Monthly free grant: tops the free bucket up to p_amount once per calendar month (UTC).
-- Unused free points do not roll over: the grant replaces the remaining free balance.
create or replace function grant_monthly_free(p_user uuid, p_amount int)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_month text := to_char(now() at time zone 'utc', 'YYYY-MM');
  v_free int;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  if exists (select 1 from points_ledger where user_id = p_user and reason = 'monthly_free' and ref_id = v_month) then
    return false;
  end if;
  select coalesce(sum(delta) filter (where bucket = 'free'), 0) into v_free from points_ledger where user_id = p_user;
  if v_free <> 0 then
    insert into points_ledger (user_id, delta, bucket, reason, ref_id) values (p_user, -v_free, 'free', 'monthly_reset', v_month);
  end if;
  insert into points_ledger (user_id, delta, bucket, reason, ref_id) values (p_user, p_amount, 'free', 'monthly_free', v_month);
  return true;
end $$;

-- Credit a successful payment exactly once.
create or replace function credit_payment(p_reference text, p_raw jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_pay payments%rowtype;
begin
  select * into v_pay from payments where reference = p_reference for update;
  if not found or v_pay.status = 'success' then
    return false;
  end if;
  update payments set status = 'success', paid_at = now(), raw = p_raw where id = v_pay.id;
  insert into points_ledger (user_id, delta, bucket, reason, ref_id)
    values (v_pay.user_id, v_pay.points, 'purchased', 'topup', v_pay.reference);
  return true;
end $$;

-- Spend today (UTC) across the platform, for the daily cut-off.
create or replace function spend_today_usd() returns numeric language sql stable as $$
  select coalesce(sum(cost_usd), 0) from usage_events where created_at >= date_trunc('day', now() at time zone 'utc');
$$;

revoke all on function spend_points, grant_monthly_free, credit_payment, spend_today_usd from public, anon, authenticated;
