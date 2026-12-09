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

const MIGRATION_057 = read('057_enterprise_platform.sql')
const MIGRATION_069 = read('069_home_sections.sql')
const ROLLBACK_069 = read('069_home_sections_ROLLBACK.sql')

const SUPER = '11111111-1111-4111-8111-111111111111'
const ADMIN = '22222222-2222-4222-8222-222222222222'
const CUSTOMER = '33333333-3333-4333-8333-333333333333'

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
create or replace function public.ls_is_admin() returns boolean language sql stable security definer as $$
  select exists (select 1 from public.ls_profiles where id = auth.uid() and role in ('admin','super_admin'))
$$;
create table public.ls_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb,
  created_at timestamptz not null default now()
);
create table public.ls_settings_versions_051 (
  id bigint generated always as identity primary key,
  setting_key text not null,
  version int not null,
  snapshot jsonb not null,
  action text not null default 'save',
  actor_id uuid,
  created_at timestamptz not null default now(),
  unique (setting_key, version)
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
insert into public.ls_profiles(id, full_name, role) values
  ('${SUPER}','مدیر ارشد','super_admin'),
  ('${ADMIN}','مدیر','admin'),
  ('${CUSTOMER}','خریدار','customer');
`

async function createDb () {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(MIGRATION_057)
  await db.exec(MIGRATION_069)
  return db
}

async function as (db, uid, role = 'authenticated') {
  await db.exec('reset role')
  await db.exec(`select set_config('request.jwt.claim.sub', '${uid}', false)`)
  await db.exec(`set role ${role}`)
}
async function asSuper (db) { await as(db, SUPER) }
async function asAdmin (db) { await as(db, ADMIN) }
async function resetRole (db) { await db.exec('reset role') }

async function saveHome (db, sections) {
  return db.query('select public.ls_save_platform_setting_057($1, $2::jsonb) as v', ['home.config', JSON.stringify({ sections })])
}

test('069 seeds a complete home section order readable by the public RPC', async () => {
  const db = await createDb()
  try {
    const pub = await db.query('select public.ls_public_platform_057() as v')
    const home = pub.rows[0].v['home.config']
    assert.ok(home, 'home.config is exposed publicly')
    assert.equal(home.sections.length, 14)
    assert.deepEqual(home.sections.map(section => section.id), [
      'hero', 'ticker', 'categories', 'quickbuy', 'journey', 'prices', 'vendors',
      'freight', 'multi_supplier', 'trust', 'seller', 'insights', 'faq', 'cta'
    ])
    assert.ok(home.sections.every(section => section.enabled === true))
    await resetRole(db)
    const versions = await db.query(
      "select action, snapshot from public.ls_settings_versions_051 where setting_key = 'home.config' order by version")
    assert.equal(versions.rows.length, 1)
    assert.equal(versions.rows[0].action, 'seed')
    assert.equal(versions.rows[0].snapshot.value.sections.length, 14)
  } finally {
    await db.close()
  }
})

test('069 rejects malformed home configuration while keeping other keys', async () => {
  const db = await createDb()
  try {
    await asSuper(db)
    const four = [
      { id: 'hero', enabled: true, order: 1 },
      { id: 'ticker', enabled: true, order: 2 },
      { id: 'categories', enabled: true, order: 3 },
      { id: 'quickbuy', enabled: true, order: 4 }
    ]
    await assert.rejects(
      () => saveHome(db, [...four.slice(0, 3), { id: 'unknown_section', enabled: true, order: 4 }]),
      /Unknown home section id/)
    await assert.rejects(
      () => saveHome(db, [...four.slice(0, 3), { id: 'hero', enabled: true, order: 4 }]),
      /Duplicate home section id/)
    await assert.rejects(
      () => saveHome(db, [
        { id: 'hero', enabled: 'yes', order: 1 },
        { id: 'ticker', enabled: true, order: 2 },
        { id: 'categories', enabled: true, order: 3 },
        { id: 'quickbuy', enabled: true, order: 4 }
      ]),
      /Home section enabled must be boolean/)
    await assert.rejects(
      () => saveHome(db, [
        { id: 'hero', enabled: true, order: 40 },
        { id: 'ticker', enabled: true, order: 2 },
        { id: 'categories', enabled: true, order: 3 },
        { id: 'quickbuy', enabled: true, order: 4 }
      ]),
      /order out of range/)
    await assert.rejects(
      db.exec(`select public.ls_save_platform_setting_057('nope.setting', '{"a":1}'::jsonb)`),
      /Unknown platform setting/)
    await assert.rejects(
      db.exec(`select public.ls_save_platform_setting_057('ui.mode', '{"mode":"alt"}'::jsonb)`),
      /Invalid UI mode/)
  } finally {
    await db.close()
  }
})

test('069 super admin reorders sections with version and audit; admins cannot', async () => {
  const db = await createDb()
  try {
    const sections = [
      { id: 'cta', enabled: true, order: 1 },
      { id: 'hero', enabled: true, order: 2 },
      { id: 'ticker', enabled: true, order: 3 },
      { id: 'categories', enabled: true, order: 4 },
      { id: 'quickbuy', enabled: false, order: 5 },
      { id: 'journey', enabled: true, order: 6 },
      { id: 'prices', enabled: true, order: 7 },
      { id: 'vendors', enabled: true, order: 8 },
      { id: 'freight', enabled: true, order: 9 },
      { id: 'multi_supplier', enabled: true, order: 10 },
      { id: 'trust', enabled: true, order: 11 },
      { id: 'seller', enabled: true, order: 12 },
      { id: 'insights', enabled: true, order: 13 },
      { id: 'faq', enabled: true, order: 14 }
    ]
    await asAdmin(db)
    await assert.rejects(() => saveHome(db, sections), /Super administrator access required/)

    await asSuper(db)
    const saved = await saveHome(db, sections)
    assert.equal(saved.rows[0].v.value.sections[0].id, 'cta')
    assert.equal(saved.rows[0].v.value.sections[4].enabled, false)

    await resetRole(db)
    const pub = await db.query('select public.ls_public_platform_057() as v')
    assert.equal(pub.rows[0].v['home.config'].sections[0].id, 'cta')
    const versions = await db.query(
      "select version, action from public.ls_settings_versions_051 where setting_key = 'home.config' order by version")
    assert.equal(versions.rows.length, 2)
    assert.equal(versions.rows[1].action, 'save')
    const audit = await db.query("select metadata from public.ls_audit_logs where action = 'platform.setting.saved'")
    assert.equal(audit.rows.length, 1)
    assert.equal(audit.rows[0].metadata.key, 'home.config')
  } finally {
    await db.close()
  }
})

test('069 rollback removes the key and restores the 057 read surface', async () => {
  const db = await createDb()
  try {
    await resetRole(db)
    await db.exec(ROLLBACK_069)
    const pub = await db.query('select public.ls_public_platform_057() as v')
    assert.deepEqual(Object.keys(pub.rows[0].v).sort(), ['landing.config', 'pipeline.steps', 'ui.mode'])
    await asSuper(db)
    await assert.rejects(
      () => db.exec(`select public.ls_save_platform_setting_057('home.config', '{"sections":[]}'::jsonb)`),
      /Unknown platform setting/)
    const saved = await db.query(`select public.ls_save_platform_setting_057('ui.mode', '{"mode":"alternative"}'::jsonb) as v`)
    assert.equal(saved.rows[0].v.value.mode, 'alternative')
  } finally {
    await db.close()
  }
})
