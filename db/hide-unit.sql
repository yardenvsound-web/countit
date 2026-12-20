-- Milestone 13: a business can work without a unit of measure (ADR-47).
-- businesses.hide_unit: when true, the app hides the unit field and the unit word,
-- and new products are saved with unit 'יחידות'. Stored units are never changed here.
-- Additive only, safe to run again. Run after policies.sql.
begin;

alter table public.businesses add column if not exists hide_unit boolean not null default false;

-- Only the owner can change it: businesses_update_owner already limits UPDATE rows to the owner
grant update (hide_unit) on public.businesses to authenticated;

commit;
