-- LUCKYSTEEL / LUCKYWEB
-- Clean production-oriented Supabase schema
-- Run this file only in the LuckySteel project. It is independent of the old real-estate demo.
create extension if not exists pgcrypto;
create extension if not exists vector;

do $$ begin
  create type ls_role as enum ('customer','vendor_owner','vendor_staff','admin','operations','support','qc');
exception when duplicate_object then null; end $$;
do $$ begin
  create type ls_vendor_status as enum ('pending','active','suspended');
exception when duplicate_object then null; end $$;
do $$ begin
  create type ls_product_status as enum ('draft','active','archived');
exception when duplicate_object then null; end $$;
do $$ begin
  create type ls_quote_status as enum ('draft','submitted','priced','accepted','expired','rejected');
exception when duplicate_object then null; end $$;
do $$ begin
  create type ls_order_status as enum ('pending','confirmed','quality_check','loading','shipped','delivered','cancelled');
exception when duplicate_object then null; end $$;
do $$ begin
  create type ls_campaign_status as enum ('draft','pending','active','paused','completed');
exception when duplicate_object then null; end $$;
do $$ begin
  create type ls_estimate_status as enum ('draft','processing','ready','reviewed','converted');
exception when duplicate_object then null; end $$;

create table if not exists ls_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  role ls_role not null default 'customer',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ls_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  parent_id uuid references ls_categories(id) on delete set null,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists ls_vendors (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references ls_profiles(id) on delete set null,
  name text not null,
  slug text unique not null,
  city text,
  description text,
  status ls_vendor_status not null default 'pending',
  verified boolean not null default false,
  local_seo_score numeric(5,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ls_vendor_users (
  vendor_id uuid not null references ls_vendors(id) on delete cascade,
  user_id uuid not null references ls_profiles(id) on delete cascade,
  is_manager boolean not null default false,
  created_at timestamptz not null default now(),
  primary key(vendor_id,user_id)
);

create table if not exists ls_products (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid references ls_vendors(id) on delete set null,
  category_id uuid references ls_categories(id) on delete set null,
  sku text unique not null,
  name text not null,
  slug text unique not null,
  specification text,
  unit text not null default 'kg',
  status ls_product_status not null default 'draft',
  brand text,
  city text,
  attributes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ls_product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references ls_products(id) on delete cascade,
  url text not null,
  alt_text text,
  sort_order int not null default 0
);

create table if not exists ls_inventory (
  product_id uuid primary key references ls_products(id) on delete cascade,
  available_qty numeric(14,3) not null default 0,
  reserved_qty numeric(14,3) not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists ls_product_prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references ls_products(id) on delete cascade,
  price numeric(18,2) not null,
  currency text not null default 'IRR',
  price_type text not null default 'spot',
  valid_from timestamptz not null default now(),
  valid_to timestamptz,
  source text,
  created_at timestamptz not null default now()
);

create table if not exists ls_customer_profiles (
  user_id uuid primary key references ls_profiles(id) on delete cascade,
  company_name text,
  customer_type text,
  project_type text,
  created_at timestamptz not null default now()
);

create table if not exists ls_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references ls_profiles(id) on delete cascade,
  title text,
  recipient_name text,
  phone text,
  province text,
  city text,
  address_line text,
  postal_code text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists ls_carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references ls_profiles(id) on delete cascade,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ls_cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references ls_carts(id) on delete cascade,
  product_id uuid not null references ls_products(id) on delete cascade,
  quantity numeric(14,3) not null,
  created_at timestamptz not null default now()
);

create table if not exists ls_quotes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references ls_profiles(id) on delete restrict,
  vendor_id uuid references ls_vendors(id) on delete set null,
  status ls_quote_status not null default 'draft',
  notes text,
  requested_at timestamptz not null default now(),
  expires_at timestamptz
);

create table if not exists ls_quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references ls_quotes(id) on delete cascade,
  product_id uuid references ls_products(id) on delete set null,
  requested_quantity numeric(14,3) not null,
  quoted_unit_price numeric(18,2),
  notes text
);

create table if not exists ls_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null,
  customer_id uuid not null references ls_profiles(id) on delete restrict,
  vendor_id uuid references ls_vendors(id) on delete set null,
  quote_id uuid references ls_quotes(id) on delete set null,
  status ls_order_status not null default 'pending',
  total_amount numeric(20,2),
  currency text not null default 'IRR',
  delivery_city text,
  eta timestamptz,
  ai_risk_score numeric(5,2),
  ai_summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ls_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references ls_orders(id) on delete cascade,
  product_id uuid references ls_products(id) on delete set null,
  quantity numeric(14,3) not null,
  unit_price numeric(18,2),
  unit text
);

create table if not exists ls_order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references ls_orders(id) on delete cascade,
  status ls_order_status not null,
  note text,
  created_by uuid references ls_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists ls_shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references ls_orders(id) on delete cascade,
  carrier text,
  tracking_code text,
  status text not null default 'pending',
  eta timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists ls_shipment_events (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references ls_shipments(id) on delete cascade,
  event_type text not null,
  description text,
  event_at timestamptz not null default now()
);

create table if not exists ls_vendor_daily_metrics (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references ls_vendors(id) on delete cascade,
  metric_date date not null,
  orders_count int not null default 0,
  sales_amount numeric(20,2) not null default 0,
  page_views int not null default 0,
  reach int not null default 0,
  engagement numeric(8,2) not null default 0,
  conversion_rate numeric(8,2) not null default 0,
  local_seo_score numeric(5,2) not null default 0,
  unique(vendor_id, metric_date)
);

create table if not exists ls_vendor_leads (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references ls_vendors(id) on delete cascade,
  customer_id uuid references ls_profiles(id) on delete set null,
  source text,
  product_id uuid references ls_products(id) on delete set null,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create table if not exists ls_ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references ls_vendors(id) on delete cascade,
  name text not null,
  placement text not null,
  status ls_campaign_status not null default 'draft',
  budget numeric(20,2),
  starts_at timestamptz,
  ends_at timestamptz,
  targeting jsonb not null default '{}'::jsonb,
  metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists ls_project_estimates (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references ls_profiles(id) on delete set null,
  project_name text,
  file_url text,
  input_data jsonb not null default '{}'::jsonb,
  status ls_estimate_status not null default 'draft',
  total_estimated_weight numeric(14,3),
  confidence numeric(5,2),
  ai_summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ls_project_estimate_items (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references ls_project_estimates(id) on delete cascade,
  category text not null,
  description text,
  estimated_quantity numeric(14,3),
  unit text,
  confidence numeric(5,2),
  notes text
);

create table if not exists ls_knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  source_type text not null,
  source_url text,
  content_hash text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists ls_knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references ls_knowledge_sources(id) on delete cascade,
  content text not null,
  embedding vector(1536),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists ls_ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references ls_profiles(id) on delete set null,
  context_type text,
  context_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists ls_ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references ls_ai_conversations(id) on delete cascade,
  role text not null,
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists ls_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references ls_profiles(id) on delete cascade,
  title text not null,
  body text,
  type text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists ls_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references ls_profiles(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function ls_touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists trg_ls_profiles_updated on ls_profiles;
create trigger trg_ls_profiles_updated before update on ls_profiles for each row execute function ls_touch_updated_at();
drop trigger if exists trg_ls_vendors_updated on ls_vendors;
create trigger trg_ls_vendors_updated before update on ls_vendors for each row execute function ls_touch_updated_at();
drop trigger if exists trg_ls_products_updated on ls_products;
create trigger trg_ls_products_updated before update on ls_products for each row execute function ls_touch_updated_at();
drop trigger if exists trg_ls_orders_updated on ls_orders;
create trigger trg_ls_orders_updated before update on ls_orders for each row execute function ls_touch_updated_at();
drop trigger if exists trg_ls_project_estimates_updated on ls_project_estimates;
create trigger trg_ls_project_estimates_updated before update on ls_project_estimates for each row execute function ls_touch_updated_at();

create or replace function ls_bootstrap_profile()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  requested_role text := coalesce(new.raw_user_meta_data->>'requested_role','customer');
  safe_role ls_role := case when requested_role='vendor_owner' then 'vendor_owner'::ls_role else 'customer'::ls_role end;
  vendor_id uuid;
  base_name text := coalesce(nullif(new.raw_user_meta_data->>'full_name',''),'فروشگاه جدید');
  base_slug text := lower(regexp_replace(coalesce(nullif(new.raw_user_meta_data->>'full_name',''),'vendor-'||substr(new.id::text,1,8)), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(new.id::text,1,6);
begin
  insert into public.ls_profiles(id, full_name, phone, role)
  values(new.id, coalesce(new.raw_user_meta_data->>'full_name',''), new.phone, safe_role)
  on conflict (id) do update set full_name=excluded.full_name;

  if safe_role='vendor_owner' then
    insert into public.ls_vendors(owner_id,name,slug,status,verified)
    values(new.id, base_name, base_slug, 'pending', false)
    on conflict (slug) do update set owner_id=excluded.owner_id
    returning id into vendor_id;
    insert into public.ls_vendor_users(vendor_id,user_id,is_manager)
    values(vendor_id,new.id,true)
    on conflict do nothing;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created_ls on auth.users;
create trigger on_auth_user_created_ls after insert on auth.users
for each row execute function ls_bootstrap_profile();

create or replace function ls_is_admin()
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from ls_profiles where id=auth.uid() and role='admin');
$$;

create or replace function ls_is_vendor_member(target_vendor uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from ls_vendor_users where vendor_id=target_vendor and user_id=auth.uid());
$$;

alter table ls_profiles enable row level security;
alter table ls_categories enable row level security;
alter table ls_vendors enable row level security;
alter table ls_vendor_users enable row level security;
alter table ls_products enable row level security;
alter table ls_product_images enable row level security;
alter table ls_inventory enable row level security;
alter table ls_product_prices enable row level security;
alter table ls_customer_profiles enable row level security;
alter table ls_addresses enable row level security;
alter table ls_carts enable row level security;
alter table ls_cart_items enable row level security;
alter table ls_quotes enable row level security;
alter table ls_quote_items enable row level security;
alter table ls_orders enable row level security;
alter table ls_order_items enable row level security;
alter table ls_order_status_history enable row level security;
alter table ls_shipments enable row level security;
alter table ls_shipment_events enable row level security;
alter table ls_vendor_daily_metrics enable row level security;
alter table ls_vendor_leads enable row level security;
alter table ls_ad_campaigns enable row level security;
alter table ls_project_estimates enable row level security;
alter table ls_project_estimate_items enable row level security;
alter table ls_knowledge_sources enable row level security;
alter table ls_knowledge_chunks enable row level security;
alter table ls_ai_conversations enable row level security;
alter table ls_ai_messages enable row level security;
alter table ls_notifications enable row level security;
alter table ls_audit_logs enable row level security;

-- Public/catalog policies
drop policy if exists "ls categories public read" on ls_categories;
create policy "ls categories public read" on ls_categories for select using (is_active=true);
drop policy if exists "ls vendors public read" on ls_vendors;
create policy "ls vendors public read" on ls_vendors for select using (status='active');
drop policy if exists "ls products public read" on ls_products;
create policy "ls products public read" on ls_products for select using (status='active');
drop policy if exists "ls prices public read" on ls_product_prices;
create policy "ls prices public read" on ls_product_prices for select using (valid_to is null or valid_to > now());
drop policy if exists "ls images public read" on ls_product_images;
create policy "ls images public read" on ls_product_images for select using (true);

-- User-owned
drop policy if exists "ls profiles own" on ls_profiles;
create policy "ls profiles own" on ls_profiles for all using (id=auth.uid() or ls_is_admin()) with check (id=auth.uid() or ls_is_admin());
drop policy if exists "ls addresses own" on ls_addresses;
create policy "ls addresses own" on ls_addresses for all using (user_id=auth.uid() or ls_is_admin()) with check (user_id=auth.uid() or ls_is_admin());
drop policy if exists "ls carts own" on ls_carts;
create policy "ls carts own" on ls_carts for all using (user_id=auth.uid() or ls_is_admin()) with check (user_id=auth.uid() or ls_is_admin());
drop policy if exists "ls cart items own" on ls_cart_items;
create policy "ls cart items own" on ls_cart_items for all using (exists(select 1 from ls_carts c where c.id=cart_id and c.user_id=auth.uid()) or ls_is_admin()) with check (exists(select 1 from ls_carts c where c.id=cart_id and c.user_id=auth.uid()) or ls_is_admin());

drop policy if exists "ls customer profiles own" on ls_customer_profiles;
create policy "ls customer profiles own" on ls_customer_profiles for all using (user_id=auth.uid() or ls_is_admin()) with check (user_id=auth.uid() or ls_is_admin());

drop policy if exists "ls quotes own" on ls_quotes;
create policy "ls quotes own" on ls_quotes for all using (customer_id=auth.uid() or ls_is_admin() or ls_is_vendor_member(vendor_id)) with check (customer_id=auth.uid() or ls_is_admin() or ls_is_vendor_member(vendor_id));

drop policy if exists "ls quote items access" on ls_quote_items;
create policy "ls quote items access" on ls_quote_items for all using (
  exists(select 1 from ls_quotes q where q.id=quote_id and (q.customer_id=auth.uid() or ls_is_admin() or ls_is_vendor_member(q.vendor_id)))
) with check (
  exists(select 1 from ls_quotes q where q.id=quote_id and (q.customer_id=auth.uid() or ls_is_admin() or ls_is_vendor_member(q.vendor_id)))
);

drop policy if exists "ls orders access" on ls_orders;
create policy "ls orders access" on ls_orders for select using (customer_id=auth.uid() or ls_is_admin() or ls_is_vendor_member(vendor_id));
drop policy if exists "ls order items access" on ls_order_items;
create policy "ls order items access" on ls_order_items for select using (
 exists(select 1 from ls_orders o where o.id=order_id and (o.customer_id=auth.uid() or ls_is_admin() or ls_is_vendor_member(o.vendor_id)))
);
drop policy if exists "ls order history access" on ls_order_status_history;
create policy "ls order history access" on ls_order_status_history for select using (
 exists(select 1 from ls_orders o where o.id=order_id and (o.customer_id=auth.uid() or ls_is_admin() or ls_is_vendor_member(o.vendor_id)))
);
drop policy if exists "ls shipments access" on ls_shipments;
create policy "ls shipments access" on ls_shipments for select using (
 exists(select 1 from ls_orders o where o.id=order_id and (o.customer_id=auth.uid() or ls_is_admin() or ls_is_vendor_member(o.vendor_id)))
);
drop policy if exists "ls shipment events access" on ls_shipment_events;
create policy "ls shipment events access" on ls_shipment_events for select using (
 exists(select 1 from ls_shipments s join ls_orders o on o.id=s.order_id where s.id=shipment_id and (o.customer_id=auth.uid() or ls_is_admin() or ls_is_vendor_member(o.vendor_id)))
);

drop policy if exists "ls estimates own" on ls_project_estimates;
create policy "ls estimates own" on ls_project_estimates for all using (customer_id=auth.uid() or ls_is_admin()) with check (customer_id=auth.uid() or ls_is_admin());
drop policy if exists "ls estimate items access" on ls_project_estimate_items;
create policy "ls estimate items access" on ls_project_estimate_items for all using (
 exists(select 1 from ls_project_estimates e where e.id=estimate_id and (e.customer_id=auth.uid() or ls_is_admin()))
) with check (
 exists(select 1 from ls_project_estimates e where e.id=estimate_id and (e.customer_id=auth.uid() or ls_is_admin()))
);

drop policy if exists "ls notifications own" on ls_notifications;
create policy "ls notifications own" on ls_notifications for all using (user_id=auth.uid() or ls_is_admin()) with check (user_id=auth.uid() or ls_is_admin());

drop policy if exists "ls ai conversations own" on ls_ai_conversations;
create policy "ls ai conversations own" on ls_ai_conversations for all using (user_id=auth.uid() or ls_is_admin()) with check (user_id=auth.uid() or ls_is_admin());
drop policy if exists "ls ai messages access" on ls_ai_messages;
create policy "ls ai messages access" on ls_ai_messages for all using (
 exists(select 1 from ls_ai_conversations c where c.id=conversation_id and (c.user_id=auth.uid() or ls_is_admin()))
) with check (
 exists(select 1 from ls_ai_conversations c where c.id=conversation_id and (c.user_id=auth.uid() or ls_is_admin()))
);

-- Vendor policies
drop policy if exists "ls vendor users own" on ls_vendor_users;
create policy "ls vendor users own" on ls_vendor_users for select using (user_id=auth.uid() or ls_is_admin());
drop policy if exists "ls inventory vendor read" on ls_inventory;
create policy "ls inventory vendor read" on ls_inventory for select using (
 exists(select 1 from ls_products p where p.id=product_id and (ls_is_vendor_member(p.vendor_id) or ls_is_admin()))
);
drop policy if exists "ls vendor metrics member" on ls_vendor_daily_metrics;
create policy "ls vendor metrics member" on ls_vendor_daily_metrics for select using (ls_is_vendor_member(vendor_id) or ls_is_admin());
drop policy if exists "ls vendor leads member" on ls_vendor_leads;
create policy "ls vendor leads member" on ls_vendor_leads for select using (ls_is_vendor_member(vendor_id) or ls_is_admin());
drop policy if exists "ls campaigns member" on ls_ad_campaigns;
create policy "ls campaigns member" on ls_ad_campaigns for all using (ls_is_vendor_member(vendor_id) or ls_is_admin()) with check (ls_is_vendor_member(vendor_id) or ls_is_admin());

-- Knowledge: public read only if explicitly published through metadata
drop policy if exists "ls knowledge published" on ls_knowledge_sources;
create policy "ls knowledge published" on ls_knowledge_sources for select using (coalesce((metadata->>'published')::boolean,false)=true or ls_is_admin());
drop policy if exists "ls chunks published" on ls_knowledge_chunks;
create policy "ls chunks published" on ls_knowledge_chunks for select using (
  exists(select 1 from ls_knowledge_sources s where s.id=source_id and (coalesce((s.metadata->>'published')::boolean,false)=true or ls_is_admin()))
);

-- Admin full access policy on remaining tables
do $$
declare t text;
begin
  foreach t in array array[
    'ls_categories','ls_vendors','ls_vendor_users','ls_products','ls_product_images','ls_inventory',
    'ls_product_prices','ls_customer_profiles','ls_addresses','ls_carts','ls_cart_items','ls_quotes',
    'ls_quote_items','ls_orders','ls_order_items','ls_order_status_history','ls_shipments',
    'ls_shipment_events','ls_vendor_daily_metrics','ls_vendor_leads','ls_ad_campaigns',
    'ls_project_estimates','ls_project_estimate_items','ls_knowledge_sources','ls_knowledge_chunks',
    'ls_ai_conversations','ls_ai_messages','ls_notifications','ls_audit_logs'
  ] loop
    execute format('drop policy if exists "admin all %s" on %I', t, t);
    execute format('create policy "admin all %s" on %I for all using (ls_is_admin()) with check (ls_is_admin())', t, t);
  end loop;
end $$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Marketplace view
create or replace view ls_market_products
with (security_invoker=true) as
select
  p.id, p.sku, p.name, p.slug, p.specification, p.unit, p.brand, p.city,
  c.name as category_name,
  v.id as vendor_id, v.name as vendor_name, v.city as vendor_city, v.verified,
  i.available_qty,
  pp.price, pp.currency, pp.valid_from
from ls_products p
left join ls_categories c on c.id=p.category_id
left join ls_vendors v on v.id=p.vendor_id
left join ls_inventory i on i.product_id=p.id
left join lateral (
  select price,currency,valid_from from ls_product_prices x
  where x.product_id=p.id and (x.valid_to is null or x.valid_to>now())
  order by x.valid_from desc limit 1
) pp on true
where p.status='active';

-- Seed categories only; vendor/product seed is intentionally deferred until a real admin exists.
insert into ls_categories(name,slug,sort_order) values
('میلگرد','rebar',1),('تیرآهن','beam',2),('ورق','sheet',3),('پروفیل','profile',4),
('نبشی و ناودانی','angle-channel',5),('لوله','pipe',6),('استیل','steel',7),('سیم و کابل','wire-cable',8)
on conflict(slug) do nothing;

-- After first signup, promote a controlled account manually:
-- update ls_profiles set role='admin' where id='YOUR_AUTH_USER_UUID';
-- Then create vendors/products through the admin UI or controlled seed script.
