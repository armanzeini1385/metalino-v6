import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = name => fs.readFileSync(path.join(ROOT, 'supabase/migrations', name), 'utf8')
const ROLLBACK = fs.readFileSync(path.join(ROOT, 'supabase/migrations', '068_ui_tokens_ROLLBACK.sql'), 'utf8')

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
  await db.exec(read('068_ui_tokens.sql'))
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

async function saveTokens(db, tokens, colors = ['#0B6B4F', '#F28C28', '#FFFFFF']) {
  const res = await db.query(
    'select public.ls_save_appearance_068($1, $2, $3, $4::jsonb) as out',
    [colors[0], colors[1], colors[2], JSON.stringify(tokens)])
  return res.rows[0].out
}

test('068 defaults tokens to an empty object and normalizes saves', async () => {
  const db = await createDb()
  await asPostgres(db)
  const before = await db.query('select tokens from public.ls_appearance_settings_049 where id = 1')
  assert.deepEqual(before.rows[0].tokens, {})
  await asUser(db, ids.admin)
  const saved = await saveTokens(db, { font: 'system', density: 'compact' })
  assert.equal(saved.tokens.font, 'system')
  assert.equal(saved.tokens.density, 'compact')
  assert.equal(saved.tokens.radius, 'soft', 'missing tokens keep defaults')
  const version = await db.query(`
    select snapshot, action, actor_id from public.ls_settings_versions_051
    where setting_key = 'appearance' order by version desc limit 1`)
  assert.equal(version.rows[0].snapshot.tokens.font, 'system')
  assert.equal(version.rows[0].snapshot.tokens.density, 'compact')
  assert.equal(version.rows[0].actor_id, ids.admin)
  await db.close()
})

test('068 rejects unknown and out-of-range tokens', async () => {
  const db = await createDb()
  await asUser(db, ids.admin)
  await assert.rejects(() => saveTokens(db, { font: 'comic' }), /Invalid font token/)
  await assert.rejects(() => saveTokens(db, { radius: 'huge' }), /Invalid radius token/)
  await assert.rejects(() => saveTokens(db, { shadow: 'glow' }), /Invalid shadow token/)
  await assert.rejects(() => saveTokens(db, { density: 'tiny' }), /Invalid density token/)
  await assert.rejects(() => saveTokens(db, { card_style: 'glass' }), /Invalid card style token/)
  await assert.rejects(() => saveTokens(db, { colors: { primary: '#000000' } }), /Unknown UI token: colors/)
  await db.close()
})

test('068 token saves require an administrator', async () => {
  const db = await createDb()
  await asUser(db, ids.customer)
  await assert.rejects(() => saveTokens(db, { font: 'system' }), /Administrator access required/)
  await asAnon(db)
  await assert.rejects(() => saveTokens(db, { font: 'system' }), /Administrator access required|permission denied/)
  await db.close()
})

test('068 audit trail records the applied tokens', async () => {
  const db = await createDb()
  await asUser(db, ids.admin)
  await saveTokens(db, { card_style: 'outline', font: 'peyda' })
  await asPostgres(db)
  const audit = await db.query("select metadata from public.ls_audit_logs where action = 'appearance.updated'")
  assert.equal(audit.rows.length, 1)
  assert.equal(audit.rows[0].metadata.tokens.card_style, 'outline')
  await db.close()
})

test('051 restore now restores tokens alongside colors', async () => {
  const db = await createDb()
  await asUser(db, ids.admin)
  await saveTokens(db, { font: 'system', density: 'spacious' }, ['#123456', '#654321', '#EEEEEE'])
  await asPostgres(db)
  const seed = await db.query(
    "select id from public.ls_settings_versions_051 where setting_key = 'appearance' and version = 1")
  await asUser(db, ids.superAdmin)
  const restored = await db.query('select public.ls_restore_settings_051($1) as out', [seed.rows[0].id])
  const out = restored.rows[0].out
  assert.equal(out.restored_from_version, 1)
  assert.equal(out.snapshot.primary_color, '#0B6B4F')
  assert.equal(out.snapshot.tokens.font, 'peyda')
  const versions = await db.query(`
    select action, snapshot from public.ls_settings_versions_051
    where setting_key = 'appearance' order by version desc limit 1`)
  assert.equal(versions.rows[0].action, 'restore')
  assert.equal(versions.rows[0].snapshot.tokens.font, 'peyda')
  await db.close()
})

test('068 rollback removes tokens without breaking palette saves', async () => {
  const db = await createDb()
  await asPostgres(db)
  await db.exec(ROLLBACK)
  const check = await db.query(`
    select to_regprocedure('public.ls_save_appearance_068(text,text,text,jsonb,timestamptz)') as save_fn,
           to_regprocedure('public.ls_normalize_tokens_068(jsonb)') as norm_fn,
           (select count(*)::int from information_schema.columns
             where table_schema = 'public' and table_name = 'ls_appearance_settings_049'
               and column_name = 'tokens') as tokens_col`)
  assert.equal(check.rows[0].save_fn, null)
  assert.equal(check.rows[0].norm_fn, null)
  assert.equal(check.rows[0].tokens_col, 0)
  await asUser(db, ids.admin)
  const out = await db.query('select public.ls_save_appearance_049($1, $2, $3) as out',
    ['#ABCDEF', '#FEDCBA', '#111111'])
  assert.equal(out.rows[0].out.primary_color, '#ABCDEF')
  await db.close()
})
