import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATION = path.join(ROOT, 'supabase/migrations/20261128132442_security_live_remediation.sql')
const ROLLBACK = path.join(ROOT, 'artifacts/live-security-rollback-2026-11-28.sql')

const FIXTURE = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;

create type public.ls_order_status as enum ('pending','confirmed','quality_check','loading','shipped','delivered','cancelled');
create table public.ls_profiles(id uuid primary key, role text not null);
create table public.ls_orders(
  id uuid primary key,
  vendor_id uuid,
  status public.ls_order_status not null default 'pending',
  updated_at timestamptz not null default now()
);
create table public.ls_products(
  id uuid primary key,
  vendor_id uuid,
  status text not null default 'draft'
);
create table public.ls_order_items(
  id uuid primary key,
  order_id uuid not null,
  product_id uuid not null,
  quantity numeric not null
);
create table public.ls_inventory(
  product_id uuid primary key,
  reserved_qty numeric not null default 0,
  available_qty numeric not null default 0,
  updated_at timestamptz not null default now()
);
create table public.ls_order_holds(
  order_id uuid not null,
  product_id uuid not null,
  qty numeric not null,
  primary key(order_id, product_id)
);
create table public.ls_documents(
  id uuid primary key,
  owner_id uuid,
  status text not null
);
create table public.ls_document_events(
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  status text not null,
  note text,
  actor_id uuid
);
create table public.ls_product_prices(
  product_id uuid not null,
  price numeric not null,
  valid_from timestamptz not null default now(),
  valid_to timestamptz
);
create table public.ls_stock_journal(
  id uuid primary key,
  product_id uuid not null,
  vendor_id uuid,
  actor_id uuid,
  order_id uuid,
  kind text,
  reason text,
  available_before numeric,
  available_after numeric,
  reserved_before numeric,
  reserved_after numeric,
  created_at timestamptz not null default now()
);
create table public.ls_shipments(
  id uuid primary key,
  order_id uuid not null,
  managed_019 boolean not null default true,
  status text not null
);
create table public.ls_shipment_events(
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null,
  event_type text not null
);
create schema ls_acl_009;
revoke all on schema ls_acl_009 from public, anon, authenticated;
create table ls_acl_009.previous(
  sig text not null,
  grantee oid not null,
  is_grantable boolean not null,
  primary key(sig, grantee)
);
alter table ls_acl_009.previous enable row level security;
alter table public.ls_order_holds enable row level security;

create view public.ls_reservation_issues_017 as
select 'reserved_total'::text as problem,
  null::uuid as order_id,
  i.product_id,
  coalesce(sum(h.qty), 0::numeric) as expected,
  i.reserved_qty as observed
from public.ls_inventory i
left join public.ls_order_holds h using(product_id)
group by i.product_id, i.reserved_qty;
grant select, insert, update, delete on public.ls_reservation_issues_017 to authenticated, service_role;
grant select, insert, update, delete on public.ls_order_holds to authenticated, service_role;

create function public.guard_017_ls_inventory() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$ begin return null; end $$;
create function public.guard_017_ls_order_holds() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$ begin return null; end $$;
create function public.guard_017_ls_order_items() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$ begin return null; end $$;
create function public.guard_017_ls_orders() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$ begin return null; end $$;
create function public.ls_doc_log_insert() returns trigger language plpgsql security definer
set search_path=public as $$
begin
  insert into public.ls_document_events(document_id,status,note,actor_id)
  values(new.id,new.status,'ثبت مدرک',new.owner_id);
  return new;
end $$;
create function public.ls_publish_ready() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$ begin return null; end $$;
create function public.ls_record_stock() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$ begin return null; end $$;
create function public.ls_shipping_transition_019() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$ begin return new; end $$;
create function public.rls_auto_enable() returns event_trigger language plpgsql security definer
set search_path=pg_catalog as $$ begin end $$;
create function public.ls_touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end $$;

grant execute on function public.guard_017_ls_inventory(),public.guard_017_ls_order_holds(),
  public.guard_017_ls_order_items(),public.guard_017_ls_orders(),public.ls_publish_ready(),
  public.ls_record_stock(),public.ls_shipping_transition_019(),public.rls_auto_enable()
  to authenticated, service_role;
grant execute on function public.ls_doc_log_insert() to public, authenticated, service_role;
grant execute on function public.ls_touch_updated_at() to service_role;

create trigger ls_doc_log_insert_t after insert on public.ls_documents
for each row execute function public.ls_doc_log_insert();
create trigger touch_orders before update on public.ls_orders
for each row execute function public.ls_touch_updated_at();
`

const internalFunctions = [
  'guard_017_ls_inventory',
  'guard_017_ls_order_holds',
  'guard_017_ls_order_items',
  'guard_017_ls_orders',
  'ls_doc_log_insert',
  'ls_publish_ready',
  'ls_record_stock',
  'ls_shipping_transition_019',
  'rls_auto_enable'
]

async function scalar(db, query) {
  const result = await db.query(query)
  return Object.values(result.rows[0])[0]
}

async function assertHardened(db) {
  assert.deepEqual(await scalar(db, `select c.reloptions from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='ls_reservation_issues_017'`), ['security_invoker=true'])
  assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_reservation_issues_017','SELECT')`), false)
  assert.equal(await scalar(db, `select has_table_privilege('anon','public.ls_reservation_issues_017','SELECT')`), false)
  assert.equal(await scalar(db, `select has_table_privilege('service_role','public.ls_reservation_issues_017','SELECT')`), true)
  assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_order_holds','SELECT')`), false)
  assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_order_holds','INSERT')`), false)
  assert.equal(await scalar(db, `select count(*) from pg_catalog.pg_policy where polrelid='public.ls_order_holds'::regclass and polname='ls_order_holds_deny_client_049' and not polpermissive`), 1)
  assert.equal(await scalar(db, `select count(*) from pg_catalog.pg_policy where polrelid='ls_acl_009.previous'::regclass and polname='ls_acl_previous_deny_client_049' and not polpermissive`), 1)
  for (const name of internalFunctions) {
    assert.equal(await scalar(db, `select has_function_privilege('authenticated','public.${name}()','EXECUTE')`), false, name)
    assert.equal(await scalar(db, `select has_function_privilege('anon','public.${name}()','EXECUTE')`), false, name)
    assert.equal(await scalar(db, `select has_function_privilege('service_role','public.${name}()','EXECUTE')`), true, name)
  }
  assert.match(await scalar(db, `select array_to_string(proconfig,',') from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='ls_touch_updated_at'`), /search_path=pg_catalog, pg_temp/)
  assert.match(await scalar(db, `select array_to_string(proconfig,',') from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='ls_doc_log_insert'`), /search_path=pg_catalog, pg_temp/)
}

async function assertPrestate(db) {
  assert.equal(await scalar(db, `select c.reloptions from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='ls_reservation_issues_017'`), null)
  assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_reservation_issues_017','SELECT')`), true)
  assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_order_holds','SELECT')`), true)
  assert.equal(await scalar(db, `select count(*) from pg_catalog.pg_policy where polrelid in ('public.ls_order_holds'::regclass,'ls_acl_009.previous'::regclass)`), 0)
  for (const name of internalFunctions) {
    assert.equal(await scalar(db, `select has_function_privilege('authenticated','public.${name}()','EXECUTE')`), true, name)
  }
  assert.equal(await scalar(db, `select proconfig from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='ls_touch_updated_at'`), null)
  assert.deepEqual(await scalar(db, `select proconfig from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='ls_doc_log_insert'`), ['search_path=public'])
}

test('security remediation closes client access and preserves data', async () => {
  const db = new PGlite()
  await db.exec(FIXTURE)
  const orderId = crypto.randomUUID()
  const productId = crypto.randomUUID()
  await db.query(`insert into public.ls_order_holds(order_id,product_id,qty) values($1,$2,3)`, [orderId, productId])
  await db.exec(fs.readFileSync(MIGRATION, 'utf8'))
  await assertHardened(db)
  assert.equal(await scalar(db, `select count(*) from public.ls_order_holds`), 1)
  await db.close()
})

test('document audit trigger still works for the table owner', async () => {
  const db = new PGlite()
  await db.exec(FIXTURE)
  await db.exec(fs.readFileSync(MIGRATION, 'utf8'))
  const documentId = crypto.randomUUID()
  const ownerId = crypto.randomUUID()
  await db.query(`insert into public.ls_documents(id,owner_id,status) values($1,$2,'pending')`, [documentId, ownerId])
  assert.equal(await scalar(db, `select count(*) from public.ls_document_events where document_id='${documentId}'`), 1)
  await db.close()
})

test('rollback restores prestate and remediation can be reapplied', async () => {
  const db = new PGlite()
  await db.exec(FIXTURE)
  await db.exec(fs.readFileSync(MIGRATION, 'utf8'))
  await db.exec(fs.readFileSync(ROLLBACK, 'utf8'))
  await assertPrestate(db)
  await db.exec(fs.readFileSync(MIGRATION, 'utf8'))
  await assertHardened(db)
  await db.close()
})
