-- Countit self sign-up (Must 25, see spec/ARCHITECTURE.md "הרשמה עצמית" and ADR-12).
-- Opens a business, its owner profile and a first count when a sign-up email is confirmed.
-- Run after policies.sql and categories.sql (business_type column). Safe to run again.

-- Random 6-char business code, without look-alike characters (0/o, 1/l)
create or replace function public.generate_business_slug()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'abcdefghijkmnpqrstuvwxyz23456789';
  candidate text;
begin
  loop
    candidate := '';
    for i in 1..6 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.businesses b where b.slug = candidate);
  end loop;
  return candidate;
end;
$$;

create or replace function public.handle_confirmed_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business_name text;
  v_display_name text;
  v_business_type text;
  v_business_id uuid;
  v_count_id uuid;
begin
  -- Only on the change from "not confirmed" to "confirmed"
  if tg_op = 'UPDATE' and old.email_confirmed_at is not null then
    return new;
  end if;

  v_business_name := left(trim(coalesce(new.raw_user_meta_data ->> 'signup_business_name', '')), 80);

  -- Only self sign-ups (demo users and employees have no signup_business_name)
  if v_business_name = '' then
    return new;
  end if;

  -- One email = one business: never open a second one for the same user
  if exists (select 1 from public.profiles p where p.id = new.id) then
    return new;
  end if;

  v_display_name := left(trim(coalesce(new.raw_user_meta_data ->> 'signup_display_name', '')), 60);
  if v_display_name = '' then
    v_display_name := split_part(new.email, '@', 1);
  end if;

  -- Business type from the sign-up form (Should 26). Anything else is stored as empty ("other").
  v_business_type := new.raw_user_meta_data ->> 'signup_business_type';
  if v_business_type is null
     or v_business_type not in ('grocery', 'nursery', 'bakery', 'hardware', 'other') then
    v_business_type := null;
  end if;

  insert into public.businesses (slug, name, business_type)
  values (public.generate_business_slug(), v_business_name, v_business_type)
  returning id into v_business_id;

  insert into public.profiles (id, business_id, username, display_name, role)
  values (new.id, v_business_id, lower(new.email), v_display_name, 'owner');

  insert into public.counts (business_id, started_by, source)
  values (v_business_id, new.id, 'manual')
  returning id into v_count_id;

  update public.businesses set current_count_id = v_count_id where id = v_business_id;

  return new;
end;
$$;

-- Only the trigger uses these functions
revoke all on function public.generate_business_slug() from public, anon, authenticated;
revoke all on function public.handle_confirmed_signup() from public, anon, authenticated;

-- Fires when an email becomes confirmed (also on insert, in case email confirmation is off)
drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed
  after insert or update of email_confirmed_at on auth.users
  for each row
  when (new.email_confirmed_at is not null)
  execute function public.handle_confirmed_signup();
