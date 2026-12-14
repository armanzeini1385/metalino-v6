import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'

const ROOT = dirname(fileURLToPath(import.meta.url))
const MIGRATIONS = join(ROOT, '..', 'supabase', 'migrations')
const read = name => readFileSync(join(MIGRATIONS, name), 'utf8')

const AGENT = 'a0000000-0000-4000-8000-000000000001'
const MARKETER = 'a0000000-0000-4000-8000-000000000002'
const MANAGER = 'a0000000-0000-4000-8000-000000000003'
const FINANCE = 'a0000000-0000-4000-8000-000000000004'
const OFFICE = 'a0000000-0000-4000-8000-000000000005'
const ADMIN = 'a0000000-0000-4000-8000-000000000006'
const CUSTOMER = 'a0000000-0000-4000-8000-000000000007'
const SUPER = 'a0000000-0000-4000-8000-000000000008'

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

async function clearActor(db) {
  await db.query(`select set_config('request.jwt.claim.sub', '', false)`)
}

async function rejects(db, uuid, sql, params, pattern) {
  await as(db, uuid, 'select 1')
  await assert.rejects(() => db.query(sql, params), pattern)
  await clearActor(db)
}

const ITEMS = [{ name: 'میلگرد ۱۶', unit: 'تن', qty: '2.5', unit_price: '85000000' }]

test('076/077/078: team roles, sales CRM scoping and pre-invoice lifecycle', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(read('053_rbac_matrix.sql'))
  await db.exec(read('060_crm.sql'))
  await db.exec(read('076_team_role_enum.sql'))
  await db.exec(read('077_team_roles.sql'))
  await db.exec(read('078_preinvoices.sql'))
  await db.exec(read('091_preinvoice_identity_expiry.sql'))
  await db.query(`insert into public.ls_profiles(id, full_name, phone, role) values
    ($1,'کارشناس فروش','09120000001','sales_agent'),
    ($2,'بازاریاب','09120000002','marketer'),
    ($3,'مدیر فروش','09120000003','sales_manager'),
    ($4,'کارشناس مالی','09120000004','finance_agent'),
    ($5,'کارمند اداری','09120000005','office_agent'),
    ($6,'مدیر','09120000006','admin'),
    ($7,'مشتری','09120000007','customer'),
    ($8,'مدیر ارشد','09120000008','super_admin')`, [AGENT, MARKETER, MANAGER, FINANCE, OFFICE, ADMIN, CUSTOMER, SUPER])
  await db.query(`update public.ls_profiles set staff_code = '0612' where id = $1`, [AGENT])
  await db.query(`update public.ls_profiles set staff_code = '0007' where id = $1`, [MANAGER])

  let marketerLead
  let agentLead
  let agentInvoice
  let managerInvoice

  await t.test('new enum values exist and the RBAC matrix grants the sales module', async () => {
    const enums = await db.query(`select enumlabel from pg_enum where enumtypid = 'public.ls_role'::regtype order by enumlabel`)
    const labels = enums.rows.map(r => r.enumlabel)
    for (const role of ['marketer', 'sales_agent', 'sales_manager', 'finance_agent', 'warehouse_agent', 'office_agent', 'tech_manager', 'tech_support']) {
      assert.ok(labels.includes(role), role)
    }
    const perm = async (uid, action) => (await as(db, uid, `select public.ls_has_permission_053('sales.preinvoice', $1) as ok`, [action])).rows[0].ok
    assert.equal(await perm(AGENT, 'view'), true)
    assert.equal(await perm(AGENT, 'create'), true)
    assert.equal(await perm(MARKETER, 'view'), true)
    assert.equal(await perm(MARKETER, 'create'), false)
    assert.equal(await perm(FINANCE, 'approve'), true)
    assert.equal(await perm(OFFICE, 'create'), false)
    assert.equal(await perm(ADMIN, 'view'), true)
  })

  await t.test('owner manages the widened matrix; non-owners cannot', async () => {
    const list = (await as(db, SUPER, `select public.ls_list_permissions_053() as p`)).rows[0].p
    assert.ok(list.roles.includes('tech_support'))
    assert.ok(list.modules.some(m => m.key === 'sales.preinvoice'))
    const set = (await as(db, SUPER, `select public.ls_set_permission_053('marketer','sales.preinvoice','create',true) as r`)).rows[0].r
    assert.equal(set.allowed, true)
    const granted = (await as(db, MARKETER, `select public.ls_has_permission_053('sales.preinvoice','create') as ok`)).rows[0].ok
    assert.equal(granted, true)
    await as(db, SUPER, `select public.ls_set_permission_053('marketer','sales.preinvoice','create',false)`)
    await rejects(db, MANAGER, `select public.ls_set_permission_053('admin','sales.crm','delete',true)`, [], /Super administrator/)
  })

  await t.test('marketer registers a lead; duplicate phone and foreign assignment are rejected', async () => {
    const res = await as(db, MARKETER, `select public.ls_crm_lead_create_077($1::jsonb) as r`, [JSON.stringify({
      full_name: 'حسین کریمی', phone: '۰۹۱۲۳۴۵۶۷۸۹', city: 'تهران', project_type: 'ساختمان تجاری', notes: 'تماس صبح'
    })])
    marketerLead = res.rows[0].r
    assert.equal(marketerLead.lead.phone, '09123456789')
    assert.equal(marketerLead.lead.owner_id, MARKETER)
    assert.equal(marketerLead.lead.source, 'manual')
    await rejects(db, AGENT, `select public.ls_crm_lead_create_077($1::jsonb)`, [JSON.stringify({ full_name: 'تکراری', phone: '09123456789' })], /قبلاً در سرنخ‌ها ثبت شده/)
    await rejects(db, AGENT, `select public.ls_crm_lead_create_077($1::jsonb)`, [JSON.stringify({ full_name: 'مشتری دوم', phone: '09127778888', owner_id: MARKETER })], /مدیر فروش یا عملیات/)
    const own = await as(db, AGENT, `select public.ls_crm_lead_create_077($1::jsonb) as r`, [JSON.stringify({ full_name: 'مشتری دوم', phone: '09127778888' })])
    agentLead = own.rows[0].r
    assert.equal(agentLead.lead.owner_id, AGENT)
  })

  await t.test('marketers and agents only see their own leads; managers transfer ownership', async () => {
    const list = async uid => (await as(db, uid, `select public.ls_crm_leads_list_060('{}'::jsonb) as l`)).rows[0].l
    assert.equal((await list(MARKETER)).length, 1)
    assert.equal((await list(AGENT)).length, 1)
    assert.equal((await list(MANAGER)).length, 2)
    await rejects(db, MARKETER, `select public.ls_crm_lead_detail_060($1)`, [agentLead.id], /تعلق ندارد/)
    const moved = await as(db, MANAGER, `select public.ls_crm_lead_save_060($1, $2::jsonb) as r`, [marketerLead.id, JSON.stringify({ owner_id: AGENT, stage: 'contacted' })])
    assert.equal(moved.rows[0].r.lead.owner_id, AGENT)
    assert.equal(moved.rows[0].r.lead.stage, 'contacted')
    const statsMarketer = (await as(db, MARKETER, `select public.ls_crm_stats_060() as s`)).rows[0].s
    assert.equal(Number(statsMarketer.total), 0)
    const staff = (await as(db, MANAGER, `select public.ls_crm_staff_list_060() as l`)).rows[0].l
    assert.ok(staff.some(s => s.role === 'sales_manager'))
    assert.ok(staff.some(s => s.role === 'marketer'))
  })

  await t.test('pre-invoice keeps line totals, rejects bad edits, and numbers by staff code', async () => {
    assert.equal((await db.query(`select public.ls_jalali_078('2026-12-12'::date) as j`)).rows[0].j, '14050921')
    const created = await as(db, AGENT, `select public.ls_preinvoice_save_078(null, $1::jsonb) as r`, [JSON.stringify({
      customer_name: 'شرکت آهن‌گستر', customer_phone: '09121234567', customer_kind: 'person', customer_national_id: '1234567891', items: ITEMS, discount: '12500000', notes: 'تحویل درب کارگاه'
    })])
    agentInvoice = created.rows[0].r.invoice
    assert.equal(agentInvoice.status, 'draft')
    assert.equal(Number(agentInvoice.subtotal), 212500000)
    assert.equal(Number(agentInvoice.total), 200000000)
    assert.equal(agentInvoice.items[0].line_total, 212500000)
    await rejects(db, AGENT, `select public.ls_preinvoice_save_078(null, $1::jsonb)`, [JSON.stringify({ customer_name: 'نامعتبر', customer_phone: '09121234567', items: ITEMS, discount: '999999999999' })], /تخفیف نمی‌تواند/)
    await rejects(db, MARKETER, `select public.ls_preinvoice_save_078(null, $1::jsonb)`, [JSON.stringify({ customer_name: 'بازاریاب', customer_phone: '09121234567', items: ITEMS })], /اجازهٔ ثبت/)

    const issued = await as(db, AGENT, `select public.ls_preinvoice_issue_078($1) as r`, [agentInvoice.id])
    assert.match(issued.rows[0].r.number, /^MT\d{8}0612\d+$/)
    assert.ok(issued.rows[0].r.number.endsWith('1'))
    await rejects(db, AGENT, `select public.ls_preinvoice_issue_078($1)`, [agentInvoice.id], /تنها پیش‌نویس/)
    await rejects(db, AGENT, `select public.ls_preinvoice_save_078($1, '{}'::jsonb)`, [agentInvoice.id], /فقط پیش‌نویس/)

    const second = await as(db, MANAGER, `select public.ls_preinvoice_save_078(null, $1::jsonb) as r`, [JSON.stringify({
      customer_name: 'پیمانکار البرز', customer_phone: '09351234567', customer_kind: 'person', customer_national_id: '1234567891', items: [{ name: 'تیرآهن ۱۴', qty: '1', unit_price: '100000000' }]
    })])
    managerInvoice = second.rows[0].r.invoice
    const issued2 = await as(db, MANAGER, `select public.ls_preinvoice_issue_078($1) as r`, [managerInvoice.id])
    assert.match(issued2.rows[0].r.number, /^MT\d{8}0007\d+$/)
    assert.ok(issued2.rows[0].r.number.endsWith('2'))
    await rejects(db, OFFICE, `select public.ls_preinvoice_issue_078($1)`, [managerInvoice.id], /مجاز نیست/)
  })

  await t.test('finance owns payment and Moadian status; office and finance cannot move invoice status', async () => {
    await rejects(db, OFFICE, `select public.ls_preinvoice_set_payment_078($1,'paid')`, [agentInvoice.id], /مجاز نیست/)
    const paid = await as(db, FINANCE, `select public.ls_preinvoice_set_payment_078($1,'paid','registered','واریز نهایی','MOAD-9001') as r`, [agentInvoice.id])
    assert.equal(paid.rows[0].r.payment_status, 'paid')
    assert.equal(paid.rows[0].r.moadian_status, 'registered')
    const row = (await db.query(`select payment_status, moadian_status, moadian_ref, paid_at, status from public.ls_preinvoices_078 where id = $1`, [agentInvoice.id])).rows[0]
    assert.equal(row.status, 'issued', 'invoice status stays separate from payment status')
    assert.equal(row.moadian_ref, 'MOAD-9001')
    assert.ok(row.paid_at)
    await rejects(db, FINANCE, `select public.ls_preinvoice_set_status_078($1,'sent')`, [agentInvoice.id], /نقش مالی و اداری/)
    await rejects(db, OFFICE, `select public.ls_preinvoice_set_status_078($1,'sent')`, [agentInvoice.id], /نقش مالی و اداری/)

    const sent = await as(db, AGENT, `select public.ls_preinvoice_set_status_078($1,'sent') as r`, [agentInvoice.id])
    assert.equal(sent.rows[0].r.status, 'sent')
    const accepted = await as(db, AGENT, `select public.ls_preinvoice_set_status_078($1,'accepted') as r`, [agentInvoice.id])
    assert.equal(accepted.rows[0].r.status, 'accepted')
    await rejects(db, AGENT, `select public.ls_preinvoice_set_status_078($1,'cancelled')`, [agentInvoice.id], /فقط برای مدیر/)
    const cancelled = await as(db, MANAGER, `select public.ls_preinvoice_set_status_078($1,'cancelled') as r`, [managerInvoice.id])
    assert.equal(cancelled.rows[0].r.status, 'cancelled')
    await rejects(db, MANAGER, `select public.ls_preinvoice_set_status_078($1,'accepted')`, [managerInvoice.id], /قابل تغییر نیست/)
  })

  await t.test('pre-invoice lists are scoped by role and detail carries the owner name', async () => {
    const list = async uid => (await as(db, uid, `select public.ls_preinvoice_list_078('{}'::jsonb) as l`)).rows[0].l
    const agentRows = await list(AGENT)
    assert.equal(agentRows.length, 1)
    assert.equal(agentRows[0].id, agentInvoice.id)
    assert.equal((await list(MARKETER)).length, 0)
    assert.equal((await list(MANAGER)).length, 2)
    assert.equal((await list(FINANCE)).length, 2)
    assert.equal((await list(OFFICE)).length, 2)
    await rejects(db, MARKETER, `select public.ls_preinvoice_get_078($1)`, [agentInvoice.id], /تعلق ندارد/)
    const detail = (await as(db, FINANCE, `select public.ls_preinvoice_get_078($1) as d`, [agentInvoice.id])).rows[0].d
    assert.equal(detail.invoice.number.startsWith('MT'), true)
    assert.equal(detail.invoice.owner_name, 'کارشناس فروش')
  })

  await t.test('audit trail records lead, issue, payment and status changes', async () => {
    await clearActor(db)
    const actions = (await db.query(`select action, count(*)::int as n from public.ls_audit_logs group by action order by action`)).rows
    const map = Object.fromEntries(actions.map(r => [r.action, r.n]))
    assert.equal(map['crm.lead.created'], 2)
    assert.ok(map['crm.lead.updated'] >= 1)
    assert.equal(map['preinvoice.issued'], 2)
    assert.equal(map['preinvoice.payment'], 1)
    assert.ok(map['preinvoice.status'] >= 3)
  })

  await db.close()
})
