-- Phase 10: family and caregiver profiles (2026-11-30).
--
-- 1. "Me" is a stored flag, profiles.is_self, set by the database: exactly one
--    per account, the account's first profile. The app can't set or change it.
-- 2. At most 10 people per account.
-- 3. Your own profile can't be deleted (deleting the account still removes it).
--    Deleting anyone else removes their allergies, contacts, medications,
--    medication reminders, scans, diary, watched products and alerts (all
--    ON DELETE CASCADE already).
-- 4. Reminders and alerts get person_name (null for your own profile), so the
--    messages can say "Aarav's EpiPen expires tomorrow".
--
-- Run once, as a whole, in the Supabase SQL Editor.

begin;

-- 1. The "me" flag --------------------------------------------------------

alter table public.profiles add column is_self boolean not null default false;

-- Existing accounts: their first profile is them (every account has one today).
update public.profiles p
   set is_self = true
 where p.id = (select q.id
                 from public.profiles q
                where q.owner_id = p.owner_id
                order by q.created_at, q.id
                limit 1);

create unique index profiles_one_self_per_owner on public.profiles (owner_id) where is_self;

create function public.profiles_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- One insert at a time per account, so the limit and "first profile" checks can't race.
    perform pg_advisory_xact_lock(hashtextextended('profiles:' || new.owner_id::text, 0));
    if (select count(*) from public.profiles where owner_id = new.owner_id) >= 10 then
      raise exception 'An account can have at most 10 people'
        using errcode = 'check_violation', hint = 'profile_limit';
    end if;
    -- Whatever the app sends: the first profile is "me", every later one isn't.
    new.is_self := not exists (select 1 from public.profiles where owner_id = new.owner_id);
  else
    new.is_self := old.is_self;
  end if;
  return new;
end;
$$;

create trigger profiles_before_write
  before insert or update on public.profiles
  for each row execute function public.profiles_before_write();

-- 3. Your own profile can't be deleted ------------------------------------

drop policy profiles_delete_own on public.profiles;
create policy profiles_delete_own on public.profiles
  for delete to authenticated
  using (owner_id = (select auth.uid()) and not is_self);

-- 4. Person names for reminders and alerts --------------------------------
-- The return types change, so each function is dropped and created again,
-- unchanged except for the new last column. The Edge Functions read columns by
-- name, so the deployed ones keep working until they are redeployed.

drop function public.due_medication_reminders(date, text);

create function public.due_medication_reminders(p_today date, p_only_email text default null)
returns table (
  medication_id     uuid,
  profile_id        uuid,
  owner_id          uuid,
  name              text,
  dose              text,
  expiry_date       date,
  sent_stages       public.reminder_stage[],
  email             text,
  email_enabled     boolean,
  push_enabled      boolean,
  unsubscribe_token text,
  person_name       text
)
language sql
security definer
set search_path = ''
as $$
  insert into public.reminder_settings (owner_id)
  select distinct p.owner_id
    from public.medications m
    join public.profiles p on p.id = m.profile_id
    join auth.users u on u.id = p.owner_id
   where m.expiry_date between p_today and p_today + 30
     and (p_only_email is null or lower(u.email) = lower(p_only_email))
  on conflict do nothing;

  select m.id,
         m.profile_id,
         p.owner_id,
         m.name,
         m.dose,
         m.expiry_date,
         array(select r.stage
                 from public.medication_reminders r
                where r.medication_id = m.id
                  and r.expiry_date = m.expiry_date
                  and r.status = 'delivered'),
         case when u.email_confirmed_at is not null then u.email::text end,
         s.email_enabled,
         s.push_enabled,
         s.unsubscribe_token,
         case when p.is_self then null else p.name end
    from public.medications m
    join public.profiles p on p.id = m.profile_id
    join auth.users u on u.id = p.owner_id
    join public.reminder_settings s on s.owner_id = p.owner_id
   where m.expiry_date is not null
     and m.expiry_date between p_today and p_today + 30
     and (p_only_email is null or lower(u.email) = lower(p_only_email))
   order by p.owner_id, m.expiry_date;
$$;

revoke execute on function public.due_medication_reminders(date, text) from public, anon, authenticated;
grant execute on function public.due_medication_reminders(date, text) to service_role;

drop function public.due_product_checks(integer, text, boolean);

create function public.due_product_checks(p_limit integer default 60, p_only_email text default null, p_force boolean default false)
returns table (
  watch_id                uuid,
  profile_id              uuid,
  owner_id                uuid,
  barcode                 text,
  product_name            text,
  brands                  text,
  snap_ingredients_text   text,
  snap_declared_allergens text[],
  snap_declared_traces    text[],
  snap_incomplete         boolean,
  allergens               jsonb,
  email                   text,
  email_enabled           boolean,
  push_enabled            boolean,
  unsubscribe_token       text,
  person_name             text
)
language sql
security definer
set search_path = ''
as $$
  insert into public.reminder_settings (owner_id)
  select distinct p.owner_id
    from public.watched_products w
    join public.profiles p on p.id = w.profile_id
    join auth.users u on u.id = p.owner_id
   where w.watching
     and (p_only_email is null or lower(u.email) = lower(p_only_email))
  on conflict do nothing;

  with due as (
    select w.*, p.owner_id, p.is_self, p.name as profile_name, u.email_confirmed_at, u.email as user_email,
           s.email_enabled, s.push_enabled, s.unsubscribe_token
      from public.watched_products w
      join public.profiles p on p.id = w.profile_id
      join auth.users u on u.id = p.owner_id
      join public.reminder_settings s on s.owner_id = p.owner_id
     where w.watching
       and w.last_scanned_at > now() - interval '6 months'
       and s.product_alerts_enabled
       and (p_force or w.last_checked_at is null or w.last_checked_at < now() - interval '6 days')
       and (p_only_email is null or lower(u.email) = lower(p_only_email))
  ),
  picked as (
    select d.barcode
      from due d
     group by d.barcode
     order by min(d.last_checked_at) nulls first, d.barcode
     limit greatest(1, least(coalesce(p_limit, 60), 200))
  )
  select d.id,
         d.profile_id,
         d.owner_id,
         d.barcode,
         d.product_name,
         d.brands,
         d.snap_ingredients_text,
         d.snap_declared_allergens,
         d.snap_declared_traces,
         d.snap_incomplete,
         coalesce((select jsonb_agg(case when a.allergen is not null
                                         then jsonb_build_object('kind', 'predefined', 'code', a.allergen)
                                         else jsonb_build_object('kind', 'custom', 'name', a.custom_name) end
                                    order by a.created_at)
                     from public.profile_allergens a
                    where a.profile_id = d.profile_id), '[]'::jsonb),
         case when d.email_confirmed_at is not null then d.user_email::text end,
         d.email_enabled,
         d.push_enabled,
         d.unsubscribe_token,
         case when d.is_self then null else d.profile_name end
    from due d
   where d.barcode in (select barcode from picked)
   order by d.barcode, d.profile_id;
$$;

revoke execute on function public.due_product_checks(integer, text, boolean) from public, anon, authenticated;
grant execute on function public.due_product_checks(integer, text, boolean) to service_role;

drop function public.product_alerts_to_retry(text);

create function public.product_alerts_to_retry(p_only_email text default null)
returns table (
  alert_id          uuid,
  owner_id          uuid,
  product_name      text,
  barcode           text,
  old_verdict       public.scan_verdict,
  new_verdict       public.scan_verdict,
  summary           text,
  result            jsonb,
  email             text,
  email_enabled     boolean,
  push_enabled      boolean,
  unsubscribe_token text,
  person_name       text
)
language sql
security definer
set search_path = ''
as $$
  select a.id,
         p.owner_id,
         a.product_name,
         a.barcode,
         a.old_verdict,
         a.new_verdict,
         a.summary,
         a.result,
         case when u.email_confirmed_at is not null then u.email::text end,
         s.email_enabled,
         s.push_enabled,
         s.unsubscribe_token,
         case when p.is_self then null else p.name end
    from public.product_alerts a
    join public.profiles p on p.id = a.profile_id
    join auth.users u on u.id = p.owner_id
    join public.reminder_settings s on s.owner_id = p.owner_id
   where a.status = 'failed'
     and a.attempts < 4
     and a.created_at > now() - interval '7 days'
     and s.product_alerts_enabled
     and (p_only_email is null or lower(u.email) = lower(p_only_email))
   order by a.created_at;
$$;

revoke execute on function public.product_alerts_to_retry(text) from public, anon, authenticated;
grant execute on function public.product_alerts_to_retry(text) to service_role;

commit;
