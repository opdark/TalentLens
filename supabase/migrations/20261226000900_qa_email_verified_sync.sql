-- GoTrue confirms an email with an UPDATE after the INSERT (auto-confirm, confirmation link),
-- so the insert trigger alone leaves profiles.email_verified_at empty. Mirror it on update too.
create function handle_user_email_confirmed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update profiles set email_verified_at = new.email_confirmed_at
  where id = new.id and email_verified_at is null;
  return new;
end $$;

create trigger on_auth_user_email_confirmed after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function handle_user_email_confirmed();

-- Backfill accounts created before this trigger existed.
update profiles p set email_verified_at = u.email_confirmed_at
from auth.users u
where u.id = p.id and p.email_verified_at is null and u.email_confirmed_at is not null;
