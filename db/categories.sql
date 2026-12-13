-- Countit Milestone 7: business type + categories per business (Should 26).
-- See spec/ARCHITECTURE.md: "categories", "סוג עסק וקטגוריות לעסק", ADR-30.
-- Run after policies.sql and before signup.sql. Additive only: no existing row, table or column changes.
-- Safe to run again. Runs as one transaction: if anything fails, nothing is saved.

begin;

-- ---------- businesses.business_type (empty = "other") ----------
alter table public.businesses add column if not exists business_type text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'businesses_business_type_check') then
    alter table public.businesses add constraint businesses_business_type_check
      check (business_type is null
             or business_type in ('grocery', 'nursery', 'bakery', 'hardware', 'other'));
  end if;
end $$;
-- No GRANT UPDATE on business_type: nobody changes it from the browser (ADR-4).

-- ---------- categories (eighth table) ----------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id),
  group_name text check (group_name is null or char_length(group_name) between 1 and 60),
  name text not null check (char_length(name) between 1 and 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id, name)
);

create index if not exists categories_business_idx on public.categories (business_id, sort_order);

revoke all on public.categories from anon;
revoke delete, truncate, references, trigger on public.categories from authenticated;
grant select, insert, update on public.categories to authenticated;

alter table public.categories enable row level security;

drop policy if exists categories_select on public.categories;
create policy categories_select on public.categories
  for select to authenticated
  using (business_id = public.my_business_id());

drop policy if exists categories_insert_owner on public.categories;
create policy categories_insert_owner on public.categories
  for insert to authenticated
  with check (business_id = public.my_business_id() and public.is_owner());

drop policy if exists categories_update_owner on public.categories;
create policy categories_update_owner on public.categories
  for update to authenticated
  using (business_id = public.my_business_id() and public.is_owner())
  with check (business_id = public.my_business_id() and public.is_owner());
-- No delete policy and no delete privilege: categories are hidden with is_active, never deleted.

-- ---------- rename_category ----------
-- Renames a category (and sets its group) and moves products with the old name to the new one,
-- in one transaction. SECURITY INVOKER: the caller's table permissions (RLS) still apply.
-- Returns how many products were updated.
create or replace function public.rename_category(p_category_id uuid, p_name text, p_group text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_old_name text;
  v_business_id uuid;
  v_name text := trim(coalesce(p_name, ''));
  v_group text := nullif(trim(coalesce(p_group, '')), '');
  v_updated integer := 0;
begin
  if not public.is_owner() then
    raise exception 'not_owner' using errcode = '42501';
  end if;

  select c.name, c.business_id into v_old_name, v_business_id
  from public.categories c
  where c.id = p_category_id and c.business_id = public.my_business_id()
  for update;

  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  update public.categories
  set name = v_name, group_name = v_group
  where id = p_category_id;

  if v_name <> v_old_name then
    update public.products
    set category = v_name
    where business_id = v_business_id and category = v_old_name;
    get diagnostics v_updated = row_count;
  end if;

  return v_updated;
end;
$$;

revoke all on function public.rename_category(uuid, text, text) from public, anon;
grant execute on function public.rename_category(uuid, text, text) to authenticated;

commit;
