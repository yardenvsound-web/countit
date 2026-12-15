-- Countit Milestone 10: product fields defined by the business owner (Should 24), ADR-42.
-- businesses.product_fields: the owner's field list  [{ "id": "f_ab12cd", "name": "ספק", "active": true }]
-- products.extra_fields:     values per field id     { "f_ab12cd": "תנובה" }
-- Run after categories.sql (and before performance.sql when building from scratch).
-- Additive only: two new columns with defaults; no existing row, table or column changes.
-- Safe to run again. Runs as one transaction: if anything fails, nothing is saved.

begin;

alter table public.businesses add column if not exists product_fields jsonb not null default '[]'::jsonb;
alter table public.products   add column if not exists extra_fields   jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'businesses_product_fields_check') then
    alter table public.businesses add constraint businesses_product_fields_check
      check (jsonb_typeof(product_fields) = 'array');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_extra_fields_check') then
    alter table public.products add constraint products_extra_fields_check
      check (jsonb_typeof(extra_fields) = 'object');
  end if;
end $$;

-- The owner edits the field list (row policy businesses_update_owner already limits it to the owner).
-- Column privileges keep every other business column closed (ADR-4).
grant update (product_fields) on public.businesses to authenticated;

-- products.extra_fields needs no new grant: products updates are already allowed by RLS
-- (any user on an unblocked product, the owner always).

commit;
