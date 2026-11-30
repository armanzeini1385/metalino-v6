import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = name => fs.readFileSync(path.join(ROOT, 'supabase/migrations', name), 'utf8')
const ROLLBACK = fs.readFileSync(path.join(ROOT, 'supabase/migrations', '052_audit_search_ROLLBACK.sql'), 'utf8')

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
  status text not null default 'planned',
  updated_at timestamptz not null default now()
);
insert into public.ls_module_registry_050(key,title,route,status) values ('control.audit','گزارش رویدادها',null,'planned');
`

async function createDb() {
  const db = new PGlite()
  await db.exec(BASE)
  await db.query(`insert into public.ls_profiles(id,role) values ($1,'admin'),($2,'super_admin'),($3,'customer')`,
    [ids.admin, ids.superAdmin, ids.customer])
  await db.exec(read('052_audit_search.sql'))
  await db.query(`
    insert into public.ls_audit_logs(actor_id, action, entity_type, metadata, created_at) values
      ($1, 'module.flag.set', 'ls_feature_flags', '{"module":"core.companies"}'::jsonb, now() - interval '3 hours'),
      ($1, 'appearance.updated', 'appearance', '{"note":"palette"}'::jsonb, now() - interval '2 hours'),
      ($2, 'settings.restored', 'appearance', '{"restored_from_version":1}'::jsonb, now() - interval '1 hour')
  `, [ids.admin, ids.superAdmin])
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

async function search(db, args = {}) {
  const {
    query = null, action = null, actor = null, from = null, to = null, limit = 50, offset = 0
  } = args
  const res = await db.query(
    'select public.ls_search_audit_052($1,$2,$3,$4,$5,$6,$7) as out',
    [query, action, actor, from, to, limit, offset])
  return res.rows[0].out
}

test('052 searches newest first with total and clamped paging', async () => {
  const db = await createDb()
  await asUser(db, ids.superAdmin)
  const out = await search(db)
  assert.equal(out.total, 3)
  assert.equal(out.rows.length, 3)
  assert.deepEqual(out.rows.map(row => row.action),
    ['settings.restored', 'appearance.updated', 'module.flag.set'])
  const page = await search(db, { limit: 1, offset: 1 })
  assert.equal(page.total, 3)
  assert.equal(page.rows.length, 1)
  assert.equal(page.rows[0].action, 'appearance.updated')
  await db.close()
})

test('052 filters by action, actor, query text and date range', async () => {
  const db = await createDb()
  await asUser(db, ids.superAdmin)
  const byAction = await search(db, { action: 'appearance.updated' })
  assert.equal(byAction.total, 1)
  assert.equal(byAction.rows[0].action, 'appearance.updated')
  const byActor = await search(db, { actor: ids.admin })
  assert.equal(byActor.total, 2)
  const byQuery = await search(db, { query: 'core.companies' })
  assert.equal(byQuery.total, 1)
  assert.equal(byQuery.rows[0].action, 'module.flag.set')
  const byEntity = await search(db, { query: 'appearance' })
  assert.equal(byEntity.total, 2)
  const byDate = await search(db, { from: new Date(Date.now() - 90 * 60 * 1000).toISOString() })
  assert.equal(byDate.total, 1)
  assert.equal(byDate.rows[0].action, 'settings.restored')
  await db.close()
})

test('052 clamps limit and offset boundaries', async () => {
  const db = await createDb()
  await asUser(db, ids.superAdmin)
  const zero = await search(db, { limit: 0, offset: -5 })
  assert.equal(zero.limit, 1)
  assert.equal(zero.offset, 0)
  assert.equal(zero.rows.length, 1)
  const huge = await search(db, { limit: 999 })
  assert.equal(huge.limit, 200)
  await db.close()
})

test('052 is super administrator only', async () => {
  const db = await createDb()
  await asUser(db, ids.admin)
  await assert.rejects(() => search(db), /Super administrator access required/)
  await asUser(db, ids.customer)
  await assert.rejects(() => search(db), /Super administrator access required/)
  await asAnon(db)
  await assert.rejects(() => search(db), /Super administrator access required|permission denied/)
  await db.close()
})

test('052 activates control.audit in the registry and rollback restores it', async () => {
  const db = await createDb()
  await db.exec('reset role')
  const active = await db.query(
    "select status, route from public.ls_module_registry_050 where key = 'control.audit'")
  assert.equal(active.rows[0].status, 'beta')
  assert.equal(active.rows[0].route, 'control')
  await db.exec(ROLLBACK)
  const restored = await db.query(
    "select status, route from public.ls_module_registry_050 where key = 'control.audit'")
  assert.equal(restored.rows[0].status, 'planned')
  assert.equal(restored.rows[0].route, null)
  const fn = await db.query("select to_regprocedure('public.ls_search_audit_052(text,text,uuid,timestamptz,timestamptz,int,int)') as fn")
  assert.equal(fn.rows[0].fn, null)
  await db.close()
})