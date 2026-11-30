import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATION = path.join(ROOT, 'supabase/migrations/20261128123840_fulfillment_live_remediation.sql')
const ROLLBACK = path.join(ROOT, 'artifacts/live-fulfillment-rollback-2026-11-28.sql')
const PRESTATE = path.join(ROOT, 'artifacts/live-fulfillment-prestate-2026-11-28.json')
const migrations = [
  '001_luckysteel_core.sql','002_profile_role_security.sql','002b_marketplace_offer_foundation.sql',
  '003_marketplace_workflows.sql','004_itemized_offer.sql','005_accept_offer_lines.sql',
  '006_quote_write_guards.sql','007_role_catalog.sql','008_vendor_fields.sql','009_rpc_acl.sql',
  '010_offer_role.sql','011_product_review.sql','012_campaign_access.sql','013_order_holds.sql',
  '014_atomic_product.sql','015_product_commerce.sql','016_publication_journal.sql','017_reservations.sql',
  '018_finance_core.sql','019_shipping.sql','020_customer_updates.sql','021_purchase.sql',
  '025_views_grants_hardening.sql','026_finance_fixes.sql','027_finance_settings_refund_mode.sql',
  '028_finance_settings_extended.sql','029_settlement_request_limits.sql','030_buyer_favorites.sql',
  '031_product_price_history.sql','032_documents.sql','033_credit.sql','034_multi_company_branch.sql',
  '035_security_finance_branch_hardening.sql','036_checkout_payment_workflows.sql',
  '037_order_operations_delivery.sql','038_order_workflow_authorization.sql',
  '039_access_hardening.sql','040_checkout_acceptance_hardening.sql','041_buyer_delivery_guard.sql',
  '042_function_execute_hardening.sql','043_order_role_separation.sql'
]
const readMigration = name => fs.readFileSync(path.join(ROOT, 'supabase/migrations', name), 'utf8')
const uuid = () => crypto.randomUUID()
const normalize = value => typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value) ? Number(value) : value

const STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (
  id uuid primary key,
  email text,
  phone text,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);
create sequence auth.users_id_seq;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text not null,
  owner_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(bucket_id,name)
);
`

async function asUser(db, uid) {
  await db.exec('reset role;')
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`)
}
async function asOwner(db) {
  await db.exec('reset role;')
  await db.exec("select set_config('request.jwt.claim.sub', '', false);")
}
async function one(db, sql, params) {
  const result = await db.query(sql, params)
  return Object.fromEntries(Object.entries(result.rows[0] || {}).map(([key, value]) => [key, normalize(value)]))
}
async function expectError(fn, pattern, label) {
  let error
  try { await fn() } catch (caught) { error = caught }
  assert.ok(error, `${label}: expected an error`)
  if (pattern) assert.match(error.message, pattern, `${label}: unexpected error`)
}

test('fulfillment live remediation restores atomic operations-only workflows', async () => {
const db = new PGlite()
try {
  await db.exec(STUB)
  for (const name of migrations) {
    let sql = readMigration(name)
    if (name === '001_luckysteel_core.sql' || name === '047_ai_gateway.sql') {
      sql = sql.replace(/create extension if not exists pgcrypto;\s*/i, '')
        .replace(/create extension if not exists vector;\s*/i, '')
        .replace(/embedding\s+vector\(1536\)/i, 'embedding text')
    }
    if (name === '009_rpc_acl.sql') {
      await db.exec(`create schema if not exists ls_acl_009;
        create table ls_acl_009.previous(sig text not null, grantee oid not null, is_grantable boolean not null);`)
    }
    if (name === '011_product_review.sql') await db.exec('alter table public.ls_products add column rejection_reason text')
    await db.exec(sql)
    if (['007_role_catalog.sql','008_vendor_fields.sql','009_rpc_acl.sql','011_product_review.sql','012_campaign_access.sql'].includes(name)) {
      await db.exec(readMigration(name))
    }
  }

  const ids = { customer: uuid(), vendor: uuid(), staff: uuid(), admin: uuid(), operations: uuid(), qc: uuid(), outsider: uuid(), noProfile: uuid() }
  await db.exec(`
    insert into auth.users(id,email,raw_user_meta_data) values
      ('${ids.customer}','customer@example.test','{"full_name":"Buyer"}'),
      ('${ids.vendor}','vendor@example.test','{"full_name":"Vendor"}'),
      ('${ids.staff}','staff@example.test','{"full_name":"Vendor Staff"}'),
      ('${ids.admin}','admin@example.test','{"full_name":"Admin"}'),
      ('${ids.operations}','operations@example.test','{"full_name":"Operations"}'),
      ('${ids.qc}','qc@example.test','{"full_name":"QC"}'),
      ('${ids.outsider}','outsider@example.test','{"full_name":"Outsider"}'),
      ('${ids.noProfile}','no-profile@example.test','{"full_name":"No Profile"}');
    delete from public.ls_profiles where id = '${ids.noProfile}';
    update public.ls_profiles set role = (case id
      when '${ids.vendor}' then 'vendor_owner' when '${ids.staff}' then 'vendor_staff'
      when '${ids.admin}' then 'admin' when '${ids.operations}' then 'operations'
      when '${ids.qc}' then 'qc' else 'customer' end)::public.ls_role
    where id in ('${ids.customer}','${ids.vendor}','${ids.staff}','${ids.admin}',
      '${ids.operations}','${ids.qc}','${ids.outsider}');
  `)
  const vendorId = uuid()
  await db.query(`insert into public.ls_vendors(id,owner_id,name,slug,city,status,verified)
    values ($1,$2,'Vendor','vendor','Tehran','active',true)`, [vendorId, ids.vendor])
  await db.query(`insert into public.ls_vendor_users(vendor_id,user_id,is_manager)
    values ($1,$2,true),($1,$3,false)`, [vendorId, ids.vendor, ids.staff])
  await asUser(db, ids.admin)
  const product = await one(db, `select public.ls_create_stocked_product($1,$2,'Steel product','kg',1000000,10000) as id`,
    [vendorId, 'Steel product'])

  async function makeOrder(method) {
    await asUser(db, ids.customer)
    const quote = await one(db, `select public.ls_submit_quote(
      'Project requirement\nشهر تحویل: Tehran\nزمان تحویل: 3 days', array[$1]::uuid[]) as id`, [vendorId])
    await asUser(db, ids.vendor)
    const offer = await one(db, `select public.ls_submit_itemized_offer(
      $1,$2,3,'Offer note',jsonb_build_array(jsonb_build_object('product_id',$3::uuid,'quantity',1,'unit_price',1000000::numeric))) as id`,
      [quote.id, vendorId, product.id])
    await asUser(db, ids.customer)
    const purchase = await one(db, 'select public.ls_checkout_single_036($1,$2,null) as id', [offer.id, method])
    return (await one(db, 'select order_id from public.ls_purchase_parts_021 where purchase_id=$1', [purchase.id])).order_id
  }
  const orderId = await makeOrder('post_settlement')
  const paidOrderId = await makeOrder('direct_payment')

  await asUser(db, ids.noProfile)
  await expectError(() => db.query("select public.ls_operations_transition_037($1,'confirmed'::public.ls_order_status,null)", [orderId]),
    /فقط برای عملیات|کنترل کیفیت/, 'canonical workflow rejects profile-less transition')
  await expectError(() => db.query("select public.ls_operations_dispatch_037($1,'Tehran','Address','Recipient','09120000000','Freight',0,null,null)", [orderId]),
    /فقط برای عملیات|ثبت ارسال/, 'canonical workflow rejects profile-less dispatch')
  await asOwner(db)
  assert.equal((await one(db, 'select status::text from public.ls_orders where id=$1', [orderId])).status, 'pending')

  await asOwner(db)
  await db.exec(readMigration('037_order_operations_delivery.sql'))
  await db.exec('drop function public.ls_update_order_status_internal_038(uuid, public.ls_order_status, text); drop function public.ls_dispatch_internal_038(uuid,text,text,text,text,text,numeric,text,text);')
  const prestate = JSON.parse(fs.readFileSync(PRESTATE, 'utf8'))
  for (const fn of prestate.query_results.functions.filter(item => item.present)) {
    await db.exec(fn.definition)
  }
  await asUser(db, ids.vendor)
  await expectError(() => db.query("select public.ls_update_order_status($1,'confirmed'::public.ls_order_status,null)", [orderId]),
    /ls_update_order_status_internal_038/, 'legacy vendor transition reproduces missing function')
  await asOwner(db)
  assert.equal((await one(db, 'select status::text from public.ls_orders where id=$1', [orderId])).status, 'pending')

  await db.exec(fs.readFileSync(MIGRATION, 'utf8'))
  await db.exec(fs.readFileSync(MIGRATION, 'utf8'))

  const results = []
  async function check(label, fn) {
    await fn()
    results.push(label)
    console.log(`PASS ${label}`)
  }

  await check('internal functions are restored, fixed-path and not API executable', async () => {
    const row = await one(db, `select
      has_function_privilege('authenticated','public.ls_update_order_status_internal_038(uuid,public.ls_order_status,text)','EXECUTE') as transition_exec,
      has_function_privilege('authenticated','public.ls_dispatch_internal_038(uuid,text,text,text,text,text,numeric,text,text)','EXECUTE') as dispatch_exec,
      (select bool_and(p.proconfig @> array['search_path=pg_catalog, pg_temp','row_security=off']) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='public' and p.proname in ('ls_update_order_status_internal_038','ls_dispatch_internal_038','ls_update_order_status','ls_dispatch_019','ls_operations_transition_037','ls_operations_dispatch_037','ls_customer_confirm_delivery_037')) as hardened`)
    assert.equal(row.transition_exec, false)
    assert.equal(row.dispatch_exec, false)
    assert.equal(row.hardened, true)
    await asUser(db, ids.noProfile)
    await expectError(() => db.query("select public.ls_operations_transition_037($1,'confirmed'::public.ls_order_status,null)", [orderId]),
      /فقط برای عملیات|کنترل کیفیت/, 'profile-less user cannot transition')
    await expectError(() => db.query("select public.ls_operations_dispatch_037($1,'Tehran','Address','Recipient','09120000000','Freight',0,null,null)", [orderId]),
      /فقط برای عملیات|ثبت ارسال/, 'profile-less user cannot dispatch')
    await asOwner(db)
    assert.equal((await one(db, 'select status::text from public.ls_orders where id=$1', [orderId])).status, 'pending')
  })

  await check('operations and QC complete the authorized transition sequence', async () => {
    await asUser(db, ids.operations)
    await db.query("select public.ls_operations_transition_037($1,'confirmed'::public.ls_order_status,'Operations checked')", [orderId])
    await asUser(db, ids.qc)
    await db.query("select public.ls_operations_transition_037($1,'quality_check'::public.ls_order_status,'Quality checked')", [orderId])
    await db.query("select public.ls_operations_transition_037($1,'loading'::public.ls_order_status,'Loading approved')", [orderId])
    await asOwner(db)
    assert.equal((await one(db, 'select status::text from public.ls_orders where id=$1', [orderId])).status, 'loading')
  })

  await check('vendors, outsiders and invalid role transitions are denied', async () => {
    for (const actor of [ids.vendor, ids.staff, ids.outsider]) {
      await asUser(db, actor)
      await expectError(() => db.query("select public.ls_update_order_status($1,'shipped'::public.ls_order_status,null)", [orderId]),
        /عملیات|کنترل کیفیت/, `actor ${actor} cannot transition`)
      await expectError(() => db.query("select public.ls_dispatch_019($1,'Tehran','Address','Recipient','09120000000','Freight',0,null,null)", [orderId]),
        /Dispatch not permitted/, `actor ${actor} cannot dispatch`)
    }
    await asUser(db, ids.admin)
    await expectError(() => db.query("select public.ls_update_order_status($1,'quality_check'::public.ls_order_status,null)", [orderId]),
      /عملیات|کنترل کیفیت/, 'admin cannot perform QC transition')
    await asUser(db, ids.qc)
    await expectError(() => db.query("select public.ls_operations_transition_037($1,'confirmed'::public.ls_order_status,null)", [orderId]),
      /برای این نقش مجاز نیست/, 'QC cannot perform operations confirmation')
    await asOwner(db)
    assert.equal((await one(db, 'select count(*)::int n from public.ls_shipments where order_id=$1', [orderId])).n, 0)
  })

  await check('dispatch is atomic, releases holds and rejects duplicates', async () => {
    const before = await one(db, 'select available_qty,reserved_qty from public.ls_inventory where product_id=$1', [product.id])
    await asOwner(db)
    await db.exec(`
      create function public.ls_test_block_shipped_dispatch() returns trigger language plpgsql as $function$
      begin raise exception 'Simulated dispatch failure after shipment insert'; end;
      $function$;
      create trigger ls_test_block_shipped_dispatch before update on public.ls_orders
      for each row when (new.status = 'shipped') execute function public.ls_test_block_shipped_dispatch();
    `)
    await asUser(db, ids.operations)
    await expectError(() => db.query("select public.ls_operations_dispatch_037($1,'Tehran','Address 10','Recipient','09120000000','Freight',0,null,null)", [orderId]),
      /Simulated dispatch failure/, 'failed transition rolls back shipment')
    await asOwner(db)
    const failed = await one(db, `select
      (select status::text from public.ls_orders where id=$1) as status,
      (select count(*)::int from public.ls_shipments where order_id=$1) as shipments,
      (select count(*)::int from public.ls_order_holds where order_id=$1) as holds`, [orderId])
    assert.equal(failed.status, 'loading')
    assert.equal(failed.shipments, 0)
    assert.equal(failed.holds, 1)
    await db.exec('drop trigger ls_test_block_shipped_dispatch on public.ls_orders; drop function public.ls_test_block_shipped_dispatch();')
    await asUser(db, ids.operations)
    await db.query("select public.ls_operations_dispatch_037($1,'Tehran','Address 10','Recipient','09120000000','Freight',0,null,null)", [orderId])
    await expectError(() => db.query("select public.ls_operations_dispatch_037($1,'Tehran','Address 10','Recipient','09120000000','Freight',0,null,null)", [orderId]),
      /Already dispatched|not ready/, 'duplicate dispatch')
    await asOwner(db)
    const after = await one(db, 'select available_qty,reserved_qty from public.ls_inventory where product_id=$1', [product.id])
    assert.equal(after.reserved_qty, before.reserved_qty - 1)
    assert.equal(after.available_qty, before.available_qty)
    assert.equal((await one(db, 'select status::text from public.ls_orders where id=$1', [orderId])).status, 'shipped')
    assert.equal((await one(db, 'select count(*)::int n from public.ls_shipments where order_id=$1', [orderId])).n, 1)
    assert.equal((await one(db, 'select count(*)::int n from public.ls_order_holds where order_id=$1', [orderId])).n, 0)
  })

  await check('buyer delivery is exclusive, validated and idempotent', async () => {
    await asUser(db, ids.customer)
    await expectError(() => db.query('select public.ls_customer_confirm_delivery_037($1,$2,null)', [orderId, 'تست']), /واقعی|معتبر/, 'fake note')
    const first = await one(db, 'select public.ls_customer_confirm_delivery_037($1,$2,null) as result', [orderId, 'محموله کامل و سالم دریافت شد'])
    const replay = await one(db, 'select public.ls_customer_confirm_delivery_037($1,$2,null) as result', [orderId, 'محموله کامل و سالم دریافت شد'])
    assert.equal(first.result.already_confirmed, false)
    assert.equal(replay.result.already_confirmed, true)
    await expectError(() => db.query('select public.ls_customer_confirm_delivery_037($1,$2,null)', [orderId, 'یادداشت متفاوت']), /متفاوت/, 'delivery payload mismatch')
    await asUser(db, ids.outsider)
    await expectError(() => db.query('select public.ls_customer_confirm_delivery_037($1,$2,null)', [orderId, 'محموله کامل و سالم دریافت شد']), /خریدار| متعلق/, 'outsider delivery')
    await asUser(db, ids.admin)
    await expectError(() => db.query("select public.ls_update_order_status($1,'delivered'::public.ls_order_status,null)", [orderId]), /تأیید خریدار/, 'admin delivery bypass')
    await asOwner(db)
    assert.equal((await one(db, 'select status::text from public.ls_orders where id=$1', [orderId])).status, 'delivered')
    assert.equal((await one(db, 'select count(*)::int n from public.ls_delivery_confirmations_037 where order_id=$1', [orderId])).n, 1)
  })

  await check('paid cancellation waits for complete finance reconciliation', async () => {
    await asUser(db, ids.admin)
    const payment = await one(db, `select public.ls_finance_record_payment($1,1000000,'bank_transfer','PAID-CANCEL-REF',null,null::timestamptz,'paid-cancel-key') as id`, [paidOrderId])
    await expectError(() => db.query("select public.ls_update_order_status($1,'cancelled'::public.ls_order_status,'Cancel request')", [paidOrderId]),
      /Finance reconciliation/, 'unrefunded paid cancellation')
    await db.query("select public.ls_finance_record_refund($1,1000000,'Full reconciliation','paid-cancel-refund-key')", [payment.id])
    await db.query("select public.ls_update_order_status($1,'cancelled'::public.ls_order_status,'Cancelled after refund')", [paidOrderId])
    await asOwner(db)
    assert.equal((await one(db, 'select status::text from public.ls_orders where id=$1', [paidOrderId])).status, 'cancelled')
    assert.equal((await one(db, 'select count(*)::int n from public.ls_order_holds where order_id=$1', [paidOrderId])).n, 0)
  })

  await check('unpaid cancellation releases inventory without finance rows', async () => {
    const unpaidOrderId = await makeOrder('post_settlement')
    await asUser(db, ids.admin)
    await db.query("select public.ls_update_order_status($1,'cancelled'::public.ls_order_status,'Unpaid cancellation')", [unpaidOrderId])
    await asOwner(db)
    assert.equal((await one(db, 'select status::text from public.ls_orders where id=$1', [unpaidOrderId])).status, 'cancelled')
    assert.equal((await one(db, 'select count(*)::int n from public.ls_order_holds where order_id=$1', [unpaidOrderId])).n, 0)
  })

  await check('snapshot rollback preserves rows and forward remediation can be reapplied', async () => {
    const before = await one(db, `select
      (select count(*)::int from public.ls_orders) as orders,
      (select count(*)::int from public.ls_shipments) as shipments,
      (select count(*)::int from public.ls_delivery_confirmations_037) as deliveries`)
    await db.exec(fs.readFileSync(ROLLBACK, 'utf8'))
    const after = await one(db, `select
      (select count(*)::int from public.ls_orders) as orders,
      (select count(*)::int from public.ls_shipments) as shipments,
      (select count(*)::int from public.ls_delivery_confirmations_037) as deliveries,
      to_regprocedure('public.ls_update_order_status_internal_038(uuid,public.ls_order_status,text)') as transition_internal,
      to_regprocedure('public.ls_dispatch_internal_038(uuid,text,text,text,text,text,numeric,text,text)') as dispatch_internal`)
    assert.equal(after.orders, before.orders)
    assert.equal(after.shipments, before.shipments)
    assert.equal(after.deliveries, before.deliveries)
    assert.equal(after.transition_internal, null)
    assert.equal(after.dispatch_internal, null)
    await db.exec(fs.readFileSync(MIGRATION, 'utf8'))
    assert.equal((await one(db, "select has_function_privilege('authenticated','public.ls_update_order_status_internal_038(uuid,public.ls_order_status,text)','EXECUTE') as allowed")).allowed, false)
  })

  assert.equal(results.length, 8)
  console.log(`RESULT ${results.length} passed, 0 failed`)
} finally {
  await db.close()
}
})
