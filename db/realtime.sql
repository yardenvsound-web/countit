-- Milestone 9: live updates (ADR-39).
-- Adds count_items and products to the Supabase Realtime publication, so open product lists
-- get quantity, block and edit changes without a refresh. Realtime still applies RLS:
-- a user only receives rows they are allowed to read.
-- Safe to run again: each table is added only when it is not in the publication yet.
-- Changes no rows and no permissions.

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['count_items', 'products'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
