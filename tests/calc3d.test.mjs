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

const MIGRATION = read('065_calc3d.sql')
const ROLLBACK = read('065_calc3d_ROLLBACK.sql')

const ADMIN = '22222222-2222-4222-8222-222222222222'
const CUSTOMER = '33333333-3333-4333-8333-333333333333'
const OTHER = '44444444-4444-4444-8444-444444444444'

const BASE = `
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

const INPUT = `'{"floors":5,"structure":"steel","project":"residential","mode":"dims","length":20,"width":15}'::jsonb`

test('065 3D calculator: server estimate, live prices, save, CRM inquiry, tunable coefficients and rollback', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(MIGRATION)

  await t.test('registry is live, coefficient table seeded, no other *_065 tables', async () => {
    const reg = await db.query(`select status, route, phase from public.ls_module_registry_050 where key = 'tools.calculator3d'`)
    assert.equal(reg.rows[0].status, 'live')
    assert.equal(reg.rows[0].route, 'calc3d')
    assert.equal(reg.rows[0].phase, 7)
    const tables = await db.query(`select table_name from information_schema.tables where table_schema = 'public' and table_name like '%\\_065'`)
    assert.deepEqual(tables.rows.map(r => r.table_name), ['ls_calc3d_coeffs_065'])
    const seed = await db.query(`select version, active, coefficients->>'waste_percent' as waste from public.ls_calc3d_coeffs_065`)
    assert.equal(seed.rows.length, 1)
    assert.equal(seed.rows[0].version, 1)
    assert.equal(seed.rows[0].active, true)
    assert.equal(seed.rows[0].waste, '5')
  })

  await t.test('estimate computes materials, tonnage, priced lines from live catalog and recommended products', async () => {
    const r = (await db.query(`select public.ls_calc3d_estimate_065(${INPUT}) as e`)).rows[0].e
    assert.equal(r.ok, true)
    assert.equal(r.area.per_floor, 300)
    assert.equal(r.area.total, 1500)
    assert.equal(r.tonnage, 113.03)
    const mat = Object.fromEntries(r.materials.map(m => [m.key, m]))
    assert.equal(mat.beam.qty, 70.88)
    assert.equal(mat.rebar.qty, 18.9)
    assert.equal(mat.sheet.qty, 18.9)
    assert.equal(mat.connectors.qty, 4.35)
    assert.equal(mat.concrete.qty, 330)
    assert.equal(mat.walls.qty, 1350)
    assert.equal(r.cost.available, true)
    assert.equal(r.cost.complete, false)
    assert.equal(r.cost.lines.length, 2)
    assert.equal(r.cost.lines.find(l => l.key === 'rebar').price_per_ton, 1000000000)
    assert.equal(r.cost.lines.find(l => l.key === 'beam').price_per_ton, 800000000)
    assert.equal(r.cost.total, 75604000000)
    assert.equal(r.products.length, 3)
    assert.ok(r.products.some(p => p.name === 'میلگرد A3' && p.vendor === 'فولاد آریا'))
    assert.equal(r.plan_analysis.available, false)
    assert.deepEqual(r.plan_analysis.extracted, [])
    assert.match(r.disclaimer, /برآورد اولیه/)
    assert.equal(r.coefficients_version, 1)
  })

  await t.test('estimate accepts area mode, Persian digits, and rejects invalid inputs', async () => {
    const r = (await db.query(`select public.ls_calc3d_estimate_065('{"floors":"۳","structure":"concrete","project":"industrial","mode":"area","area":"۵۰۰"}'::jsonb) as e`)).rows[0].e
    assert.equal(r.area.total, 1500)
    assert.equal(r.structure, 'concrete')
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":0,"mode":"dims","length":20,"width":15}'::jsonb)`), /تعداد طبقات/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":41,"mode":"dims","length":20,"width":15}'::jsonb)`), /تعداد طبقات/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"mode":"dims","length":2,"width":15}'::jsonb)`), /طول و عرض/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"mode":"area","area":10}'::jsonb)`), /مساحت هر طبقه/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"structure":"wood","mode":"dims","length":20,"width":15}'::jsonb)`), /نوع سازه/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"project":"space","mode":"dims","length":20,"width":15}'::jsonb)`), /نوع پروژه/)
  })

  await t.test('guest can compute but the module flag disables it server-side', async () => {
    await db.exec(`insert into public.ls_feature_flags(key, enabled) values ('tools.calculator3d', true)`)
    await db.exec(`set role anon`)
    const r = (await db.query(`select public.ls_calc3d_estimate_065(${INPUT}) as e`)).rows[0].e
    assert.equal(r.ok, true)
    await db.exec(`reset role`)
    await db.exec(`update public.ls_feature_flags set enabled = false where key = 'tools.calculator3d'`)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065(${INPUT})`), /غیرفعال/)
    await db.exec(`update public.ls_feature_flags set enabled = true where key = 'tools.calculator3d'`)
  })

  await t.test('saving requires login, validates the plan path and stores the server result', async () => {
    await clearActor(db)
    await assert.rejects(() => db.query(`select public.ls_calc3d_save_065(${INPUT})`), /وارد حساب شوید/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_save_065(${INPUT}, 'برج نمونه', 'x/calc-plan-1234abcd.pdf')`, [], /مسیر فایل پلان/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_save_065(${INPUT}, 'برج نمونه', '${CUSTOMER}/calc-plan-9999abcd.pdf')`, [], /یافت نشد/)
    const saved = (await as(db, CUSTOMER, `select public.ls_calc3d_save_065(${INPUT}, 'برج نمونه', '${CUSTOMER}/calc-plan-1234abcd.pdf') as s`)).rows[0].s
    assert.ok(saved.id)
    assert.equal(saved.has_plan, true)
    assert.equal(saved.estimate.tonnage, 113.03)
    const row = (await db.query(`select status, total_estimated_weight, file_url, input_data->'result'->>'tonnage' as t from public.ls_project_estimates where id = $1`, [saved.id])).rows[0]
    assert.equal(row.status, 'ready')
    assert.equal(Number(row.total_estimated_weight), 113.03)
    assert.equal(row.file_url, `${CUSTOMER}/calc-plan-1234abcd.pdf`)
    assert.equal(row.t, '113.03')
    const mine = (await as(db, CUSTOMER, `select public.ls_calc3d_mine_065() as m`)).rows[0].m
    assert.equal(mine.length, 1)
    assert.equal(mine[0].project_name, 'برج نمونه')
    assert.equal(mine[0].has_plan, true)
    const other = (await as(db, OTHER, `select public.ls_calc3d_mine_065() as m`)).rows[0].m
    assert.equal(other.length, 0)
  })

  await t.test('inquiry creates a real CRM lead with calculator source, tonnage, products and budget', async () => {
    const est = (await db.query(`select id from public.ls_project_estimates where customer_id = $1 order by created_at desc limit 1`, [CUSTOMER])).rows[0]
    const otherEst = (await db.query(`insert into public.ls_project_estimates(customer_id, input_data, status) values ($1, '{"result":{"tonnage":1}}', 'ready') returning id`, [OTHER])).rows[0]
    await clearActor(db)
    await assert.rejects(() => db.query(`select public.ls_calc3d_inquiry_065('${est.id}'::uuid, '{}'::jsonb)`), /وارد حساب شوید/)
    await rejects(db, OTHER, `select public.ls_calc3d_inquiry_065('${est.id}'::uuid, '{"full_name":"ب","phone":"09120000004"}'::jsonb)`, [], /متعلق به شما نیست/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065('${est.id}'::uuid, '{"full_name":"مشتری الف","phone":"123"}'::jsonb)`, [], /شماره تماس/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065('${est.id}'::uuid, '{"full_name":"","phone":"09120000003"}'::jsonb)`, [], /نام و نام خانوادگی/)
    const out = (await as(db, CUSTOMER, `select public.ls_calc3d_inquiry_065('${est.id}'::uuid, '{"full_name":"مشتری الف","phone":"۰۹۱۲۰۰۰۰۰۰۳","city":"تهران","note":"تحویل فوری"}'::jsonb) as r`)).rows[0].r
    assert.ok(out.lead_id)
    assert.equal(out.updated, false)
    assert.equal(out.estimate_status, 'converted')
    const lead = (await db.query(`select source, tonnage, needed_products, budget, project_type, city, notes from public.ls_crm_leads_060 where id = $1`, [out.lead_id])).rows[0]
    assert.equal(lead.source, 'calculator3d')
    assert.equal(Number(lead.tonnage), 113.03)
    assert.deepEqual(lead.needed_products, ['تیرآهن و مقاطع فولادی', 'میلگرد و آرماتور', 'ورق و پوشش فلزی'])
    assert.equal(Number(lead.budget), 75604000000)
    assert.equal(lead.project_type, 'مسکونی')
    assert.equal(lead.city, 'تهران')
    assert.match(lead.notes, /ماشین‌حساب سه‌بعدی/)
    assert.match(lead.notes, /تحویل فوری/)
    const st = (await db.query(`select status from public.ls_project_estimates where id = $1`, [est.id])).rows[0]
    assert.equal(st.status, 'converted')
    await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065('${est.id}'::uuid, '{"full_name":"مشتری الف","phone":"09120000003"}'::jsonb)`, [], /قبلاً استعلام/)
  })

  await t.test('a second inquiry updates the existing open lead instead of duplicating it', async () => {
    const saved = (await as(db, CUSTOMER, `select public.ls_calc3d_save_065(${INPUT}, 'برج دوم') as s`)).rows[0].s
    const out = (await as(db, CUSTOMER, `select public.ls_calc3d_inquiry_065('${saved.id}'::uuid, '{"full_name":"مشتری الف","phone":"09120000003"}'::jsonb) as r`)).rows[0].r
    assert.equal(out.updated, true)
    const leads = await db.query(`select count(*)::int as n from public.ls_crm_leads_060 where customer_id = $1`, [CUSTOMER])
    assert.equal(leads.rows[0].n, 1)
  })

  await t.test('coefficient tuning is admin-only, validated, versioned and affects new estimates', async () => {
    await rejects(db, CUSTOMER, `select public.ls_calc3d_coeffs_view_065()`, [], /دسترسی مدیریت/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_set_coeffs_065(public.ls_calc3d_active_065())`, [], /دسترسی مدیریت/)
    const view = (await as(db, ADMIN, `select public.ls_calc3d_coeffs_view_065() as v`)).rows[0].v
    assert.equal(view.version, 1)
    const bad = JSON.stringify({ ...view.coefficients, waste_percent: 999 })
    await rejects(db, ADMIN, `select public.ls_calc3d_set_coeffs_065('${bad}'::jsonb)`, [], /ضرایب نامعتبر/)
    const next = {
      ...view.coefficients,
      steel: { ...view.coefficients.steel, structural_steel_kg_m2: 50, rebar_kg_m2: 20 }
    }
    const saved = (await as(db, ADMIN, `select public.ls_calc3d_set_coeffs_065($1::jsonb, 'به‌روزرسانی نمونه') as s`, [JSON.stringify(next)])).rows[0].s
    assert.equal(saved.version, 2)
    const seeded = await db.query(`select version, active from public.ls_calc3d_coeffs_065 order by version`)
    assert.deepEqual(seeded.rows.map(r => [r.version, r.active]), [[1, false], [2, true]])
    const est = (await db.query(`select public.ls_calc3d_estimate_065(${INPUT}) as e`)).rows[0].e
    assert.equal(est.coefficients_version, 2)
    assert.equal(est.tonnage, 134.32)
    const audit = await db.query(`select action from public.ls_audit_logs order by id`)
    assert.deepEqual(audit.rows.map(r => r.action), ['calc.saved', 'calc.inquiry', 'crm.lead.submitted', 'calc.saved', 'calc.inquiry', 'crm.lead.submitted', 'calc.coeffs_saved'])
    assert.equal(audit.rows.filter(r => r.action === 'calc.coeffs_saved').length, 1)
  })

  await t.test('rollback removes functions, table and storage policy but keeps saved estimates', async () => {
    const before = (await db.query(`select count(*)::int as n from public.ls_project_estimates`)).rows[0].n
    await db.exec(ROLLBACK)
    const fns = await db.query(`select count(*)::int as n from pg_proc where proname like 'ls_calc3d%'`)
    assert.equal(fns.rows[0].n, 0)
    const tb = await db.query(`select count(*)::int as n from information_schema.tables where table_name = 'ls_calc3d_coeffs_065'`)
    assert.equal(tb.rows[0].n, 0)
    const reg = await db.query(`select status, route from public.ls_module_registry_050 where key = 'tools.calculator3d'`)
    assert.equal(reg.rows[0].status, 'planned')
    assert.equal(reg.rows[0].route, null)
    const after = (await db.query(`select count(*)::int as n from public.ls_project_estimates`)).rows[0].n
    assert.equal(after, before)
    const pol = await db.query(`select count(*)::int as n from pg_policies where policyname = 'ls_calc_plans_select'`)
    assert.equal(pol.rows[0].n, 0)
  })
})
