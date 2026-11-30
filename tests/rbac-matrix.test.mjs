import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = name => fs.readFileSync(path.join(ROOT, 'supabase/migrations', name), 'utf8')
const ROLLBACK = fs.readFileSync(path.join(ROOT, 'supabase/migrations', '053_rbac_matrix_ROLLBACK.sql'), 'utf8')

const ids = {
  admin: '11111111-1111-4111-8111-111111111111',
  superAdmin: '22222222-2222-4222-8222-222222222222',
  customer: '33333333-3333-4333-8333-333333333333',
  support: '44444444-4444-4444-8444-444444444444'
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

create table public.ls_module_registry_050(
  key text primary key,
  title text not null default '',
  route text,
  permission text[] not null default array['admin','super_admin']::text[],
  sort_order int not null default 100,
  status text not null default 'planned',
  updated_at timestamptz not null default now()
);
insert into public.ls_module_registry_050(key,title,route,permission,sort_order,status) values
  ('core.market','بازار محصولات','products',array['customer','admin','super_admin'],10,'live'),
  ('control.rbac','دسترسی‌ها و نقش‌ها',null,array['super_admin'],92,'planned');
`

async function createDb() {
  const db = new PGlite()
  await db.exec(BASE)
  await db.query(`insert into public.ls_profiles(id,role) values ($1,'admin'),($2,'super_admin'),($3,'customer'),($4,'support')`,
    [ids.admin, ids.superAdmin, ids.customer, ids.support])
  await db.exec(read('053_rbac_matrix.sql'))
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

async function has(db, moduleKey, action) {
  const res = await db.query('select public.ls_has_permission_053($1,$2) as ok', [moduleKey, action])
  return res.rows[0].ok
}

async function setPerm(db, role, moduleKey, action, allowed) {
  const res = await db.query('select public.ls_set_permission_053($1,$2,$3,$4) as out', [role, moduleKey, action, allowed])
  return res.rows[0].out
}

test('053 resolves registry baseline roles to the view action only', async () => {
  const db = await createDb()
  await asUser(db, ids.customer)
  assert.equal(await has(db, 'core.market', 'view'), true)
  assert.equal(await has(db, 'core.market', 'create'), false)
  assert.equal(await has(db, 'control.rbac', 'view'), false)
  await asUser(db, ids.support)
  assert.equal(await has(db, 'core.market', 'view'), false)
  await db.close()
})

test('053 override rows deny and grant beyond the baseline with audit', async () => {
  const db = await createDb()
  await asUser(db, ids.superAdmin)
  const denied = await setPerm(db, 'admin', 'core.market', 'view', false)
  assert.equal(denied.allowed, false)
  assert.equal(denied.baseline, true)
  const granted = await setPerm(db, 'support', 'core.market', 'create', true)
  assert.equal(granted.allowed, true)
  assert.equal(granted.baseline, false)
  await asUser(db, ids.admin)
  assert.equal(await has(db, 'core.market', 'view'), false)
  await asUser(db, ids.support)
  assert.equal(await has(db, 'core.market', 'create'), true)
  await asUser(db, ids.superAdmin)
  assert.equal(await has(db, 'core.market', 'view'), true, 'super_admin bypasses overrides')
  const reAllowed = await setPerm(db, 'admin', 'core.market', 'view', true)
  assert.equal(reAllowed.allowed, true)
  await asUser(db, ids.admin)
  assert.equal(await has(db, 'core.market', 'view'), true, 'override can be flipped back')
  await db.exec('reset role; reset request.jwt.claim.sub')
  const audit = await db.query("select metadata from public.ls_audit_logs where action = 'rbac.permission.set' order by created_at")
  assert.equal(audit.rows.length, 3)
  assert.equal(audit.rows[0].metadata.role, 'admin')
  assert.equal(audit.rows[0].metadata.previous_allowed, null)
  assert.equal(audit.rows[1].metadata.allowed, true)
  assert.equal(audit.rows[2].metadata.previous_allowed, false)
  await db.close()
})

test('053 null decision falls back to the registry baseline', async () => {
  const db = await createDb()
  await asUser(db, ids.superAdmin)
  const view = await setPerm(db, 'admin', 'core.market', 'view', null)
  assert.equal(view.allowed, true)
  assert.equal(view.baseline, true)
  const edit = await setPerm(db, 'admin', 'core.market', 'edit', null)
  assert.equal(edit.allowed, false)
  await db.close()
})

test('053 rejects unknown targets and non-super callers', async () => {
  const db = await createDb()
  await asUser(db, ids.superAdmin)
  await assert.rejects(() => setPerm(db, 'super_admin', 'core.market', 'view', false), /cannot be restricted/)
  await assert.rejects(() => setPerm(db, 'guest', 'core.market', 'view', true), /Unknown role/)
  await assert.rejects(() => setPerm(db, 'admin', 'core.market', 'fly', true), /Unknown permission action/)
  await assert.rejects(() => setPerm(db, 'admin', 'missing.module', 'view', true), /Module not found/)
  await asUser(db, ids.admin)
  await assert.rejects(() => setPerm(db, 'support', 'core.market', 'view', true), /Super administrator access required/)
  await asUser(db, ids.customer)
  await assert.rejects(() => db.query('select public.ls_list_permissions_053() as out'), /Administrator access required/)
  const direct = await db.query('select count(*)::int as total from public.ls_role_permissions_053')
  assert.equal(direct.rows[0].total, 0, 'RLS hides overrides from customers')
  await asAnon(db)
  await assert.rejects(() => setPerm(db, 'support', 'core.market', 'view', true), /Super administrator access required|permission denied/)
  await db.close()
})

test('053 lists the matrix for admins and activates control.rbac', async () => {
  const db = await createDb()
  await asUser(db, ids.admin)
  const listed = await db.query('select public.ls_list_permissions_053() as out')
  const out = listed.rows[0].out
  assert.equal(out.actions.length, 7)
  assert.equal(out.roles.length, 8)
  assert.equal(out.modules.length, 2)
  assert.equal(out.can_manage, false)
  assert.deepEqual(out.modules.find(mod => mod.key === 'core.market').permission, ['customer', 'admin', 'super_admin'])
  await db.exec('reset role')
  const active = await db.query("select status, route from public.ls_module_registry_050 where key = 'control.rbac'")
  assert.equal(active.rows[0].status, 'beta')
  assert.equal(active.rows[0].route, 'control')
  await db.exec(ROLLBACK)
  const restored = await db.query("select status, route from public.ls_module_registry_050 where key = 'control.rbac'")
  assert.equal(restored.rows[0].status, 'planned')
  assert.equal(restored.rows[0].route, null)
  const fn = await db.query("select to_regprocedure('public.ls_has_permission_053(text,text)') as fn")
  assert.equal(fn.rows[0].fn, null)
  await db.close()
})