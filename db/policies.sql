-- Countit row level security (see spec/ARCHITECTURE.md section 3).
-- Run after schema.sql. Then run categories.sql and performance.sql (ADR-38).

-- ---------- Helper functions ----------
-- SECURITY DEFINER so they can read profiles/businesses without recursive RLS checks.
-- Only active users get a business; inactive (deleted) users get null and see nothing.

create or replace function public.my_business_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.business_id
  from public.profiles p
  where p.id = auth.uid() and p.is_active = true;
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role = 'owner'
     from public.profiles p
     where p.id = auth.uid() and p.is_active = true),
    false);
$$;

-- The active count of the current user's business
create or replace function public.my_current_count_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select b.current_count_id
  from public.businesses b
  where b.id = public.my_business_id();
$$;

-- True when the product belongs to my business and is not blocked
create or replace function public.is_open_product(p_product_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.products pr
    where pr.id = p_product_id
      and pr.business_id = public.my_business_id()
      and pr.is_blocked = false);
$$;

-- True when employees of my business may see prices
create or replace function public.employees_see_prices()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select b.show_prices_to_employees from public.businesses b
     where b.id = public.my_business_id()),
    false);
$$;

revoke all on function public.my_business_id() from public, anon;
revoke all on function public.is_owner() from public, anon;
revoke all on function public.my_current_count_id() from public, anon;
revoke all on function public.is_open_product(uuid) from public, anon;
revoke all on function public.employees_see_prices() from public, anon;
grant execute on function public.my_business_id() to authenticated;
grant execute on function public.is_owner() to authenticated;
grant execute on function public.my_current_count_id() to authenticated;
grant execute on function public.is_open_product(uuid) to authenticated;
grant execute on function public.employees_see_prices() to authenticated;

-- ---------- Table privileges ----------
-- Guests (anon) get nothing. Logged-in users never delete or truncate (data is never deleted).

revoke all on
  public.businesses, public.profiles, public.products, public.product_prices,
  public.counts, public.count_items, public.count_entries
from anon;

revoke delete, truncate, references, trigger on
  public.businesses, public.profiles, public.products, public.product_prices,
  public.counts, public.count_items, public.count_entries
from authenticated;

-- RLS works on rows only, so allowed business columns are limited with column privileges
revoke insert, update on public.businesses from authenticated;
grant update (name, logo_path, current_count_id, show_prices_to_employees)
  on public.businesses to authenticated;

-- Profiles are written only by the Vercel function (service_role)
revoke insert, update on public.profiles from authenticated;

-- History rows are append-only
revoke update on public.count_entries from authenticated;
revoke update on public.counts from authenticated;

-- ---------- Enable RLS ----------
alter table public.businesses     enable row level security;
alter table public.profiles       enable row level security;
alter table public.products       enable row level security;
alter table public.product_prices enable row level security;
alter table public.counts         enable row level security;
alter table public.count_items    enable row level security;
alter table public.count_entries  enable row level security;

-- ---------- businesses ----------
create policy businesses_select on public.businesses
  for select to authenticated
  using (id = public.my_business_id());

create policy businesses_update_owner on public.businesses
  for update to authenticated
  using (id = public.my_business_id() and public.is_owner())
  with check (
    id = public.my_business_id()
    and public.is_owner()
    and (current_count_id is null or exists (
      select 1 from public.counts c
      where c.id = current_count_id and c.business_id = public.my_business_id()))
  );

-- ---------- profiles ----------
create policy profiles_select on public.profiles
  for select to authenticated
  using (business_id = public.my_business_id());

-- ---------- products ----------
create policy products_select on public.products
  for select to authenticated
  using (business_id = public.my_business_id());

create policy products_insert on public.products
  for insert to authenticated
  with check (
    business_id = public.my_business_id()
    and created_by = auth.uid()
    and (is_blocked = false or public.is_owner())
  );

-- Owner: any product of the business, including is_blocked
create policy products_update_owner on public.products
  for update to authenticated
  using (business_id = public.my_business_id() and public.is_owner())
  with check (business_id = public.my_business_id() and public.is_owner());

-- Employee: only unblocked products, and cannot block them
create policy products_update_employee on public.products
  for update to authenticated
  using (business_id = public.my_business_id() and is_blocked = false)
  with check (business_id = public.my_business_id() and is_blocked = false);

-- ---------- product_prices ----------
create policy product_prices_select on public.product_prices
  for select to authenticated
  using (
    business_id = public.my_business_id()
    and (public.is_owner() or public.employees_see_prices())
  );

create policy product_prices_insert_owner on public.product_prices
  for insert to authenticated
  with check (
    business_id = public.my_business_id()
    and public.is_owner()
    and exists (select 1 from public.products pr
                where pr.id = product_id and pr.business_id = public.my_business_id())
  );

create policy product_prices_update_owner on public.product_prices
  for update to authenticated
  using (business_id = public.my_business_id() and public.is_owner())
  with check (business_id = public.my_business_id() and public.is_owner());

-- ---------- counts ----------
create policy counts_select on public.counts
  for select to authenticated
  using (business_id = public.my_business_id());

create policy counts_insert_owner on public.counts
  for insert to authenticated
  with check (
    business_id = public.my_business_id()
    and public.is_owner()
    and started_by = auth.uid()
  );

-- ---------- count_items ----------
create policy count_items_select on public.count_items
  for select to authenticated
  using (business_id = public.my_business_id());

create policy count_items_insert on public.count_items
  for insert to authenticated
  with check (
    business_id = public.my_business_id()
    and count_id = public.my_current_count_id()
    and public.is_open_product(product_id)
    and last_counted_by = auth.uid()
  );

create policy count_items_update on public.count_items
  for update to authenticated
  using (
    business_id = public.my_business_id()
    and count_id = public.my_current_count_id()
    and public.is_open_product(product_id)
  )
  with check (
    business_id = public.my_business_id()
    and count_id = public.my_current_count_id()
    and public.is_open_product(product_id)
    and last_counted_by = auth.uid()
  );

-- ---------- count_entries ----------
create policy count_entries_select on public.count_entries
  for select to authenticated
  using (business_id = public.my_business_id());

create policy count_entries_insert on public.count_entries
  for insert to authenticated
  with check (
    business_id = public.my_business_id()
    and user_id = auth.uid()
    and exists (select 1 from public.counts c
                where c.id = count_id and c.business_id = public.my_business_id())
    and exists (select 1 from public.products pr
                where pr.id = product_id and pr.business_id = public.my_business_id())
  );
