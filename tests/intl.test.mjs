import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'

const ROOT = dirname(fileURLToPath(import.meta.url))
const MIGRATIONS = join(ROOT, '..', 'supabase', 'migrations')
const ROLLBACKS = join(ROOT, '..', 'supabase', 'rollback')
const read = name => readFileSync(join(name.endsWith('_ROLLBACK.sql') ? ROLLBACKS : MIGRATIONS, name), 'utf8')

const M060 = read('060_crm.sql')
const MIGRATION = read('063_intl_dashboard.sql')
const ROLLBACK = read('063_intl_dashboard_ROLLBACK.sql')

const ADMIN = '22222222-2222-4222-8222-222222222222'
const OPS = '55555555-5555-4555-8555-555555555555'
const SUPPORT = '66666666-6666-4666-8666-666666666666'
const QC = '77777777-7777-4777-8777-777777777777'
const CUSTOMER = '33333333-3333-4333-8333-333333333333'

const BASE = `
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role anon;
create role authenticated;
create role service_role;
create table public.ls_profiles (
  id uuid primary key,
  full_name text,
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
create table public.ls_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text,
  customer_id uuid,
  status text not null default 'delivered',
  total_amount numeric,
  currency text,
  created_at timestamptz not null default now()
);
create table public.ls_quote_offers (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid,
  vendor_id uuid,
  status text not null default 'pending',
  total_amount numeric,
  currency text,
  created_at timestamptz not null default now()
);
insert into public.ls_module_registry_050(key, title, status) values ('sales.crm','مدیریت مشتریان','planned');
insert into public.ls_profiles(id, full_name, role) values
  ('${ADMIN}','مدیر','admin'),
  ('${OPS}','کارشناس عملیات','operations'),
  ('${SUPPORT}','کارشناس پشتیبانی','support'),
  ('${QC}','کارشناس کیفیت','qc'),
  ('${CUSTOMER}','مشتری','customer');
`

async function as(db, uuid, sql, params = []) {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uuid])
  return db.query(sql, params)
}

async function clearActor(db) {
  await db.query(`select set_config('request.jwt.claim.sub', '', false)`)
}

async function rejects(db, uuid, sql, params, pattern) {
  await as(db, uuid, 'select 1')
  await assert.rejects(() => db.query(sql, params), pattern)
  await clearActor(db)
}

test('063 international dashboard: real country/currency aggregates, role gate and rollback', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(M060)

  await db.exec(`
    insert into public.ls_crm_leads_060 (full_name, phone, country, city, stage, score, budget, created_at) values
      ('شرکت فولاد داخلی', '09120000001', 'ایران', 'تهران', 'won', 80, 1000000, now() - interval '2 days'),
      ('Iran Trading Co', '09120000002', 'iran', 'اصفهان', 'new', 30, 500000, now() - interval '1 day'),
      ('Stahl Handel GmbH', '09120000003', 'آلمان', 'هامبورگ', 'won', 90, 5000000, now() - interval '3 days'),
      ('شرکت بغداد', '09120000004', 'عراق', 'بغداد', 'qualified', 70, 3000000, now() - interval '4 days'),
      ('Gulf Metals', '09120000005', 'امارات متحده عربی', 'دوبی', 'lost', 55, 0, now() - interval '5 days');
    insert into public.ls_orders (order_number, total_amount, currency, created_at) values
      ('INT-1', 1000, 'USD', now() - interval '2 days'),
      ('INT-2', 2000, 'EUR', now() - interval '3 days'),
      ('INT-3', 500, 'EUR', now() - interval '4 days'),
      ('INT-4', 700, null, now() - interval '5 days');
    insert into public.ls_quote_offers (total_amount, currency, created_at) values
      (1500, 'USD', now() - interval '1 day'),
      (900, 'AED', now() - interval '2 days');
  `)
  await db.exec(MIGRATION)

  await t.test('registry is live on the intl route and no table is created', async () => {
    const reg = await db.query(`select status, route, phase from public.ls_module_registry_050 where key = 'bi.global'`)
    assert.equal(reg.rows[0].status, 'live')
    assert.equal(reg.rows[0].route, 'intl')
    assert.equal(reg.rows[0].phase, 6)
    const tb = await db.query(`select count(*)::int as n from information_schema.tables where table_name like '%_063'`)
    assert.equal(tb.rows[0].n, 0)
  })

  await t.test('guests, anon, customers and non-BI staff are denied', async () => {
    await clearActor(db)
    await assert.rejects(() => db.query(`select public.ls_intl_overview_063()`), /وارد حساب شوید/)
    await db.exec(`set role anon`)
    await assert.rejects(() => db.query(`select public.ls_intl_overview_063()`), /permission denied/)
    await db.exec(`reset role`)
    await rejects(db, CUSTOMER, `select public.ls_intl_overview_063()`, [], /دسترسی داشبورد/)
    await rejects(db, SUPPORT, `select public.ls_intl_overview_063()`, [], /دسترسی داشبورد/)
    await rejects(db, QC, `select public.ls_intl_overview_063()`, [], /دسترسی داشبورد/)
  })

  await t.test('operations gets real international aggregates from leads, orders and offers', async () => {
    const o = (await as(db, OPS, `select public.ls_intl_overview_063() as o`)).rows[0].o
    assert.equal(o.role, 'operations')
    assert.equal(o.leads.total, 5)
    assert.equal(o.leads.domestic, 2)
    assert.equal(o.leads.international, 3)
    assert.equal(o.leads.countries, 3)
    assert.equal(o.leads.open, 1)
    assert.equal(o.leads.won, 1)
    assert.equal(o.leads.lost, 1)
    assert.equal(Number(o.leads.open_budget), 3000000)
    assert.equal(Number(o.leads.won_budget), 5000000)
    assert.equal(o.countries.length, 3)
    assert.equal(o.countries[0].country, 'آلمان')
    assert.equal(o.countries[0].won, 1)
    assert.equal(o.orders.total, 4)
    assert.equal(o.orders.currencies, 3)
    const eur = o.orders.rows.find(r => r.currency === 'EUR')
    assert.equal(eur.count, 2)
    assert.equal(Number(eur.amount), 2500)
    assert.ok(o.orders.rows.some(r => r.currency === 'نامشخص'))
    assert.equal(o.offers.total, 2)
    assert.equal(o.offers.currencies, 2)
    assert.equal(o.trend.length, 12)
    assert.equal(o.recent_leads.length, 3)
    assert.ok(!('phone' in o.recent_leads[0]))
    assert.ok(!('email' in o.recent_leads[0]))
    assert.equal(o.meta.currency_conversion, false)
    assert.equal(o.meta.map, false)
  })

  await t.test('country names normalize so iran/IR stays domestic and never inflates international counts', async () => {
    const norm = (await db.query(`select public.ls_intl_country_norm_063(' IRAN ') as a, public.ls_intl_country_norm_063('') as b, public.ls_intl_country_norm_063('آلمان') as c`)).rows[0]
    assert.equal(norm.a, 'ایران')
    assert.equal(norm.b, 'ایران')
    assert.equal(norm.c, 'آلمان')
  })

  await t.test('range validation and admin access', async () => {
    await rejects(db, OPS, `select public.ls_intl_overview_063(current_date, current_date - 1)`, [], /نامعتبر/)
    await rejects(db, OPS, `select public.ls_intl_overview_063(null, current_date + 1)`, [], /جلوتر/)
    await rejects(db, OPS, `select public.ls_intl_overview_063(current_date - 400, current_date)`, [], /۳۶۶ روز/)
    const a = (await as(db, ADMIN, `select public.ls_intl_overview_063(current_date - 30, current_date) as o`)).rows[0].o
    assert.equal(a.role, 'admin')
    assert.equal(a.leads.international, 3)
  })

  await t.test('rollback removes only the 063 objects and keeps business data', async () => {
    await db.exec(ROLLBACK)
    const fn = await db.query(`select to_regprocedure('public.ls_intl_overview_063(date,date)') as f`)
    assert.equal(fn.rows[0].f, null)
    const reg = await db.query(`select count(*)::int as n from public.ls_module_registry_050 where key = 'bi.global'`)
    assert.equal(reg.rows[0].n, 0)
    const leads = await db.query(`select count(*)::int as n from public.ls_crm_leads_060`)
    assert.equal(leads.rows[0].n, 5)
    const orders = await db.query(`select count(*)::int as n from public.ls_orders`)
    assert.equal(orders.rows[0].n, 4)
  })
})
