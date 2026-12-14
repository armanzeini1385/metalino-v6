import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'

const ROOT = dirname(fileURLToPath(import.meta.url))
const MIGRATIONS = join(ROOT, '..', 'supabase', 'migrations')
const read = name => readFileSync(join(MIGRATIONS, name), 'utf8')

const CUSTOMER = 'b0000000-0000-4000-8000-000000000001'
const MARKETER = 'b0000000-0000-4000-8000-000000000002'
const FINANCE = 'b0000000-0000-4000-8000-000000000003'
const ADMIN = 'b0000000-0000-4000-8000-000000000004'
const ADMIN2 = 'b0000000-0000-4000-8000-000000000005'
const SUPER = 'b0000000-0000-4000-8000-000000000006'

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

test('079: staff role/staff-code assignment and per-user capability map', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(read('053_rbac_matrix.sql'))
  await db.exec(read('060_crm.sql'))
  await db.exec(read('076_team_role_enum.sql'))
  await db.exec(read('077_team_roles.sql'))
  await db.exec(read('079_staff_access.sql'))
  await db.exec(read('080_matrix_denials.sql'))
  await db.query(`insert into public.ls_profiles(id, full_name, phone, role) values
    ($1,'مشتری','09120000001','customer'),
    ($2,'بازاریاب','09120000002','marketer'),
    ($3,'کارشناس مالی','09120000003','finance_agent'),
    ($4,'مدیر','09120000004','admin'),
    ($5,'مدیر دوم','09120000005','admin'),
    ($6,'مدیر ارشد','09120000006','super_admin')`, [CUSTOMER, MARKETER, FINANCE, ADMIN, ADMIN2, SUPER])
  await db.query(`update public.ls_profiles set staff_code = '0612' where id = $1`, [MARKETER])

  await t.test('admin assigns a team role with a four-digit staff code', async () => {
    const saved = (await as(db, ADMIN, `select public.ls_admin_staff_save_079($1,'sales_agent','0123') as r`, [CUSTOMER])).rows[0].r
    assert.equal(saved.role, 'sales_agent')
    assert.equal(saved.staff_code, '0123')
    assert.equal(saved.role_before, 'customer')
    const row = (await db.query(`select role::text as role, staff_code from public.ls_profiles where id = $1`, [CUSTOMER])).rows[0]
    assert.equal(row.role, 'sales_agent')
    assert.equal(row.staff_code, '0123')
    const audit = (await db.query(`select metadata from public.ls_audit_logs where action = 'admin.staff_save' and entity_id = $1`, [CUSTOMER])).rows[0]
    assert.equal(audit.metadata.role_after, 'sales_agent')
    assert.equal(audit.metadata.staff_code_after, '0123')
  })

  await t.test('codes are validated: four digits, unique, mandatory for team roles', async () => {
    await rejects(db, ADMIN, `select public.ls_admin_staff_save_079($1,'office_agent','12a4')`, [MARKETER], /چهار رقم/)
    await rejects(db, ADMIN, `select public.ls_admin_staff_save_079($1,'office_agent','12345')`, [MARKETER], /چهار رقم/)
    await rejects(db, ADMIN, `select public.ls_admin_staff_save_079($1,'office_agent','0612')`, [CUSTOMER], /قبلاً برای حساب دیگری/)
    await rejects(db, ADMIN, `select public.ls_admin_staff_save_079($1,'warehouse_agent',null)`, [MARKETER], /الزامی است/)
    const cleared = (await as(db, ADMIN, `select public.ls_admin_staff_save_079($1,'customer','') as r`, [MARKETER])).rows[0].r
    assert.equal(cleared.role, 'customer')
    assert.equal(cleared.staff_code, null)
  })

  await t.test('only a super admin may grant admin-level roles', async () => {
    await rejects(db, ADMIN, `select public.ls_admin_staff_save_079($1,'admin','0999')`, [MARKETER], /مدیر ارشد/)
    await rejects(db, ADMIN, `select public.ls_admin_staff_save_079($1,'customer','')`, [SUPER], /مدیر ارشد/)
    await rejects(db, ADMIN, `select public.ls_admin_staff_save_079($1,'customer','')`, [ADMIN], /حساب خودتان/)
    const promoted = (await as(db, SUPER, `select public.ls_admin_staff_save_079($1,'admin','0999') as r`, [MARKETER])).rows[0].r
    assert.equal(promoted.role, 'admin')
    assert.equal(promoted.staff_code, '0999')
  })

  await t.test('non-admin roles cannot change staff access', async () => {
    await rejects(db, FINANCE, `select public.ls_admin_staff_save_079($1,'customer','')`, [ADMIN2], /مجاز نیست/)
    await rejects(db, CUSTOMER, `select public.ls_admin_staff_save_079($1,'customer','')`, [ADMIN2], /مجاز نیست/)
  })

  await t.test('capability map follows matrix overrides and registry baseline', async () => {
    const map = async uid => (await as(db, uid, `select public.ls_my_permissions_079() as p`)).rows[0].p
    const marketer = await map(MARKETER) // now admin after previous test
    assert.equal(marketer.role, 'admin')
    assert.equal(marketer.modules['sales.preinvoice'], true)
    assert.equal(marketer.modules['core.finance'], true)

    // Downgrade back to marketer through 078-style team role to inspect sales map.
    await as(db, SUPER, `select public.ls_admin_staff_save_079($1,'marketer','0612')`, [MARKETER])
    const sales = await map(MARKETER)
    assert.equal(sales.role, 'marketer')
    assert.equal(sales.modules['sales.crm'], true)
    assert.equal(sales.modules['sales.preinvoice'], true)
    assert.equal(sales.modules['core.finance'], false)
    assert.equal(sales.modules['core.operations'], false)

    const finance = await map(FINANCE)
    assert.equal(finance.modules['core.finance'], true)
    assert.equal(finance.modules['sales.preinvoice'], true)

    const customer = await map(CUSTOMER) // now sales_agent after first test
    assert.equal(customer.modules['core.market'], true)
    assert.equal(customer.modules['core.operations'], false)

    const superMap = await map(SUPER)
    assert.equal(superMap.modules['core.finance'], true)
    assert.equal(superMap.modules['sales.crm'], true)

    // Super admin flips an override off and the map follows immediately.
    await as(db, SUPER, `select public.ls_set_permission_053('marketer','sales.crm','view',false)`)
    const restricted = await map(MARKETER)
    assert.equal(restricted.modules['sales.crm'], false)
    assert.deepEqual(restricted.denied, ['sales.crm'])
    const customerDenied = await map(CUSTOMER) // sales_agent: no explicit revocations
    assert.deepEqual(customerDenied.denied, [])
    await as(db, SUPER, `select public.ls_set_permission_053('marketer','sales.crm','view',true)`)
    assert.equal((await map(MARKETER)).modules['sales.crm'], true)
    assert.deepEqual((await map(MARKETER)).denied, [])
  })

  await clearActor(db)
  await db.close()
})
