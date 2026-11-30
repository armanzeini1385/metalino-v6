import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = name => fs.readFileSync(path.join(ROOT, 'supabase/migrations', name), 'utf8')
const ROLLBACK = fs.readFileSync(path.join(ROOT, 'supabase/migrations', '051_settings_versions_ROLLBACK.sql'), 'utf8')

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
`

async function createDb() {
  const db = new PGlite()
  await db.exec(BASE)
  await db.query(`insert into public.ls_profiles(id,role) values ($1,'admin'),($2,'super_admin'),($3,'customer')`,
    [ids.admin, ids.superAdmin, ids.customer])
  await db.exec(read('049_appearance_settings.sql'))
  await db.exec(read('051_settings_versions.sql'))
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

async function asPostgres(db) {
  await db.exec('reset role; reset request.jwt.claim.sub')
}

async function listVersions(db, { key = 'appearance', limit = 20 } = {}) {
  const res = await db.query('select public.ls_list_settings_versions_051($1, $2) as out', [key, limit])
  return res.rows[0].out
}

async function saveAppearance(db, primary = '#0B6B4F', accent = '#F28C28', background = '#FFFFFF') {
  const res = await db.query('select public.ls_save_appearance_049($1, $2, $3) as out', [primary, accent, background])
  return res.rows[0].out
}

test('051 seeds a baseline appearance version and lists it for admins', async () => {
  const db = await createDb()
  await asUser(db, ids.admin)
  const out = await listVersions(db)
  assert.equal(out.setting_key, 'appearance')
  assert.equal(out.versions.length, 1)
  assert.equal(out.versions[0].version, 1)
  assert.equal(out.versions[0].action, 'seed')
  assert.equal(out.versions[0].snapshot.primary_color, '#0B6B4F')
  await db.close()
})

test('each appearance save appends an audited version', async () => {
  const db = await createDb()
  await asUser(db, ids.admin)
  await saveAppearance(db, '#123456', '#654321', '#EEEEEE')
  const out = await listVersions(db)
  assert.equal(out.versions.length, 2)
  assert.equal(out.versions[0].version, 2)
  assert.equal(out.versions[0].action, 'save')
  assert.equal(out.versions[0].snapshot.primary_color, '#123456')
  assert.equal(out.versions[0].actor_id, ids.admin)
  await asPostgres(db)
  const audit = await db.query("select metadata from public.ls_audit_logs where action = 'appearance.updated'")
  assert.equal(audit.rows.length, 1)
  await db.close()
})

test('super admin restores an older version with a new restore version and audit', async () => {
  const db = await createDb()
  await asUser(db, ids.admin)
  await saveAppearance(db, '#123456', '#654321', '#EEEEEE')
  await asPostgres(db)
  const first = await db.query(
    "select id from public.ls_settings_versions_051 where setting_key = 'appearance' and version = 1")
  const versionOneId = first.rows[0].id
  await asUser(db, ids.superAdmin)
  const restored = await db.query('select public.ls_restore_settings_051($1) as out', [versionOneId])
  const out = restored.rows[0].out
  assert.equal(out.restored_from_version, 1)
  assert.equal(out.snapshot.primary_color, '#0B6B4F')
  const versions = await listVersions(db)
  assert.equal(versions.versions[0].version, 3)
  assert.equal(versions.versions[0].action, 'restore')
  assert.equal(versions.versions[0].actor_id, ids.superAdmin)
  await asPostgres(db)
  const audit = await db.query("select metadata from public.ls_audit_logs where action = 'settings.restored'")
  assert.equal(audit.rows.length, 1)
  assert.equal(audit.rows[0].metadata.restored_from_version, 1)
  await db.close()
})

test('history visibility and restore are role-scoped', async () => {
  const db = await createDb()
  await asUser(db, ids.customer)
  const direct = await db.query('select count(*)::int as total from public.ls_settings_versions_051')
  assert.equal(direct.rows[0].total, 0, 'RLS hides settings history from non-admins')
  await assert.rejects(() => listVersions(db), /Administrator access required/)
  await asAnon(db)
  await assert.rejects(() => listVersions(db), /Administrator access required|permission denied/)
  await asUser(db, ids.admin)
  await assert.rejects(
    () => db.query('select public.ls_restore_settings_051(1) as out'),
    /Super administrator access required/)
  await db.close()
})

test('direct writes to the history table are denied', async () => {
  const db = await createDb()
  await asUser(db, ids.superAdmin)
  await assert.rejects(
    () => db.exec("insert into public.ls_settings_versions_051(setting_key, version, snapshot, action) values ('appearance', 99, '{}'::jsonb, 'save')"),
    /permission denied/)
  await db.close()
})

test('restore rejects unknown versions and stale optimistic timestamps', async () => {
  const db = await createDb()
  await asPostgres(db)
  const before = await db.query('select updated_at from public.ls_appearance_settings_049 where id = 1')
  const staleUpdatedAt = before.rows[0].updated_at
  const first = await db.query(
    "select id from public.ls_settings_versions_051 where setting_key = 'appearance' and version = 1")
  const versionOneId = first.rows[0].id
  await asUser(db, ids.superAdmin)
  await assert.rejects(
    () => db.query('select public.ls_restore_settings_051($1) as out', [999999]),
    /Settings version not found/)
  await asUser(db, ids.admin)
  await saveAppearance(db, '#0A0B0C', '#0D0E0F', '#101112')
  await asUser(db, ids.superAdmin)
  await assert.rejects(
    () => db.query('select public.ls_restore_settings_051($1, $2) as out', [versionOneId, staleUpdatedAt]),
    /Appearance changed concurrently/)
  await db.close()
})

test('version listing clamps the requested limit', async () => {
  const db = await createDb()
  await asUser(db, ids.admin)
  await saveAppearance(db, '#111111', '#222222', '#333333')
  const out = await listVersions(db, { limit: 0 })
  assert.equal(out.versions.length, 1)
  await db.close()
})

test('rollback removes history objects without breaking appearance saves', async () => {
  const db = await createDb()
  await asPostgres(db)
  await db.exec(ROLLBACK)
  const check = await db.query(`
    select to_regclass('public.ls_settings_versions_051') as tbl,
           to_regprocedure('public.ls_restore_settings_051(bigint,timestamptz)') as fn`)
  assert.equal(check.rows[0].tbl, null)
  assert.equal(check.rows[0].fn, null)
  await asUser(db, ids.admin)
  const out = await saveAppearance(db, '#ABCDEF', '#FEDCBA', '#111111')
  assert.equal(out.primary_color, '#ABCDEF')
  await db.close()
})