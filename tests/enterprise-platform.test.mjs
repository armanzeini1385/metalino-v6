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
const ROLLBACK_057 = read('057_enterprise_platform_ROLLBACK.sql')
const MIGRATION_058 = read('058_enterprise_hr_legal_promo.sql')
const ROLLBACK_058 = read('058_enterprise_hr_legal_promo_ROLLBACK.sql')

const SUPER = '11111111-1111-4111-8111-111111111111'
const ADMIN = '22222222-2222-4222-8222-222222222222'
const CUSTOMER = '33333333-3333-4333-8333-333333333333'
const ORDER_DELIVERED = '44444444-4444-4444-8444-444444444441'
const ORDER_CANCELLED = '44444444-4444-4444-8444-444444444442'
const ORDER_OPEN = '44444444-4444-4444-8444-444444444443'
const ORDER_FOR_REDEEM = '44444444-4444-4444-8444-444444444444'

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
create table public.ls_orders (
  id uuid primary key,
  status text not null default 'pending',
  total_amount numeric(20,2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.ls_payments (
  id uuid primary key default gen_random_uuid(),
  amount numeric(20,2) not null,
  status text not null default 'pending',
  paid_at timestamptz not null default now(),
  confirmed_at timestamptz
);
create table public.ls_quotes (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'draft',
  requested_at timestamptz not null default now()
);
create table public.ls_quote_offers (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'draft',
  created_at timestamptz not null default now()
);
create table public.ls_documents (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'submitted',
  created_at timestamptz not null default now()
);
insert into public.ls_profiles(id, full_name, role) values
  ('${SUPER}','مدیر ارشد','super_admin'),
  ('${ADMIN}','مدیر','admin'),
  ('${CUSTOMER}','خریدار','customer');
insert into public.ls_orders(id,status,created_at,updated_at) values
  ('${ORDER_DELIVERED}','delivered', now() - interval '3 days', now() - interval '1 day'),
  ('${ORDER_CANCELLED}','cancelled', now() - interval '2 days', now() - interval '2 days'),
  ('${ORDER_OPEN}','pending', now() - interval '1 day', now() - interval '1 day'),
  ('${ORDER_FOR_REDEEM}','pending', now() - interval '1 day', now() - interval '1 day');
insert into public.ls_payments(amount,status,confirmed_at) values (1000000,'confirmed', now() - interval '1 day');
insert into public.ls_quotes(status,requested_at) values ('priced', now() - interval '2 days');
insert into public.ls_quote_offers(status,created_at) values ('submitted', now() - interval '1 day');
insert into public.ls_documents(status,created_at) values ('approved', now() - interval '1 day');
`

async function createDb () {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(MIGRATION_057)
  await db.exec(MIGRATION_058)
  return db
}

function claims (uid) {
  return uid ? `'${uid}'` : "''"
}

async function as (db, uid, role = 'authenticated') {
  await db.exec('reset role')
  await db.exec(`select set_config('request.jwt.claim.sub', ${claims(uid)}, false)`)
  await db.exec(`set role ${role}`)
}

async function resetRole (db) { await db.exec('reset role') }

async function asSuper (db) { await as(db, SUPER) }
async function asAdmin (db) { await as(db, ADMIN) }
async function asCustomer (db) { await as(db, CUSTOMER) }

test('057 seeds three public platform settings and hides writes without super_admin', async () => {
  const db = await createDb()
  try {
    const pub = await db.query('select public.ls_public_platform_057() as v')
    const value = pub.rows[0].v
    assert.deepEqual(Object.keys(value).sort(), ['landing.config', 'pipeline.steps', 'ui.mode'])
    assert.equal(value['ui.mode'].mode, 'original')
    assert.equal(value['pipeline.steps'].steps.length, 16)
    assert.equal(value['landing.config'].template, 'industrial')

    await asAdmin(db)
    await assert.rejects(
      db.exec(`select public.ls_save_platform_setting_057('ui.mode', '{"mode":"alternative"}'::jsonb)`),
      /Super administrator access required/
    )

    await asSuper(db)
    const saved = await db.query(`select public.ls_save_platform_setting_057('ui.mode', '{"mode":"alternative"}'::jsonb) as v`)
    assert.equal(saved.rows[0].v.value.mode, 'alternative')
    await resetRole(db)
    const versions = await db.query(`select id, version, action, snapshot from public.ls_settings_versions_051 where setting_key='ui.mode' order by version`)
    assert.equal(versions.rows.length, 2)
    assert.equal(versions.rows.at(-1).action, 'save')
    assert.equal(versions.rows.at(-1).snapshot.value.mode, 'alternative')

    const versionId = versions.rows[0].id
    await asSuper(db)
    const restored = await db.query(`select public.ls_restore_platform_setting_057(${versionId}) as v`)
    assert.equal(restored.rows[0].v.restored_from_version, 1)
    const after = await db.query(`select value from public.ls_platform_settings_057 where key='ui.mode'`)
    assert.equal(after.rows[0].value.mode, 'original')
  } finally {
    await db.close()
  }
})

test('057 rejects malformed landing config and pipeline overflow', async () => {
  const db = await createDb()
  try {
    await asSuper(db)
    await assert.rejects(db.exec(`select public.ls_save_platform_setting_057('landing.config', '{"template":"unknown","sections":[]}'::jsonb)`), /Invalid landing template/)
    await assert.rejects(db.exec(`select public.ls_save_platform_setting_057('pipeline.steps', '{"steps":[]}'::jsonb)`), /between 4 and 16/)
    await assert.rejects(db.exec(`select public.ls_save_platform_setting_057('nope.setting', '{"a":1}'::jsonb)`), /Unknown platform setting/)
  } finally {
    await db.close()
  }
})

test('057 feature controls update with role validation and audit', async () => {
  const db = await createDb()
  try {
    await asSuper(db)
    const updated = await db.query(`select public.ls_set_feature_control_057('dual_ui', true, 'roles', array['admin','super_admin'], 'دفتر فنی', true, false) as v`)
    assert.equal(updated.rows[0].v.desktop_enabled, false)
    await assert.rejects(
      db.query(`select public.ls_set_feature_control_057('dual_ui', true, 'roles', array['intruder'], null, true, true)`),
      /Invalid role/
    )
    await assert.rejects(
      db.query(`select public.ls_set_feature_control_057('dual_ui', true, 'roles', array[]::text[], null, true, true)`),
      /at least one role/
    )
    await resetRole(db)
    const audit = await db.query(`select count(*)::int as n from public.ls_audit_logs where action='feature.control.updated'`)
    assert.ok(audit.rows[0].n >= 1)
  } finally {
    await db.close()
  }
})

test('058 organization tree, cycle prevention, and recruiting transitions', async () => {
  const db = await createDb()
  try {
    await asAdmin(db)
    const a = await db.query(`select public.ls_save_org_unit_058(null,'فروش',null,'مدیر فروش',10,7,'واحد فروش',10) as v`)
    const b = await db.query(`select public.ls_save_org_unit_058(null,'فروش شمال', '${a.rows[0].v.id}'::uuid,'سرپرست شمال',5,3,null,20) as v`)
    await db.exec(`select public.ls_save_position_058(null, '${b.rows[0].v.id}'::uuid, 'کارشناس فروش', 'admin', 'mid', 2, 'سرپرست شمال', null)`)
    const tree = await db.query(`select public.ls_org_tree_058() as v`)
    assert.equal(tree.rows[0].v.units.length, 2)
    assert.equal(tree.rows[0].v.positions.length, 1)

    await assert.rejects(
      db.exec(`select public.ls_save_org_unit_058('${a.rows[0].v.id}'::uuid,'فروش','${b.rows[0].v.id}'::uuid,null,10,7,null,10)`),
      /own descendant/
    )
    await assert.rejects(
      db.exec(`select public.ls_deactivate_org_unit_058('${a.rows[0].v.id}'::uuid)`),
      /Deactivate or move child units first/
    )

    const plan = await db.query(`select public.ls_save_recruiting_058(null, '${a.rows[0].v.id}'::uuid, 'کارشناس ارشد فروش', 1, 'high', 300000000, 500000000, null, 'اولویت رشد') as v`)
    const planId = plan.rows[0].v.id
    await db.exec(`select public.ls_advance_recruiting_058('${planId}'::uuid, 'approved')`)
    await assert.rejects(db.exec(`select public.ls_advance_recruiting_058('${planId}'::uuid, 'completed')`), /Invalid recruiting transition/)
    await db.exec(`select public.ls_advance_recruiting_058('${planId}'::uuid, 'pending')`)

    await assert.rejects(db.exec(`select public.ls_plan_workforce_058(0, 1000, 1000)`), /الزامی/)
    const capacity = await db.query(`select public.ls_plan_workforce_058(240, 40000000000, 900000000) as v`)
    assert.equal(capacity.rows[0].v.suggested_headcount, 2)
  } finally {
    await db.close()
  }
})

test('058 KPI report is computed from recorded data', async () => {
  const db = await createDb()
  try {
    await asAdmin(db)
    const report = await db.query(`select public.ls_kpi_report_058(current_date - 7, current_date) as v`)
    const v = report.rows[0].v
    assert.equal(v.samples, 4)
    assert.ok(Number(v.overall_score) > 0)
    const byKey = Object.fromEntries(v.kpis.map(row => [row.key, row]))
    assert.equal(Number(byKey.orders_created.actual), 4)
    assert.equal(Number(byKey.orders_delivered.actual), 1)
    assert.equal(Number(byKey.revenue_confirmed.actual), 1000000)
    assert.equal(Number(byKey.cancel_rate.actual), 25)
    assert.ok(v.units.length >= 3)
    assert.ok(v.weak_units.length >= 1)
  } finally {
    await db.close()
  }
})

test('058 legal repository requires human approval and flags conflicts', async () => {
  const db = await createDb()
  try {
    await asAdmin(db)
    const doc = await db.query(`select public.ls_legal_save_058(null,'آیین‌نامه نمونه','regulation','REG-1',current_date - 10,null,'متن اولیه مقررات','منبع آزمایشی') as v`)
    const docId = doc.rows[0].v.id
    await assert.rejects(
      db.exec(`update public.ls_legal_docs_058 set status='approved' where id='${docId}'::uuid`),
      /permission denied/i
    )
    const approved = await db.query(`select public.ls_legal_review_058('${docId}'::uuid, true, 'بازبینی حقوقی') as v`)
    assert.equal(approved.rows[0].v.status, 'approved')
    await assert.rejects(
      db.exec(`select public.ls_legal_save_058('${docId}'::uuid,'ویرایش','regulation','REG-1',current_date - 10,null,'متن ویرایش‌شده',null)`),
      /immutable/
    )
    const next = await db.query(`select public.ls_legal_new_version_058('${docId}'::uuid) as v`)
    assert.equal(next.rows[0].v.version, 2)
    await db.query(`select public.ls_legal_review_058('${next.rows[0].v.id}'::uuid, true, 'نسخه دوم')`)
    const conflicts = await db.query(`select public.ls_legal_conflicts_058() as v`)
    assert.equal(conflicts.rows[0].v.length, 1)
    const compare = await db.query(`select public.ls_legal_compare_058('${docId}'::uuid, '${next.rows[0].v.id}'::uuid) as v`)
    assert.equal(compare.rows[0].v.same_content, true)
    assert.equal(compare.rows[0].v.effective_overlap, true)
  } finally {
    await db.close()
  }
})

test('058 discounts cannot activate without a passing margin check', async () => {
  const db = await createDb()
  try {
    await asAdmin(db)
    const saved = await db.query(`select public.ls_save_discount_058(null,'NOWRUZ15','تخفیف نوروز','percent',15,1000000,500000, now(), now() + interval '30 days', 100, 1, 20, 'بهای تمام‌شده از فاکتور فروشنده') as v`)
    const id = saved.rows[0].v.id
    await assert.rejects(db.exec(`select public.ls_set_discount_status_058('${id}'::uuid, 'active', null, null)`), /قیمت فروش/)
    await assert.rejects(db.exec(`select public.ls_set_discount_status_058('${id}'::uuid, 'active', 1000000, 850000)`), /حاشیه سود/)
    const activated = await db.query(`select public.ls_set_discount_status_058('${id}'::uuid, 'active', 1000000, 700000) as v`)
    assert.equal(activated.rows[0].v.status, 'active')
    assert.equal(Number(activated.rows[0].v.margin_checked_pct), 30)

    await asCustomer(db)
    const ok = await db.query(`select public.ls_validate_discount_058('nowruz15', 2000000, '${CUSTOMER}'::uuid) as v`)
    assert.equal(ok.rows[0].v.valid, true)
    assert.equal(Number(ok.rows[0].v.amount), 300000)
    const low = await db.query(`select public.ls_validate_discount_058('NOWRUZ15', 500000, '${CUSTOMER}'::uuid) as v`)
    assert.equal(low.rows[0].v.valid, false)

    await asAdmin(db)
    await db.query(`select public.ls_redeem_discount_058('NOWRUZ15', '${CUSTOMER}'::uuid, '${ORDER_FOR_REDEEM}'::uuid, 2000000) as v`)
    await assert.rejects(
      db.exec(`select public.ls_redeem_discount_058('NOWRUZ15', '${CUSTOMER}'::uuid, '${ORDER_FOR_REDEEM}'::uuid, 2000000)`),
      /duplicate key|Discount rejected/
    )
    await asCustomer(db)
    const exhausted = await db.query(`select public.ls_validate_discount_058('NOWRUZ15', 2000000, '${CUSTOMER}'::uuid) as v`)
    assert.equal(exhausted.rows[0].v.valid, false)
  } finally {
    await db.close()
  }
})

test('058 rollback removes every new table and function', async () => {
  const db = await createDb()
  try {
    await db.exec(ROLLBACK_058)
    const tables = await db.query(`select count(*)::int as n from pg_tables where schemaname='public' and tablename like '%\\_058'`)
    assert.equal(tables.rows[0].n, 0)
    const funcs = await db.query(`select count(*)::int as n from pg_proc where proname like '%\\_058'`)
    assert.equal(funcs.rows[0].n, 0)
  } finally {
    await db.close()
  }
})

test('057 rollback removes platform objects and registry keys', async () => {
  const db = await createDb()
  try {
    await db.exec(ROLLBACK_057)
    const tables = await db.query(`select to_regclass('public.ls_platform_settings_057') as t, to_regclass('public.ls_feature_controls_057') as f`)
    assert.equal(tables.rows[0].t, null)
    assert.equal(tables.rows[0].f, null)
    const registry = await db.query(`select count(*)::int as n from public.ls_module_registry_050 where key in ('control.dual_ui','core.order_pipeline')`)
    assert.equal(registry.rows[0].n, 0)
    const versions = await db.query(`select count(*)::int as n from public.ls_settings_versions_051 where setting_key in ('ui.mode','pipeline.steps','landing.config')`)
    assert.equal(versions.rows[0].n, 0)
  } finally {
    await db.close()
  }
})
