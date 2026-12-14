import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'

const ROOT = dirname(fileURLToPath(import.meta.url))
const MIGRATIONS = join(ROOT, '..', 'supabase', 'migrations')
const read = name => readFileSync(join(MIGRATIONS, name), 'utf8')

const AGENT = 'c0000000-0000-4000-8000-000000000001'
const MANAGER = 'c0000000-0000-4000-8000-000000000002'
const FINANCE = 'c0000000-0000-4000-8000-000000000003'
const WAREHOUSE = 'c0000000-0000-4000-8000-000000000004'
const OFFICE = 'c0000000-0000-4000-8000-000000000005'
const ADMIN = 'c0000000-0000-4000-8000-000000000006'
const CUSTOMER = 'c0000000-0000-4000-8000-000000000007'
const SUPER = 'c0000000-0000-4000-8000-000000000008'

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

const ITEMS = [{ name: 'تیرآهن ۱۸', unit: 'شاخه', qty: '10', unit_price: '42000000' }]

test('081: pre-invoice review, sales order conversion and warehouse flow', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(read('053_rbac_matrix.sql'))
  await db.exec(read('060_crm.sql'))
  await db.exec(read('076_team_role_enum.sql'))
  await db.exec(read('077_team_roles.sql'))
  await db.exec(read('078_preinvoices.sql'))
  await db.exec(read('081_sales_orders.sql'))
  await db.exec(read('091_preinvoice_identity_expiry.sql'))
  await db.query(`insert into public.ls_profiles(id, full_name, phone, role) values
    ($1,'کارشناس فروش','09120000011','sales_agent'),
    ($2,'مدیر فروش','09120000012','sales_manager'),
    ($3,'کارشناس مالی','09120000013','finance_agent'),
    ($4,'انباردار','09120000014','warehouse_agent'),
    ($5,'کارمند اداری','09120000015','office_agent'),
    ($6,'مدیر','09120000016','admin'),
    ($7,'مشتری','09120000017','customer'),
    ($8,'مدیر ارشد','09120000018','super_admin')`, [AGENT, MANAGER, FINANCE, WAREHOUSE, OFFICE, ADMIN, CUSTOMER, SUPER])
  await db.query(`update public.ls_profiles set staff_code = '0612' where id = $1`, [AGENT])
  await db.query(`update public.ls_profiles set staff_code = '0007' where id = $1`, [MANAGER])

  let lead
  let invoice
  let order

  await t.test('pre-invoice stores the CRM lead and copies its customer link', async () => {
    const createdLead = (await as(db, AGENT, `select public.ls_crm_lead_create_077($1::jsonb) as r`, [JSON.stringify({
      full_name: 'شرکت فولاد البرز', phone: '09121000001', city: 'کرج'
    })])).rows[0].r
    lead = createdLead.lead
    const saved = (await as(db, AGENT, `select public.ls_preinvoice_save_078(null, $1::jsonb) as r`, [JSON.stringify({
      customer_name: 'شرکت فولاد البرز', customer_phone: '09121000001', customer_kind: 'person', customer_national_id: '1234567891', items: ITEMS, lead_id: lead.id
    })])).rows[0].r
    invoice = saved.invoice
    assert.equal(invoice.lead_id, lead.id)
    assert.equal(invoice.review_status, 'pending')
    assert.equal(Number(invoice.total), 420000000)
    const options = (await as(db, AGENT, `select public.ls_sales_lead_options_081('فولاد') as o`)).rows[0].o
    assert.ok(options.some(o => o.id === lead.id))
    const foreign = await as(db, FINANCE, `select public.ls_sales_lead_options_081(null) as o`)
    assert.ok(Array.isArray(foreign.rows[0].o))
  })

  await t.test('finance review gates order creation after acceptance and payment', async () => {
    await as(db, AGENT, `select public.ls_preinvoice_issue_078($1)`, [invoice.id])
    await as(db, AGENT, `select public.ls_preinvoice_set_status_078($1,'sent')`, [invoice.id])
    await as(db, AGENT, `select public.ls_preinvoice_set_status_078($1,'accepted')`, [invoice.id])

    await rejects(db, OFFICE, `select public.ls_preinvoice_create_order_081($1)`, [invoice.id], /مجاز نیست/)
    await rejects(db, MANAGER, `select public.ls_preinvoice_create_order_081($1)`, [invoice.id], /بازبینی مالی/)
    await rejects(db, AGENT, `select public.ls_preinvoice_review_081($1,'approved')`, [invoice.id], /کارشناس مالی/)

    const approved = (await as(db, FINANCE, `select public.ls_preinvoice_review_081($1,'approved','تأیید قیمت روز') as r`, [invoice.id])).rows[0].r
    assert.equal(approved.review_status, 'approved')
    await rejects(db, MANAGER, `select public.ls_preinvoice_create_order_081($1)`, [invoice.id], /پرداخت کامل/)

    await as(db, FINANCE, `select public.ls_preinvoice_set_payment_078($1,'paid')`, [invoice.id])
    order = (await as(db, MANAGER, `select public.ls_preinvoice_create_order_081($1) as r`, [invoice.id])).rows[0].r
    assert.match(order.order_number, /^SO\d{11}$/)
    assert.equal(order.status, 'preparing')
    await rejects(db, MANAGER, `select public.ls_preinvoice_create_order_081($1)`, [invoice.id], /قبلاً سفارش/)

    const detail = (await as(db, AGENT, `select public.ls_preinvoice_get_078($1) as d`, [invoice.id])).rows[0].d
    assert.equal(detail.invoice.review_status, 'approved')
    assert.equal(detail.invoice.reviewer_name, 'کارشناس مالی')
    assert.equal(detail.invoice.sales_order.order_number, order.order_number)
    const list = (await as(db, FINANCE, `select public.ls_preinvoice_list_078('{}'::jsonb) as l`)).rows[0].l
    assert.equal(list.find(i => i.id === invoice.id).order_number, order.order_number)
  })

  await t.test('warehouse follows the allowed transitions and records events', async () => {
    const list = (await as(db, WAREHOUSE, `select public.ls_sales_orders_list_081('{}'::jsonb) as l`)).rows[0].l
    assert.equal(list.length, 1)
    assert.equal(list[0].items_count, 1)
    await rejects(db, CUSTOMER, `select public.ls_sales_orders_list_081('{}'::jsonb)`, [], /مجاز نیست/)

    await rejects(db, WAREHOUSE, `select public.ls_sales_order_update_081($1,'delivered')`, [order.id], /ارسال‌شده/)
    await rejects(db, MANAGER, `select public.ls_sales_order_update_081($1,'ready')`, [order.id], /فعال نیست/)

    const ready = (await as(db, WAREHOUSE, `select public.ls_sales_order_update_081($1,'ready','{}'::jsonb) as r`, [order.id])).rows[0].r
    assert.equal(ready.status, 'ready')
    const shipped = (await as(db, WAREHOUSE, `select public.ls_sales_order_update_081($1,'shipped',$2::jsonb) as r`, [order.id, JSON.stringify({
      driver_name: 'رضا محمدی', driver_phone: '09121234567', plate: '۱۲ب۳۴۵-۷۸', weighbridge_ref: 'BS-1405-991', location: 'درب انبار شمالی'
    })])).rows[0].r
    assert.equal(shipped.status, 'shipped')
    await rejects(db, WAREHOUSE, `select public.ls_sales_order_update_081($1,'cancelled')`, [order.id], /مدیر فروش/)

    const view = (await as(db, WAREHOUSE, `select public.ls_sales_order_get_081($1) as d`, [order.id])).rows[0].d
    assert.equal(view.order.driver_name, 'رضا محمدی')
    assert.equal(view.order.plate, '۱۲ب۳۴۵-۷۸')
    assert.equal(view.order.delivery_doc_ref, null)
    assert.equal(view.events.length, 3)
    assert.deepEqual(view.events.map(e => e.status), ['preparing', 'ready', 'shipped'])

    const delivered = (await as(db, WAREHOUSE, `select public.ls_sales_order_update_081($1,'delivered',$2::jsonb) as r`, [order.id, JSON.stringify({
      delivery_doc_ref: 'DOC-5521'
    })])).rows[0].r
    assert.equal(delivered.status, 'delivered')
    await rejects(db, WAREHOUSE, `select public.ls_sales_order_update_081($1,'ready')`, [order.id], /تحویل‌شده/)
    const final = (await as(db, ADMIN, `select public.ls_sales_order_get_081($1) as d`, [order.id])).rows[0].d
    assert.equal(final.order.delivery_doc_ref, 'DOC-5521')
    assert.equal(final.order.delivered_at !== null, true)
    assert.equal(final.events.length, 4)
  })

  await t.test('module registry and permission seeds expose the warehouse route', async () => {
    const row = (await db.query(`select route, status, permission from public.ls_module_registry_050 where key = 'sales.orders'`)).rows[0]
    assert.equal(row.route, 'warehouse')
    assert.equal(row.status, 'beta')
    assert.ok(row.permission.includes('warehouse_agent'))
    const perm = async (uid, action) => (await as(db, uid, `select public.ls_has_permission_053('sales.orders', $1) as ok`, [action])).rows[0].ok
    assert.equal(await perm(WAREHOUSE, 'view'), true)
    assert.equal(await perm(WAREHOUSE, 'edit'), true)
    assert.equal(await perm(OFFICE, 'edit'), true)
    assert.equal(await perm(MANAGER, 'view'), true)
    assert.equal(await perm(MANAGER, 'edit'), false)
    assert.equal(await perm(CUSTOMER, 'view'), false)
  })

  await clearActor(db)
  await db.close()
})
