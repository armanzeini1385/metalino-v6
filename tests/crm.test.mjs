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

const MIGRATION = read('060_crm.sql')
const ROLLBACK = read('060_crm_ROLLBACK.sql')

const ADMIN = '22222222-2222-4222-8222-222222222222'
const OPS = '55555555-5555-4555-8555-555555555555'
const SUPPORT = '66666666-6666-4666-8666-666666666666'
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
create table public.ls_tickets (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid,
  status text not null default 'open'
);
insert into public.ls_module_registry_050(key, title, status) values ('sales.crm','مدیریت مشتریان','planned');
insert into public.ls_profiles(id, full_name, role) values
  ('${ADMIN}','مدیر','admin'),
  ('${OPS}','کارشناس عملیات','operations'),
  ('${SUPPORT}','کارشناس پشتیبانی','support'),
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

const FORM = {
  full_name: 'علی رضایی',
  phone: '۰۹۱۲۳۴۵۶۷۸۹',
  email: 'ali@example.com',
  country: 'ایران',
  city: 'تهران',
  activity_type: 'پیمانکار',
  business_type: 'شرکت ساختمانی',
  project_type: 'برج مسکونی',
  purchase_volume: '20 تن',
  needed_products: ['میلگرد', 'تیرآهن'],
  tonnage: 45,
  purchase_timing: '1_month',
  delivery_location: 'تهران',
  budget: 600000000,
  cooperation_type: 'خرید مستقیم',
  preferred_contact: 'whatsapp',
  notes: 'تماس بعدازظهر'
}

test('060 CRM: conditional lead form, scoring, pipeline, activities, segments, custom fields', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(MIGRATION)

  let leadId

  await t.test('registry is live and five CRM tables exist', async () => {
    const r = await db.query(`select status from public.ls_module_registry_050 where key = 'sales.crm'`)
    assert.equal(r.rows[0].status, 'live')
    const tb = await db.query(`select count(*)::int as n from information_schema.tables where table_name like 'ls_crm%060'`)
    assert.equal(tb.rows[0].n, 5)
  })

  await t.test('customer submits the smart form: normalized phone, computed score, audit', async () => {
    const res = await as(db, CUSTOMER, `select public.ls_crm_lead_submit_060($1::jsonb) as r`, [JSON.stringify(FORM)])
    leadId = res.rows[0].r.id
    assert.equal(res.rows[0].r.updated, false)
    const row = (await db.query(`select * from public.ls_crm_leads_060 where id = $1`, [leadId])).rows[0]
    assert.equal(row.phone, '09123456789')
    assert.equal(row.stage, 'new')
    assert.equal(Number(row.score), 75)
    assert.equal(row.customer_id, CUSTOMER)
    assert.deepEqual(row.needed_products, ['میلگرد', 'تیرآهن'])
    const audit = await db.query(`select count(*)::int as n from public.ls_audit_logs where action = 'crm.lead.submitted'`)
    assert.equal(audit.rows[0].n, 1)
  })

  await t.test('resubmitting updates the same open lead and rescales the score', async () => {
    const res = await as(db, CUSTOMER, `select public.ls_crm_lead_submit_060($1::jsonb) as r`, [JSON.stringify({
      ...FORM, budget: 1200000000, tonnage: 120, purchase_timing: 'immediate', needed_products: ['میلگرد', 'تیرآهن', 'ورق']
    })])
    assert.equal(res.rows[0].r.updated, true)
    assert.equal(res.rows[0].r.id, leadId)
    const count = await db.query(`select count(*)::int as n from public.ls_crm_leads_060`)
    assert.equal(count.rows[0].n, 1)
    const row = (await db.query(`select score, purchase_timing from public.ls_crm_leads_060 where id = $1`, [leadId])).rows[0]
    assert.equal(Number(row.score), 100)
    assert.equal(row.purchase_timing, 'immediate')
  })

  await t.test('customer cannot inspect the staff list', async () => {
    await rejects(db, CUSTOMER, `select public.ls_crm_leads_list_060('{}'::jsonb)`, [], /دسترسی مدیریت مشتریان/)
  })

  await t.test('support may read but cannot move the pipeline stage', async () => {
    const list = (await as(db, SUPPORT, `select public.ls_crm_leads_list_060('{}'::jsonb) as l`)).rows[0].l
    assert.equal(list.length, 1)
    await rejects(db, SUPPORT, `select public.ls_crm_lead_save_060($1, '{"stage":"won"}'::jsonb)`, [leadId], /فقط برای مدیر یا عملیات/)
  })

  await t.test('operations advances stage, assigns a staff owner and audits the change', async () => {
    const res = await as(db, OPS, `select public.ls_crm_lead_save_060($1, $2::jsonb) as r`, [leadId, JSON.stringify({ stage: 'proposal', owner_id: SUPPORT })])
    assert.equal(res.rows[0].r.lead.stage, 'proposal')
    assert.equal(res.rows[0].r.lead.owner_id, SUPPORT)
    const audit = await db.query(`select metadata from public.ls_audit_logs where action = 'crm.lead.updated' order by id desc limit 1`)
    assert.equal(audit.rows[0].metadata.stage_to, 'proposal')
    await rejects(db, OPS, `select public.ls_crm_lead_save_060($1, '{"owner_id":"11111111-1111-4111-8111-111111111111"}'::jsonb)`, [leadId], /کارشناسان مجاز/)
  })

  await t.test('call log updates last contact and next follow-up; invalid kinds are rejected', async () => {
    await as(db, SUPPORT, `select public.ls_crm_lead_activity_add_060($1, 'call_out', 'interested', 'پیگیری هفتهٔ بعد', now() + interval '2 hours')`, [leadId])
    const row = (await db.query(`select last_contact_at, next_followup_at from public.ls_crm_leads_060 where id = $1`, [leadId])).rows[0]
    assert.ok(row.last_contact_at)
    assert.ok(new Date(row.next_followup_at).getTime() > Date.now())
    await rejects(db, SUPPORT, `select public.ls_crm_lead_activity_add_060($1, 'fax', 'done', null)`, [leadId], /نوع فعالیت نامعتبر/)
    const acts = (await as(db, OPS, `select public.ls_crm_lead_detail_060($1) as d`, [leadId])).rows[0].d
    assert.equal(acts.activities.length, 1)
    assert.equal(acts.activities[0].kind, 'call_out')
  })

  await t.test('purchase history comes from real orders only', async () => {
    await db.query(`insert into public.ls_orders(order_number, customer_id, status, total_amount, currency) values ('ORD-1', $1, 'delivered', 1500000000, 'IRT')`, [CUSTOMER])
    const d = (await as(db, OPS, `select public.ls_crm_lead_detail_060($1) as d`, [leadId])).rows[0].d
    assert.equal(d.orders.length, 1)
    assert.equal(d.orders[0].order_number, 'ORD-1')
    assert.equal(d.customer_stats.order_count, 1)
    assert.equal(Number(d.customer_stats.lifetime_value), 1500000000)
  })

  await t.test('custom fields: admin-defined, staff-filled, validated, shown in detail', async () => {
    await rejects(db, SUPPORT, `select public.ls_crm_custom_field_save_060(null, '{"field_key":"industry_code","label":"کد صنعت","field_type":"select","options":["A1","B2"]}'::jsonb)`, [], /فقط برای مدیر/)
    await as(db, ADMIN, `select public.ls_crm_custom_field_save_060(null, '{"field_key":"industry_code","label":"کد صنعت","field_type":"select","options":["A1","B2"]}'::jsonb)`)
    await as(db, ADMIN, `select public.ls_crm_custom_field_save_060(null, '{"field_key":"credit_limit","label":"سقف اعتبار","field_type":"number","sort_order":2}'::jsonb)`)
    const fields = (await as(db, OPS, `select public.ls_crm_custom_fields_list_060() as f`)).rows[0].f
    assert.equal(fields.length, 2)
    const saved = (await as(db, OPS, `select public.ls_crm_lead_values_save_060($1, '{"industry_code":"A1"}'::jsonb) as r`, [leadId])).rows[0].r
    assert.equal(saved.saved, 1)
    await rejects(db, OPS, `select public.ls_crm_lead_values_save_060($1, '{"credit_limit":"abc"}'::jsonb)`, [leadId], /باید عدد باشد/)
    const d = (await as(db, SUPPORT, `select public.ls_crm_lead_detail_060($1) as d`, [leadId])).rows[0].d
    const codeField = d.custom_fields.find(f => f.key === 'industry_code')
    assert.equal(codeField.value, 'A1')
  })

  await t.test('segmentation matches lead attributes and rejects unknown rule keys', async () => {
    const seg = (await as(db, OPS, `select public.ls_crm_segment_save_060(null, '{"name":"بودجه بالا","rule":{"min_budget":500000000}}'::jsonb) as r`)).rows[0].r
    const list = (await as(db, OPS, `select public.ls_crm_segments_list_060() as s`)).rows[0].s
    assert.equal(list.length, 1)
    assert.equal(list[0].member_count, 1)
    const filtered = (await as(db, OPS, `select public.ls_crm_leads_list_060($1::jsonb) as l`, [JSON.stringify({ segment_id: seg.id })])).rows[0].l
    assert.equal(filtered.length, 1)
    const none = (await as(db, OPS, `select public.ls_crm_leads_list_060('{"stage":"won"}'::jsonb) as l`)).rows[0].l
    assert.equal(none.length, 0)
    await rejects(db, OPS, `select public.ls_crm_segment_save_060(null, '{"name":"نامعتبر","rule":{"unknown_key":1}}'::jsonb)`, [], /کلید ناشناخته/)
    await rejects(db, SUPPORT, `select public.ls_crm_segment_save_060(null, '{"name":"ممنوع"}'::jsonb)`, [], /مدیر یا عملیات مجاز/)
  })

  await t.test('stats report the real funnel and orders value', async () => {
    const s = (await as(db, OPS, `select public.ls_crm_stats_060() as s`)).rows[0].s
    assert.equal(Number(s.total), 1)
    assert.equal(Number(s.followups_due), 1)
    assert.equal(Number(s.orders_linked), 1)
    assert.equal(Number(s.orders_value), 1500000000)
    assert.equal(s.conversion_rate, null)
  })

  await t.test('lost stage requires a reason and yields zero conversion', async () => {
    await rejects(db, OPS, `select public.ls_crm_lead_save_060($1, '{"stage":"lost"}'::jsonb)`, [leadId], /دلیل الزامی/)
    await as(db, OPS, `select public.ls_crm_lead_save_060($1, '{"stage":"lost","lost_reason":"بودجه تأمین نشد"}'::jsonb)`, [leadId])
    const s = (await as(db, OPS, `select public.ls_crm_stats_060() as s`)).rows[0].s
    assert.equal(Number(s.conversion_rate), 0)
  })

  await t.test('my lead returns only the caller view with custom values', async () => {
    const mine = (await as(db, CUSTOMER, `select public.ls_crm_my_lead_060() as m`)).rows[0].m
    assert.equal(mine.lead.id, leadId)
    assert.equal(mine.lead.stage, 'lost')
    assert.equal(mine.custom_fields.length, 2)
    assert.equal(mine.custom_values.industry_code, 'A1')
    await rejects(db, '77777777-7777-4777-8777-777777777777', `select public.ls_crm_my_lead_060()`, [], /پروفایل کاربری یافت نشد/)
  })

  await t.test('rollback removes all CRM objects and resets the registry', async () => {
    await clearActor(db)
    await db.exec(ROLLBACK)
    const tables = await db.query(`select count(*)::int as n from information_schema.tables where table_name like 'ls_crm%060'`)
    assert.equal(tables.rows[0].n, 0)
    const fns = await db.query(`select count(*)::int as n from pg_proc where proname like 'ls_crm%060'`)
    assert.equal(fns.rows[0].n, 0)
    const reg = await db.query(`select status from public.ls_module_registry_050 where key = 'sales.crm'`)
    assert.equal(reg.rows[0].status, 'planned')
  })

  await db.close()
})
