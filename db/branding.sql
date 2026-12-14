-- Business name and logo on the login page, before login (Milestone 8, ADR-35).
-- 1. login_branding(slug): returns only the name, the logo path and the logo version
--    (last change time of the logo file) of the business with that code. Nothing else.
-- 2. The "logos" bucket becomes public for reading, so the login page can show the logo.
--    Writing stays owner-only (policies in storage.sql). Files cannot be listed by guests.
-- Run after storage.sql. Adds only; safe to run again.

begin;

create or replace function public.login_branding(p_slug text)
returns table (name text, logo_path text, logo_version bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    b.name,
    b.logo_path,
    (
      select floor(extract(epoch from coalesce(o.updated_at, o.created_at)))::bigint
      from storage.objects o
      where o.bucket_id = 'logos' and o.name = b.logo_path
    )
  from public.businesses b
  where b.slug = lower(trim(p_slug))
  limit 1;
$$;

revoke all on function public.login_branding(text) from public;
grant execute on function public.login_branding(text) to anon, authenticated;

update storage.buckets set public = true where id = 'logos';

commit;
