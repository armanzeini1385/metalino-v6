// Shared PGlite base schema for the 3D calculator tests (065 + 067).

export const ADMIN = '22222222-2222-4222-8222-222222222222'
export const CUSTOMER = '33333333-3333-4333-8333-333333333333'
export const OTHER = '44444444-4444-4444-8444-444444444444'

export const BASE = `
create schema if not exists auth;
create schema if not exists storage;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role anon;
create role authenticated;
create role service_role;
create table public.ls_profiles (
  id uuid primary key,
  full_name text,
  phone text,
  role text not null default 'customer',
  created_at timestamptz not null default now()
);
create table public.ls_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table public.ls_module_registry_050 (
  key text primary key,
  title text not null,
  route text,
  permission text[] not null default array['admin','super_admin'],
  flag_key text,
  phase smallint not null default 2,
  status text not null default 'planned',
  sort_order int not null default 100,
  icon text,
  parent text,
  description text,
  updated_at timestamptz not null default now()
);
create table public.ls_feature_flags (
  key text primary key,
  enabled boolean not null default true
);
create or replace function public.ls_module_enabled_050(p_key text)
returns boolean language sql stable as $$
  select coalesce((select enabled from public.ls_feature_flags where key = p_key), true)
$$;
create or replace function public.ls_is_admin()
returns boolean language sql stable as $$
  select exists (select 1 from public.ls_profiles where id = auth.uid() and role in ('admin','super_admin'))
$$;
create type public.ls_estimate_status as enum ('draft','processing','ready','reviewed','converted');
create table public.ls_project_estimates (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.ls_profiles(id) on delete set null,
  project_name text,
  file_url text,
  input_data jsonb not null default '{}'::jsonb,
  status public.ls_estimate_status not null default 'draft',
  total_estimated_weight numeric,
  confidence numeric,
  ai_summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.ls_vendors (
  id uuid primary key default gen_random_uuid(),
  name text,
  city text
);
create table public.ls_products (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid,
  name text not null,
  unit text not null,
  status text not null default 'active',
  city text,
  updated_at timestamptz not null default now()
);
create table public.ls_product_prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null,
  price numeric not null,
  currency text not null default 'IRR',
  valid_from timestamptz,
  created_at timestamptz not null default now()
);
create table public.ls_crm_leads_060 (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid,
  full_name text not null,
  phone text not null,
  email text,
  country text not null default 'ایران',
  city text,
  activity_type text,
  business_type text,
  project_type text,
  purchase_volume text,
  needed_products text[] not null default '{}',
  tonnage numeric,
  purchase_timing text not null default 'unknown',
  delivery_location text,
  budget numeric,
  cooperation_type text,
  preferred_contact text,
  source text not null default 'signup_form',
  stage text not null default 'new',
  score smallint not null default 0,
  lost_reason text,
  notes text,
  owner_id uuid,
  next_followup_at timestamptz,
  last_contact_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create or replace function public.ls_crm_score_060(p_payload jsonb)
returns smallint language sql immutable as $$ select 50::smallint $$;
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text,
  name text,
  owner uuid
);
insert into public.ls_module_registry_050(key, title, route, permission, phase, status, sort_order, description)
values ('tools.calculator3d','ماشین‌حساب سه‌بعدی',null,array['customer','admin','super_admin'],7,'planned',150,'مدل سه‌بعدی و برآورد');
insert into public.ls_profiles(id, full_name, phone, role) values
  ('${ADMIN}','مدیر','09120000009','admin'),
  ('${CUSTOMER}','مشتری الف','09120000003','customer'),
  ('${OTHER}','مشتری ب','09120000004','customer');
insert into public.ls_vendors(id, name, city) values ('99999999-9999-4999-8999-999999999999','فولاد آریا','تهران');
insert into public.ls_products(id, vendor_id, name, unit, status, city) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','99999999-9999-4999-8999-999999999999','میلگرد A3','ton','active','تهران'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','99999999-9999-4999-8999-999999999999','تیرآهن IPE','ton','active','تهران'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','99999999-9999-4999-8999-999999999999','ورق سیاه','ton','active','تهران'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4','99999999-9999-4999-8999-999999999999','بتن آماده','m3','active','تهران');
insert into public.ls_product_prices(product_id, price, currency, valid_from) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 1000000000, 'IRR', now()),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 800000000, 'IRR', now()),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4', 5000000, 'IRR', now());
insert into storage.objects(bucket_id, name) values
  ('sazeyar-docs', '${CUSTOMER}/calc-plan-1234abcd.pdf');
`
