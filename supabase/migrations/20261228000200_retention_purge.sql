-- Enforces each organisation's "Keep candidate data for" setting (organizations.data_retention_days).
--
-- An application expires when its last activity is older than the organisation's retention period.
-- Last activity = the latest of: the application date, and the start or end of any interview for it.
-- Expiring an application deletes it (bookings cascade) and the candidate's live interviews for that job
-- (turns, evaluations, reports, shares and proctoring events cascade). Live interviews with no application
-- expire the same way. Practice interviews belong to the candidate and are never touched.
--
-- CVs stay: they belong to the candidate's own account, not to the employer.
--
-- purge_candidate_data(dry_run, org, ahead_days):
--   dry_run = true only counts. ahead_days > 0 counts what will expire within that many days (preview).
-- Runs daily at 02:15 UTC through pg_cron; each run that deletes something is written to audit_log.

create extension if not exists pg_cron;

create or replace function purge_candidate_data(p_dry_run boolean default false, p_org uuid default null, p_ahead_days int default 0)
returns table (org_id uuid, applications int, interviews int)
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  n_apps int;
  n_sess int;
begin
  if not p_dry_run then p_ahead_days := 0; end if;
  perform set_config('client_min_messages', 'warning', true);
  for r in
    select o.id, o.data_retention_days as days from organizations o where p_org is null or o.id = p_org
  loop
    create temporary table if not exists _expired_apps (id uuid primary key, job_id uuid, candidate_id uuid) on commit drop;
    truncate _expired_apps;

    insert into _expired_apps (id, job_id, candidate_id)
    select a.id, a.job_id, a.candidate_id
    from applications a
    join jobs j on j.id = a.job_id and j.org_id = r.id
    where greatest(
            a.created_at,
            coalesce((select max(greatest(s.created_at, coalesce(s.started_at, s.created_at), coalesce(s.ended_at, s.created_at)))
                      from interview_sessions s
                      where s.kind = 'live' and (s.application_id = a.id or (s.job_id = a.job_id and s.candidate_id = a.candidate_id))),
                     a.created_at)
          ) < now() - make_interval(days => r.days - greatest(p_ahead_days, 0));

    -- Live interviews: those of expired applications, plus orphans (no application) past the period.
    select count(*) into n_sess
    from interview_sessions s
    join jobs j on j.id = s.job_id and j.org_id = r.id
    where s.kind = 'live'
      and (
        exists (select 1 from _expired_apps e where e.id = s.application_id or (e.job_id = s.job_id and e.candidate_id = s.candidate_id))
        or (s.application_id is null
            and not exists (select 1 from applications a where a.job_id = s.job_id and a.candidate_id = s.candidate_id)
            and coalesce(s.ended_at, s.started_at, s.created_at) < now() - make_interval(days => r.days - greatest(p_ahead_days, 0)))
      );
    select count(*) into n_apps from _expired_apps;

    if not p_dry_run and (n_apps > 0 or n_sess > 0) then
      delete from interview_sessions s
      using jobs j
      where j.id = s.job_id and j.org_id = r.id and s.kind = 'live'
        and (
          exists (select 1 from _expired_apps e where e.id = s.application_id or (e.job_id = s.job_id and e.candidate_id = s.candidate_id))
          or (s.application_id is null
              and not exists (select 1 from applications a where a.job_id = s.job_id and a.candidate_id = s.candidate_id)
              and coalesce(s.ended_at, s.started_at, s.created_at) < now() - make_interval(days => r.days))
        );
      delete from applications a using _expired_apps e where a.id = e.id;
      insert into audit_log (actor_id, action, target, detail)
      values (null, 'retention.purged', r.id::text,
              jsonb_build_object('org_id', r.id, 'retention_days', r.days, 'applications', n_apps, 'interviews', n_sess));
    end if;

    if n_apps > 0 or n_sess > 0 or p_org is not null then
      org_id := r.id; applications := n_apps; interviews := n_sess;
      return next;
    end if;
  end loop;
end;
$$;

revoke all on function purge_candidate_data(boolean, uuid, int) from public, anon, authenticated;
grant execute on function purge_candidate_data(boolean, uuid, int) to service_role;

-- Daily run. Re-running this migration replaces the job instead of adding a second one.
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'purge-candidate-data';
  perform cron.schedule('purge-candidate-data', '15 2 * * *', 'select count(*) from public.purge_candidate_data(false)');
end;
$$;
