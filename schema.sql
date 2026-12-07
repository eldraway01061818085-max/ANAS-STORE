-- ANAS STORE database starter
-- Run this script in Supabase SQL Editor for a NEW dedicated ANAS STORE project.
-- Never run it in your Philosopher Platform or other existing project.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  role text not null default 'customer' check (role in ('customer','admin','owner')),
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  brand text not null,
  storage text,
  condition text not null check (condition in ('مستعمل','كسر زيرو')),
  grade text,
  price numeric(12,2) not null check (price >= 0),
  old_price numeric(12,2),
  description text,
  image text,
  is_offer boolean not null default false,
  quantity integer not null default 1 check (quantity >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references auth.users(id) on delete set null,
  customer_name text,
  customer_phone text,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity integer not null default 1 check (quantity > 0),
  unit_price numeric(12,2) not null,
  payment_method text check (payment_method in ('vodafone_cash','instapay','other')),
  payment_status text not null default 'pending' check (payment_status in ('pending','confirmed','rejected')),
  order_status text not null default 'new' check (order_status in ('new','contacted','confirmed','cancelled','completed')),
  admin_notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references auth.users(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  customer_name text not null,
  rating integer not null check (rating between 1 and 5),
  comment text,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.reviews enable row level security;

-- Public visitors can see active products only.
create policy "Anyone can read active products" on public.products
for select using (active = true);

-- Only the owner/admin can manage products. First owner role must be assigned
-- manually by the project owner in Supabase after creating their account.
create policy "Admins manage products" on public.products
for all to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('owner','admin')))
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('owner','admin')));

create policy "Users read own profile" on public.profiles
for select to authenticated using (id = auth.uid());
create policy "Users update own profile" on public.profiles
for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "Customers read own orders" on public.orders
for select to authenticated using (customer_id = auth.uid());
create policy "Admins manage orders" on public.orders
for all to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('owner','admin')))
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('owner','admin')));

create policy "Public read approved reviews" on public.reviews
for select using (approved = true);
create policy "Admins manage reviews" on public.reviews
for all to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('owner','admin')))
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('owner','admin')));

-- Important setup:
-- 1) Create your owner account using Supabase Authentication.
-- 2) In SQL Editor, replace YOUR_AUTH_USER_UUID with that user's auth.users id:
-- insert into public.profiles (id, full_name, role)
-- values ('YOUR_AUTH_USER_UUID', 'مالك أنس ستور', 'owner');
-- 3) Never expose the Supabase service_role key in this website.
-- 4) The starter UI uses WhatsApp to discuss payment/delivery; it does not
-- collect card details or process payments online.
