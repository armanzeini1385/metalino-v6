import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATION = path.join(ROOT, 'supabase/migrations/20261128121528_finance_live_remediation.sql')
const ROLLBACK = path.join(ROOT, 'artifacts/live-finance-rollback-2026-11-28.sql')
const uuid = () => crypto.randomUUID()
const literal = value => `'${String(value).replaceAll("'", "''")}'`

const LEGACY_FIXTURE = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;

create type public.ls_role as enum ('customer','vendor_owner','vendor_staff','admin','operations','support','qc');
create type public.ls_vendor_status as enum ('pending','active','suspended');
create type public.ls_order_status as enum ('pending','confirmed','quality_check','loading','shipped','delivered','cancelled');
create type public.ls_payment_status as enum ('pending','confirmed','rejected');
create type public.ls_settlement_status as enum ('requested','approved','rejected','paid');
create type public.ls_finance_event_kind as enum ('payment_in','commission','refund','payout','adjustment');

create table public.ls_profiles(
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role public.ls_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.ls_vendors(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.ls_profiles(id),
  name text not null,
  slug text not null unique,
  status public.ls_vendor_status not null default 'pending',
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.ls_vendor_users(
  vendor_id uuid not null references public.ls_vendors(id) on delete cascade,
  user_id uuid not null references public.ls_profiles(id) on delete cascade,
  is_manager boolean not null default false,
  primary key(vendor_id,user_id)
);
create table public.ls_orders(
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid not null references public.ls_profiles(id),
  vendor_id uuid references public.ls_vendors(id),
  status public.ls_order_status not null default 'pending',
  total_amount numeric(20,2),
  currency text not null default 'IRR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.ls_order_items(
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.ls_orders(id) on delete cascade,
  quantity numeric(14,3) not null,
  unit_price numeric(20,2) not null
);
create table public.ls_purchases_021(
  id uuid primary key default gen_random_uuid(),
  checkout_method text
);
create table public.ls_purchase_parts_021(
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.ls_purchases_021(id),
  order_id uuid not null references public.ls_orders(id)
);

create table public.ls_payments(
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.ls_orders(id) on delete restrict,
  customer_id uuid not null references public.ls_profiles(id) on delete restrict,
  amount numeric(20,2) not null,
  currency text not null default 'IRR',
  method text not null,
  bank_reference text,
  tracking_code text,
  paid_at timestamptz not null default now(),
  status public.ls_payment_status not null default 'pending',
  created_by uuid references public.ls_profiles(id) on delete restrict,
  idempotency_key text not null unique,
  confirmed_by uuid references public.ls_profiles(id) on delete restrict,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint ls_payments_amount_check check(amount > 0 and amount = round(amount,2)),
  constraint ls_payments_method_check check(method in ('bank_transfer','cash','cheque','other')),
  constraint ls_payments_idempotency_check check(length(idempotency_key) between 8 and 120)
);
create unique index ls_payments_reference_uniq on public.ls_payments(bank_reference) where bank_reference is not null;

create table public.ls_refunds(
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.ls_payments(id) on delete restrict,
  order_id uuid not null references public.ls_orders(id) on delete restrict,
  amount numeric(20,2) not null,
  reason text not null,
  status text not null default 'pending',
  approved_by uuid references public.ls_profiles(id) on delete restrict,
  approved_at timestamptz,
  created_by uuid references public.ls_profiles(id) on delete restrict,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  constraint ls_refunds_amount_check check(amount > 0 and amount = round(amount,2)),
  constraint ls_refunds_reason_check check(length(trim(reason)) between 5 and 1000),
  constraint ls_refunds_status_check check(status in ('pending','approved','rejected','paid')),
  constraint ls_refunds_idempotency_check check(length(idempotency_key) between 8 and 120)
);

create table public.ls_settlements(
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.ls_vendors(id) on delete restrict,
  amount_requested numeric(20,2) not null,
  amount_approved numeric(20,2),
  status public.ls_settlement_status not null default 'requested',
  bank_reference text,
  note text,
  requested_by uuid not null references public.ls_profiles(id) on delete restrict,
  approved_by uuid references public.ls_profiles(id) on delete restrict,
  approved_at timestamptz,
  paid_at timestamptz,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ls_settlements_amount_requested_check check(amount_requested > 0 and amount_requested = round(amount_requested,2)),
  constraint ls_settlements_amount_approved_check check(amount_approved is null or amount_approved > 0 and amount_approved <= amount_requested),
  constraint ls_settlements_idempotency_check check(length(idempotency_key) between 8 and 120)
);
create unique index ls_settlements_bank_reference_uniq on public.ls_settlements(bank_reference) where bank_reference is not null;
create unique index ls_settlements_one_open_per_vendor on public.ls_settlements(vendor_id) where status in ('requested','approved');

create table public.ls_finance_events(
  id uuid primary key default gen_random_uuid(),
  seq bigserial not null unique,
  kind public.ls_finance_event_kind not null,
  direction smallint not null,
  amount numeric(20,2) not null,
  currency text not null default 'IRR',
  order_id uuid references public.ls_orders(id) on delete restrict,
  vendor_id uuid references public.ls_vendors(id) on delete restrict,
  customer_id uuid references public.ls_profiles(id) on delete restrict,
  payment_id uuid,
  refund_id uuid,
  settlement_id uuid,
  reverses_event uuid references public.ls_finance_events(id) on delete restrict,
  idempotency_key text not null unique,
  memo text,
  created_by uuid references public.ls_profiles(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  constraint ls_finance_events_amount_check check(amount > 0 and amount = round(amount,2)),
  constraint ls_finance_events_direction_check check(direction in (-1,1)),
  constraint ls_finance_events_currency_check check(length(currency) between 3 and 3),
  constraint ls_finance_events_idempotency_check check(length(idempotency_key) between 3 and 120)
);
create index ls_finance_events_vendor_idx on public.ls_finance_events(vendor_id,created_at desc);
create index ls_finance_events_order_idx on public.ls_finance_events(order_id,created_at);

create table public.ls_finance_settings(
  key text primary key,
  value text not null,
  description text,
  updated_by uuid references public.ls_profiles(id) on delete restrict,
  updated_at timestamptz not null default now()
);
create table public.ls_audit_logs(
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.ls_profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.ls_is_admin() returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.ls_profiles where id=auth.uid() and role='admin')
$$;
create or replace function public.ls_is_vendor_member(target_vendor uuid) returns boolean language sql stable security definer
set search_path=pg_catalog,pg_temp as $$
  select exists(select 1 from public.ls_vendor_users m join public.ls_profiles p on p.id=m.user_id
    join public.ls_vendors v on v.id=m.vendor_id where m.user_id=auth.uid() and m.vendor_id=target_vendor
    and p.role in ('vendor_owner','vendor_staff') and v.status='active' and v.verified)
$$;
create or replace function public.ls_finance_setting_number_018(p_key text,p_default numeric) returns numeric
language plpgsql stable security definer set search_path=pg_catalog,pg_temp set row_security=off as $$
declare v_value numeric; begin
  select value::numeric into v_value from public.ls_finance_settings where key=p_key;
  return coalesce(v_value,p_default);
end $$;
create or replace function public.ls_post_settlement_order_036(p_order uuid) returns boolean
language sql stable security definer set search_path=pg_catalog,public,pg_temp set row_security=off as $$
  select exists(select 1 from public.ls_purchase_parts_021 pp join public.ls_purchases_021 p on p.id=pp.purchase_id
    where pp.order_id=p_order and p.checkout_method='post_settlement')
$$;
create or replace function public.ls_finance_no_mutation() returns trigger language plpgsql security invoker
set search_path=pg_catalog,pg_temp as $$ begin raise exception 'Finance ledger is immutable'; end $$;
create trigger trg_ls_finance_events_legacy_guard before update or delete on public.ls_finance_events
for each row execute function public.ls_finance_no_mutation();
create or replace function public.ls_audit_rpc() returns trigger language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$ begin return new; end $$;

create or replace function public.ls_finance_confirm_payment(uuid) returns void language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$ begin raise exception 'legacy confirmation is broken'; end $$;
create or replace function public.ls_finance_record_payment(uuid,numeric,text,text,text,timestamptz,text) returns uuid language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$ begin raise exception 'legacy payment recording is broken'; end $$;
create or replace function public.ls_finance_record_refund(uuid,numeric,text,text) returns uuid language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$ begin raise exception 'legacy refund is broken'; end $$;
create or replace function public.ls_finance_request_settlement(uuid,numeric,text) returns uuid language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$ begin raise exception 'legacy settlement request is incomplete'; end $$;
create or replace function public.ls_finance_decide_settlement(uuid,boolean,numeric default null,text default null) returns void language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$ begin raise exception 'legacy settlement decision is incomplete'; end $$;
create or replace function public.ls_finance_pay_settlement(uuid,text) returns void language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$ begin raise exception 'legacy payout is untested'; end $$;
create or replace function public.ls_finance_vendor_balance(uuid) returns numeric language plpgsql stable security definer
set search_path=pg_catalog,public,pg_temp as $$ begin return 0; end $$;

alter table public.ls_payments enable row level security;
alter table public.ls_refunds enable row level security;
alter table public.ls_settlements enable row level security;
alter table public.ls_finance_events enable row level security;
alter table public.ls_finance_settings enable row level security;
alter table public.ls_orders enable row level security;
alter table public.ls_order_items enable row level security;
create policy admin_all_ls_payments on public.ls_payments for all to authenticated using(public.ls_is_admin()) with check(public.ls_is_admin());
create policy admin_all_ls_refunds on public.ls_refunds for all to authenticated using(public.ls_is_admin()) with check(public.ls_is_admin());
create policy admin_all_ls_settlements on public.ls_settlements for all to authenticated using(public.ls_is_admin()) with check(public.ls_is_admin());
create policy admin_all_ls_finance_events on public.ls_finance_events for all to authenticated using(public.ls_is_admin()) with check(public.ls_is_admin());
create policy read_own_ls_payments on public.ls_payments for select to authenticated using(customer_id=(select auth.uid()) or exists(select 1 from public.ls_orders o where o.id=order_id and public.ls_is_vendor_member(o.vendor_id)));
create policy read_own_ls_refunds on public.ls_refunds for select to authenticated using(exists(select 1 from public.ls_payments p where p.id=payment_id and p.customer_id=(select auth.uid())));
create policy read_own_ls_settlements on public.ls_settlements for select to authenticated using(public.ls_is_vendor_member(vendor_id));
create policy read_own_ls_finance_events on public.ls_finance_events for select to authenticated using(customer_id=(select auth.uid()) or vendor_id is not null and public.ls_is_vendor_member(vendor_id));
create policy admin_all_ls_finance_settings on public.ls_finance_settings for all to authenticated using(public.ls_is_admin()) with check(public.ls_is_admin());
create policy ls_orders_access on public.ls_orders for select to authenticated using(
  customer_id=(select auth.uid()) or public.ls_is_admin() or public.ls_is_vendor_member(vendor_id)
);
create policy ls_order_items_access on public.ls_order_items for select to authenticated using(
  exists(select 1 from public.ls_orders o where o.id=order_id and (o.customer_id=(select auth.uid()) or public.ls_is_admin() or public.ls_is_vendor_member(o.vendor_id)))
);
grant select,insert,update,delete on public.ls_payments,public.ls_refunds,public.ls_settlements,public.ls_finance_events to authenticated;
grant select on public.ls_orders,public.ls_order_items to authenticated;
grant select,insert,update on public.ls_finance_settings to authenticated;
grant execute on function public.ls_finance_confirm_payment(uuid),public.ls_finance_record_payment(uuid,numeric,text,text,text,timestamptz,text),
  public.ls_finance_record_refund(uuid,numeric,text,text),public.ls_finance_request_settlement(uuid,numeric,text),
  public.ls_finance_decide_settlement(uuid,boolean,numeric,text),public.ls_finance_pay_settlement(uuid,text),
  public.ls_finance_vendor_balance(uuid),public.ls_finance_no_mutation(),public.ls_audit_rpc() to authenticated;

create view public.ls_finance_order_summary with (security_invoker=true) as
select o.id as order_id,o.order_number,o.customer_id,o.vendor_id,o.total_amount,
  coalesce(sum(e.amount) filter(where e.kind='payment_in'),0)::numeric as received,
  coalesce(-sum(e.amount) filter(where e.kind='refund'),0)::numeric as refunded,
  coalesce(-sum(e.amount) filter(where e.kind='commission'),0)::numeric as commission,
  coalesce(sum(e.direction::numeric*e.amount),0)::numeric as net_position
from public.ls_orders o
left join public.ls_finance_events e on e.order_id=o.id
group by o.id,o.order_number,o.customer_id,o.vendor_id,o.total_amount;
grant select on public.ls_finance_order_summary to authenticated;

insert into public.ls_finance_settings(key,value,description) values
  ('checkout_deposit_percent','30','Checkout deposit percentage'),
  ('platform_pricing_default_markup','0','Platform pricing markup'),
  ('platform_pricing_enabled','false','Platform pricing switch'),
  ('refund_commission_mode','keep','Refund commission mode'),
  ('settlement_min_amount','100000','Minimum settlement amount'),
  ('settlement_min_days','7','Minimum days between paid settlements');
`

async function expectError(fn, pattern, label) {
  let error
  try { await fn() } catch (caught) { error = caught }
  assert(error, `${label}: expected an error`)
  if (pattern) assert(pattern.test(error.message), `${label}: unexpected error: ${error.message}`)
}

async function asUser(db, uid) {
  await db.exec('reset role;')
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`)
}

async function asOwner(db) {
  await db.exec('reset role;')
  await db.exec("select set_config('request.jwt.claim.sub', '', false);")
}

async function asService(db) {
  await db.exec('reset role;')
  await db.exec("set role service_role; select set_config('request.jwt.claim.sub', '', false);")
}

async function one(db, sql, params) {
  const result = await db.query(sql, params)
  const row = result.rows[0]
  if (!row) return undefined
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [
    key,
    typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value) ? Number(value) : value
  ]))
}

async function scalar(db, sql, params) {
  const row = await one(db, sql, params)
  const value = row ? Object.values(row)[0] : undefined
  return typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value) ? Number(value) : value
}

test('finance live remediation applies to a legacy fixture and enforces transactional controls', async t => {
  const db = new PGlite()
  const migration = fs.readFileSync(MIGRATION, 'utf8')
  const rollback = fs.readFileSync(ROLLBACK, 'utf8')
  const ids = {
    customer: uuid(), vendor: uuid(), otherVendor: uuid(), admin: uuid(), outsider: uuid()
  }
  const vendorId = uuid()
  const otherVendorId = uuid()
  const orderId = uuid()
  const adminOrderId = uuid()
  let firstPaymentId
  let secondPaymentId
  let settlementId
  let openSettlementId

  try {
    await db.exec(LEGACY_FIXTURE)
    await db.exec(migration)

    await t.test('schema, settings and live-only objects are preserved', async () => {
      const labels = await db.query("select enumlabel from pg_enum where enumtypid='public.ls_payment_status'::regtype order by enumsortorder")
      assert.deepEqual(labels.rows.map(row => row.enumlabel), ['pending','confirmed','rejected','failed','refunded'], 'payment enum labels')
      const settings = await db.query('select key,value from public.ls_finance_settings order by key')
      assert.equal(settings.rows.length, 6, 'finance settings count')
      assert.equal(settings.rows.find(row => row.key === 'refund_commission_mode')?.value, 'keep', 'refund mode unchanged')
      assert.equal(settings.rows.find(row => row.key === 'settlement_min_amount')?.value, '100000', 'minimum settlement unchanged')
      const columns = await db.query("select column_name from information_schema.columns where table_schema='public' and table_name='ls_settlements'")
      const names = columns.rows.map(row => row.column_name)
      for (const name of ['currency','decided_by','decided_at','decision_note','approved_by','approved_at','note']) {
        assert(names.includes(name), `settlement column ${name}`)
      }
      const indexes = await db.query("select indexname from pg_indexes where schemaname='public' and tablename in ('ls_payments','ls_settlements','ls_finance_events')")
      const indexNames = indexes.rows.map(row => row.indexname)
      for (const name of ['ls_payments_reference_uniq','ls_settlements_bank_reference_uniq','ls_settlements_one_open_per_vendor','ls_finance_events_seq_key']) {
        assert(indexNames.includes(name), `preserved index ${name}`)
      }
      const seq = await one(db, "select column_default,is_identity from information_schema.columns where table_schema='public' and table_name='ls_finance_events' and column_name='seq'")
      assert(seq?.column_default?.includes('nextval'), 'live seq default preserved')
    })

    await t.test('direct DML and trigger EXECUTE grants are removed', async () => {
      for (const table of ['ls_payments','ls_refunds','ls_settlements','ls_finance_events']) {
        for (const privilege of ['INSERT','UPDATE','DELETE']) {
          assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.${table}','${privilege}')`), false, `${table} ${privilege}`)
        }
        assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.${table}','SELECT')`), true, `${table} SELECT`)
      }
      for (const signature of ['public.ls_finance_no_mutation()','public.ls_finance_settings_touch_018()','public.ls_finance_settlement_legacy_sync_048()','public.ls_audit_rpc()']) {
        assert.equal(await scalar(db, `select has_function_privilege('authenticated',${literal(signature)}::regprocedure,'EXECUTE')`), false, `${signature} EXECUTE`)
      }
      const view = await one(db, "select reloptions from pg_class where oid='public.ls_finance_order_summary'::regclass")
      assert(view?.reloptions?.includes('security_invoker=true'), 'finance summary is security invoker')
    })

    await db.query(`insert into auth.users(id,email) values ($1,'customer@example.test'),($2,'vendor@example.test'),($3,'other-vendor@example.test'),($4,'admin@example.test'),($5,'outsider@example.test')`,
      [ids.customer,ids.vendor,ids.otherVendor,ids.admin,ids.outsider])
    await db.query(`insert into public.ls_profiles(id,full_name,role) values
      ($1,'Customer','customer'),($2,'Vendor','vendor_owner'),($3,'Other vendor','vendor_owner'),($4,'Admin','admin'),($5,'Outsider','customer')`,
      [ids.customer,ids.vendor,ids.otherVendor,ids.admin,ids.outsider])
    await db.query(`insert into public.ls_vendors(id,owner_id,name,slug,status,verified) values
      ($1,$2,'Vendor A','vendor-a','active',true),($3,$4,'Vendor B','vendor-b','active',true)`,
      [vendorId,ids.vendor,otherVendorId,ids.otherVendor])
    await db.query('insert into public.ls_vendor_users(vendor_id,user_id,is_manager) values ($1,$2,true),($3,$4,true)',
      [vendorId,ids.vendor,otherVendorId,ids.otherVendor])
    await db.query(`insert into public.ls_orders(id,order_number,customer_id,vendor_id,status,total_amount,currency)
      values ($1,'ORD-1001',$2,$3,'confirmed',1000000,'IRR'),($4,'ORD-1002',$2,$3,'confirmed',500,'IRR')`,
      [orderId,ids.customer,vendorId,adminOrderId])
    await db.query('insert into public.ls_order_items(order_id,quantity,unit_price) values ($1,2,250000),($1,2,250000)', [orderId])
    await db.query("insert into public.ls_finance_settings(key,value,description) values ('commission_rate','10','Test commission rate')")

    await t.test('customer payment is pending, idempotent and admin confirmation writes the ledger', async () => {
      await asUser(db, ids.customer)
      firstPaymentId = await scalar(db, `select public.ls_finance_record_payment($1,400000,'bank_transfer','BANK-400',null,null,'pay-customer-0001')`, [orderId])
      const pending = await one(db, 'select status,created_by from public.ls_payments where id=$1', [firstPaymentId])
      assert.equal(pending?.status, 'pending', 'customer payment pending')
      assert.equal(pending?.created_by, ids.customer, 'customer recorded payment')
      assert.equal(await scalar(db, 'select count(*) from public.ls_finance_events'), 0, 'no ledger before confirmation')
      const replay = await scalar(db, `select public.ls_finance_record_payment($1,400000,'bank_transfer','BANK-400',null,null,'pay-customer-0001')`, [orderId])
      assert.equal(replay, firstPaymentId, 'payment replay returns same id')
      await expectError(() => db.query(`select public.ls_finance_record_payment($1,400001,'bank_transfer','BANK-400',null,null,'pay-customer-0001')`, [orderId]), /payload mismatch/i, 'payment payload mismatch')

      await asUser(db, ids.admin)
      await db.query('select public.ls_finance_confirm_payment($1)', [firstPaymentId])
      await db.query('select public.ls_finance_confirm_payment($1)', [firstPaymentId])
      const confirmed = await one(db, 'select status,confirmed_by,confirmed_at,updated_at from public.ls_payments where id=$1', [firstPaymentId])
      assert.equal(confirmed?.status, 'confirmed', 'payment confirmed')
      assert.equal(confirmed?.confirmed_by, ids.admin, 'confirmation actor')
      assert(confirmed?.confirmed_at && confirmed?.updated_at, 'confirmation timestamps')
      assert.equal(await scalar(db, "select count(*) from public.ls_finance_events where payment_id=$1 and kind='payment_in'", [firstPaymentId]), 1, 'one payment ledger row')
      assert.equal(await scalar(db, "select amount from public.ls_finance_events where payment_id=$1 and kind='commission'", [firstPaymentId]), 40000, 'commission ledger row')

      await asUser(db, ids.customer)
      secondPaymentId = await scalar(db, `select public.ls_finance_record_payment($1,600000,'bank_transfer','BANK-600',null,null,'pay-customer-0002')`, [orderId])
      await asUser(db, ids.admin)
      await db.query('select public.ls_finance_confirm_payment($1)', [secondPaymentId])
      assert.equal(await scalar(db, "select count(*) from public.ls_payments where order_id=$1 and status='confirmed'", [orderId]), 2, 'two confirmed payments')
      await expectError(() => db.query(`select public.ls_finance_record_payment($1,1,'bank_transfer','BANK-OVER',null,null,'pay-customer-0003')`, [orderId]), /exceeds order total/i, 'overpayment blocked')
      assert.equal(await scalar(db, 'select public.ls_finance_vendor_balance($1)', [vendorId]), 900000, 'vendor balance after commission')
    })

    await t.test('admin payment recording confirms atomically', async () => {
      await asUser(db, ids.admin)
      const paymentId = await scalar(db, `select public.ls_finance_record_payment($1,100,'cash','ADMIN-CASH',null,null,'pay-admin-000001')`, [adminOrderId])
      assert.equal(await scalar(db, 'select status from public.ls_payments where id=$1', [paymentId]), 'confirmed', 'admin payment auto-confirmed')
      const replay = await scalar(db, `select public.ls_finance_record_payment($1,100,'cash','ADMIN-CASH',null,null,'pay-admin-000001')`, [adminOrderId])
      assert.equal(replay, paymentId, 'admin payment replay returns same id')
      assert.equal(await scalar(db, 'select count(*) from public.ls_payments where order_id=$1', [adminOrderId]), 1, 'admin replay does not duplicate payment')
    })

    await t.test('partial and full refunds reverse commission and preserve idempotency', async () => {
      await asUser(db, ids.admin)
      await db.query("update public.ls_finance_settings set value='proportional' where key='refund_commission_mode'")
      const partial = await scalar(db, `select public.ls_finance_record_refund($1,200000,'Partial refund approved','refund-partial-001')`, [firstPaymentId])
      assert.equal(await scalar(db, 'select status from public.ls_payments where id=$1', [firstPaymentId]), 'confirmed', 'partial refund keeps confirmed')
      assert.equal(await scalar(db, "select amount from public.ls_finance_events where refund_id=$1 and kind='commission' and direction=1", [partial]), 20000, 'proportional commission reversal')
      const replay = await scalar(db, `select public.ls_finance_record_refund($1,200000,'Partial refund approved','refund-partial-001')`, [firstPaymentId])
      assert.equal(replay, partial, 'refund replay returns same id')
      assert.equal(await scalar(db, "select count(*) from public.ls_finance_events where refund_id=$1", [partial]), 2, 'refund replay does not duplicate ledger')
      await expectError(() => db.query(`select public.ls_finance_record_refund($1,200000,'Different reason','refund-partial-001')`, [firstPaymentId]), /payload mismatch/i, 'refund payload mismatch')

      const full = await scalar(db, `select public.ls_finance_record_refund($1,200000,'Remaining refund approved','refund-full-000001')`, [firstPaymentId])
      assert.equal(await scalar(db, 'select status from public.ls_payments where id=$1', [firstPaymentId]), 'refunded', 'full refund status')
      assert.equal(await scalar(db, "select amount from public.ls_finance_events where refund_id=$1 and kind='commission' and direction=1", [full]), 20000, 'remaining commission reversal')
      await expectError(() => db.query(`select public.ls_finance_record_refund($1,1,'Extra refund','refund-extra-00001')`, [firstPaymentId]), /Only confirmed payments/i, 'refunded payment cannot be refunded again')
    })

    await t.test('settlement request, decision, payout and frontend columns are consistent', async () => {
      await asUser(db, ids.vendor)
      settlementId = await scalar(db, `select public.ls_finance_request_settlement($1,500000,'settlement-request-001')`, [vendorId])
      const replay = await scalar(db, `select public.ls_finance_request_settlement($1,500000,'settlement-request-001')`, [vendorId])
      assert.equal(replay, settlementId, 'settlement replay returns same id')
      await expectError(() => db.query(`select public.ls_finance_request_settlement($1,500001,'settlement-request-001')`, [vendorId]), /payload mismatch/i, 'settlement payload mismatch')
      await expectError(() => db.query(`select public.ls_finance_request_settlement($1,50000,'settlement-request-002')`, [vendorId]), /exceeds uncommitted/i, 'open settlement commitment enforced')
      const vendorRows = await db.query('select decision_note,decided_at from public.ls_settlements where vendor_id=$1', [vendorId])
      assert.equal(vendorRows.rows.length, 1, 'vendor settlement query uses canonical columns')

      await asUser(db, ids.admin)
      await db.query(`select public.ls_finance_decide_settlement($1,true,450000,'Approved after reconciliation')`, [settlementId])
      const approved = await one(db, 'select status,amount_approved,decision_note,decided_by,decided_at,note,approved_by,approved_at from public.ls_settlements where id=$1', [settlementId])
      assert.equal(approved?.status, 'approved', 'settlement approved')
      assert.equal(approved?.amount_approved, 450000, 'approved amount')
      assert.equal(approved?.decision_note, 'Approved after reconciliation', 'canonical note')
      assert.equal(approved?.note, approved?.decision_note, 'legacy note mirrored')
      assert.equal(approved?.decided_by, ids.admin, 'canonical decision actor')
      assert.equal(approved?.approved_by, ids.admin, 'legacy decision actor mirrored')
      assert(approved?.decided_at && approved?.approved_at, 'decision timestamps mirrored')

      await db.query(`select public.ls_finance_pay_settlement($1,'BANK-PAYOUT-001')`, [settlementId])
      await db.query(`select public.ls_finance_pay_settlement($1,'BANK-PAYOUT-001')`, [settlementId])
      assert.equal(await scalar(db, 'select status from public.ls_settlements where id=$1', [settlementId]), 'paid', 'settlement paid')
      assert.equal(await scalar(db, 'select public.ls_finance_vendor_balance($1)', [vendorId]), 90090, 'vendor balance after payout')
      await expectError(() => db.query(`select public.ls_finance_pay_settlement($1,'BANK-PAYOUT-002')`, [settlementId]), /already paid/i, 'different payout reference rejected')
      await asUser(db, ids.vendor)
      await expectError(() => db.query(`select public.ls_finance_request_settlement($1,95000,'settlement-request-003')`, [vendorId]), /exceeds uncommitted/i, 'payout reduced available balance')

      await asUser(db, ids.admin)
      await db.query("update public.ls_finance_settings set value='0' where key='settlement_min_amount'")
      await db.query("update public.ls_finance_settings set value='0' where key='settlement_min_days'")
      const setting = await one(db, "select updated_by,updated_at from public.ls_finance_settings where key='settlement_min_amount'")
      assert.equal(setting?.updated_by, ids.admin, 'settings update actor')
      assert(setting?.updated_at, 'settings update timestamp')
      await asUser(db, ids.vendor)
      openSettlementId = await scalar(db, `select public.ls_finance_request_settlement($1,90000,'settlement-request-004')`, [vendorId])
      await asUser(db, ids.admin)
      await db.query(`select public.ls_finance_decide_settlement($1,true,null,'Second payout')`, [openSettlementId])
      await expectError(() => db.query(`select public.ls_finance_pay_settlement($1,'BANK-PAYOUT-001')`, [openSettlementId]), /Duplicate bank reference/i, 'duplicate bank reference blocked')
    })

    await t.test('refund cannot consume balance committed to open settlements', async () => {
      await asUser(db, ids.vendor)
      assert(openSettlementId, 'approved open settlement exists')
      assert.equal(await scalar(db, "select coalesce(sum(case when status='requested' then amount_requested else amount_approved end),0) from public.ls_settlements where vendor_id=$1 and status in ('requested','approved')", [vendorId]), 90000, 'open settlement commitment')
      await asUser(db, ids.admin)
      await expectError(() => db.query(`select public.ls_finance_record_refund($1,1000,'Refund against committed balance','refund-committed-001')`, [secondPaymentId]), /open settlements/i, 'refund commitment guard')
      assert.equal(await scalar(db, 'select count(*) from public.ls_refunds where idempotency_key=$1', ['refund-committed-001']), 0, 'failed refund rolled back')
    })

    await t.test('RLS, balance authorization and direct writes are enforced', async () => {
      await asUser(db, ids.outsider)
      await expectError(() => db.query('select public.ls_finance_vendor_balance($1)', [vendorId]), /Not allowed/i, 'outsider balance denied')
      assert.equal(await scalar(db, 'select count(*) from public.ls_payments'), 0, 'outsider cannot read payments')
      assert.equal(await scalar(db, 'select count(*) from public.ls_settlements'), 0, 'outsider cannot read settlements')
      assert.equal(await scalar(db, 'select count(*) from public.ls_finance_order_summary'), 0, 'invoker view respects order RLS')
      await expectError(() => db.query('update public.ls_payments set amount=amount where id=$1', [firstPaymentId]), /permission denied/i, 'direct payment update denied')
      await expectError(() => db.query("insert into public.ls_finance_events(kind,direction,amount,vendor_id,idempotency_key,created_by) values ('adjustment',1,1,$1,'direct-event-0001',$2)", [vendorId,ids.outsider]), /permission denied/i, 'direct ledger insert denied')

      await asUser(db, ids.admin)
      const adminSummary = await one(db, 'select received,refunded,commission,net_position from public.ls_finance_order_summary where order_id=$1', [orderId])
      assert.equal(adminSummary?.received, 1000000, 'live-shaped summary received total')
      assert.equal(adminSummary?.refunded, 400000, 'live-shaped summary refund total')
      assert.equal(adminSummary?.commission, 60000, 'live-shaped summary nets commission reversals')
      assert.equal(adminSummary?.net_position, 540000, 'live-shaped summary net position')

      await asUser(db, ids.customer)
      assert.equal(await scalar(db, 'select count(*) from public.ls_payments'), 3, 'customer reads own payments')
      const customerSummary = await one(db, 'select received,refunded,commission,net_position from public.ls_finance_order_summary where order_id=$1', [orderId])
      assert.equal(customerSummary?.received, 1000000, 'customer summary received total')
      assert.equal(customerSummary?.refunded, 400000, 'customer summary refund total')
      assert.equal(customerSummary?.commission, 0, 'customer cannot see commission ledger rows')
      assert.equal(customerSummary?.net_position, 600000, 'invoker view applies caller ledger visibility')

      await asUser(db, ids.otherVendor)
      assert.equal(await scalar(db, 'select count(*) from public.ls_payments'), 0, 'other vendor cannot read payments')
      await asUser(db, ids.vendor)
      assert.equal(await scalar(db, 'select public.ls_finance_vendor_balance($1)', [vendorId]), 90090, 'vendor balance remains the ledger balance while commitments are separate')
    })

    await t.test('ledger is immutable even for a privileged service role', async () => {
      await asOwner(db)
      await db.exec('grant all on public.ls_finance_events to service_role;')
      await asService(db)
      await expectError(() => db.query("update public.ls_finance_events set memo='tampered' where idempotency_key='pay:'||$1", [firstPaymentId]), /immutable/i, 'ledger update blocked')
      await expectError(() => db.query("delete from public.ls_finance_events where idempotency_key='pay:'||$1", [firstPaymentId]), /immutable/i, 'ledger delete blocked')
      await expectError(() => db.exec('truncate table public.ls_finance_events'), /immutable/i, 'ledger truncate blocked')
    })

    await t.test('function search paths are fixed and the migration is repeatable', async () => {
      await asOwner(db)
      const functions = await db.query(`select p.proname,p.proconfig from pg_proc p
        where p.pronamespace='public'::regnamespace and p.prokind='f'
          and p.proname in ('ls_finance_confirm_payment','ls_finance_record_payment','ls_finance_record_refund',
            'ls_finance_request_settlement','ls_finance_decide_settlement','ls_finance_pay_settlement',
            'ls_finance_vendor_balance','ls_finance_setting_number_018','ls_post_settlement_order_036','ls_is_admin')`)
      for (const row of functions.rows) {
        const config = row.proconfig || []
        assert(config.includes('search_path=pg_catalog, pg_temp'), `${row.proname} search_path`)
        assert(!config.some(value => value === 'search_path=pg_catalog, public, pg_temp'), `${row.proname} mutable public path`)
      }
      const before = await scalar(db, 'select count(*) from public.ls_finance_events')
      await db.exec(migration)
      const after = await scalar(db, 'select count(*) from public.ls_finance_events')
      assert.equal(after, before, 'repeat migration preserves ledger rows')
      assert.equal(await scalar(db, 'select count(*) from public.ls_settlements'), 2, 'repeat migration preserves settlements')
      assert.equal(await scalar(db, "select count(*) from pg_policies where schemaname='public' and policyname='read_own_ls_finance_events'"), 0, 'legacy permissive event policy removed')
    })

    await t.test('snapshot-generated rollback restores prestate controls without deleting rows', async () => {
      await asOwner(db)
      const tables = ['ls_payments','ls_refunds','ls_settlements','ls_finance_events','ls_finance_settings']
      const before = {}
      for (const table of tables) before[table] = await scalar(db, `select count(*) from public.${table}`)
      await db.exec(rollback)
      for (const table of tables) {
        assert.equal(await scalar(db, `select count(*) from public.${table}`), before[table], `rollback preserves ${table} rows`)
      }
      assert.equal(await scalar(db, "select has_table_privilege('authenticated','public.ls_payments','INSERT')"), true, 'rollback restores previous table ACL')
      assert.equal(await scalar(db, "select has_function_privilege('authenticated','public.ls_finance_no_mutation()','EXECUTE')"), true, 'rollback restores previous trigger ACL')
      const admin = await one(db, "select proconfig from pg_proc where oid='public.ls_is_admin()'::regprocedure")
      assert(admin?.proconfig?.includes('search_path=public'), 'rollback restores previous helper configuration')
      const viewColumns = await db.query("select column_name from information_schema.columns where table_schema='public' and table_name='ls_finance_order_summary'")
      const viewNames = viewColumns.rows.map(row => row.column_name)
      assert(viewNames.includes('order_id') && viewNames.includes('received') && !viewNames.includes('line_count'), 'rollback restores live view shape')
      const labels = await db.query("select enumlabel from pg_enum where enumtypid='public.ls_payment_status'::regtype order by enumsortorder")
      assert.deepEqual(labels.rows.map(row => row.enumlabel), ['pending','confirmed','rejected','failed','refunded'], 'rollback retains enum labels')
      const added = await one(db, "select exists(select 1 from information_schema.columns where table_schema='public' and table_name='ls_settlements' and column_name='decision_note') as present")
      assert.equal(added?.present, true, 'rollback retains additive columns')

      await db.exec(migration)
      assert.equal(await scalar(db, "select has_table_privilege('authenticated','public.ls_payments','INSERT')"), false, 'forward migration can be reapplied after rollback')
      assert.equal(await scalar(db, 'select count(*) from public.ls_finance_events'), before.ls_finance_events, 'reapply preserves ledger rows')
    })

    await t.test('a missing finance view is recreated with canonical columns', async () => {
      await asOwner(db)
      const before = await scalar(db, 'select count(*) from public.ls_finance_events')
      await db.exec('drop view public.ls_finance_order_summary;')
      await db.exec(migration)
      const columns = await db.query("select column_name from information_schema.columns where table_schema='public' and table_name='ls_finance_order_summary'")
      const names = columns.rows.map(row => row.column_name)
      assert(names.includes('line_count') && names.includes('net_paid'), 'missing view is recreated with canonical columns')
      assert.equal(await scalar(db, 'select count(*) from public.ls_finance_events'), before, 'view recreation preserves ledger rows')
    })
  } finally {
    await db.close()
  }
})
