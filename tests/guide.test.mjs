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

const MIGRATION = read('061_guide.sql')
const ROLLBACK = read('061_guide_ROLLBACK.sql')

const ADMIN = '22222222-2222-4222-8222-222222222222'
const SUPER = '11111111-1111-4111-8111-111111111111'
const OPS = '55555555-5555-4555-8555-555555555555'
const CUSTOMER = '33333333-3333-4333-8333-333333333333'
const CUSTOMER2 = '33333333-3333-4333-8333-333333333334'
const VENDOR = '44444444-4444-4444-8444-444444444444'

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
insert into public.ls_profiles(id, full_name, role) values
  ('${SUPER}','مدیر ارشد','super_admin'),
  ('${ADMIN}','مدیر','admin'),
  ('${OPS}','کارشناس عملیات','operations'),
  ('${CUSTOMER}','مشتری','customer'),
  ('${CUSTOMER2}','مشتری دوم','customer'),
  ('${VENDOR}','فروشنده','vendor_owner');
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

const overview = db => as(db, CUSTOMER, 'select public.ls_guide_overview_061() as o').then(r => r.rows[0].o)

test('061 guide: role steps, progress, reset, bots and admin content', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(MIGRATION)

  await t.test('registry row is live and seeded content exists', async () => {
    const reg = await db.query(`select status, route from public.ls_module_registry_050 where key = 'core.guide'`)
    assert.equal(reg.rows[0].status, 'live')
    assert.equal(reg.rows[0].route, 'guide')
    const steps = await db.query(`select count(*)::int as n from public.ls_guide_steps_061`)
    assert.equal(steps.rows[0].n, 23)
    const faq = await db.query(`select count(*)::int as n from public.ls_guide_faq_061`)
    assert.equal(faq.rows[0].n, 11)
  })

  await t.test('guest cannot use the guide; tables are RPC-only', async () => {
    await clearActor(db)
    await assert.rejects(() => db.query('select public.ls_guide_overview_061()'), /وارد حساب/)
    await db.exec('set role authenticated')
    await assert.rejects(() => db.query('select count(*) from public.ls_guide_steps_061'), error => error.code === '42501')
    await db.exec('reset role')
    await db.exec('set role anon')
    await assert.rejects(() => db.query('select public.ls_guide_overview_061()'), error => error.code === '42501' || /permission denied/.test(error.message))
    await db.exec('reset role')
  })

  await t.test('customer sees universal and customer steps only', async () => {
    const o = await overview(db)
    assert.equal(o.total, 8)
    assert.equal(o.done, 0)
    assert.equal(o.percent, 0)
    assert.equal(o.next_key, 'profile')
    const keys = o.steps.map(s => s.key)
    assert.ok(keys.includes('first_rfq'))
    assert.ok(keys.includes('orders_track'))
    assert.ok(!keys.includes('vendor_apply'))
    assert.ok(!keys.includes('ops_queue'))
    assert.ok(o.steps.every(s => s.completed === false))
    assert.ok(o.faq_suggestions.length <= 4)
    assert.equal(o.dismissed, false)
  })

  await t.test('completing a step is idempotent, audited and advances progress', async () => {
    const first = (await as(db, CUSTOMER, `select public.ls_guide_complete_061('profile') as o`)).rows[0].o
    assert.equal(first.done, 1)
    assert.equal(first.percent, 13)
    assert.equal(first.next_key, 'market_price')
    assert.equal(first.steps.find(s => s.key === 'profile').completed, true)

    const again = (await as(db, CUSTOMER, `select public.ls_guide_complete_061('profile') as o`)).rows[0].o
    assert.equal(again.done, 1)
    const audit = await db.query(`select count(*)::int as n from public.ls_audit_logs where action = 'guide.step_completed'`)
    assert.equal(audit.rows[0].n, 1)
  })

  await t.test('progress is per user and role scope is enforced', async () => {
    await as(db, CUSTOMER2, `select public.ls_guide_complete_061('first_rfq')`)
    const o = await overview(db)
    assert.equal(o.done, 1)
    assert.equal(o.steps.find(s => s.key === 'first_rfq').completed, false)
    await rejects(db, CUSTOMER, `select public.ls_guide_complete_061('ops_queue')`, [], /نقش شما/)
  })

  await t.test('vendor owner gets vendor scope and can complete vendor steps', async () => {
    const v = (await as(db, VENDOR, 'select public.ls_guide_overview_061() as o')).rows[0].o
    assert.equal(v.total, 8)
    assert.ok(v.steps.some(s => s.key === 'vendor_apply'))
    assert.ok(!v.steps.some(s => s.key === 'orders_track'))
    const done = (await as(db, VENDOR, `select public.ls_guide_complete_061('vendor_products') as o`)).rows[0].o
    assert.equal(done.done, 1)
  })

  await t.test('dismiss and reset work with audit entries', async () => {
    const d = (await as(db, CUSTOMER, 'select public.ls_guide_dismiss_061(true) as o')).rows[0].o
    assert.equal(d.dismissed, true)
    const o = await overview(db)
    assert.equal(o.dismissed, true)
    const u = (await as(db, CUSTOMER, 'select public.ls_guide_dismiss_061(false) as o')).rows[0].o
    assert.equal(u.dismissed, false)

    const reset = (await as(db, CUSTOMER, 'select public.ls_guide_reset_061() as o')).rows[0].o
    assert.equal(reset.done, 0)
    assert.equal(reset.percent, 0)
    const audit = await db.query(`select count(*)::int as n from public.ls_audit_logs where action in ('guide.dismissed','guide.reset')`)
    assert.equal(audit.rows[0].n, 3)
  })

  await t.test('guide bot matches faq questions, keywords and steps; rejects junk queries', async () => {
    const byQuestion = (await as(db, CUSTOMER, `select public.ls_guide_bot_ask_061('سفارش') as o`)).rows[0].o
    assert.ok(byQuestion.matches.length > 0)
    assert.ok(byQuestion.matches.some(m => String(m.question).includes('سفارش')))

    const byKeyword = (await as(db, VENDOR, `select public.ls_guide_bot_ask_061('کرایه') as o`)).rows[0].o
    assert.ok(byKeyword.matches.some(m => m.kind === 'faq' && String(m.question).includes('حمل')))

    const none = (await as(db, CUSTOMER, `select public.ls_guide_bot_ask_061('zxqv') as o`)).rows[0].o
    assert.equal(none.matches.length, 0)
    assert.equal(none.suggestions.length, 3)

    await rejects(db, CUSTOMER, `select public.ls_guide_bot_ask_061(' ')`, [], /۲ تا ۳۰۰/)
    await assert.rejects(() => db.query('select public.ls_guide_bot_ask_061(\'سفارش\')'), /وارد حساب/)
  })

  await t.test('admin overview is restricted and exposes stats', async () => {
    await rejects(db, OPS, 'select public.ls_guide_admin_overview_061()', [], /فقط برای مدیران/)
    const a = (await as(db, ADMIN, 'select public.ls_guide_admin_overview_061() as o')).rows[0].o
    assert.equal(a.steps.length, 23)
    assert.equal(a.faq.length, 11)
    assert.ok(a.stats.learners >= 2)
    assert.ok(a.stats.completions >= 2)
    const sa = (await as(db, SUPER, 'select public.ls_guide_admin_overview_061() as o')).rows[0].o
    assert.equal(sa.steps.length, 23)
  })

  await t.test('admin can add a role-specific step and it appears for that role', async () => {
    await rejects(db, OPS, `select public.ls_guide_step_save_061(null, '{"key":"pilot_step","title":"مرحله آزمایشی","body":"توضیح کامل مرحله آزمایشی برای آزمون","role_scope":"customer"}'::jsonb)`, [], /فقط برای مدیران/)

    const saved = (await as(db, ADMIN, `select public.ls_guide_step_save_061(null, '{"key":"pilot_step","title":"مرحله آزمایشی","body":"توضیح کامل مرحله آزمایشی برای آزمون","route":"market","action_label":"تابلو","role_scope":"customer","sort_order":65}'::jsonb) as o`)).rows[0].o
    assert.equal(saved.key, 'pilot_step')

    const o = await overview(db)
    assert.equal(o.total, 9)
    const step = o.steps.find(s => s.key === 'pilot_step')
    assert.equal(step.route, 'market')

    await rejects(db, ADMIN, `select public.ls_guide_step_save_061(null, '{"key":"pilot_step","title":"تکراری","body":"توضیح کامل مرحله تکراری برای آزمون","role_scope":"all"}'::jsonb)`, [], /تکراری/)
    await rejects(db, ADMIN, `select public.ls_guide_step_save_061(null, '{"key":"Bad Key","title":"نامعتبر","body":"توضیح کامل مرحله نامعتبر برای آزمون","role_scope":"all"}'::jsonb)`, [], /کلید مرحله/)
    await rejects(db, ADMIN, `select public.ls_guide_step_save_061(null, '{"key":"bad_route","title":"مسیر نامعتبر","body":"توضیح کامل مرحله مسیر برای آزمون","route":"../admin","role_scope":"all"}'::jsonb)`, [], /نشانی/)

    const audit = await db.query(`select count(*)::int as n from public.ls_audit_logs where action = 'guide.step_saved'`)
    assert.equal(audit.rows[0].n, 1)
  })

  await t.test('admin faq save feeds the bot and rejects non-admins', async () => {
    await rejects(db, OPS, `select public.ls_guide_faq_save_061(null, '{"question":"رسید پرداخت کجاست؟","answer":"رسیدها در صفحه سفارش و مدارک قابل مشاهده است.","keywords":["رسید","پرداخت"]}'::jsonb)`, [], /فقط برای مدیران/)

    await as(db, ADMIN, `select public.ls_guide_faq_save_061(null, '{"question":"رسید پرداخت کجاست؟","answer":"رسیدها در صفحه سفارش و مدارک قابل مشاهده است.","keywords":["رسید","پرداخت"],"role_scope":"all","sort_order":5}'::jsonb)`)
    const ask = (await as(db, CUSTOMER, `select public.ls_guide_bot_ask_061('رسید') as o`)).rows[0].o
    assert.ok(ask.matches.some(m => String(m.question).includes('رسید')))

    await rejects(db, ADMIN, `select public.ls_guide_faq_save_061(null, '{"question":"کم","answer":"پاسخ کافی برای آزمون","keywords":[]}'::jsonb)`, [], /۴ تا ۲۰۰/)
    await rejects(db, ADMIN, `select public.ls_guide_faq_save_061(null, '{"question":"پرسش آزمون معتبر؟","answer":"کم","keywords":[]}'::jsonb)`, [], /۵ تا ۲۰۰۰/)
  })

  await t.test('rollback removes every object and registry row', async () => {
    await db.exec(ROLLBACK)
    const fn = await db.query(`select count(*)::int as n from pg_proc where proname like '%guide%061'`)
    assert.equal(fn.rows[0].n, 0)
    const tb = await db.query(`select count(*)::int as n from information_schema.tables where table_name like 'ls_guide%061'`)
    assert.equal(tb.rows[0].n, 0)
    const reg = await db.query(`select count(*)::int as n from public.ls_module_registry_050 where key = 'core.guide'`)
    assert.equal(reg.rows[0].n, 0)
  })
})
