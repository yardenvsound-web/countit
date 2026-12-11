-- Countit schema: seven tables (see spec/ARCHITECTURE.md section 2).
-- Run order: schema.sql -> policies.sql -> seed.sql

create extension if not exists pgcrypto;

-- Businesses (current_count_id FK is added after counts exists: circular reference)
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  logo_path text,
  current_count_id uuid,
  show_prices_to_employees boolean not null default false,
  created_at timestamptz not null default now()
);

-- Users of a business (one row per auth user)
create table public.profiles (
  id uuid primary key references auth.users (id),
  business_id uuid not null references public.businesses (id),
  username text not null,
  display_name text not null,
  role text not null check (role in ('owner', 'employee')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id, username)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id),
  name text not null check (length(trim(name)) > 0),
  unit text not null check (length(trim(unit)) > 0),
  category text,
  subcategory text,
  size_description text,
  notes text,
  barcode text,
  is_blocked boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Prices live in a separate table so RLS can hide them from employees (rows, not columns)
create table public.product_prices (
  product_id uuid primary key references public.products (id),
  business_id uuid not null references public.businesses (id),
  purchase_price numeric check (purchase_price >= 0),
  sale_price numeric check (sale_price >= 0),
  updated_at timestamptz not null default now()
);

-- A counting round
create table public.counts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id),
  started_at timestamptz not null default now(),
  started_by uuid references public.profiles (id),
  source text not null default 'manual' check (source in ('manual', 'import'))
);

alter table public.businesses
  add constraint businesses_current_count_fk
  foreign key (current_count_id) references public.counts (id);

-- Quantity of a product within a count. No row = not counted yet (shown as 0).
create table public.count_items (
  count_id uuid not null references public.counts (id),
  product_id uuid not null references public.products (id),
  business_id uuid not null references public.businesses (id),
  quantity numeric not null, -- may be 0 or negative (shortage), see ADR-9
  version integer not null default 1,
  last_counted_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  primary key (count_id, product_id)
);

-- Append-only history of quantity updates
create table public.count_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id),
  count_id uuid not null references public.counts (id),
  product_id uuid not null references public.products (id),
  user_id uuid not null references public.profiles (id),
  quantity_added numeric not null, -- negative entries reduce the quantity
  quantity_before numeric not null,
  quantity_after numeric not null,
  created_at timestamptz not null default now()
);

-- Indexes
create index on public.profiles (business_id);
create index on public.products (business_id);
create index on public.product_prices (business_id);
create index on public.counts (business_id);
create index on public.count_items (business_id);
create index on public.count_entries (business_id);
create index on public.count_entries (count_id, user_id);
create index on public.count_entries (product_id);

-- Keep updated_at fresh
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger product_prices_updated_at before update on public.product_prices
  for each row execute function public.set_updated_at();
create trigger count_items_updated_at before update on public.count_items
  for each row execute function public.set_updated_at();
