-- Countit Milestone 12, step 2 (ADR-46): employees never read purchase_price.
-- RLS limits rows, not columns, so reading is limited with column privileges (like ADR-4).
-- After this, no signed-in user reads purchase_price directly; the owner reads it through
-- owner_product_prices() (employee-sale-price.sql). Run that file first, and run this one only
-- after the new site is live, because the old site selects purchase_price directly.
-- Safe to run again. Runs as one transaction.

begin;

revoke select on public.product_prices from authenticated;
grant select (product_id, business_id, sale_price, updated_at) on public.product_prices to authenticated;

commit;
