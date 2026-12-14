-- Faster row level security for large businesses (ADR-38). Run after policies.sql and categories.sql.
-- Safe to run again. Changes no data and no permissions: every policy keeps the same rule.
--
-- In a policy, `public.my_business_id()` runs again for every row, so reading 21,000 products
-- ran it 21,000 times. Written as `(select public.my_business_id())`, Postgres runs it once per
-- query and reuses the answer. Same for is_owner(), employees_see_prices(),
-- my_current_count_id() and auth.uid(). is_open_product(product_id) depends on the row,
-- so it stays as it is (it is used only when writing one row).

begin;

-- ---------- businesses ----------
alter policy businesses_select on public.businesses
  using (id = (select public.my_business_id()));

alter policy businesses_update_owner on public.businesses
  using (id = (select public.my_business_id()) and (select public.is_owner()))
  with check (
    id = (select public.my_business_id())
    and (select public.is_owner())
    and (current_count_id is null or exists (
      select 1 from public.counts c
      where c.id = current_count_id and c.business_id = (select public.my_business_id())))
  );

-- ---------- profiles ----------
alter policy profiles_select on public.profiles
  using (business_id = (select public.my_business_id()));

-- ---------- products ----------
alter policy products_select on public.products
  using (business_id = (select public.my_business_id()));

alter policy products_insert on public.products
  with check (
    business_id = (select public.my_business_id())
    and created_by = (select auth.uid())
    and (is_blocked = false or (select public.is_owner()))
  );

alter policy products_update_owner on public.products
  using (business_id = (select public.my_business_id()) and (select public.is_owner()))
  with check (business_id = (select public.my_business_id()) and (select public.is_owner()));

alter policy products_update_employee on public.products
  using (business_id = (select public.my_business_id()) and is_blocked = false)
  with check (business_id = (select public.my_business_id()) and is_blocked = false);

-- ---------- product_prices ----------
alter policy product_prices_select on public.product_prices
  using (
    business_id = (select public.my_business_id())
    and ((select public.is_owner()) or (select public.employees_see_prices()))
  );

alter policy product_prices_insert_owner on public.product_prices
  with check (
    business_id = (select public.my_business_id())
    and (select public.is_owner())
    and exists (select 1 from public.products pr
                where pr.id = product_id and pr.business_id = (select public.my_business_id()))
  );

alter policy product_prices_update_owner on public.product_prices
  using (business_id = (select public.my_business_id()) and (select public.is_owner()))
  with check (business_id = (select public.my_business_id()) and (select public.is_owner()));

-- ---------- counts ----------
alter policy counts_select on public.counts
  using (business_id = (select public.my_business_id()));

alter policy counts_insert_owner on public.counts
  with check (
    business_id = (select public.my_business_id())
    and (select public.is_owner())
    and started_by = (select auth.uid())
  );

-- ---------- count_items ----------
alter policy count_items_select on public.count_items
  using (business_id = (select public.my_business_id()));

alter policy count_items_insert on public.count_items
  with check (
    business_id = (select public.my_business_id())
    and count_id = (select public.my_current_count_id())
    and public.is_open_product(product_id)
    and last_counted_by = (select auth.uid())
  );

alter policy count_items_update on public.count_items
  using (
    business_id = (select public.my_business_id())
    and count_id = (select public.my_current_count_id())
    and public.is_open_product(product_id)
  )
  with check (
    business_id = (select public.my_business_id())
    and count_id = (select public.my_current_count_id())
    and public.is_open_product(product_id)
    and last_counted_by = (select auth.uid())
  );

-- ---------- count_entries ----------
alter policy count_entries_select on public.count_entries
  using (business_id = (select public.my_business_id()));

alter policy count_entries_insert on public.count_entries
  with check (
    business_id = (select public.my_business_id())
    and user_id = (select auth.uid())
    and exists (select 1 from public.counts c
                where c.id = count_id and c.business_id = (select public.my_business_id()))
    and exists (select 1 from public.products pr
                where pr.id = product_id and pr.business_id = (select public.my_business_id()))
  );

-- ---------- categories ----------
alter policy categories_select on public.categories
  using (business_id = (select public.my_business_id()));

alter policy categories_insert_owner on public.categories
  with check (business_id = (select public.my_business_id()) and (select public.is_owner()));

alter policy categories_update_owner on public.categories
  using (business_id = (select public.my_business_id()) and (select public.is_owner()))
  with check (business_id = (select public.my_business_id()) and (select public.is_owner()));

commit;
