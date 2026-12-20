-- Countit Milestone 12: employees update the sale price; the purchase price is the owner's only (ADR-46).
-- - Employees never read purchase_price: column privileges (RLS limits rows, not columns).
-- - The owner reads both prices through owner_product_prices().
-- - Employees insert/update sale_price when "employees see and update sale price" is on,
--   and never on a blocked product. A trigger rejects any purchase_price change by a non-owner.
-- Two files, because the database is shared with the live site (ADR-28):
--   employee-sale-price.sql       (this file) works with the old and the new site. Run first.
--   employee-sale-price-hide.sql  hides purchase_price from direct reads. Run only after the new
--                                  site is live: the old site reads purchase_price directly.
-- Run after performance.sql. Additive only: no table, column or row changes.
-- Safe to run again. Runs as one transaction: if anything fails, nothing is saved.

begin;

-- 1. Owner read of both prices
create or replace function public.owner_product_prices()
returns table (product_id uuid, purchase_price numeric, sale_price numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select pp.product_id, pp.purchase_price, pp.sale_price
  from public.product_prices pp
  where pp.business_id = public.my_business_id()
    and public.is_owner();
$$;

revoke all on function public.owner_product_prices() from public, anon;
grant execute on function public.owner_product_prices() to authenticated;

-- 2. Employee writes (owner policies stay as they are)
drop policy if exists product_prices_insert_employee on public.product_prices;
create policy product_prices_insert_employee on public.product_prices
  for insert to authenticated
  with check (
    business_id = (select public.my_business_id())
    and (select public.employees_see_prices())
    and exists (select 1 from public.products pr
                where pr.id = product_id
                  and pr.business_id = (select public.my_business_id())
                  and pr.is_blocked = false)
  );

drop policy if exists product_prices_update_employee on public.product_prices;
create policy product_prices_update_employee on public.product_prices
  for update to authenticated
  using (
    business_id = (select public.my_business_id())
    and (select public.employees_see_prices())
    and exists (select 1 from public.products pr
                where pr.id = product_id and pr.is_blocked = false)
  )
  with check (
    business_id = (select public.my_business_id())
    and (select public.employees_see_prices())
    and exists (select 1 from public.products pr
                where pr.id = product_id
                  and pr.business_id = (select public.my_business_id())
                  and pr.is_blocked = false)
  );

-- 3. Only the owner sets or changes purchase_price (also blocks a product_id switch by employees).
-- service_role (no auth.uid()) is not limited: api/employees.js and backups never write prices anyway.
create or replace function public.guard_purchase_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.is_owner() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.purchase_price is not null then
      raise exception 'only the owner sets the purchase price' using errcode = '42501';
    end if;
  else
    if new.purchase_price is distinct from old.purchase_price
       or new.product_id is distinct from old.product_id
       or new.business_id is distinct from old.business_id then
      raise exception 'only the owner changes the purchase price' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_purchase_price() from public, anon, authenticated;

drop trigger if exists product_prices_guard_purchase on public.product_prices;
create trigger product_prices_guard_purchase
  before insert or update on public.product_prices
  for each row execute function public.guard_purchase_price();

commit;
