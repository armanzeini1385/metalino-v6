import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PREINVOICE_VALIDITY_MS, formatRemaining, preinvoiceDeadline, preinvoiceExpired,
  preinvoiceRemaining, validateEconomicCode, validateLegalId, validateNationalCode,
  validatePartyIdentity
} from '../src/preinvoiceIdentity.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATIONS = join(ROOT, 'supabase', 'migrations')
const read = name => readFileSync(join(MIGRATIONS, name), 'utf8')
const pageCode = readFileSync(join(ROOT, 'src/preinvoicePage.js'), 'utf8')
const identityCode = readFileSync(join(ROOT, 'src/preinvoiceIdentity.js'), 'utf8')
const migration = read('091_preinvoice_identity_expiry.sql')

const AGENT = 'd0000000-0000-4000-8000-000000000001'
const MANAGER = 'd0000000-0000-4000-8000-000000000002'
const FINANCE = 'd0000000-0000-4000-8000-000000000003'
const OFFICE = 'd0000000-0000-4000-8000-000000000004'
const ADMIN = 'd0000000-0000-4000-8000-000000000005'
const SUPER = 'd0000000-0000-4000-8000-000000000006'

const BASE = `
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema auth to anon, authenticated;

create type public.ls_role as enum ('customer','vendor_owner','vendor_staff','admin','operations','support','qc','super_admin');

create table public.ls_profiles (
  id uuid primary key,
  full_name text,
  phone text,
  role public.ls_role not null default 'customer',
  created_at timestamptz not null default now()
);
create function public.ls_is_admin() returns boolean language sql stable security definer
set search_path=pg_catalog,pg_temp set row_security=off as $$
  select exists(select 1 from public.ls_profiles p where p.id=auth.uid() and p.role::text in ('admin','super_admin'))
$$;
grant execute on function public.ls_is_admin() to public;

create table public.ls_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.ls_module_registry_050 (
  key text primary key,
  title text not null default '',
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
insert into public.ls_module_registry_050(key,title,route,permission,status) values
  ('sales.crm','مدیریت مشتریان','crm',array['operations','admin','super_admin'],'live'),
  ('core.market','بازار','products',array['customer','admin','super_admin'],'live'),
  ('core.rfq','استعلام','rfq',array['admin','super_admin'],'live'),
  ('core.orders','سفارش','orders',array['customer','admin','super_admin'],'live'),
  ('core.ai_gateway','دستیار','ai',array['customer','admin','super_admin'],'live'),
  ('core.guide','راهنما','guide',array['customer','admin','super_admin'],'live'),
  ('core.documents','مدارک','documents',array['customer','admin','super_admin'],'live'),
  ('core.operations','عملیات','operations',array['operations','admin','super_admin'],'live'),
  ('core.finance','مالی','finance',array['admin','super_admin'],'live');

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
`

async function as(db, uuid, sql, params = []) {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uuid])
  return db.query(sql, params)
}

async function rejects(db, uuid, sql, params, pattern) {
  await as(db, uuid, 'select 1')
  await assert.rejects(() => db.query(sql, params), pattern)
  await db.query(`select set_config('request.jwt.claim.sub', '', false)`)
}

const ITEMS = [{ name: 'ورق گرم', unit: 'تن', qty: '2', unit_price: '50000000' }]

test('pre-invoice identity: national code, legal id and economic code formats', () => {
  assert.equal(validateNationalCode('1234567891'), true)
  assert.equal(validateNationalCode('۱۲۳۴۵۶۷۸۹۱'), true)
  assert.equal(validateNationalCode('1234567890'), false)
  assert.equal(validateNationalCode('0000000000'), false)
  assert.equal(validateNationalCode('123456789'), false)
  assert.equal(validateLegalId('10380284790'), true)
  assert.equal(validateLegalId('10380284791'), false)
  assert.equal(validateLegalId('1038028479'), false)
  assert.equal(validateEconomicCode('09123456789012'), true)
  assert.equal(validateEconomicCode('0912345678901'), false)
  assert.equal(validateEconomicCode('۱۲۳۴۵۶۷۸۹۰۱۲۳۴'), true)
})

test('pre-invoice identity: per-field errors follow the required Persian wording', () => {
  const person = validatePartyIdentity({ kind: 'person', nationalId: '1234567890' })
  assert.equal(person.ok, false)
  assert.deepEqual(person.errors, { nationalId: 'کد ملی باید ۱۰ رقم و با رقم کنترلی درست باشد.' })
  const company = validatePartyIdentity({ kind: 'company', legalId: '10380284791', economicCode: '123' })
  assert.deepEqual(company.errors, {
    legalId: 'شناسهٔ ملی حقوقی باید ۱۱ رقم و با رقم کنترلی درست باشد.',
    economicCode: 'کد اقتصادی باید ۱۴ رقم باشد.'
  })
  const okCompany = validatePartyIdentity({ kind: 'company', legalId: '10380284790', economicCode: '09123456789012' })
  assert.equal(okCompany.ok, true)
  assert.deepEqual(okCompany.errors, {})
  assert.equal(validatePartyIdentity({ kind: 'person', nationalId: '' }).ok, true)
})

test('pre-invoice expiry helpers: two-hour window, boundary and countdown format', () => {
  const issuedAt = '2026-12-14T10:00:00.000Z'
  const deadline = preinvoiceDeadline(issuedAt)
  assert.equal(deadline - Date.parse(issuedAt), PREINVOICE_VALIDITY_MS)
  const active = { status: 'issued', issued_at: issuedAt }
  assert.equal(preinvoiceExpired(active, deadline - 1), false)
  assert.equal(preinvoiceRemaining(active, deadline - 1), 1)
  assert.equal(preinvoiceExpired(active, deadline), true)
  assert.equal(preinvoiceRemaining(active, deadline + 5000), 0)
  assert.equal(preinvoiceExpired({ status: 'draft', issued_at: issuedAt }, deadline + 5000), false)
  assert.equal(preinvoiceExpired({ status: 'accepted', issued_at: issuedAt }, deadline + 5000), false)
  assert.equal(preinvoiceRemaining({ status: 'sent', issued_at: issuedAt }, Date.parse(issuedAt)), PREINVOICE_VALIDITY_MS)
  assert.equal(formatRemaining(PREINVOICE_VALIDITY_MS), '02:00:00')
  assert.equal(formatRemaining(3661000), '01:01:01')
  assert.equal(formatRemaining(0), '00:00:00')
  assert.equal(formatRemaining(-10), '00:00:00')
})

test('pre-invoice 091: migration and UI carry the server rules and the expired state', () => {
  assert.match(migration, /customer_kind text not null default 'person'/)
  assert.match(migration, /customer_national_id text/)
  assert.match(migration, /customer_legal_id text/)
  assert.match(migration, /customer_economic_code text/)
  assert.match(migration, /ls_preinvoice_valid_national_code_091/)
  assert.match(migration, /ls_preinvoice_valid_legal_id_091/)
  assert.match(migration, /ls_preinvoice_valid_economic_code_091/)
  assert.match(migration, /interval '2 hours'/)
  assert.match(migration, /اعتبار دو ساعتهٔ این پیش‌فاکتور تمام شده است؛ ابتدا صدور مجدد کنید\./)
  assert.match(migration, /ls_preinvoice_reissue_091/)
  assert.match(migration, /preinvoice\.reissued/)
  assert.match(migration, /برای صدور، کد ملی معتبر مشتری لازم است\./)
  assert.match(migration, /برای صدور، شناسهٔ ملی حقوقی معتبر مشتری لازم است\./)
  assert.match(migration, /برای صدور، کد اقتصادی ۱۴ رقمی مشتری لازم است\./)

  assert.match(identityCode, /PREINVOICE_VALIDITY_MS = 2 \* 60 \* 60 \* 1000/)
  assert.match(pageCode, /from '\.\/preinvoiceIdentity\.js'/)
  assert.match(pageCode, /name="customer_kind" data-pi-kind/)
  assert.match(pageCode, /data-pi-party="company"/)
  assert.match(pageCode, /data-pi-error="customer_national_id"/)
  assert.match(pageCode, /data-pi-countdown/)
  assert.match(pageCode, /data-reissue="\$\{esc\(i\.id\)\}"/)
  assert.match(pageCode, /ls_preinvoice_expiry_091/)
  assert.match(pageCode, /ls_preinvoice_reissue_091/)
  assert.match(pageCode, /صدور مجدد/)
  assert.match(pageCode, /منقضی/)
  assert.match(pageCode, /pi-expired-banner/)
  assert.match(pageCode, /pi-field-error/)
  assert.match(pageCode, /customer_national_id: party\.kind === 'person' \? \(party\.nationalId \|\| null\) : null/)
})

test('pre-invoice 091: server rejects incomplete identity, enforces expiry and reissues', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(read('053_rbac_matrix.sql'))
  await db.exec(read('060_crm.sql'))
  await db.exec(read('076_team_role_enum.sql'))
  await db.exec(read('077_team_roles.sql'))
  await db.exec(read('078_preinvoices.sql'))
  await db.exec(read('091_preinvoice_identity_expiry.sql'))
  await db.query(`insert into public.ls_profiles(id, full_name, phone, role) values
    ($1,'کارشناس فروش','09120000021','sales_agent'),
    ($2,'مدیر فروش','09120000022','sales_manager'),
    ($3,'کارشناس مالی','09120000023','finance_agent'),
    ($4,'کارمند اداری','09120000024','office_agent'),
    ($5,'مدیر','09120000025','admin'),
    ($6,'مدیر ارشد','09120000026','super_admin')`, [AGENT, MANAGER, FINANCE, OFFICE, ADMIN, SUPER])
  await db.query(`update public.ls_profiles set staff_code = '0714' where id = $1`, [AGENT])

  const save = (actor, payload) => as(db, actor, `select public.ls_preinvoice_save_078(null, $1::jsonb) as r`, [JSON.stringify(payload)]).then(row => row.rows[0].r.invoice)

  await t.test('issuing requires a valid national code for a natural person', async () => {
    const missing = await save(AGENT, { customer_name: 'بدون کد ملی', customer_phone: '09120000031', customer_kind: 'person', items: ITEMS })
    await rejects(db, AGENT, `select public.ls_preinvoice_issue_078($1)`, [missing.id], /کد ملی معتبر/)
    await rejects(db, AGENT, `select public.ls_preinvoice_save_078(null, $1::jsonb)`, [JSON.stringify({ customer_name: 'کد نادرست', customer_phone: '09120000031', customer_kind: 'person', customer_national_id: '1234567890', items: ITEMS })], /کد ملی باید ۱۰ رقم/)
    const valid = await save(AGENT, { customer_name: 'شخص حقیقی معتبر', customer_phone: '09120000032', customer_kind: 'person', customer_national_id: '۱۲۳۴۵۶۷۸۹۱', items: ITEMS })
    assert.equal(valid.customer_national_id, '1234567891')
    const issued = (await as(db, AGENT, `select public.ls_preinvoice_issue_078($1) as r`, [valid.id])).rows[0].r
    assert.equal(issued.status, 'issued')
  })

  await t.test('issuing requires the legal national id and the 14-digit economic code for a company', async () => {
    const draft = await save(AGENT, { customer_name: 'شرکت معتبر', customer_phone: '09120000033', customer_kind: 'company', customer_legal_id: '10380284790', customer_economic_code: '09123456789012', items: ITEMS })
    const issued = (await as(db, AGENT, `select public.ls_preinvoice_issue_078($1) as r`, [draft.id])).rows[0].r
    assert.equal(issued.status, 'issued')
    const broken = await save(AGENT, { customer_name: 'شرکت ناقص', customer_phone: '09120000034', customer_kind: 'company', customer_legal_id: '10380284790', items: ITEMS })
    await rejects(db, AGENT, `select public.ls_preinvoice_issue_078($1)`, [broken.id], /کد اقتصادی ۱۴ رقمی/)
    await rejects(db, AGENT, `select public.ls_preinvoice_save_078(null, $1::jsonb)`, [JSON.stringify({ customer_name: 'شناسهٔ نادرست', customer_phone: '09120000035', customer_kind: 'company', customer_legal_id: '10380284791', items: ITEMS })], /شناسهٔ ملی حقوقی/)
  })

  await t.test('the two-hour window blocks sent/accepted and allows a fresh reissue', async () => {
    const invoice = await save(AGENT, { customer_name: 'مشتری منقضی', customer_phone: '09120000036', customer_kind: 'person', customer_national_id: '1234567891', items: ITEMS })
    const issued = (await as(db, AGENT, `select public.ls_preinvoice_issue_078($1) as r`, [invoice.id])).rows[0].r
    const live = (await as(db, AGENT, `select public.ls_preinvoice_expiry_091($1) as e`, [invoice.id])).rows[0].e
    assert.equal(live.active, true)
    assert.equal(live.expired, false)
    assert.ok(Number(live.remaining_seconds) > 7000 && Number(live.remaining_seconds) <= 7200)

    await db.query(`update public.ls_preinvoices_078 set issued_at = now() - interval '3 hours' where id = $1`, [invoice.id])
    const stale = (await as(db, AGENT, `select public.ls_preinvoice_expiry_091($1) as e`, [invoice.id])).rows[0].e
    assert.equal(stale.expired, true)
    assert.equal(stale.remaining_seconds, 0)
    await rejects(db, AGENT, `select public.ls_preinvoice_set_status_078($1,'sent')`, [invoice.id], /اعتبار دو ساعته/)
    await rejects(db, AGENT, `select public.ls_preinvoice_set_status_078($1,'accepted')`, [invoice.id], /اعتبار دو ساعته/)

    const reissued = (await as(db, AGENT, `select public.ls_preinvoice_reissue_091($1) as r`, [invoice.id])).rows[0].r
    assert.notEqual(reissued.id, invoice.id)
    assert.notEqual(reissued.number, issued.number)
    assert.match(reissued.number, /^MT\d{8}0714\d+$/)
    assert.equal(reissued.status, 'issued')
    const oldRow = (await as(db, AGENT, `select public.ls_preinvoice_get_078($1) as d`, [invoice.id])).rows[0].d.invoice
    assert.equal(oldRow.status, 'issued')
    assert.equal(oldRow.number, issued.number)
    const fresh = (await as(db, AGENT, `select public.ls_preinvoice_expiry_091($1) as e`, [reissued.id])).rows[0].e
    assert.equal(fresh.expired, false)
    assert.ok(Number(fresh.remaining_seconds) > 7000)
    await rejects(db, AGENT, `select public.ls_preinvoice_reissue_091($1)`, [reissued.id], /هنوز معتبر/)
    await as(db, AGENT, `select public.ls_preinvoice_set_status_078($1,'sent')`, [reissued.id])
  })
})
