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

const MIGRATION = read('059_logistics_carriers.sql')
const ROLLBACK = read('059_logistics_carriers_ROLLBACK.sql')

const SUPER = '11111111-1111-4111-8111-111111111111'
const ADMIN = '22222222-2222-4222-8222-222222222222'
const OPS = '55555555-5555-4555-8555-555555555555'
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
  metadata jsonb,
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
insert into public.ls_module_registry_050(key, title, status) values
  ('logistics.carriers','باربری‌ها','planned'),
  ('logistics.rates','تعرفه حمل','planned'),
  ('logistics.map','نقشه حمل','planned');
insert into public.ls_profiles(id, full_name, role) values
  ('${SUPER}','مالک','super_admin'),
  ('${ADMIN}','مدیر','admin'),
  ('${OPS}','کارشناس عملیات','operations'),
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

test('059 logistics: carrier registry, routes, docs, public comparison and freight estimate', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(MIGRATION)

  await t.test('registry flipped to live and tables exist', async () => {
    const { rows } = await db.query(`select key, status from public.ls_module_registry_050 where key like 'logistics.%' order by key`)
    assert.deepEqual(rows.map(r => [r.key, r.status]), [
      ['logistics.carriers', 'live'], ['logistics.map', 'planned'], ['logistics.rates', 'live']
    ])
    const t2 = await db.query(`select count(*)::int as n from information_schema.tables where table_name in ('ls_carriers_059','ls_carrier_routes_059','ls_carrier_reviews_059','ls_carrier_docs_059')`)
    assert.equal(t2.rows[0].n, 4)
  })

  await t.test('operations creates pending carrier and audit records it', async () => {
    const res = await as(db, OPS, `select public.ls_carrier_save_059(null, $1::jsonb) as row`, [JSON.stringify({
      name: 'باربری نمونه الف', phone: '02100000000', contact_name: 'واحد فروش',
      coverage_provinces: ['تهران', 'البرز'], vehicle_types: ['truck', 'trailer'],
      fleet_size: 12, capacity_tons: 25, services: ['بیمه بار'], public_contact: true
    })])
    assert.equal(res.rows[0].row.status, 'pending')
    assert.equal(res.rows[0].row.name, 'باربری نمونه الف')
    const audit = await db.query(`select action from public.ls_audit_logs where action = 'carrier.saved'`)
    assert.equal(audit.rows.length, 1)
  })

  await t.test('customer cannot write carriers', async () => {
    await rejects(db, CUSTOMER, `select public.ls_carrier_save_059(null, $1::jsonb)`, [JSON.stringify({ name: 'غیرمجاز' })], /دسترسی مدیریت باربری/)
  })

  await t.test('routes store tariff and estimate floors at min_charge, ordered by price', async () => {
    const c1 = (await db.query(`select id from public.ls_carriers_059 where name = 'باربری نمونه الف'`)).rows[0].id
    const c2 = (await as(db, OPS, `select public.ls_carrier_save_059(null, $1::jsonb) as row`, [JSON.stringify({
      name: 'باربری نمونه ب', vehicle_types: ['truck'], capacity_tons: 30, public_contact: false
    })])).rows[0].row.id
    await as(db, OPS, `select public.ls_carrier_route_save_059(null, $1, $2::jsonb)`, [c1, JSON.stringify({
      origin_city: 'تهران', dest_city: 'اصفهان', distance_km: 440, vehicle_type: 'truck',
      base_price: 5000000, price_per_ton: 1200000, min_charge: 8000000, eta_hours: 9
    })])
    await as(db, OPS, `select public.ls_carrier_route_save_059(null, $1, $2::jsonb)`, [c2, JSON.stringify({
      origin_city: 'تهران', dest_city: 'اصفهان', distance_km: 440, vehicle_type: 'truck',
      base_price: 3000000, price_per_ton: 1000000, min_charge: 4000000, eta_hours: 11
    })])
    await as(db, ADMIN, `select public.ls_carrier_set_status_059($1, 'verified')`, [c1])
    await as(db, ADMIN, `select public.ls_carrier_set_status_059($1, 'verified')`, [c2])
    const est = (await db.query(`select public.ls_freight_estimate_059('تهران','اصفهان',2,'truck') as q`)).rows[0].q
    assert.equal(est.quotes.length, 2)
    const routes = (await as(db, OPS, `select public.ls_carrier_routes_list_059($1) as rows`, [c1])).rows[0].rows
    assert.equal(routes.length, 1)
    assert.equal(Number(routes[0].distance_km), 440)
    assert.equal(Number(est.quotes[0].price), 5000000) // 3M + 2M, cheapest first
    assert.equal(Number(est.quotes[1].price), 8000000) // 5M + 2.4M floors at min 8M
    assert.equal(est.quotes[1].distance_km, 440)
    assert.equal(est.quotes[1].eta_hours, 9)
    assert.equal(est.quotes[1].currency, 'IRT')
  })

  await t.test('estimate validation and vehicle mismatch', async () => {
    await assert.rejects(() => db.query(`select public.ls_freight_estimate_059('تهران','اصفهان',0,'truck')`), /وزن بار نامعتبر/)
    await assert.rejects(() => db.query(`select public.ls_freight_estimate_059('تهران','اصفهان',20000,'truck')`), /وزن بار نامعتبر/)
    await assert.rejects(() => db.query(`select public.ls_freight_estimate_059('تهران','اصفهان',2,'ship')`), /نوع خودرو نامعتبر/)
    const none = (await db.query(`select public.ls_freight_estimate_059('تهران','اصفهان',2,'van') as q`)).rows[0].q
    assert.deepEqual(none.quotes, [])
  })

  await t.test('public comparison hides pending, then shows verified with privacy rules', async () => {
    const before = (await db.query(`select public.ls_public_carriers_059(null, null, null, null) as q`)).rows[0].q
    assert.equal(before.carriers.length, 2)
    await db.query(`update public.ls_carriers_059 set status = 'pending' where name = 'باربری نمونه ب'`)
    const after = (await db.query(`select public.ls_public_carriers_059(null, null, null, null) as q`)).rows[0].q
    assert.equal(after.carriers.length, 1)
    assert.equal(after.carriers[0].name, 'باربری نمونه الف')
    assert.equal(after.carriers[0].phone, '02100000000') // public_contact = true
    assert.ok(after.carriers[0].routes.length <= 5)
    await db.query(`update public.ls_carriers_059 set status = 'verified' where name = 'باربری نمونه ب'`)
  })

  await t.test('doc path must live under carrier folder; review verifies docs only when all verified', async () => {
    const id = (await db.query(`select id from public.ls_carriers_059 where name = 'باربری نمونه الف'`)).rows[0].id
    await rejects(db, OPS, `select public.ls_carrier_doc_save_059(null, $1, 'مجوز', 'carriers/other/x.pdf', 'license')`, [id], /مسیر فایل مدرک/)
    const doc = (await as(db, OPS, `select public.ls_carrier_doc_save_059(null, $1, $2, $3, 'license') as row`, [id, 'مجوز حمل', `carriers/${id}/license.pdf`])).rows[0].row
    await as(db, ADMIN, `select public.ls_carrier_doc_review_059($1, 'verified')`, [doc.id])
    let flag = (await db.query(`select docs_verified from public.ls_carriers_059 where id = $1`, [id])).rows[0].docs_verified
    assert.equal(flag, true)
    const doc2 = (await as(db, OPS, `select public.ls_carrier_doc_save_059(null, $1, $2, $3, 'insurance') as row`, [id, 'بیمه', `carriers/${id}/insurance.pdf`])).rows[0].row
    flag = (await db.query(`select docs_verified from public.ls_carriers_059 where id = $1`, [id])).rows[0].docs_verified
    assert.equal(flag, false)
    await as(db, ADMIN, `select public.ls_carrier_doc_review_059($1, 'verified')`, [doc2.id])
    flag = (await db.query(`select docs_verified from public.ls_carriers_059 where id = $1`, [id])).rows[0].docs_verified
    assert.equal(flag, true)
  })

  await t.test('reviews feed the public score', async () => {
    const id = (await db.query(`select id from public.ls_carriers_059 where name = 'باربری نمونه الف'`)).rows[0].id
    await as(db, OPS, `select public.ls_carrier_review_save_059($1, '44444444-4444-4444-8444-444444444401', 5, true, 'به‌موقع')`, [id])
    await as(db, OPS, `select public.ls_carrier_review_save_059($1, '44444444-4444-4444-8444-444444444402', 4, true, null)`, [id])
    const q = (await db.query(`select public.ls_public_carriers_059('تهران','اصفهان',null,'truck') as q`)).rows[0].q
    const row = q.carriers.find(c => c.id === id)
    assert.equal(Number(row.score), 4.5)
    assert.equal(row.review_count, 2)
  })

  await t.test('rollback removes objects and resets registry', async () => {
    await clearActor(db)
    await db.exec(ROLLBACK)
    const t3 = await db.query(`select count(*)::int as n from information_schema.tables where table_name like 'ls_carrier%059'`)
    assert.equal(t3.rows[0].n, 0)
    const f = await db.query(`select count(*)::int as n from pg_proc where proname like 'ls_carrier%059' or proname like 'ls_public_carriers_059' or proname like 'ls_freight_estimate_059'`)
    assert.equal(f.rows[0].n, 0)
    const r = await db.query(`select status from public.ls_module_registry_050 where key = 'logistics.carriers'`)
    assert.equal(r.rows[0].status, 'planned')
  })

  await db.close()
})
