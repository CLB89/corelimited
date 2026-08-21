-- CORE Limited — esquema inicial do e-commerce
-- Execute somente no novo projeto Supabase exclusivo da loja.

create extension if not exists pgcrypto;

create table if not exists public.products (
  id text primary key,
  sku text not null unique,
  name text not null,
  category text not null check (category in ('casual','runner','court','vestuario')),
  color text not null default '',
  description text not null default '',
  price numeric(10,2) not null check (price >= 0),
  image_url text not null,
  badge text,
  featured integer not null default 99,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products(id) on delete cascade,
  size text not null,
  stock integer not null default 0 check (stock >= 0),
  reserved integer not null default 0 check (reserved >= 0 and reserved <= stock),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(product_id, size)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  external_reference text not null unique,
  mercado_pago_preference_id text unique,
  mercado_pago_payment_id text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled','refunded')),
  customer_email text,
  total numeric(10,2) not null check (total >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id text not null references public.products(id),
  variant_id uuid not null references public.product_variants(id),
  product_name text not null,
  size text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(10,2) not null check (unit_price >= 0)
);

create index if not exists product_variants_product_idx on public.product_variants(product_id);
create index if not exists orders_status_idx on public.orders(status);
create index if not exists order_items_order_idx on public.order_items(order_id);
create index if not exists order_items_product_idx on public.order_items(product_id);
create index if not exists order_items_variant_idx on public.order_items(variant_id);

alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

grant select on public.products, public.product_variants to anon, authenticated;
grant insert, update, delete on public.products, public.product_variants to authenticated;
revoke all on public.orders, public.order_items from anon, authenticated;

create policy "public_read_active_products" on public.products for select to anon, authenticated using (active = true or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');
create policy "public_read_active_variants" on public.product_variants for select to anon, authenticated using (exists (select 1 from public.products p where p.id = product_id and p.active = true) or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');
create policy "admin_insert_products" on public.products for insert to authenticated with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');
create policy "admin_update_products" on public.products for update to authenticated using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin') with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');
create policy "admin_delete_products" on public.products for delete to authenticated using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');
create policy "admin_insert_variants" on public.product_variants for insert to authenticated with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');
create policy "admin_update_variants" on public.product_variants for update to authenticated using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin') with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');
create policy "admin_delete_variants" on public.product_variants for delete to authenticated using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');
create policy "deny_direct_orders_access" on public.orders for all to anon, authenticated using (false) with check (false);
create policy "deny_direct_order_items_access" on public.order_items for all to anon, authenticated using (false) with check (false);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images','product-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "public_read_product_images" on storage.objects for select to anon, authenticated using (bucket_id = 'product-images');
create policy "admin_insert_product_images" on storage.objects for insert to authenticated with check (bucket_id = 'product-images' and (select auth.jwt()->'app_metadata'->>'role') = 'admin');
create policy "admin_update_product_images" on storage.objects for update to authenticated using (bucket_id = 'product-images' and (select auth.jwt()->'app_metadata'->>'role') = 'admin') with check (bucket_id = 'product-images' and (select auth.jwt()->'app_metadata'->>'role') = 'admin');
create policy "admin_delete_product_images" on storage.objects for delete to authenticated using (bucket_id = 'product-images' and (select auth.jwt()->'app_metadata'->>'role') = 'admin');

-- Defina o administrador em Authentication > Users > app_metadata:
-- { "role": "admin" }
