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
const MIGRATION = read('062_daily_reports.sql')
const ROLLBACK = read('062_daily_reports_ROLLBACK.sql')

const ADMIN = '22222222-2222-4222-8222-222222222222'
const OPS = '55555555-5555-4555-8555-555555555555'
const SUPPORT = '66666666-6666-4666-8666-666666666666'
const QC = '77777777-7777-4777-8777-777777777777'
const CUSTOMER = '33333333-3333-4333-8333-333333333333'
const LEAD = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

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

const report = (over = {}) => JSON.stringify({
  calls_made: 12,
  calls_answered: 9,
  leads_touched: 4,
  orders_touched: 2,
  rfqs_handled: 3,
  summary: 'امروز پیگیری سرنخ‌های تهران و هماهنگی ارسال دو سفارش انجام شد.',
  issues: 'تأخیر در تأیید یکی از بارنامه‌ها',
  plan_next: 'پیگیری دو سرنخ باقی‌مانده و بازبینی استعلام‌ها',
  submit: false,
  ...over
})

const call = (over = {}) => JSON.stringify({
  phone: '۰۹۱۲۳۴۵۶۷۸۹',
  direction: 'out',
  outcome: 'interested',
  subject: 'پیگیری استعلام میلگرد',
  contact_name: 'آقای رضایی',
  notes: 'قیمت ارسال شد',
  duration_seconds: 120,
  ...over
})

test('062 reports: daily report, phone report, CRM link, review and dashboard', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(M060)
  await db.exec(`insert into public.ls_crm_leads_060 (id, full_name, phone, stage, score)
    values ('${LEAD}', 'شرکت نمونه', '09120000000', 'new', 40)`)
  await db.exec(MIGRATION)

  let opsReportId
  let adminReportId
  let phoneId

  await t.test('registry is live and both tables exist', async () => {
    const reg = await db.query(`select status, route from public.ls_module_registry_050 where key = 'operations.reports'`)
    assert.equal(reg.rows[0].status, 'live')
    assert.equal(reg.rows[0].route, 'reports')
    const tb = await db.query(`select count(*)::int as n from information_schema.tables where table_name like '%_062'`)
    assert.equal(tb.rows[0].n, 2)
  })

  await t.test('guests are denied and tables are reachable only through RPCs', async () => {
    await clearActor(db)
    await assert.rejects(() => db.query(`select public.ls_reports_overview_062()`), /وارد حساب شوید/)
    await db.exec(`set role authenticated`)
    await assert.rejects(() => db.query(`select * from public.ls_daily_reports_062`), /permission denied/)
    await assert.rejects(() => db.query(`select * from public.ls_phone_reports_062`), /permission denied/)
    await db.exec(`reset role`)
    await rejects(db, CUSTOMER, `select public.ls_reports_overview_062()`, [], /دسترسی گزارش/)
  })

  await t.test('operations saves a draft, then submits the same day without duplicating the row', async () => {
    const draft = (await as(db, OPS, `select public.ls_daily_report_save_062($1::jsonb) as r`, [report()])).rows[0].r
    assert.equal(draft.status, 'draft')
    opsReportId = draft.id
    const submit = (await as(db, OPS, `select public.ls_daily_report_save_062($1::jsonb) as r`, [report({ submit: true })])).rows[0].r
    assert.equal(submit.status, 'submitted')
    assert.equal(submit.id, opsReportId)
    assert.ok(submit.submitted_at)
    const count = await db.query(`select count(*)::int as n from public.ls_daily_reports_062 where user_id = $1`, [OPS])
    assert.equal(count.rows[0].n, 1)
    const audit = await db.query(`select count(*)::int as n from public.ls_audit_logs where action = 'daily_report.saved'`)
    assert.equal(audit.rows[0].n, 2)
  })

  await t.test('server rejects invalid counters, short summary, future date and bad range', async () => {
    await rejects(db, OPS, `select public.ls_daily_report_save_062($1::jsonb)`, [report({ calls_made: 600 })], /۰ تا ۵۰۰/)
    await rejects(db, OPS, `select public.ls_daily_report_save_062($1::jsonb)`, [report({ calls_made: 2, calls_answered: 5 })], /بیشتر باشد/)
    await rejects(db, OPS, `select public.ls_daily_report_save_062($1::jsonb)`, [report({ summary: 'کوتاه' })], /۱۰ تا ۲۰۰۰/)
    const future = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
    await rejects(db, OPS, `select public.ls_daily_report_save_062($1::jsonb)`, [report({ report_date: future })], /آینده/)
    await rejects(db, OPS, `select public.ls_reports_overview_062(current_date - 40, current_date)`, [], /حداکثر ۳۱ روز/)
    await rejects(db, OPS, `select public.ls_reports_overview_062(current_date, current_date - 1)`, [], /بازهٔ گزارش نامعتبر/)
  })

  await t.test('support sees the team dashboard but cannot review', async () => {
    const o = (await as(db, SUPPORT, `select public.ls_reports_overview_062() as o`)).rows[0].o
    assert.equal(o.team, true)
    assert.equal(o.can_review, false)
    assert.equal(o.reports.length, 1)
    assert.equal(o.daily_stats.calls_made, 12)
    assert.equal(o.daily_stats.calls_answered, 9)
    assert.equal(o.team_rows[0].calls, 12)
    await rejects(db, SUPPORT, `select public.ls_daily_report_review_062($1)`, [opsReportId], /مدیر یا عملیات/)
  })

  await t.test('managers cannot review their own report but can review a submitted one', async () => {
    adminReportId = (await as(db, ADMIN, `select public.ls_daily_report_save_062($1::jsonb) as r`, [report({ submit: true })])).rows[0].r.id
    await rejects(db, ADMIN, `select public.ls_daily_report_review_062($1, 'بررسی شد')`, [adminReportId], /خودتان/)
    const reviewed = (await as(db, ADMIN, `select public.ls_daily_report_review_062($1, 'گزارش کامل است') as r`, [opsReportId])).rows[0].r
    assert.equal(reviewed.status, 'reviewed')
    const audit = await db.query(`select count(*)::int as n from public.ls_audit_logs where action = 'daily_report.reviewed'`)
    assert.equal(audit.rows[0].n, 1)
  })

  await t.test('a reviewed report is immutable even for its author', async () => {
    await rejects(db, OPS, `select public.ls_daily_report_save_062($1::jsonb)`, [report({ summary: 'تلاش برای ویرایش گزارش بازبینی‌شده پس از پایان روز' })], /بازبینی‌شده/)
  })

  await t.test('phone report normalizes digits, links the CRM lead and updates its timeline', async () => {
    phoneId = (await as(db, OPS, `select public.ls_phone_report_add_062($1::jsonb) as r`, [call({ lead_id: LEAD, follow_up_at: new Date(Date.now() + 3600e3).toISOString() })])).rows[0].r.id
    const row = (await db.query(`select * from public.ls_phone_reports_062 where id = $1`, [phoneId])).rows[0]
    assert.equal(row.phone, '09123456789')
    assert.equal(row.lead_id, LEAD)
    assert.equal(row.outcome, 'interested')
    const lead = (await db.query(`select last_contact_at, next_followup_at from public.ls_crm_leads_060 where id = $1`, [LEAD])).rows[0]
    assert.ok(lead.last_contact_at)
    assert.ok(new Date(lead.next_followup_at).getTime() > Date.now())
    const acts = await db.query(`select kind, outcome from public.ls_crm_activities_060 where lead_id = $1`, [LEAD])
    assert.equal(acts.rows.length, 1)
    assert.equal(acts.rows[0].kind, 'call_out')
    const audits = await db.query(`select count(*)::int as n from public.ls_audit_logs where action in ('phone_report.created','crm.activity.added')`)
    assert.equal(audits.rows[0].n, 2)
    const o = (await as(db, OPS, `select public.ls_reports_overview_062() as o`)).rows[0].o
    assert.equal(o.phone_stats.calls, 1)
    assert.equal(o.phone_stats.answered, 0)
    assert.equal(o.phone_stats.outbound, 1)
  })

  await t.test('phone validation rejects bad number, outcome, subject and future time', async () => {
    await rejects(db, OPS, `select public.ls_phone_report_add_062($1::jsonb)`, [call({ phone: '12' })], /شمارهٔ تماس/)
    await rejects(db, OPS, `select public.ls_phone_report_add_062($1::jsonb)`, [call({ outcome: 'maybe' })], /نتیجهٔ تماس/)
    await rejects(db, OPS, `select public.ls_phone_report_add_062($1::jsonb)`, [call({ subject: 'کم' })], /موضوع تماس/)
    await rejects(db, OPS, `select public.ls_phone_report_add_062($1::jsonb)`, [call({ occurred_at: new Date(Date.now() + 3600e3).toISOString() })], /آینده/)
  })

  await t.test('QC keeps a personal scope and cannot attach calls to CRM leads', async () => {
    await as(db, QC, `select public.ls_daily_report_save_062($1::jsonb)`, [report({ calls_made: 3, calls_answered: 2, submit: true })])
    const own = (await as(db, QC, `select public.ls_reports_overview_062() as o`)).rows[0].o
    assert.equal(own.team, false)
    assert.equal(own.reports.length, 1)
    assert.equal(own.reports[0].author_name, 'کارشناس کیفیت')
    await as(db, QC, `select public.ls_phone_report_add_062($1::jsonb)`, [call({ phone: '02188776655', direction: 'in' })])
    await rejects(db, QC, `select public.ls_phone_report_add_062($1::jsonb)`, [call({ lead_id: LEAD })], /کارشناسان مجاز/)
  })

  await t.test('follow-ups become due, appear in the dashboard and can be closed by the team', async () => {
    const before = (await as(db, SUPPORT, `select public.ls_reports_overview_062() as o`)).rows[0].o
    assert.equal(before.followups.length, 1)
    assert.equal(before.recent_phone.length, 2)
    await as(db, SUPPORT, `select public.ls_phone_followup_done_062($1)`, [phoneId])
    const after = (await as(db, SUPPORT, `select public.ls_reports_overview_062() as o`)).rows[0].o
    assert.equal(after.followups.length, 0)
    const audit = await db.query(`select count(*)::int as n from public.ls_audit_logs where action = 'phone_report.followup_done'`)
    assert.equal(audit.rows[0].n, 1)
  })

  await t.test('rollback removes 062 objects only', async () => {
    await db.exec(ROLLBACK)
    const tb = await db.query(`select count(*)::int as n from information_schema.tables where table_name like '%_062'`)
    assert.equal(tb.rows[0].n, 0)
    const fn = await db.query(`select count(*)::int as n from pg_proc where proname like '%_062'`)
    assert.equal(fn.rows[0].n, 0)
    const reg = await db.query(`select count(*)::int as n from public.ls_module_registry_050 where key = 'operations.reports'`)
    assert.equal(reg.rows[0].n, 0)
    const lead = await db.query(`select count(*)::int as n from public.ls_crm_leads_060 where id = $1`, [LEAD])
    assert.equal(lead.rows[0].n, 1)
  })
})
