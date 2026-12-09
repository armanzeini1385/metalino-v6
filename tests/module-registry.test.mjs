import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATIONS = path.join(ROOT, 'supabase/migrations')
const ROLLBACKS = path.join(ROOT, 'supabase/rollback')
const read = name => fs.readFileSync(path.join(name.endsWith('_ROLLBACK.sql') ? ROLLBACKS : MIGRATIONS, name), 'utf8')
const ROLLBACK = read('050_module_registry_ROLLBACK.sql')

const ids = {
  admin: '11111111-1111-4111-8111-111111111111',
  superAdmin: '22222222-2222-4222-8222-222222222222',
  customer: '33333333-3333-4333-8333-333333333333'
}

const BASE = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;

create table public.ls_profiles(id uuid primary key, role text not null);
create function public.ls_is_admin() returns boolean language sql stable security definer
set search_path=pg_catalog,pg_temp set row_security=off as $$
  select exists(select 1 from public.ls_profiles p where p.id=auth.uid() and p.role in ('admin','super_admin'))
$$;
grant execute on function public.ls_is_admin() to public;

create table public.ls_audit_logs(
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.ls_feature_flags (
  key text primary key,
  enabled boolean not null default false,
  note text,
  updated_at timestamptz not null default now()
);
insert into public.ls_feature_flags(key,enabled,note) values ('multi_company',false,'ماژول ۹: چند شرکت و شعبه');
alter table public.ls_feature_flags enable row level security;
revoke all on public.ls_feature_flags from public, anon, authenticated;
grant select (key,enabled,updated_at), update (enabled,updated_at) on public.ls_feature_flags to authenticated;
drop policy if exists ls_ff_select on public.ls_feature_flags;
create policy ls_ff_select on public.ls_feature_flags for select to authenticated using (key = 'multi_company');
drop policy if exists ls_ff_admin_update on public.ls_feature_flags;
create policy ls_ff_admin_update on public.ls_feature_flags for update to authenticated
  using (public.ls_is_admin() and key = 'multi_company')
  with check (public.ls_is_admin() and key = 'multi_company');
`

async function createDb() {
  const db = new PGlite()
  await db.exec(BASE)
  await db.query(`insert into public.ls_profiles(id,role) values ($1,'admin'),($2,'super_admin'),($3,'customer')`,
    [ids.admin, ids.superAdmin, ids.customer])
  await db.exec(read('050_module_registry.sql'))
  return db
}

async function asUser(db, uid, role = 'authenticated') {
  await db.exec('reset role; reset request.jwt.claim.sub')
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid}', false)`)
}

async function asAnon(db) {
  await db.exec('reset role; reset request.jwt.claim.sub')
  await db.exec("set role anon; select set_config('request.jwt.claim.sub', '', false)")
}

test('registry seeds every master module with route, permission and phase', async () => {
  const db = await createDb()
  const { rows } = await db.query(`select count(*)::int as n from public.ls_module_registry_050`)
  assert.ok(rows[0].n >= 34)
  const { rows: [control] } = await db.query(
    `select route, permission, status from public.ls_module_registry_050 where key='control.center'`)
  assert.equal(control.route, 'control')
  assert.deepEqual(control.permission, ['super_admin'])
  const { rows: [companies] } = await db.query(
    `select flag_key, status from public.ls_module_registry_050 where key='core.companies'`)
  assert.equal(companies.flag_key, 'multi_company')
  const { rows: [flag] } = await db.query(
    `select module_key, scope from public.ls_feature_flags where key='multi_company'`)
  assert.equal(flag.module_key, 'core.companies')
  assert.equal(flag.scope, 'global')
})

test('super admin toggles a module flag and the change is audited', async () => {
  const db = await createDb()
  await asUser(db, ids.superAdmin)
  const { rows } = await db.query(
    `select public.ls_set_module_flag_050('core.companies', true, 'فعال‌سازی آزمایشی', null, null) as r`)
  assert.equal(rows[0].r.enabled, true)
  await db.exec('reset role; reset request.jwt.claim.sub')
  const { rows: [flag] } = await db.query(
    `select enabled, updated_by from public.ls_feature_flags where key='multi_company'`)
  assert.equal(flag.enabled, true)
  assert.equal(flag.updated_by, ids.superAdmin)
  const { rows: [audit] } = await db.query(
    `select action, metadata from public.ls_audit_logs where action='module.flag.set'`)
  assert.equal(audit.metadata.module, 'core.companies')
  assert.equal(audit.metadata.previous.enabled, false)
})

test('admin can read the registry but cannot toggle flags', async () => {
  const db = await createDb()
  await asUser(db, ids.admin)
  const { rows } = await db.query(`select public.ls_list_modules_050() as r`)
  assert.equal(rows[0].r.can_manage, false)
  assert.ok(Array.isArray(rows[0].r.modules))
  await assert.rejects(
    db.query(`select public.ls_set_module_flag_050('core.companies', true, null, null, null)`),
    /Super administrator access required/)
})

test('customers and anon cannot read the registry', async () => {
  const db = await createDb()
  await asUser(db, ids.customer)
  const { rows: visible } = await db.query('select * from public.ls_module_registry_050')
  assert.equal(visible.length, 0, 'RLS hides the registry from non-admins')
  await assert.rejects(db.query('select public.ls_list_modules_050()'), /Administrator access required/)
  await asAnon(db)
  await assert.rejects(db.query('select public.ls_list_modules_050()'), /Administrator access required|permission denied/)
})

test('planned modules and flag-less modules reject toggles', async () => {
  const db = await createDb()
  await asUser(db, ids.superAdmin)
  await assert.rejects(
    db.query(`select public.ls_set_module_flag_050('sales.crm', true, null, null, null)`),
    /no feature flag/)
  await assert.rejects(
    db.query(`select public.ls_set_module_flag_050('core.market', true, null, null, null)`),
    /no feature flag/)
})

test('invalid roles and rollout percentages are rejected', async () => {
  const db = await createDb()
  await asUser(db, ids.superAdmin)
  await assert.rejects(
    db.query(`select public.ls_set_module_flag_050('core.companies', true, null, array['guest'], null)`),
    /Unknown role/)
  await assert.rejects(
    db.query(`select public.ls_set_module_flag_050('core.companies', true, null, null, 130)`),
    /between 0 and 100/)
})

test('module gating honors roles and percent scopes', async () => {
  const db = await createDb()
  await asUser(db, ids.superAdmin)
  await db.query(`select public.ls_set_module_flag_050('core.companies', true, 'roles', array['customer'], null)`)
  const { rows: [superView] } = await db.query(`select public.ls_module_enabled_050('core.companies') as e`)
  assert.equal(superView.e, false)
  await asUser(db, ids.customer)
  const { rows: [customerView] } = await db.query(`select public.ls_module_enabled_050('core.companies') as e`)
  assert.equal(customerView.e, true)

  await asUser(db, ids.superAdmin)
  await db.query(`select public.ls_set_module_flag_050('core.companies', true, 'percent', null, 0)`)
  const { rows: [zero] } = await db.query(`select public.ls_module_enabled_050('core.companies') as e`)
  assert.equal(zero.e, false)
  await db.query(`select public.ls_set_module_flag_050('core.companies', true, 'percent', null, 100)`)
  const { rows: [full] } = await db.query(`select public.ls_module_enabled_050('core.companies') as e`)
  assert.equal(full.e, true)

  const { rows: [open] } = await db.query(`select public.ls_module_enabled_050('core.market') as e`)
  assert.equal(open.e, true, 'modules without a flag stay enabled')
})

test('rollback removes the registry and restores the previous flag surface', async () => {
  const db = await createDb()
  await db.exec(ROLLBACK)
  await assert.rejects(db.query('select * from public.ls_module_registry_050'), /does not exist/)
  await assert.rejects(db.query(`select public.ls_set_module_flag_050('core.companies', true, null, null, null)`), /does not exist/)
  const { rows: [flag] } = await db.query(`select enabled from public.ls_feature_flags where key='multi_company'`)
  assert.equal(flag.enabled, false)
  const { rows: cols } = await db.query(
    `select column_name from information_schema.columns where table_name='ls_feature_flags' and column_name='module_key'`)
  assert.equal(cols.length, 0)
  const { rows: [policy] } = await db.query(`select qual from pg_policies where policyname='ls_ff_select'`)
  assert.match(policy.qual, /multi_company/)
})