import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const migrations = [
  '001_luckysteel_core.sql','002_profile_role_security.sql','002b_marketplace_offer_foundation.sql',
  '003_marketplace_workflows.sql','004_itemized_offer.sql','005_accept_offer_lines.sql','006_quote_write_guards.sql',
  '007_role_catalog.sql','008_vendor_fields.sql','009_rpc_acl.sql','010_offer_role.sql','011_product_review.sql',
  '012_campaign_access.sql','013_order_holds.sql','014_atomic_product.sql','015_product_commerce.sql',
  '016_publication_journal.sql','017_reservations.sql','018_finance_core.sql','019_shipping.sql',
  '020_customer_updates.sql','021_purchase.sql','025_views_grants_hardening.sql','026_finance_fixes.sql',
  '027_finance_settings_refund_mode.sql','028_finance_settings_extended.sql','029_settlement_request_limits.sql',
  '030_buyer_favorites.sql','031_product_price_history.sql','032_documents.sql','033_credit.sql',
  '034_multi_company_branch.sql','035_security_finance_branch_hardening.sql',
  '036_checkout_payment_workflows.sql','037_order_operations_delivery.sql',
  '038_order_workflow_authorization.sql','039_access_hardening.sql',
  '040_checkout_acceptance_hardening.sql','041_buyer_delivery_guard.sql',
  '042_function_execute_hardening.sql','043_order_role_separation.sql',
  '044_structured_rfq_lines.sql','045_webhook_inbox.sql','046_staff_workspaces.sql','047_ai_gateway.sql',
  '048_catalog_visibility_hardening.sql','049_appearance_settings.sql',
  '20261128140000_documents_live_remediation.sql',
  '20261129120000_superadmin_access.sql',
  '050_module_registry.sql','050a_super_admin_enum_bootstrap.sql',
  '051_settings_versions.sql','052_audit_search.sql','053_rbac_matrix.sql','054_notification_center.sql',
  '055_notification_producers.sql','056_rbac_enforcement.sql','057_enterprise_platform.sql',
  '058_enterprise_hr_legal_promo.sql','059_logistics_carriers.sql','060_crm.sql','061_guide.sql',
  '062_daily_reports.sql','063_intl_dashboard.sql','063a_legacy_support_crm_loyalty_tables.sql',
  '064_support_tickets.sql','065_calc3d.sql',
  '066_calc3d_crm_source.sql','067_calc3d_projects.sql','068_ui_tokens.sql','069_home_sections.sql',
  '070_demo_seed.sql','071_content_publishing.sql','072_demo_public_manifest.sql',
  '073_ai_tool_grounding.sql','074_ai_catalog_search_tokens.sql','075_ai_catalog_word_prefix.sql'
]
const read = name => fs.readFileSync(path.join(ROOT, 'supabase/migrations', name), 'utf8')
const literal = value => `'${String(value).replaceAll("'", "''")}'`
const uuid = () => crypto.randomUUID()

function stripVector(sql) {
  return sql
    .replace(/create extension if not exists pgcrypto;\s*/i, '')
    .replace(/create extension if not exists vector;\s*/i, '')
    .replace(/embedding\s+vector\(1536\)/i, 'embedding text')
}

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
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(bucket_id,name)
);
`

const ids = {
  customer: uuid(), vendorA: uuid(), vendorB: uuid(), vendorStaff: uuid(), admin: uuid(), superAdmin: uuid(),
  operations: uuid(), qc: uuid(), support: uuid(), outsider: uuid(), staff: uuid()
}
let passed = 0
let failed = 0
const failures = []
function assert(condition, message) {
  if (!condition) throw new Error(message)
}
async function check(label, fn) {
  try {
    await fn()
    passed += 1
    console.log(`PASS ${label}`)
  } catch (error) {
    failed += 1
    failures.push(`${label}: ${error.message}`)
    console.error(`FAIL ${label}: ${error.message}`)
  }
}
async function expectError(fn, pattern, label) {
  let error
  try { await fn() } catch (caught) { error = caught }
  assert(error, `${label}: expected an error`)
  if (pattern) assert(pattern.test(error.message), `${label}: unexpected error: ${error.message}`)
}
async function asUser(db, uid) {
  await db.exec('reset role;')
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`)
}
async function asOwner(db) {
  await db.exec('reset role;')
  await db.exec("select set_config('request.jwt.claim.sub', '', false);")
}
async function asService(db) {
  await db.exec('reset role;')
  await db.exec("set role service_role; select set_config('request.jwt.claim.sub', '', false); select set_config('request.jwt.claim.role', 'service_role', false);")
}
async function one(db, sql, params) {
  const result = await db.query(sql, params)
  return result.rows[0]
}

const db = new PGlite()
try {
  await db.exec(STUB)
  for (const name of migrations) {
    try {
      if (name === '009_rpc_acl.sql') {
        await db.exec(`
          create schema if not exists ls_acl_009;
          create table ls_acl_009.previous(
            sig text not null,
            grantee oid not null,
            is_grantable boolean not null
          )
        `)
      }
      if (name === '011_product_review.sql') {
        await db.exec('alter table public.ls_products add column rejection_reason text')
      }

      await db.exec(['001_luckysteel_core.sql', '047_ai_gateway.sql'].includes(name) ? stripVector(read(name)) : read(name))
      if (
        name === '007_role_catalog.sql' ||
        name === '008_vendor_fields.sql' ||
        name === '009_rpc_acl.sql' ||
        name === '011_product_review.sql' ||
        name === '012_campaign_access.sql'
      ) {
        await db.exec(read(name))
      }
      console.log(`MIGRATION ${name}`)
    } catch (error) {
      console.error(`MIGRATION FAILED ${name}: ${error.message}`)
      throw error
    }
  }

  await db.exec(`
    insert into auth.users(id,email,raw_user_meta_data) values
      ('${ids.customer}','customer@example.test','{"full_name":"Buyer"}'),
      ('${ids.vendorA}','vendor-a@example.test','{"full_name":"Vendor A"}'),
      ('${ids.vendorB}','vendor-b@example.test','{"full_name":"Vendor B"}'),
      ('${ids.vendorStaff}','vendor-staff@example.test','{"full_name":"Vendor Staff"}'),
      ('${ids.admin}','admin@example.test','{"full_name":"Admin"}'),
      ('${ids.superAdmin}','super-admin@example.test','{"full_name":"Super Admin"}'),
      ('${ids.operations}','operations@example.test','{"full_name":"Operations"}'),
      ('${ids.qc}','qc@example.test','{"full_name":"QC"}'),
      ('${ids.support}','support@example.test','{"full_name":"Support"}'),
      ('${ids.outsider}','outsider@example.test','{"full_name":"Outsider"}'),
      ('${ids.staff}','staff@example.test','{"full_name":"Workspace Staff"}');
    update public.ls_profiles set role = (case id
      when '${ids.vendorA}' then 'vendor_owner'
      when '${ids.vendorB}' then 'vendor_owner'
      when '${ids.vendorStaff}' then 'vendor_staff'
      when '${ids.admin}' then 'admin'
      when '${ids.superAdmin}' then 'super_admin'
      when '${ids.operations}' then 'operations'
      when '${ids.qc}' then 'qc'
      when '${ids.support}' then 'support'
      else 'customer'
    end)::public.ls_role
    where id in ('${ids.customer}','${ids.vendorA}','${ids.vendorB}','${ids.vendorStaff}','${ids.admin}',
      '${ids.superAdmin}','${ids.operations}','${ids.qc}','${ids.support}','${ids.outsider}','${ids.staff}');
  `)
  const vendorA = uuid(), vendorB = uuid()
  await db.query(`insert into public.ls_vendors(id,owner_id,name,slug,city,status,verified)
    values ($1,$2,'Vendor A','vendor-a','Tehran','active',true),
           ($3,$4,'Vendor B','vendor-b','Isfahan','active',true)`, [vendorA,ids.vendorA,vendorB,ids.vendorB])
  await db.query(`insert into public.ls_vendor_users(vendor_id,user_id,is_manager)
    values ($1,$2,true),($3,$4,true),($3,$5,false)`, [vendorA,ids.vendorA,vendorB,ids.vendorB,ids.vendorStaff])
  await asUser(db, ids.admin)
  const products = []
  for (const [vendorId, ownerId, prefix] of [[vendorA,ids.vendorA,'a'],[vendorB,ids.vendorB,'b']]) {
    for (let i = 1; i <= 8; i += 1) {
      const product = await one(db, `select public.ls_create_stocked_product($1,$2,$3,'kg',1000000,10000) as id`,
        [vendorId, `Product ${prefix}${i}`, `Specification ${prefix}${i}`])
      products.push({ id: product.id, vendorId, ownerId })
    }
  }
  const productQueues = new Map([
    [vendorA, products.filter(p => p.vendorId === vendorA)],
    [vendorB, products.filter(p => p.vendorId === vendorB)]
  ])
  async function makeOffer(vendorId, ownerId, amount = 1000000) {
    const product = productQueues.get(vendorId).shift()
    if (!product) throw new Error('No test product remaining')
    await asUser(db, ids.customer)
    const quote = await one(db, `select public.ls_submit_quote(
      'Project requirement\nشهر تحویل: Tehran\nزمان تحویل: 3 days', array[$1]::uuid[]
    ) as id`, [vendorId])
    await asUser(db, ownerId)
    const offer = await one(db, `select public.ls_submit_itemized_offer(
      $1,$2,3,'Offer note',jsonb_build_array(jsonb_build_object('product_id',$3::uuid,'quantity',1,'unit_price',$4::numeric))
    ) as id`, [quote.id, vendorId, product.id, amount])
    return { offerId: offer.id, quoteId: quote.id, productId: product.id, vendorId, amount }
  }
  async function structuredFixture(lineCount = 2) {
    await asUser(db, ids.admin)
    const fixtureProducts = []
    for (let i = 0; i < lineCount + 1; i += 1) {
      const product = await one(db, `select public.ls_create_stocked_product($1,$2,$3,'kg',1000000,10000) as id`,
        [vendorA, `Structured product ${i}-${uuid()}`, `Structured specification ${i}`])
      fixtureProducts.push(product.id)
    }
    await asUser(db, ids.customer)
    const lines = fixtureProducts.slice(0, lineCount).map((product_id, index) => ({ product_id, quantity: String(index + 2), notes: `Requested line ${index + 1}` }))
    const quote = await one(db, `select public.ls_submit_structured_quote($1,array[$2]::uuid[],$3::jsonb) as id`,
      ['Project requirement\nشهر تحویل: Tehran\nزمان تحویل: 3 days', vendorA, JSON.stringify(lines)])
    const items = await db.query('select id,product_id,requested_quantity,requested_unit from public.ls_quote_items where quote_id=$1 order by product_id', [quote.id])
    return { quoteId: quote.id, products: fixtureProducts, items: items.rows }
  }
  async function structuredOffer(fixture, overrides = {}) {
    await asUser(db, ids.vendorA)
    const lines = fixture.items.map((item, index) => ({
      quote_item_id: item.id, product_id: item.product_id,
      quantity: overrides.quantities?.[index] || item.requested_quantity,
      unit_price: String(100000 + index * 1000), ...(overrides.lines?.[index] || {})
    }))
    if (overrides.omit !== undefined) lines.splice(overrides.omit, 1)
    if (overrides.extra) lines.push({ quote_item_id: fixture.items[0].id, product_id: fixture.products.at(-1), quantity: '1', unit_price: '1000' })
    return one(db, `select public.ls_submit_itemized_offer($1,$2,3,'Structured offer',$3::jsonb) as id`,
      [fixture.quoteId, vendorA, JSON.stringify(lines)])
  }
  async function checkoutSingle(offer, method, deposit = null) {
    await asUser(db, ids.customer)
    return one(db, 'select public.ls_checkout_single_036($1,$2,$3) as id', [offer.offerId,method,deposit])
  }
  async function childOf(db, purchaseId) {
    return one(db, 'select order_id from public.ls_purchase_parts_021 where purchase_id=$1', [purchaseId])
  }
  async function purchaseOf(db, orderId) {
    return one(db, 'select purchase_id from public.ls_purchase_parts_021 where order_id=$1', [orderId])
  }
  async function pay(orderId, amount, key, reference = 'BANK-REF') {
    await asUser(db, ids.admin)
    return one(db, `select public.ls_finance_record_payment($1,$2,'bank_transfer',$3,null,null::timestamptz,$4) as id`,
      [orderId,amount,reference,key])
  }
  async function opsTransition(orderId, status) {
    await asUser(db, ids.operations)
    return db.query('select public.ls_operations_transition_037($1,$2::public.ls_order_status,$3)', [orderId,status,'Checked by operations'])
  }
  async function qcTransition(orderId, status) {
    await asUser(db, ids.qc)
    return db.query('select public.ls_operations_transition_037($1,$2::public.ls_order_status,$3)', [orderId,status,'Checked by quality'])
  }
  async function dispatch(orderId) {
    await asUser(db, ids.operations)
    return db.query(`select public.ls_operations_dispatch_037($1,'Tehran','Test address 10','Recipient','09120000000','Freight',0,null,null)`, [orderId])
  }
  async function deliver(orderId, note = 'محموله کامل و سالم دریافت شد') {
    await asUser(db, ids.customer)
    return one(db, 'select public.ls_customer_confirm_delivery_037($1,$2,null) as result', [orderId,note])
  }
  async function approveProforma(orderId) {
    const path = `order/${orderId}/${uuid()}.pdf`
    await asOwner(db)
    await db.query(`insert into storage.objects(bucket_id,name,owner_id,metadata)
      values ('sazeyar-docs',$1,$2,$3::jsonb)`, [path,ids.customer,JSON.stringify({ size: 1000, mimetype: 'application/pdf' })])
    await asUser(db, ids.customer)
    const doc = await one(db, `select public.ls_document_finalize($1,'proforma','proforma.pdf',$2,'application/pdf',1000) as id`, [orderId,path])
    await asUser(db, ids.admin)
    await db.query("select public.ls_doc_review($1,'approved',null)", [doc.id])
    return doc.id
  }

  await check('ordered migrations, repeat of 007 through 012, and repeat of 036 through 046', async () => {
    await asOwner(db)
    await db.exec(read('036_checkout_payment_workflows.sql'))
    await db.exec(read('037_order_operations_delivery.sql'))
    await db.exec(read('038_order_workflow_authorization.sql'))
    await db.exec(read('039_access_hardening.sql'))
    await db.exec(read('040_checkout_acceptance_hardening.sql'))
    await db.exec(read('041_buyer_delivery_guard.sql'))
    await db.exec(read('042_function_execute_hardening.sql'))
    await db.exec(read('043_order_role_separation.sql'))
    await db.exec(read('044_structured_rfq_lines.sql'))
    await db.exec(read('045_webhook_inbox.sql'))
    await db.exec(read('046_staff_workspaces.sql'))
    await db.exec(read('20261129120000_superadmin_access.sql'))
    const count = await one(db, "select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'")
    assert(count.n > 50, 'Expected populated function catalog')
    const oldContext = await one(db, "select to_regprocedure('public.ls_order_transition_context_037(uuid,public.ls_order_status)') as oid")
    assert(oldContext.oid === null, 'Client-settable transition context must be removed')
    const internalExecutable = await one(db, "select has_function_privilege('authenticated','public.ls_update_order_status_internal_038(uuid,public.ls_order_status,text)','EXECUTE') as allowed")
    assert(internalExecutable.allowed === false, 'Internal transition must not be client executable')
  })

  await check('every public table has row level security enabled', async () => {
    await asOwner(db)
    const result = await db.query(`select c.relname
      from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relkind in ('r','p') and not c.relrowsecurity
      order by c.relname`)
    assert(result.rows.length === 0, `Tables without RLS: ${result.rows.map(row => row.relname).join(', ')}`)
  })

  await check('every public security definer function has a fixed search path', async () => {
    await asOwner(db)
    const result = await db.query(`select p.proname, p.proconfig
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.prosecdef
        and (p.proconfig is null or not exists (
          select 1 from unnest(p.proconfig) cfg where cfg like 'search_path=%'
        ))
      order by p.proname`)
    assert(result.rows.length === 0, `Security definer functions without search_path: ${result.rows.map(row => row.proname).join(', ')}`)
  })

  await check('public functions are not executable by PUBLIC', async () => {
    await asOwner(db)
    const result = await db.query(`select p.proname
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and exists (
        select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
        where a.grantee=0 and a.privilege_type='EXECUTE'
      )
      order by p.proname`)
    assert(result.rows.length === 0, `Functions executable by PUBLIC: ${result.rows.map(row => row.proname).join(', ')}`)
  })

  await check('security rollbacks 036 through 046 fail closed', async () => {
    await asOwner(db)
    for (const name of [
      '036_checkout_payment_workflows','037_order_operations_delivery',
      '038_order_workflow_authorization','039_access_hardening',
      '040_checkout_acceptance_hardening','041_buyer_delivery_guard',
      '042_function_execute_hardening','043_order_role_separation',
      '044_structured_rfq_lines','045_webhook_inbox','046_staff_workspaces'
    ]) {
      const file = path.join(ROOT, 'supabase', 'rollback', `${name}_ROLLBACK.sql`)
      await expectError(() => db.exec(fs.readFileSync(file, 'utf8')), /FAILED CLOSED/, name)
      await db.exec('rollback')
    }
  })

  await check('checkout config exposes six methods and deposit default', async () => {
    await asUser(db, ids.customer)
    const row = await one(db, 'select public.ls_checkout_config_036() as config')
    assert(row.config.methods.length === 6, 'Six methods required')
    assert(Number(row.config.deposit_percent) === 30, 'Default deposit must be 30')
  })

  await check('direct inventory mutation is blocked even with forged stock context', async () => {
    const product = products.find(p => p.vendorId === vendorA)
    await asOwner(db)
    const before = await one(db, 'select available_qty,reserved_qty from public.ls_inventory where product_id=$1', [product.id])
    await asUser(db, ids.vendorA)
    await db.query("select set_config('sazeyar.stock_context',$1,false)", [JSON.stringify({
      kind: 'manual', reason: 'forged', product: product.id, request: uuid()
    })])
    let changed = false
    try {
      const result = await db.query(`update public.ls_inventory
        set available_qty=available_qty+999,updated_at=now()
        where product_id=$1 returning product_id`, [product.id])
      changed = result.rows.length > 0
    } catch {
      changed = false
    }
    assert(changed === false, 'Authenticated client must not update inventory directly')
    await asOwner(db)
    await db.query("select set_config('sazeyar.stock_context','',false)")
    const after = await one(db, 'select available_qty,reserved_qty from public.ls_inventory where product_id=$1', [product.id])
    assert(String(after.available_qty) === String(before.available_qty)
      && String(after.reserved_qty) === String(before.reserved_qty), 'Forged stock context must not change inventory')
  })

  const directOffer = await makeOffer(vendorA, ids.vendorA, 1000000)
  const directPurchase = await checkoutSingle(directOffer, 'direct_payment')
  const directOrder = (await childOf(db, directPurchase.id)).order_id

  const pricedOffer = await makeOffer(vendorB, ids.vendorB, 1100000)
  await asOwner(db)
  await db.query("update public.ls_quotes set status='priced' where id=$1", [pricedOffer.quoteId])
  await check('buyer can accept a submitted offer from a priced quote', async () => {
    await asUser(db, ids.vendorB)
    await expectError(() => db.query("update public.ls_quote_offers set status='accepted' where id=$1", [pricedOffer.offerId]), /permission denied|not open for offers/i, 'Vendor acceptance')
    await asUser(db, ids.customer)
    const purchase = await one(db, 'select public.ls_checkout_single_036($1,$2,null) as id', [pricedOffer.offerId,'direct_payment'])
    const child = await childOf(db, purchase.id)
    await asOwner(db)
    const quote = await one(db, 'select status::text from public.ls_quotes where id=$1', [pricedOffer.quoteId])
    const offer = await one(db, 'select status::text from public.ls_quote_offers where id=$1', [pricedOffer.offerId])
    const order = await one(db, 'select status::text from public.ls_orders where id=$1', [child.order_id])
    assert(quote.status === 'accepted' && offer.status === 'accepted' && order.status === 'pending', 'Priced checkout must create a real pending order')
  })

  await check('direct payment persists terms and blocks confirmation before payment', async () => {
    const purchase = await one(db, 'select checkout_method,total_amount,review_status,deposit_percent from public.ls_purchases_021 where id=$1', [directPurchase.id])
    assert(purchase.checkout_method === 'direct_payment' && Number(purchase.total_amount) === 1000000, 'Persist direct terms')
    await expectError(() => opsTransition(directOrder, 'confirmed'), /Payment requirement/, 'Direct gate')
  })
  await check('payment idempotency replay and payload mismatch', async () => {
    const first = await pay(directOrder, 1000000, 'direct-payment-key-0001')
    const replay = await pay(directOrder, 1000000, 'direct-payment-key-0001')
    assert(first.id === replay.id, 'Payment replay must return same id')
    await expectError(() => pay(directOrder, 999999, 'direct-payment-key-0001'), /payload mismatch/i, 'Payment mismatch')
  })
  await check('full confirmed payment opens direct confirmation gate', async () => {
    await opsTransition(directOrder, 'confirmed')
    await asOwner(db)
    const order = await one(db, 'select status::text status from public.ls_orders where id=$1', [directOrder])
    assert(order.status === 'confirmed', 'Direct order must confirm')
  })
  await check('paid cancellation waits for finance refund and then releases inventory', async () => {
    const payment = await one(db, 'select id,amount from public.ls_payments where order_id=$1 and status=\'confirmed\'', [directOrder])
    const holdsBefore = await one(db, 'select count(*)::int n from public.ls_order_holds where order_id=$1', [directOrder])
    assert(holdsBefore.n > 0, 'Paid cancellation fixture must reserve inventory')
    await asUser(db, ids.admin)
    await expectError(() => db.query("select public.ls_update_order_status($1,'cancelled'::public.ls_order_status,'Cancelled before refund')", [directOrder]), /Finance reconciliation/, 'Paid cancellation before refund')
    await db.query("select public.ls_finance_record_refund($1,$2,'Order cancelled after finance review','cancel-refund-key-0001')", [payment.id,payment.amount])
    await db.query("select public.ls_update_order_status($1,'cancelled'::public.ls_order_status,'Cancelled after full refund')", [directOrder])
    await asOwner(db)
    const order = await one(db, 'select status::text status from public.ls_orders where id=$1', [directOrder])
    const holdsAfter = await one(db, 'select count(*)::int n from public.ls_order_holds where order_id=$1', [directOrder])
    const refunded = await one(db, 'select status::text status from public.ls_payments where id=$1', [payment.id])
    assert(order.status === 'cancelled' && holdsAfter.n === 0 && refunded.status === 'refunded', 'Refunded cancellation must reconcile payment and release holds')
  })

  const proformaOffer = await makeOffer(vendorB, ids.vendorB, 1200000)
  const proformaPurchase = await checkoutSingle(proformaOffer, 'proforma')
  const proformaOrder = (await childOf(db, proformaPurchase.id)).order_id
  await check('proforma requires approved document', async () => {
    await expectError(() => opsTransition(proformaOrder, 'confirmed'), /Approved proforma/, 'Proforma gate')
    await approveProforma(proformaOrder)
    await opsTransition(proformaOrder, 'confirmed')
    await asOwner(db)
    const order = await one(db, 'select status::text status from public.ls_orders where id=$1', [proformaOrder])
    assert(order.status === 'confirmed', 'Proforma order must confirm')
  })
  await check('vendors and admin cannot perform fulfillment transitions or vendor dispatch', async () => {
    for (const actor of [ids.vendorB, ids.vendorStaff]) {
      await asUser(db, actor)
      await expectError(() => db.query("select public.ls_update_order_status($1,'quality_check'::public.ls_order_status,null)", [proformaOrder]), /عملیات|کنترل کیفیت/, `Vendor ${actor} fulfillment`)
    }
    await asUser(db, ids.admin)
    await expectError(() => db.query("select public.ls_update_order_status($1,'quality_check'::public.ls_order_status,null)", [proformaOrder]), /عملیات|کنترل کیفیت|لغو/, 'Admin fulfillment')
    await qcTransition(proformaOrder, 'quality_check')
    await qcTransition(proformaOrder, 'loading')
    for (const actor of [ids.vendorB, ids.vendorStaff]) {
      await asUser(db, actor)
      await expectError(() => db.query("select public.ls_dispatch_019($1,'Tehran','Address 10','Recipient','09120000000','Freight',0,null,null)", [proformaOrder]), /Dispatch not permitted/, `Vendor ${actor} dispatch`)
    }
    await asOwner(db)
    const before = await one(db, 'select status::text status from public.ls_orders where id=$1', [proformaOrder])
    const shipments = await one(db, 'select count(*)::int n from public.ls_shipments where order_id=$1', [proformaOrder])
    assert(before.status === 'loading' && shipments.n === 0, 'Denied vendor dispatch must not create shipment')
    await dispatch(proformaOrder)
    await asOwner(db)
    const shipped = await one(db, 'select status::text status from public.ls_orders where id=$1', [proformaOrder])
    assert(shipped.status === 'shipped', 'Operations dispatch must remain available')
  })

  const expertOffer = await makeOffer(vendorA, ids.vendorA, 1300000)
  const expertPurchase = await checkoutSingle(expertOffer, 'expert_confirmation')
  const expertOrder = (await childOf(db, expertPurchase.id)).order_id
  await check('expert confirmation is pending and operations may approve', async () => {
    const before = await one(db, 'select review_status from public.ls_purchases_021 where id=$1', [expertPurchase.id])
    assert(before.review_status === 'pending', 'Expert review must be pending')
    await expectError(() => opsTransition(expertOrder, 'confirmed'), /review approval/i, 'Expert gate')
    await asUser(db, ids.operations)
    await db.query("select public.ls_review_purchase_036($1,true,'Verified by operations')", [expertPurchase.id])
    await opsTransition(expertOrder, 'confirmed')
    await asOwner(db)
    const purchase = await one(db, 'select review_status,reviewed_by from public.ls_purchases_021 where id=$1', [expertPurchase.id])
    assert(purchase.review_status === 'approved' && purchase.reviewed_by === ids.operations, 'Operations approval must persist')
  })

  const creditOffer = await makeOffer(vendorB, ids.vendorB, 1400000)
  const creditPurchase = await checkoutSingle(creditOffer, 'approved_credit')
  const creditOrder = (await childOf(db, creditPurchase.id)).order_id
  await check('approved credit requires admin and rejects operations approval', async () => {
    await asUser(db, ids.operations)
    await expectError(() => db.query("select public.ls_review_purchase_036($1,true,'Not allowed')", [creditPurchase.id]), /Review access denied/, 'Credit operations review')
    await asUser(db, ids.admin)
    await db.query("select public.ls_review_purchase_036($1,true,'Approved for this purchase')", [creditPurchase.id])
    await opsTransition(creditOrder, 'confirmed')
    await asOwner(db)
    const purchase = await one(db, 'select review_status,reviewed_by from public.ls_purchases_021 where id=$1', [creditPurchase.id])
    assert(purchase.review_status === 'approved' && purchase.reviewed_by === ids.admin, 'Admin approval must persist')
  })

  const depositOffer = await makeOffer(vendorA, ids.vendorA, 2000000)
  const depositPurchase = await checkoutSingle(depositOffer, 'deposit')
  const depositOrder = (await childOf(db, depositPurchase.id)).order_id
  await check('deposit stores percentage and enforces exact threshold', async () => {
    const purchase = await one(db, 'select deposit_percent from public.ls_purchases_021 where id=$1', [depositPurchase.id])
    assert(Number(purchase.deposit_percent) === 30, 'Deposit percentage must persist')
    await pay(depositOrder, 599999, 'deposit-part-key-000001')
    await expectError(() => opsTransition(depositOrder, 'confirmed'), /Payment requirement/, 'Below deposit')
    await pay(depositOrder, 1, 'deposit-part-key-000002')
    await opsTransition(depositOrder, 'confirmed')
    await asOwner(db)
    const order = await one(db, 'select status::text status from public.ls_orders where id=$1', [depositOrder])
    assert(order.status === 'confirmed', 'Deposit order must confirm at threshold')
  })

  const postOffer = await makeOffer(vendorB, ids.vendorB, 1500000)
  const postPurchase = await checkoutSingle(postOffer, 'post_settlement')
  const postOrder = (await childOf(db, postPurchase.id)).order_id
  await check('post settlement needs no upfront payment and completes scoped workflow', async () => {
    await opsTransition(postOrder, 'confirmed')
    await qcTransition(postOrder, 'quality_check')
    await qcTransition(postOrder, 'loading')
    await dispatch(postOrder)
    await asOwner(db)
    const shipped = await one(db, 'select status::text status from public.ls_orders where id=$1', [postOrder])
    assert(shipped.status === 'shipped', 'Dispatch must ship order')
  })
  await check('staff cannot mark a shipped order delivered without the buyer', async () => {
    await asUser(db, ids.admin)
    await expectError(() => db.query("select public.ls_update_order_status($1,'delivered'::public.ls_order_status,null)", [postOrder]), /تأیید خریدار/, 'Admin delivery bypass')
    await asUser(db, ids.vendorB)
    await expectError(() => db.query("select public.ls_update_order_status($1,'delivered'::public.ls_order_status,null)", [postOrder]), /تأیید خریدار/, 'Vendor delivery bypass')
    await asOwner(db)
    const order = await one(db, 'select status::text status from public.ls_orders where id=$1', [postOrder])
    assert(order.status === 'shipped', 'Staff bypass must not deliver order')
  })
  await check('buyer delivery is idempotent and blocks fake test note', async () => {
    await asUser(db, ids.customer)
    await expectError(() => db.query('select public.ls_customer_confirm_delivery_037($1,$2,null)', [postOrder,'تست']), /واقعی|معتبر/, 'Fake delivery note')
    const first = await deliver(postOrder)
    const replay = await deliver(postOrder)
    assert(first.result.already_confirmed === false && replay.result.already_confirmed === true, 'Delivery replay must be idempotent')
    await expectError(() => deliver(postOrder, 'یادداشت متفاوت'), /متفاوت/, 'Delivery mismatch')
    await asOwner(db)
    const order = await one(db, 'select status::text status from public.ls_orders where id=$1', [postOrder])
    assert(order.status === 'delivered', 'Delivery must transition order')
  })
  await check('post settlement payment is allowed after delivery', async () => {
    await pay(postOrder, 1500000, 'post-settlement-key-001')
    const payment = await one(db, 'select status::text from public.ls_payments where order_id=$1', [postOrder])
    assert(payment.status === 'confirmed', 'Post-settlement payment must confirm')
  })
  await check('other delivered orders still reject payment', async () => {
    await deliver(proformaOrder)
    await expectError(() => pay(proformaOrder, 1000, 'delivered-proforma-key-1'), /not finance-ready/, 'Delivered proforma payment')
  })

  await check('support notes are internal and role scoped', async () => {
    await asUser(db, ids.operations)
    await expectError(() => db.query("select public.ls_order_support_note_037($1,'Internal note')", [postOrder]), /فقط برای پشتیبانی/, 'Operations note')
    await asUser(db, ids.support)
    await db.query("select public.ls_order_support_note_037($1,'Customer contacted about delivery')", [postOrder])
    const supportView = await one(db, 'select public.ls_operations_workspace_037(200) as workspace')
    const supportOrder = supportView.workspace.orders.find(o => o.id === postOrder)
    assert(supportOrder.support_notes.length === 1, 'Support must see internal note')
    await asUser(db, ids.operations)
    const operationsView = await one(db, 'select public.ls_operations_workspace_037(200) as workspace')
    const operationsOrder = operationsView.workspace.orders.find(o => o.id === postOrder)
    assert(operationsOrder.support_notes.length === 0, 'Operations must not see internal notes')
    assert(operationsOrder.delivery_confirmation !== null, 'Operations must see delivery confirmation')
  })

  await check('super_admin receives administrator access without Operations/QC authority', async () => {
    await asOwner(db)
    await db.query("update public.ls_profiles set phone='09120000000' where id=$1", [ids.customer])
    await asUser(db, ids.superAdmin)
    const profile = await one(db, 'select role::text role from public.ls_profiles where id=auth.uid()')
    const admin = await one(db, 'select public.ls_is_admin() is_admin')
    const access = await one(db, 'select public.ls_order_record_access_037($1) can_access', [postOrder])
    const staffAccess = await one(db, "select public.ls_workspace_can_046(auth.uid(),'catalog','approve') can_access")
    const workspaces = await one(db, 'select count(*)::int n from public.ls_my_workspaces_046()')
    assert(profile.role === 'super_admin' && admin.is_admin && access.can_access, 'Super admin must inherit administrator access')
    assert(staffAccess.can_access, 'Super admin must inherit staff workspace approval access')
    assert(workspaces.n === 8, 'Super admin must see every specialist workspace')
    await db.query("select public.ls_order_support_note_037($1,'Super administrator internal note')", [postOrder])
    const directNoteRead = await one(db, "select count(*)::int n from public.ls_order_support_notes_037 where order_id=$1 and note='Super administrator internal note'", [postOrder])
    assert(directNoteRead.n === 1, 'Super admin support-note RLS read was rejected')
    const workspace = await one(db, 'select public.ls_operations_workspace_037(200) as workspace')
    const order = workspace.workspace.orders.find(item => item.id === postOrder)
    assert(workspace.workspace.role === 'super_admin', 'Operations workspace did not recognize super_admin')
    assert(order.customer_phone !== null, 'Super admin must receive the administrator contact view')
    assert(order.support_notes.some(note => note.note === 'Super administrator internal note'), 'Super admin must see internal support notes')
    await asOwner(db)
    const contextFunction = await one(db, "select to_regprocedure('public.ls_order_transition_context_037(uuid,public.ls_order_status)') as oid")
    await asUser(db, ids.superAdmin)
    if (contextFunction.oid) {
      await db.query("select set_config('sazeyar.order_transition_037', jsonb_build_object('actor',$1,'order_id',$2,'status','shipped','scope','dispatch_037')::text,false)", [ids.superAdmin, postOrder])
      const context = await one(db, "select public.ls_order_transition_context_037($1,'shipped'::public.ls_order_status) allowed", [postOrder])
      assert(context.allowed, 'Super admin dispatch context was rejected')
    }
    await expectError(() => db.query("select public.ls_operations_transition_037($1,'confirmed'::public.ls_order_status,null)", [postOrder]), /فقط برای عملیات/, 'Super admin Operations transition bypass')
    await asUser(db, ids.operations)
    const operationsNotes = await one(db, 'select count(*)::int n from public.ls_order_support_notes_037 where order_id=$1', [postOrder])
    assert(operationsNotes.n === 0, 'Operations gained direct access to internal support notes')
    await asService(db)
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ids.superAdmin])
    const metrics = await one(db, 'select public.ls_ai_metrics_047($1,7) metrics', [ids.superAdmin])
    const catalog = await one(db, 'select public.ls_ai_catalog_047($1) catalog', [ids.superAdmin])
    const agentCodes = catalog.catalog.agents.map(agent => agent.code)
    assert(metrics.metrics.days === 7 && agentCodes.length === 11 && agentCodes.includes('finance') && agentCodes.includes('quality_compliance'), 'Super admin must inherit administrator AI access')
    await asService(db)
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ids.outsider])
    await expectError(() => db.query('select public.ls_ai_metrics_047($1,7)', [ids.outsider]), /Administrator access required/, 'Unrelated account AI metrics bypass')
    await asUser(db, ids.outsider)
    const outsider = await one(db, 'select public.ls_is_admin() is_admin')
    assert(!outsider.is_admin, 'Unrelated account must not gain administrator access')
  })

  await check('customer cannot bypass delivery confirmation through transition context', async () => {
    const offer = await makeOffer(vendorA, ids.vendorA, 500000)
    const purchase = await checkoutSingle(offer, 'post_settlement')
    const order = (await childOf(db, purchase.id)).order_id
    await opsTransition(order, 'confirmed')
    await qcTransition(order, 'quality_check')
    await qcTransition(order, 'loading')
    await dispatch(order)
    await asUser(db, ids.customer)
    let blocked = false
    try {
      await db.exec(`begin;
        select set_config('sazeyar.order_transition_037', jsonb_build_object('actor','${ids.customer}','order_id','${order}','status','delivered','scope','customer_delivery_037')::text,true);
        select public.ls_update_order_status('${order}','delivered',null);
      commit;`)
    } catch {
      blocked = true
      await db.exec('rollback;')
    }
    assert(blocked, 'Customer must not bypass delivery confirmation with a forged context')
    await asOwner(db)
    const current = await one(db, 'select status::text status from public.ls_orders where id=$1', [order])
    assert(current.status === 'shipped', 'Customer context bypass must not deliver order')
  })

  const multiA = await makeOffer(vendorA, ids.vendorA, 700000)
  const multiB = await makeOffer(vendorB, ids.vendorB, 800000)
  let multiPurchaseId
  await check('multi checkout creates independent child orders and is idempotent', async () => {
    await asUser(db, ids.customer)
    const first = await one(db, "select public.ls_checkout_021(array[$1,$2]::uuid[],'direct_payment',null) as id", [multiB.offerId,multiA.offerId])
    multiPurchaseId = first.id
    const replay = await one(db, "select public.ls_checkout_021(array[$1,$2]::uuid[],'direct_payment',null) as id", [multiA.offerId,multiB.offerId])
    assert(first.id === replay.id, 'Checkout replay must be order-independent')
    const parts = await db.query('select order_id from public.ls_purchase_parts_021 where purchase_id=$1 order by order_id', [first.id])
    assert(parts.rows.length === 2, 'Two child orders required')
    const purchase = await one(db, 'select total_amount,offers from public.ls_purchases_021 where id=$1', [first.id])
    assert(Number(purchase.total_amount) === 1500000, 'Combined total must persist')
    await expectError(() => db.query("select public.ls_checkout_021(array[$1,$2]::uuid[],'proforma',null)", [multiA.offerId,multiB.offerId]), /payload mismatch/i, 'Checkout mismatch')
    await expectError(() => db.query("select public.ls_checkout_021(array[$1,$1]::uuid[],'direct_payment',null)", [multiA.offerId]), /Duplicate/, 'Duplicate offers')
  })
  await check('unpaid admin cancellation releases reserved inventory', async () => {
    await asOwner(db)
    const part = await one(db, 'select order_id from public.ls_purchase_parts_021 where purchase_id=$1 order by order_id limit 1', [multiPurchaseId])
    const holdsBefore = await one(db, 'select count(*)::int n from public.ls_order_holds where order_id=$1', [part.order_id])
    const paid = await one(db, 'select count(*)::int n from public.ls_payments where order_id=$1 and status in (\'confirmed\',\'refunded\')', [part.order_id])
    assert(holdsBefore.n > 0 && paid.n === 0, 'Unpaid cancellation fixture must have holds and no confirmed payment')
    await asUser(db, ids.admin)
    await db.query("select public.ls_update_order_status($1,'cancelled'::public.ls_order_status,'Cancelled before payment')", [part.order_id])
    await asOwner(db)
    const order = await one(db, 'select status::text status from public.ls_orders where id=$1', [part.order_id])
    const holdsAfter = await one(db, 'select count(*)::int n from public.ls_order_holds where order_id=$1', [part.order_id])
    assert(order.status === 'cancelled' && holdsAfter.n === 0, 'Unpaid cancellation must release all holds')
  })
  await check('multi checkout rejects same-vendor selection and single selection', async () => {
    const sameA = await makeOffer(vendorA, ids.vendorA, 600000)
    const sameB = await makeOffer(vendorA, ids.vendorA, 650000)
    await asUser(db, ids.customer)
    await expectError(() => db.query("select public.ls_checkout_021(array[$1,$2]::uuid[],'direct_payment',null)", [sameA.offerId,sameB.offerId]), /at least two vendors/, 'Same vendor checkout')
    const single = await makeOffer(vendorB, ids.vendorB, 450000)
    await expectError(() => db.query("select public.ls_checkout_021(array[$1]::uuid[],'direct_payment',null)", [single.offerId]), /Invalid selection/, 'Multi requires two')
  })

  await check('purchase visibility is scoped to buyer, related vendor and expert operations', async () => {
    await asUser(db, ids.vendorA)
    const related = await one(db, 'select count(*)::int n from public.ls_purchases_021 where id=$1', [expertPurchase.id])
    assert(related.n === 1, 'Related vendor must read purchase')
    await asUser(db, ids.vendorB)
    const unrelated = await one(db, 'select count(*)::int n from public.ls_purchases_021 where id=$1', [expertPurchase.id])
    assert(unrelated.n === 0, 'Unrelated vendor must not read purchase')
    await asUser(db, ids.operations)
    const expert = await one(db, 'select count(*)::int n from public.ls_purchases_021 where id=$1', [expertPurchase.id])
    const nonExpert = await one(db, 'select count(*)::int n from public.ls_purchases_021 where id=$1', [directPurchase.id])
    assert(expert.n === 1 && nonExpert.n === 0, 'Operations purchase visibility must be expert-only')
    await asUser(db, ids.customer)
    await expectError(() => db.query('update public.ls_purchases_021 set total_amount=1 where id=$1', [directPurchase.id]), /permission denied|row-level security/i, 'Client purchase update')
    const unchanged = await one(db, 'select total_amount from public.ls_purchases_021 where id=$1', [directPurchase.id])
    assert(Number(unchanged.total_amount) === 1000000, 'Client purchase update must be denied')
  })

  await check('draft quotes remain hidden from assigned vendors', async () => {
    const draftId = uuid()
    await asOwner(db)
    await db.query(`insert into public.ls_quotes(id,customer_id,status,notes) values ($1,$2,'draft','Private draft')`, [draftId,ids.customer])
    await db.query('insert into public.ls_quote_vendor_assignments(quote_id,vendor_id) values ($1,$2)', [draftId,vendorA])
    await asUser(db, ids.vendorA)
    const hidden = await one(db, 'select count(*)::int n from public.ls_quotes where id=$1', [draftId])
    assert(hidden.n === 0, 'Assigned vendor must not read draft quote')
  })

  const historicalOffer = await makeOffer(vendorA, ids.vendorA, 350000)
  let historicalItemId
  await check('assigned vendor retains submitted quote and item access', async () => {
    await asOwner(db)
    const item = await one(db, `insert into public.ls_quote_items(quote_id,product_id,requested_quantity,notes)
      values ($1,$2,1,'Historical request line') returning id`, [historicalOffer.quoteId,historicalOffer.productId])
    historicalItemId = item.id
    await asUser(db, ids.vendorA)
    const access = await one(db, `select
      (select count(*)::int from public.ls_quotes where id=$1) headers,
      (select count(*)::int from public.ls_quote_items where id=$2) items`,
      [historicalOffer.quoteId,historicalItemId])
    assert(access.headers === 1 && access.items === 1, 'Assigned vendor must read submitted quote and items')
    await asUser(db, ids.vendorB)
    const unrelated = await one(db, 'select count(*)::int n from public.ls_quotes where id=$1', [historicalOffer.quoteId])
    assert(unrelated.n === 0, 'Unassigned vendor must not read the quote')
  })
  await check('assigned vendor retains priced quote and item access', async () => {
    await asOwner(db)
    await db.query("update public.ls_quotes set status='priced' where id=$1", [historicalOffer.quoteId])
    await asUser(db, ids.vendorA)
    const access = await one(db, `select
      (select count(*)::int from public.ls_quotes where id=$1) headers,
      (select count(*)::int from public.ls_quote_items where id=$2) items`,
      [historicalOffer.quoteId,historicalItemId])
    assert(access.headers === 1 && access.items === 1, 'Assigned vendor must retain priced quote and items')
  })
  await check('assigned vendor retains accepted quote and item access', async () => {
    await asOwner(db)
    const item = await one(db, `insert into public.ls_quote_items(quote_id,product_id,requested_quantity,notes)
      values ($1,$2,1,'Accepted request line') returning id`, [directOffer.quoteId,directOffer.productId])
    await asUser(db, ids.vendorA)
    const access = await one(db, `select
      (select count(*)::int from public.ls_quotes where id=$1) headers,
      (select count(*)::int from public.ls_quote_items where id=$2) items`,
      [directOffer.quoteId,item.id])
    assert(access.headers === 1 && access.items === 1, 'Assigned vendor must retain accepted quote and items')
  })

  const structured = await structuredFixture(2)
  await check('structured RFQ persists mode, exact units, assignment and audit atomically', async () => {
    await asOwner(db)
    const quote = await one(db, `select q.request_mode,q.vendor_id,q.status::text status,
      (select count(*)::int from public.ls_quote_items where quote_id=q.id) lines,
      (select count(*)::int from public.ls_quote_vendor_assignments where quote_id=q.id) assignments,
      (select count(*)::int from public.ls_audit_logs where entity_id=q.id and action='rfq.structured_submitted') audits
      from public.ls_quotes q where id=$1`, [structured.quoteId])
    assert(quote.request_mode === 'structured' && quote.vendor_id === vendorA && quote.status === 'submitted', 'Structured header mismatch')
    assert(quote.lines === 2 && quote.assignments === 1 && quote.audits === 1, 'Structured lines, assignment or audit missing')
    assert(structured.items.every(item => item.requested_unit === 'kg' && Number(item.requested_quantity) > 0), 'Requested unit snapshot missing')
  })

  const structuredAcceptedOffer = await structuredOffer(structured)
  await check('structured offer preserves quote-item lineage and exact requested quantities', async () => {
    await asOwner(db)
    const rows = await db.query(`select oi.quote_item_id,oi.product_id,oi.quantity,oi.unit,qi.requested_quantity,qi.requested_unit
      from public.ls_quote_offer_items oi join public.ls_quote_items qi on qi.id=oi.quote_item_id
      where oi.offer_id=$1 order by qi.id`, [structuredAcceptedOffer.id])
    assert(rows.rows.length === 2 && rows.rows.every(row => row.quote_item_id && row.quantity === row.requested_quantity && row.unit === row.requested_unit), 'Offer lineage or exact quantities mismatch')
    const purchase = await checkoutSingle({ offerId: structuredAcceptedOffer.id }, 'direct_payment')
    const order = (await childOf(db, purchase.id)).order_id
    await asOwner(db)
    const orderLines = await db.query('select offer_item_id,quantity,unit from public.ls_order_items where order_id=$1', [order])
    assert(orderLines.rows.length === 2 && orderLines.rows.every(row => row.offer_item_id), 'Accepted order lost offer-item lineage')
  })

  const mismatched = await structuredFixture(2)
  await check('structured offers reject missing, extra, wrong-product, wrong-item, duplicate and quantity-mismatched lines atomically', async () => {
    const cases = [
      [{ omit: 0 }, /همه اقلام/],
      [{ extra: true }, /همه اقلام|تطبیق/],
      [{ lines: [{ product_id: mismatched.products[2] }] }, /تطبیق/],
      [{ lines: [{ quote_item_id: mismatched.items[1].id }] }, /تطبیق/],
      [{ quantities: ['999', mismatched.items[1].requested_quantity] }, /تطبیق/],
      [{ lines: [{ quote_item_id: null }] }, /شناسه قلم/]
    ]
    for (const [overrides, pattern] of cases) await expectError(() => structuredOffer(mismatched, overrides), pattern, 'Structured mismatch')
    await asOwner(db)
    const count = await one(db, 'select count(*)::int n from public.ls_quote_offers where quote_id=$1', [mismatched.quoteId])
    assert(count.n === 0, 'Rejected structured offers must roll back their draft rows')
  })

  const unitMismatch = await structuredFixture(1)
  await check('structured offer rejects a changed requested unit snapshot', async () => {
    await asOwner(db)
    await db.query("update public.ls_quote_items set requested_unit='piece' where quote_id=$1", [unitMismatch.quoteId])
    await expectError(() => structuredOffer(unitMismatch), /تطبیق ندارد/, 'Unit mismatch')
  })

  await check('structured RFQ rejects multiple vendors and rolls back partially valid lines', async () => {
    await asUser(db, ids.customer)
    await expectError(() => db.query('select public.ls_submit_structured_quote($1,array[$2,$3]::uuid[],$4::jsonb)',
      ['Project requirement\nشهر تحویل: Tehran', vendorA, vendorB, JSON.stringify([{ product_id: structured.products[0], quantity: '1' }])]), /دقیقاً یک فروشنده/, 'Multiple structured vendors')
    const before = await one(db, "select count(*)::int n from public.ls_quotes where customer_id=$1 and request_mode='structured'", [ids.customer])
    await expectError(() => db.query('select public.ls_submit_structured_quote($1,array[$2]::uuid[],$3::jsonb)',
      ['Project requirement\nشهر تحویل: Tehran', vendorA, JSON.stringify([
        { product_id: structured.products[0], quantity: '1' },
        { product_id: productQueues.get(vendorB)[0].id, quantity: '1' }
      ])]), /کالا برای این فروشنده معتبر نیست/, 'Atomic structured lines')
    const after = await one(db, "select count(*)::int n from public.ls_quotes where customer_id=$1 and request_mode='structured'", [ids.customer])
    assert(before.n === after.n, 'Partially valid structured request must not persist')
  })

  const corruptedAcceptance = await structuredFixture(1)
  const corruptedOffer = await structuredOffer(corruptedAcceptance)
  await check('checkout revalidates structured lines after post-submission corruption', async () => {
    await asOwner(db)
    await db.query('alter table public.ls_quote_offer_items disable trigger trg_ls_quote_offer_item_002b')
    await db.query("update public.ls_quote_offer_items set quantity=quantity+1 where offer_id=$1", [corruptedOffer.id])
    await db.query('alter table public.ls_quote_offer_items enable trigger trg_ls_quote_offer_item_002b')
    await asUser(db, ids.customer)
    await expectError(() => checkoutSingle({ offerId: corruptedOffer.id }, 'direct_payment'), /تطبیق ندارد/, 'Corrupted structured checkout')
    await asOwner(db)
    const counts = await one(db, `select
      (select count(*)::int from public.ls_orders where quote_id=$1) orders,
      (select count(*)::int from public.ls_purchases_021 where $2::uuid=any(offers)) purchases`,
      [corruptedAcceptance.quoteId, corruptedOffer.id])
    assert(counts.orders === 0 && counts.purchases === 0, 'Rejected checkout must not leave an order or purchase')
  })

  await check('legacy text RFQ ignores historical quote items and remains checkout compatible', async () => {
    await asUser(db, ids.admin)
    const product = await one(db, `select public.ls_create_stocked_product($1,'Legacy text product','Legacy specification','kg',1000000,10000) as id`, [vendorA])
    await asUser(db, ids.customer)
    const quote = await one(db, `select public.ls_submit_quote('Legacy text request\nشهر تحویل: Tehran',array[$1]::uuid[]) as id`, [vendorA])
    await asOwner(db)
    await db.query("insert into public.ls_quote_items(quote_id,product_id,requested_quantity,requested_unit) values($1,$2,99,'piece')", [quote.id,product.id])
    await asUser(db, ids.vendorA)
    const offer = await one(db, `select public.ls_submit_itemized_offer($1,$2,2,'Legacy offer',jsonb_build_array(jsonb_build_object('product_id',$3::uuid,'quantity',1,'unit_price',100000))) as id`, [quote.id,vendorA,product.id])
    const purchase = await checkoutSingle({ offerId: offer.id }, 'direct_payment')
    const order = (await childOf(db, purchase.id)).order_id
    await asOwner(db)
    const line = await one(db, 'select quantity,unit,offer_item_id from public.ls_order_items where order_id=$1', [order])
    assert(Number(line.quantity) === 1 && line.unit === 'kg' && line.offer_item_id, 'Legacy text behavior or lineage changed')
  })

  await check('structured RPC ACL and request-mode immutability are enforced', async () => {
    await asOwner(db)
    const acl = await one(db, `select
      has_function_privilege('authenticated','public.ls_submit_structured_quote(text,uuid[],jsonb)','EXECUTE') authenticated,
      has_function_privilege('anon','public.ls_submit_structured_quote(text,uuid[],jsonb)','EXECUTE') anon,
      has_function_privilege('authenticated','public.ls_validate_structured_offer_044(uuid)','EXECUTE') helper`)
    assert(acl.authenticated && !acl.anon && !acl.helper, 'Structured RPC privileges are not scoped')
    await asUser(db, ids.customer)
    const draft = await one(db, "insert into public.ls_quotes(customer_id,status,notes,request_mode) values($1,'draft','Private draft','text') returning id", [ids.customer])
    await expectError(() => db.query("update public.ls_quotes set request_mode='structured' where id=$1", [draft.id]), /Protected quote fields/, 'Request mode mutation')
  })

  await asUser(db, ids.admin)
  const webhookProduct = await one(db, `select public.ls_create_stocked_product($1,'Webhook shipment product','Webhook shipment specification','kg',1000000,10000) as id`, [vendorA])
  productQueues.get(vendorA).unshift({ id: webhookProduct.id, vendorId: vendorA, ownerId: ids.vendorA })
  const webhookShipmentOffer = await makeOffer(vendorA, ids.vendorA, 900000)
  const webhookShipmentPurchase = await checkoutSingle(webhookShipmentOffer, 'post_settlement')
  const webhookShipmentOrder = (await childOf(db, webhookShipmentPurchase.id)).order_id
  await opsTransition(webhookShipmentOrder, 'confirmed')
  await qcTransition(webhookShipmentOrder, 'quality_check')
  await qcTransition(webhookShipmentOrder, 'loading')
  await dispatch(webhookShipmentOrder)

  async function enqueueWebhook(provider, eventId, eventType, payload, hash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex')) {
    await asService(db)
    const row = await one(db, `select public.ls_webhook_enqueue_045($1,$2,$3,$4,$5::jsonb,now()) status`,
      [provider, eventId, eventType, hash, JSON.stringify(payload)])
    return row.status
  }
  async function claimWebhooks(worker = 'test-worker', limit = 10) {
    await asService(db)
    const result = await db.query('select * from public.ls_webhook_claim_045($1,$2,120)', [worker, limit])
    return result.rows
  }
  async function processClaimed(rows, worker = 'test-worker') {
    const results = []
    for (const row of rows) {
      await asService(db)
      results.push((await one(db, 'select public.ls_webhook_process_045($1,$2) result', [row.id, worker])).result)
    }
    return results
  }
  async function insertWebhookPayment(status = 'pending', amount = '123.45') {
    await asOwner(db)
    return one(db, `insert into public.ls_payments(order_id,customer_id,amount,currency,method,status,created_by,idempotency_key,confirmed_by,confirmed_at)
      values($1::uuid,$2::uuid,$3::numeric,'IRR','bank_transfer',$4::text::public.ls_payment_status,$5::uuid,$6::text,
        case when $4::text='confirmed' then $5::uuid else null end,case when $4::text='confirmed' then now() else null end) returning id`,
      [webhookShipmentOrder, ids.customer, amount, status, ids.admin, `webhook-${uuid()}`])
  }

  await check('webhook inbox and worker RPCs are server-only with RLS-denied client writes', async () => {
    await asOwner(db)
    const acl = await one(db, `select
      has_function_privilege('service_role','public.ls_webhook_enqueue_045(text,text,text,text,jsonb,timestamptz)','EXECUTE') service_enqueue,
      has_function_privilege('authenticated','public.ls_webhook_enqueue_045(text,text,text,text,jsonb,timestamptz)','EXECUTE') client_enqueue,
      has_function_privilege('authenticated','public.ls_webhook_claim_045(text,integer,integer)','EXECUTE') client_claim,
      has_table_privilege('authenticated','public.ls_webhook_inbox_045','SELECT') client_select,
      has_table_privilege('authenticated','public.ls_webhook_inbox_045','INSERT') client_insert`)
    assert(acl.service_enqueue && !acl.client_enqueue && !acl.client_claim && !acl.client_select && !acl.client_insert, 'Webhook ACL is not server-only')
    await asUser(db, ids.admin)
    await expectError(() => db.query("select public.ls_webhook_enqueue_045('logistics',$1,'shipment.delivered',$2,'{}'::jsonb,now())", [uuid(), 'a'.repeat(64)]), /permission denied|server role/, 'Admin webhook enqueue')
    await expectError(() => db.query('select * from public.ls_webhook_inbox_045'), /permission denied/, 'Client inbox read')
    await expectError(() => db.query("insert into public.ls_webhook_inbox_045(provider,event_id,event_type,payload_hash,payload,occurred_at) values('logistics',$1,'shipment.delivered',$2,'{}',now())", [uuid(), 'a'.repeat(64)]), /permission denied/, 'Client inbox write')
  })

  await check('webhook enqueue is idempotent and detects same-id payload conflicts', async () => {
    const eventId = `dedupe-${uuid()}`
    const payload = { id: eventId, type: 'shipment.accepted', data: { shipment_id: uuid() } }
    const hash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex')
    assert(await enqueueWebhook('logistics', eventId, 'shipment.accepted', payload, hash) === 'accepted', 'First event was not accepted')
    assert(await enqueueWebhook('logistics', eventId, 'shipment.accepted', payload, hash) === 'duplicate', 'Exact replay was not deduplicated')
    assert(await enqueueWebhook('logistics', eventId, 'shipment.accepted', payload, 'b'.repeat(64)) === 'conflict', 'Payload conflict was not detected')
    await asOwner(db)
    const row = await one(db, 'select status,attempts from public.ls_webhook_inbox_045 where provider=$1 and event_id=$2', ['logistics', eventId])
    assert(row.status === 'conflict' && row.attempts === 0, 'Conflicting event must be terminal and unprocessed')
    await expectError(() => enqueueWebhook('payment', `wrong-${uuid()}`, 'shipment.delivered', {}), /does not belong/, 'Cross-provider event type')
  })

  await check('carrier delivery callback records evidence without delivering order or shipment', async () => {
    await asOwner(db)
    const shipment = await one(db, 'select id,status from public.ls_shipments where order_id=$1', [webhookShipmentOrder])
    assert(shipment, 'Expected a managed shipment from the dispatched fixture')
    const before = await one(db, 'select status::text status from public.ls_orders where id=$1', [webhookShipmentOrder])
    const eventId = `delivery-${uuid()}`
    const payload = { id: eventId, type: 'shipment.delivered', data: { shipment_id: shipment.id } }
    await enqueueWebhook('logistics', eventId, 'shipment.delivered', payload)
    const result = await processClaimed(await claimWebhooks())
    assert(result.some(row => row.status === 'processed' && row.result.order_status_unchanged === true && row.result.delivery_confirmed === false), 'Delivery callback was not safely observational')
    await asOwner(db)
    const after = await one(db, `select o.status::text status,s.status shipment_status,
      (select count(*)::int from public.ls_shipment_events where shipment_id=s.id and event_type='carrier_shipment_delivered_observation') observations,
      (select count(*)::int from public.ls_delivery_confirmations_037 where order_id=o.id) confirmations
      from public.ls_orders o join public.ls_shipments s on s.order_id=o.id where o.id=$1`, [webhookShipmentOrder])
    assert(before.status === after.status && after.shipment_status === shipment.status, 'Carrier callback changed canonical fulfillment state')
    assert(after.observations === 1 && after.confirmations === 0, `Carrier evidence or buyer-confirmation boundary is wrong: ${JSON.stringify({before,after,shipment,result})}`)
    assert(await enqueueWebhook('logistics', eventId, 'shipment.delivered', payload) === 'duplicate', 'Delivery replay was not deduplicated')
    const replay = await processClaimed(await claimWebhooks())
    assert(replay.length === 0, 'Duplicate delivery event was reclaimed')
    await asOwner(db)
    const count = await one(db, "select count(*)::int n from public.ls_shipment_events where shipment_id=$1 and event_type='carrier_shipment_delivered_observation'", [shipment.id])
    assert(count.n === 1, 'Duplicate delivery callback duplicated evidence')
  })

  await check('payment success and refund callbacks require finance review and never confirm or refund', async () => {
    const payment = await insertWebhookPayment()
    const providerPaymentId = `provider-payment-${payment.id}`
    for (const type of ['payment.succeeded', 'payment.refunded']) {
      const eventId = `${type}-${uuid()}`
      const payload = { id: eventId, type, data: { payment_id: payment.id, provider_payment_id: providerPaymentId, amount: '123.45', currency: 'IRR' } }
      await enqueueWebhook('payment', eventId, type, payload)
    }
    const results = await processClaimed(await claimWebhooks())
    assert(results.length === 2 && results.every(row => row.status === 'processed' && row.result.finance_review_required === true), `Payment callbacks did not remain review evidence: ${JSON.stringify(results)}`)
    await asOwner(db)
    const row = await one(db, `select p.status::text status,p.confirmed_by,p.confirmed_at,
      (select count(*)::int from public.ls_webhook_payment_evidence_045 where payment_id=p.id) evidence,
      (select count(*)::int from public.ls_finance_events where order_id=p.order_id) ledger_events,
      (select count(*)::int from public.ls_refunds where payment_id=p.id) refunds
      from public.ls_payments p where p.id=$1`, [payment.id])
    assert(row.status === 'pending' && row.confirmed_by === null && row.confirmed_at === null, 'Provider callback confirmed a payment')
    assert(row.evidence === 2 && row.ledger_events === 0 && row.refunds === 0, 'Provider callback wrote financial effects')
    const other = await insertWebhookPayment()
    const conflictId = `link-conflict-${uuid()}`
    await enqueueWebhook('payment', conflictId, 'payment.succeeded', { id: conflictId, type: 'payment.succeeded', data: { payment_id: other.id, provider_payment_id: providerPaymentId } })
    await asOwner(db)
    const conflictEvent = (await one(db, 'select id from public.ls_webhook_inbox_045 where provider=$1 and event_id=$2', ['payment', conflictId])).id
    const claimed = (await claimWebhooks()).find(row => row.id === conflictEvent)
    const conflictResult = await processClaimed(claimed ? [claimed] : [])
    assert(conflictResult[0]?.status === 'retry_scheduled', 'Provider-payment link conflict was not retry-guarded')
    await asOwner(db)
    const otherState = await one(db, 'select status::text status from public.ls_payments where id=$1', [other.id])
    assert(otherState.status === 'pending', 'Conflicting provider link changed another payment')
  })

  await check('payment failure only downgrades pending payments and preserves confirmed state', async () => {
    const pending = await insertWebhookPayment('pending', '10.00')
    const confirmed = await insertWebhookPayment('confirmed', '20.00')
    for (const payment of [pending, confirmed]) {
      const eventId = `failed-${payment.id}-${uuid()}`
      await enqueueWebhook('payment', eventId, 'payment.failed', { id: eventId, type: 'payment.failed', data: { payment_id: payment.id, provider_payment_id: `provider-${eventId}` } })
    }
    const results = await processClaimed(await claimWebhooks())
    assert(results.length === 2 && results.every(row => row.status === 'processed'), 'Payment failure events were not processed')
    await asOwner(db)
    const rows = await db.query('select id,status::text status from public.ls_payments where id=any($1::uuid[])', [[pending.id, confirmed.id]])
    assert(rows.rows.find(row => row.id === pending.id).status === 'failed', 'Pending payment was not marked failed')
    assert(rows.rows.find(row => row.id === confirmed.id).status === 'confirmed', 'Confirmed payment was downgraded by a late failure')
  })

  await check('webhook leases retry with backoff and dead-letter after eight attempts', async () => {
    const eventId = `retry-${uuid()}`
    const payload = { id: eventId, type: 'shipment.accepted', data: { shipment_id: uuid() } }
    await enqueueWebhook('logistics', eventId, 'shipment.accepted', payload)
    const first = await claimWebhooks('worker-a')
    await asService(db)
    await expectError(() => db.query("select public.ls_webhook_process_045($1,'worker-b')", [first[0].id]), /not owned/, 'Webhook lease ownership')
    const firstResult = await processClaimed(first, 'worker-a')
    assert(firstResult[0].status === 'retry_scheduled', 'Invalid shipment event was not retried')
    for (let attempt = 2; attempt <= 8; attempt += 1) {
      await asOwner(db)
      await db.query("update public.ls_webhook_inbox_045 set next_attempt_at=now()-interval '1 second' where id=$1", [first[0].id])
      const rows = await claimWebhooks('worker-a')
      const result = await processClaimed(rows, 'worker-a')
      assert(result[0].status === (attempt === 8 ? 'dead_letter' : 'retry_scheduled'), `Unexpected retry status at attempt ${attempt}`)
    }
    await asOwner(db)
    const row = await one(db, 'select status,attempts,last_error from public.ls_webhook_inbox_045 where id=$1', [first[0].id])
    assert(row.status === 'dead' && row.attempts === 8 && row.last_error === 'Shipment not found', 'Dead-letter state or sanitized error is wrong')
    assert((await claimWebhooks()).length === 0, 'Dead-lettered event was reclaimed')
    await asOwner(db)
    const audits = await one(db, "select count(*)::int n from public.ls_audit_logs where entity_id=$1 and action='integration.webhook_retry_scheduled'", [first[0].id])
    assert(audits.n === 8, 'Retry attempts are not audited')
  })

  let workspaceTaskId
  let workspaceContentId
  let workspacePaymentId

  await check('workspace RPCs are scoped and cannot escalate a global role', async () => {
    await asOwner(db)
    const acl = await one(db, `select
      has_function_privilege('authenticated','public.ls_workspace_grant_046(uuid,text,text,timestamptz,text)','EXECUTE') grant_rpc,
      has_function_privilege('authenticated','public.ls_workspace_can_046(uuid,text,text)','EXECUTE') can_rpc,
      has_table_privilege('authenticated','public.ls_workspace_tasks_046','SELECT') task_select,
      has_table_privilege('authenticated','public.ls_workspace_tasks_046','INSERT') task_insert,
      has_table_privilege('authenticated','public.ls_workspace_grants_046','UPDATE') grant_update`)
    assert(acl.grant_rpc && acl.can_rpc && acl.task_select && !acl.task_insert && !acl.grant_update, 'Workspace ACL exposes direct mutation or hides required reads')
    await asUser(db, ids.staff)
    const before = await db.query('select * from public.ls_my_workspaces_046()')
    assert(before.rows.length === 0, 'Ungranted staff received a workspace')
    await expectError(() => db.query("select public.ls_workspace_grant_046($1,'business','approve')", [ids.staff]), /administrator/, 'Self escalation')
    await expectError(() => db.query("select public.ls_workspace_dashboard_046('business')"), /permission required/, 'Ungranted dashboard')
    await expectError(() => db.query("insert into public.ls_workspace_tasks_046(workspace,title,created_by) values('business','Direct write', $1)", [ids.staff]), /permission denied/, 'Direct task write')
    const profile = await one(db, 'select role::text role from public.ls_profiles where id=$1', [ids.staff])
    assert(profile.role === 'customer', 'Workspace access changed the global role')
  })

  await check('admin grants expire, remain audited and expose real scoped workspace feeds', async () => {
    await asUser(db, ids.admin)
    const capabilities = [
      ['business','operate'],['accounting','view'],['credit','view'],['procurement','view'],
      ['catalog','view'],['logistics','view'],['support','view'],['content_seo','operate']
    ]
    for (const [workspace, capability] of capabilities) {
      await db.query("select public.ls_workspace_grant_046($1,$2,$3,case when $2='accounting' then now()+interval '1 day' else null end,$4)",
        [ids.staff, workspace, capability, `Test grant for ${workspace}`])
    }
    await asUser(db, ids.staff)
    const grants = await db.query('select * from public.ls_my_workspaces_046()')
    assert(grants.rows.length === 8, 'Admin grants did not create eight active workspaces')
    for (const workspace of capabilities.map(row => row[0])) {
      const dashboard = await one(db, 'select public.ls_workspace_dashboard_046($1,20,0) dashboard', [workspace])
      assert(Array.isArray(dashboard.dashboard.items) && Number(dashboard.dashboard.total) >= 0, `Invalid dashboard for ${workspace}`)
      assert(dashboard.dashboard.tasks && Number.isFinite(Date.parse(dashboard.dashboard.generated_at)), `Missing task metrics for ${workspace}`)
    }
    const business = await one(db, "select public.ls_workspace_dashboard_046('business') dashboard")
    assert(Number(business.dashboard.total) > 0 && business.dashboard.items.every(item => item.kind === 'order'), 'Business workspace did not return real orders')
    const accounting = await one(db, "select public.ls_workspace_dashboard_046('accounting') dashboard")
    assert(Number(accounting.dashboard.total) > 0 && accounting.dashboard.items.some(item => item.kind === 'payment'), 'Accounting workspace did not return real payments')
    const logistics = await one(db, "select public.ls_workspace_dashboard_046('logistics') dashboard")
    assert(Number(logistics.dashboard.total) > 0 && logistics.dashboard.items.every(item => item.kind === 'shipment'), 'Logistics workspace did not return real shipments')
    await asOwner(db)
    await db.query("update public.ls_workspace_grants_046 set expires_at=now()-interval '1 minute', granted_at=now()-interval '2 minutes' where user_id=$1 and workspace='accounting'", [ids.staff])
    await asUser(db, ids.staff)
    const active = await db.query('select * from public.ls_my_workspaces_046()')
    assert(active.rows.length === 7 && !active.rows.some(row => row.code === 'accounting'), 'Expired grant remained active')
    await expectError(() => db.query("select public.ls_workspace_dashboard_046('accounting')"), /permission required/, 'Expired dashboard grant')
    await asOwner(db)
    const audits = await one(db, "select count(*)::int n from public.ls_audit_logs where actor_id=$1 and action='workspace.grant_assigned'", [ids.admin])
    assert(audits.n === 8, 'Workspace grants were not all audited')
  })

  await check('workspace tasks are real, scoped, auditable and revocable', async () => {
    await asUser(db, ids.staff)
    const assigneeAccess = await one(db, "select public.ls_workspace_can_046($1,'business','operate') allowed", [ids.staff])
    assert(assigneeAccess.allowed, 'Business operate grant did not permit task assignment')
    workspaceTaskId = (await one(db, `select public.ls_workspace_task_create_046(
      'business','بررسی سفارش‌های عقب‌افتاده','پیگیری واقعی صف سفارش‌ها','high',$1::uuid,now()+interval '2 days','order',$2::uuid) as id`,
      [ids.staff, webhookShipmentOrder])).id
    await db.query("select public.ls_workspace_task_update_046($1,'in_progress','urgent',$2::uuid,false,null,false,'شروع پیگیری')", [workspaceTaskId, ids.staff])
    await db.query("select public.ls_workspace_task_update_046($1,'done','urgent',$2::uuid,false,null,false,'پیگیری ثبت شد')", [workspaceTaskId, ids.staff])
    const task = await one(db, 'select status,priority,assigned_to from public.ls_workspace_tasks_046 where id=$1', [workspaceTaskId])
    assert(task.status === 'done' && task.priority === 'urgent' && task.assigned_to === ids.staff, 'Task lifecycle did not persist')
    await asUser(db, ids.outsider)
    const hidden = await one(db, 'select count(*)::int n from public.ls_workspace_tasks_046 where id=$1', [workspaceTaskId])
    assert(hidden.n === 0, 'Unrelated user read a workspace task')
    await expectError(() => db.query("select public.ls_workspace_task_update_046($1,'open')", [workspaceTaskId]), /permission required/, 'Cross-workspace task update')
    await asUser(db, ids.admin)
    await db.query("select public.ls_workspace_revoke_046($1,'business','پایان دسترسی آزمون')", [ids.staff])
    await asUser(db, ids.staff)
    await expectError(() => db.query("select public.ls_workspace_dashboard_046('business')"), /permission required/, 'Revoked dashboard grant')
    const revoked = await one(db, 'select count(*)::int n from public.ls_workspace_tasks_046 where id=$1', [workspaceTaskId])
    assert(revoked.n === 0, 'Revoked user retained task visibility')
    await asOwner(db)
    const preserved = await one(db, 'select count(*)::int n from public.ls_workspace_tasks_046 where id=$1', [workspaceTaskId])
    const audits = await one(db, "select count(*)::int n from public.ls_audit_logs where entity_id=$1 and action like 'workspace.task_%'", [workspaceTaskId])
    const revocation = await one(db, "select count(*)::int n from public.ls_audit_logs where entity_id=$1 and action='workspace.grant_revoked'", [ids.staff])
    assert(preserved.n === 1 && audits.n === 3 && revocation.n === 1, 'Task history or revocation audit was lost')
  })

  await check('accounting and logistics workspaces do not gain finance or fulfillment authority', async () => {
    await asOwner(db)
    workspacePaymentId = (await one(db, `insert into public.ls_payments(order_id,customer_id,amount,currency,method,status,created_by,idempotency_key)
      values($1::uuid,$2::uuid,55.00,'IRR','bank_transfer','pending',$3::uuid,$4) returning id`,
      [webhookShipmentOrder, ids.customer, ids.admin, `workspace-payment-${uuid()}`])).id
    await asUser(db, ids.staff)
    await expectError(() => db.query('select public.ls_finance_confirm_payment($1)', [workspacePaymentId]), /Admin only|مدیر|مجاز/, 'Workspace payment confirmation')
    await expectError(() => db.query("select public.ls_operations_dispatch_037($1,'Tehran','Test address 10','Recipient','09120000000','Freight',0,null,null)", [webhookShipmentOrder]), /عملیات|مجاز/, 'Workspace dispatch')
    await asOwner(db)
    const payment = await one(db, 'select status::text status,confirmed_by from public.ls_payments where id=$1', [workspacePaymentId])
    const order = await one(db, 'select status::text status from public.ls_orders where id=$1', [webhookShipmentOrder])
    assert(payment.status === 'pending' && payment.confirmed_by === null, 'Workspace accounting confirmed a payment')
    assert(order.status === 'shipped', 'Workspace logistics changed fulfillment state')
  })

  await check('content publication requires approval and human translation review', async () => {
    await asUser(db, ids.staff)
    workspaceContentId = (await one(db, `select public.ls_workspace_content_create_046(
      'ar','page','عنوان تجاری آزمون','commercial-test','متن تجاری مفصل برای آزمون گردش کار بازبینی محتوا','عنوان سئو آزمون','توضیح سئو تجاری برای بازبینی انسانی محتوا','fa') as id`)).id
    await db.query('select public.ls_workspace_content_submit_046($1)', [workspaceContentId])
    await expectError(() => db.query("select public.ls_workspace_content_review_046($1,'approve','بازبینی بدون اختیار',false)", [workspaceContentId]), /approval permission/, 'Operate user reviewed content')
    await asUser(db, ids.admin)
    await db.query("select public.ls_workspace_grant_046($1,'content_seo','approve')", [ids.staff])
    await asUser(db, ids.staff)
    await expectError(() => db.query("select public.ls_workspace_content_review_046($1,'approve','ترجمه تجاری بازبینی نشده است',false)", [workspaceContentId]), /Human review/, 'Unreviewed translation approval')
    await db.query("select public.ls_workspace_content_review_046($1,'reject','نیاز به بازبینی اصطلاحات تجاری',false)", [workspaceContentId])
    await db.query('select public.ls_workspace_content_submit_046($1)', [workspaceContentId])
    await db.query("select public.ls_workspace_content_review_046($1,'approve','اصطلاحات تجاری توسط بازبین انسانی تأیید شد',true)", [workspaceContentId])
    await db.query('select public.ls_workspace_content_publish_046($1)', [workspaceContentId])
    const content = await one(db, 'select status,locale,translation_reviewed,reviewed_by,published_by from public.ls_workspace_content_046 where id=$1', [workspaceContentId])
    assert(content.status === 'published' && content.locale === 'ar' && content.translation_reviewed, 'Approved translated content did not publish')
    assert(content.reviewed_by === ids.staff && content.published_by === ids.staff, 'Content review or publication actor was not recorded')
    await asOwner(db)
    const audits = await one(db, "select count(*)::int n from public.ls_audit_logs where entity_id=$1 and action like 'workspace.content_%'", [workspaceContentId])
    assert(audits.n === 6, 'Content workflow audit is incomplete')
  })

  const profilelessId = uuid()
  await asOwner(db)
  await db.query(`insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,'{}'::jsonb)`,
    [profilelessId,`profileless-${profilelessId}@example.test`])
  await db.query('delete from public.ls_profiles where id=$1', [profilelessId])
  const profilelessTransitionOffer = await makeOffer(vendorB, ids.vendorB, 360000)
  const profilelessTransitionPurchase = await checkoutSingle(profilelessTransitionOffer, 'post_settlement')
  const profilelessTransitionOrder = (await childOf(db, profilelessTransitionPurchase.id)).order_id
  await opsTransition(profilelessTransitionOrder, 'confirmed')
  await check('profileless account cannot use operations or QC transition RPC', async () => {
    await asUser(db, profilelessId)
    await expectError(() => db.query("select public.ls_operations_transition_037($1,'quality_check'::public.ls_order_status,'Forged role')",
      [profilelessTransitionOrder]), /عملیات|کنترل کیفیت/, 'Profileless transition')
    await asOwner(db)
    const order = await one(db, 'select status::text status from public.ls_orders where id=$1', [profilelessTransitionOrder])
    assert(order.status === 'confirmed', 'Profileless transition must not change order status')
  })

  const profilelessDispatchOffer = await makeOffer(vendorB, ids.vendorB, 370000)
  const profilelessDispatchPurchase = await checkoutSingle(profilelessDispatchOffer, 'post_settlement')
  const profilelessDispatchOrder = (await childOf(db, profilelessDispatchPurchase.id)).order_id
  await opsTransition(profilelessDispatchOrder, 'confirmed')
  await qcTransition(profilelessDispatchOrder, 'quality_check')
  await qcTransition(profilelessDispatchOrder, 'loading')
  await check('profileless account cannot use operations dispatch RPC', async () => {
    await asUser(db, profilelessId)
    await expectError(() => db.query(`select public.ls_operations_dispatch_037(
      $1,'Tehran','Test address 10','Recipient','09120000000','Freight',0,null,null)`,
      [profilelessDispatchOrder]), /عملیات|مدیر/, 'Profileless dispatch')
    await asOwner(db)
    const order = await one(db, 'select status::text status from public.ls_orders where id=$1', [profilelessDispatchOrder])
    const shipments = await one(db, 'select count(*)::int n from public.ls_shipments where order_id=$1', [profilelessDispatchOrder])
    assert(order.status === 'loading' && shipments.n === 0, 'Profileless dispatch must not ship order')
  })

  let disabledBranchId
  await check('disabled multi-company blocks branch assignment before order access', async () => {
    await asOwner(db)
    const company = await one(db, `insert into public.ls_companies(owner_id,name) values ($1,'Company') returning id`, [ids.customer])
    const branch = await one(db, `insert into public.ls_branches(company_id,name) values ($1,'Branch') returning id`, [company.id])
    disabledBranchId = branch.id
    await asUser(db, ids.customer)
    await expectError(() => db.query('select public.ls_assign_order_branch($1,$2)', [postOrder,branch.id]), /disabled/, 'Disabled branch assignment')
  })
  await check('disabled multi-company hides existing branch-linked orders', async () => {
    await asOwner(db)
    await db.query('insert into public.ls_branch_members(branch_id,user_id,is_manager) values ($1,$2,true)',
      [disabledBranchId,ids.outsider])
    await db.query('update public.ls_orders set branch_id=$1 where id=$2', [disabledBranchId,postOrder])
    await asUser(db, ids.outsider)
    const visible = await one(db, 'select count(*)::int n from public.ls_orders where id=$1', [postOrder])
    assert(visible.n === 0, 'Branch manager must not see linked orders while multi-company is disabled')
  })

  async function aiConversation(userId, agent = 'buyer', title = 'AI conversation') {
    await asService(db)
    return (await one(db, 'select public.ls_ai_conversation_create_047($1,$2,$3) as conversation', [userId, agent, title])).conversation
  }
  async function aiRun(userId, conversationId, agent = 'buyer', message = 'بررسی کاتالوگ و قیمت ثبت‌شده', key = `ai-test-${uuid()}`) {
    await asService(db)
    return (await one(db, 'select public.ls_ai_run_create_047($1,$2,$3,$4,$5) as created', [userId, conversationId, agent, message, key])).created
  }
  function aiOutput(agent = 'buyer', overrides = {}) {
    return {
      schema_version: '1.0', agent, locale: 'fa', grounding: 'general',
      summary: 'خلاصهٔ پاسخ آزمون', answer: 'پاسخ ساختگی فقط برای آزمون قرارداد.', confidence: 0.5,
      citations: [], actions: [], handoff: null, ...overrides
    }
  }
  async function aiComplete(runId, worker = 'ai-worker', overrides = {}) {
    await asService(db)
    await db.query("select public.ls_ai_run_claim_047($1,$2,120)", [runId, worker])
    return one(db, `select public.ls_ai_run_complete_047(
      $1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7,$8,$9,$10,$11
    ) as completed`, [
      runId, worker, overrides.status || 'completed', JSON.stringify(overrides.output || aiOutput()),
      JSON.stringify(overrides.citations || []), JSON.stringify(overrides.toolCalls || []),
      overrides.inputTokens || 0, overrides.outputTokens || 0, overrides.cost || 0,
      overrides.latencyMs ?? 25, overrides.error || null
    ])
  }

  await check('AI tables and orchestration RPCs are server-only with scoped agent access', async () => {
    await asOwner(db)
    const acl = await one(db, `select
      has_table_privilege('authenticated','public.ls_ai_runs_047','SELECT') run_select,
      has_table_privilege('authenticated','public.ls_ai_runs_047','INSERT') run_insert,
      has_table_privilege('authenticated','public.ls_ai_approvals_047','UPDATE') approval_update,
      has_table_privilege('authenticated','public.ls_ai_documents_047','INSERT') document_insert,
      has_function_privilege('authenticated','public.ls_ai_run_create_047(uuid,uuid,text,text,text,text)','EXECUTE') create_rpc,
      has_function_privilege('service_role','public.ls_ai_run_create_047(uuid,uuid,text,text,text,text)','EXECUTE') service_rpc`)
    assert(!acl.run_select && !acl.run_insert && !acl.approval_update && !acl.document_insert && !acl.create_rpc && acl.service_rpc, 'AI ACL exposes client mutation or run access')
    await asUser(db, ids.customer)
    await expectError(() => db.query('select public.ls_ai_catalog_047($1)', [ids.customer]), /permission denied/, 'Client AI catalog RPC')
    await asService(db)
    const customer = (await one(db, 'select public.ls_ai_catalog_047($1) catalog', [ids.customer])).catalog
    const vendor = (await one(db, 'select public.ls_ai_catalog_047($1) catalog', [ids.vendorA])).catalog
    const admin = (await one(db, 'select public.ls_ai_catalog_047($1) catalog', [ids.admin])).catalog
    assert(customer.agents.length === 3 && customer.agents.every(agent => ['orchestrator','buyer','market_intelligence'].includes(agent.code)), 'Buyer agent catalog is not scoped')
    assert(vendor.agents.some(agent => agent.code === 'seller') && !vendor.agents.some(agent => agent.code === 'finance'), 'Vendor agent access is incorrect')
    assert(admin.agents.length === 11 && admin.policy.financial_actions === false && admin.policy.fulfillment_actions === false, 'Admin catalog or sensitive-action policy is incorrect')
    await expectError(() => db.query('select public.ls_ai_conversation_create_047($1,$2)', [ids.customer, 'finance']), /Agent access denied/, 'Buyer finance agent escalation')
    await expectError(() => db.query('select public.ls_ai_catalog_047($1)', [profilelessId]), /User profile not found/, 'Profileless AI access')
  })

  await check('AI conversation ownership, idempotency conflicts and worker leases are enforced', async () => {
    const conversation = await aiConversation(ids.customer)
    const created = await aiRun(ids.customer, conversation.id)
    assert(!created.replay && created.run.status === 'queued' && created.run.model.name === 'local-contract-v1', 'AI run was not created with registry metadata')
    const replay = await aiRun(ids.customer, conversation.id, 'buyer', 'بررسی کاتالوگ و قیمت ثبت‌شده', created.run.idempotency_key)
    assert(replay.replay && replay.run.id === created.run.id, 'AI idempotency replay created another run')
    await expectError(() => aiRun(ids.customer, conversation.id, 'buyer', 'پیام متفاوت با کلید تکراری', created.run.idempotency_key), /Idempotency payload conflict/, 'AI idempotency mismatch')
    await asService(db)
    await expectError(() => db.query('select public.ls_ai_conversation_detail_047($1,$2)', [ids.outsider, conversation.id]), /Conversation not found/, 'Cross-user conversation read')
    await expectError(() => db.query('select public.ls_ai_run_get_047($1,$2)', [ids.outsider, created.run.id]), /Run not found/, 'Cross-user run read')
    const claimed = await one(db, "select public.ls_ai_run_claim_047($1,'worker-a',120) claimed", [created.run.id])
    assert(claimed.claimed.run.status === 'running' && claimed.claimed.run.attempts === 1, 'AI run was not claimed')
    const concurrent = await one(db, "select public.ls_ai_run_claim_047($1,'worker-b',120) claimed", [created.run.id])
    assert(concurrent.claimed === null, 'Concurrent worker claimed a live lease')
    await expectError(() => aiComplete(created.run.id, 'worker-b'), /worker lease/, 'Wrong worker completed a run')
    const completed = await aiComplete(created.run.id, 'worker-a', { inputTokens: 20, outputTokens: 10 })
    assert(completed.completed.run.status === 'completed' && completed.completed.run.usage.input_tokens === 20 && completed.completed.run.usage.output_tokens === 10, 'Run completion or usage shape is invalid')
    const completionReplay = await aiComplete(created.run.id, 'worker-a', { inputTokens: 999 })
    assert(completionReplay.completed.replay === true && completionReplay.completed.run.input_tokens === 20, 'Terminal run completion was not idempotent')
    const leaseConversation = await aiConversation(ids.customer, 'buyer', 'Expired lease test')
    const leased = await aiRun(ids.customer, leaseConversation.id)
    await asService(db)
    await db.query("select public.ls_ai_run_claim_047($1,'worker-a',30)", [leased.run.id])
    await asOwner(db)
    await db.query("update public.ls_ai_runs_047 set lease_until=now()-interval '1 minute' where id=$1", [leased.run.id])
    await asService(db)
    const reclaimed = await one(db, "select public.ls_ai_run_claim_047($1,'worker-b',120) claimed", [leased.run.id])
    assert(reclaimed.claimed?.run.worker === 'worker-b' && reclaimed.claimed.run.attempts === 2, 'Expired run lease was not reclaimable')
    await aiComplete(leased.run.id, 'worker-b')
    await asOwner(db)
    const messages = await one(db, 'select count(*)::int n from public.ls_ai_messages_047 where conversation_id=$1', [conversation.id])
    const audits = await one(db, "select count(*)::int n from public.ls_audit_logs where entity_id=$1 and action like 'ai.run_%'", [created.run.id])
    assert(messages.n === 2 && audits.n === 3, 'AI messages or run audit history are incomplete')
  })

  await check('AI daily run, token and cost budgets fail closed', async () => {
    const conversation = await aiConversation(ids.outsider, 'buyer', 'Budget test')
    await asOwner(db)
    await db.query(`insert into public.ls_ai_budgets_047(user_id,max_runs,max_tokens,max_cost)
      values($1,2,1000,0.5) on conflict(user_id,budget_date) do update set max_runs=2,max_tokens=1000,max_cost=0.5,used_runs=0,used_tokens=0,used_cost=0`, [ids.outsider])
    const first = await aiRun(ids.outsider, conversation.id)
    await aiComplete(first.run.id, 'ai-worker', { inputTokens: 300, outputTokens: 100, cost: 0.4 })
    const second = await aiRun(ids.outsider, conversation.id)
    await expectError(() => aiComplete(second.run.id, 'ai-worker', { inputTokens: 400, outputTokens: 300, cost: 0.1 }), /token budget/, 'Daily token budget bypass')
    await expectError(() => aiComplete(second.run.id, 'ai-worker', { inputTokens: 300, outputTokens: 300, cost: 0.2 }), /cost budget/, 'Daily cost budget bypass')
    await aiComplete(second.run.id, 'ai-worker', { inputTokens: 300, outputTokens: 300, cost: 0.1 })
    await expectError(() => aiRun(ids.outsider, conversation.id), /run budget/, 'Daily run budget bypass')
    await asOwner(db)
    const budget = await one(db, 'select used_runs,used_tokens,used_cost from public.ls_ai_budgets_047 where user_id=$1 and budget_date=current_date', [ids.outsider])
    assert(budget.used_runs === 2 && budget.used_tokens === 1000 && Number(budget.used_cost) === 0.5, 'AI budget counters are incorrect')
  })

  await check('RAG retrieval honors private and authenticated visibility and ingestion permission', async () => {
    const privateChunks = JSON.stringify([{ text: 'فولاد اینوکس نسخه اختصاصی آزمون با موجودی ثبت‌شده و قیمت واقعی.', embedding: null }])
    await asService(db)
    const privateDocument = (await one(db, `select public.ls_ai_ingest_document_047(
      $1,'manual','private-ai-policy','سیاست خصوصی آزمون',$2,$3::jsonb,'fa','private') document`,
      [ids.customer, 'این سند ساختگی آزمون است و فقط برای مالک خود قابل بازیابی خواهد بود. متن فنی فولاد اینوکس نسخه اختصاصی آزمون با موجودی ثبت‌شده و قیمت واقعی ذکر می‌شود.', privateChunks])).document
    const own = await db.query("select * from public.ls_ai_retrieve_047($1,'اینوکس اختصاصی',6)", [ids.customer])
    const hidden = await db.query("select * from public.ls_ai_retrieve_047($1,'اینوکس اختصاصی',6)", [ids.outsider])
    assert(own.rows.length === 1 && own.rows[0].document_id === privateDocument.id && own.rows[0].match_type === 'lexical', 'Owner could not retrieve private grounded context')
    assert(hidden.rows.length === 0, 'Private RAG document leaked to another user')
    await expectError(() => db.query(`select public.ls_ai_ingest_document_047(
      $1,'manual','forged-global','سند جهانی بدون مجوز',$2,$3::jsonb,'fa','authenticated')`,
      [ids.outsider, 'این سند ساختگی آزمون برای بررسی جلوگیری از انتشار جهانی بدون مجوز کاربر است و متن فنی کافی برای اعتبارسنجی طول محتوا دارد. هیچ اطلاعات واقعی در این سناریو استفاده نمی‌شود.', privateChunks]), /content approval permission/, 'Unauthorized global RAG ingestion')
    const publicDocument = (await one(db, `select public.ls_ai_ingest_document_047(
      $1,'policy','public-ai-policy','سیاست عمومی آزمون',$2,$3::jsonb,'fa','authenticated') document`,
      [ids.admin, 'این سیاست ساختگی آزمون برای همهٔ کاربران احرازشده قابل بازیابی است. فولاد اینوکس نسخه اختصاصی آزمون با موجودی ثبت‌شده و قیمت واقعی ذکر می‌شود.', privateChunks])).document
    const visible = await db.query("select * from public.ls_ai_retrieve_047($1,'اینوکس اختصاصی',6)", [ids.outsider])
    assert(visible.rows.length === 1 && visible.rows[0].document_id === publicDocument.id, 'Authenticated RAG visibility is incorrect')
    await expectError(() => db.query(`select public.ls_ai_ingest_document_047(
      $1,'manual','bad-embedding','سند با بردار نامعتبر',$2,$3::jsonb,'fa','private')`,
      [ids.customer, 'این سند ساختگی آزمون برای بررسی اعتبارسنجی ابعاد بردار بازیابی معنایی استفاده می‌شود و متن آن عمداً برای عبور از حداقل طول محتوا توسعه یافته است.', JSON.stringify([{ text: 'متن آزمون', embedding: [0.1, 0.2] }])]), /embedding is invalid/, 'Malformed embedding ingestion')
    await asOwner(db)
    const audit = await one(db, "select count(*)::int n from public.ls_audit_logs where entity_id=$1 and action='ai.document_ingested'", [privateDocument.id])
    assert(audit.n === 1, 'RAG ingestion is not audited')
  })

  await check('AI structured outputs reject malformed fields, unsupported evidence and unauthorized handoffs', async () => {
    const conversation = await aiConversation(ids.customer, 'buyer', 'Output contract test')
    const invalidOutputs = [
      aiOutput('buyer', { confidence: 1.1 }),
      aiOutput('buyer', { unsupported: true }),
      aiOutput('buyer', { grounding: 'supported' }),
      aiOutput('buyer', { grounding: 'supported', citations: [{ chunk_id: 'ffffffff-1111-4111-8111-111111111111' }] }),
      aiOutput('buyer', { handoff: { agent: 'finance', reason: 'ارجاع بدون دسترسی فضای مالی' } })
    ]
    for (const output of invalidOutputs) {
      const created = await aiRun(ids.customer, conversation.id)
      await expectError(() => aiComplete(created.run.id, 'ai-worker', { output }), /Structured output or grounding is invalid/, 'Invalid AI output was persisted')
    }
  })

  await check('AI approvals require the owner, preserve exact action payload and reject expired or revoked execution', async () => {
    const conversation = await aiConversation(ids.customer)
    const created = await aiRun(ids.customer, conversation.id)
    const payload = { vendor_id: vendorA, notes: 'استعلام ساختگی آزمون با تأیید انسانی', lines: [{ product_id: products[0].id, quantity: '2' }] }
    await asService(db)
    const claimed = await one(db, "select public.ls_ai_run_claim_047($1,'ai-worker',120) claimed", [created.run.id])
    const approval = (await one(db, `select public.ls_ai_approval_create_047(
      $1,0::smallint,'rfq.create',$2::jsonb,'ثبت استعلام پس از بررسی انسانی',now()+interval '30 minutes') approval`,
      [created.run.id, JSON.stringify(payload)])).approval.approval
    const replay = (await one(db, `select public.ls_ai_approval_create_047(
      $1,0::smallint,'rfq.create',$2::jsonb,'ثبت استعلام پس از بررسی انسانی',now()+interval '30 minutes') created`,
      [created.run.id, JSON.stringify(payload)])).created
    assert(replay.replay && replay.approval.id === approval.id, 'Approval creation replay returned a different action')
    await expectError(() => db.query(`select public.ls_ai_approval_create_047(
      $1,0::smallint,'rfq.create',$2::jsonb,'خلاصهٔ متفاوت برای همان اقدام',now()+interval '30 minutes')`,
      [created.run.id, JSON.stringify(payload)]), /Approval action conflict/, 'Approval replay accepted a changed action')
    const output = aiOutput('buyer', { actions: [{ tool: 'rfq.create', summary: approval.summary, payload }] })
    const completed = await aiComplete(created.run.id, 'ai-worker', { status: 'needs_approval', output })
    assert(completed.completed.run.status === 'needs_approval', 'Approval run did not enter human review state')
    await expectError(() => db.query("select public.ls_ai_approval_decide_047($1,$2,'approve','تصمیم توسط کاربر دیگر')", [ids.outsider, approval.id]), /Approval not found/, 'Cross-user approval decision')
    await db.query("select public.ls_ai_approval_decide_047($1,$2,'approve','اقلام و فروشنده را انسانی بررسی کردم')", [ids.customer, approval.id])
    const crossUserExecution = await one(db, "select public.ls_ai_approval_claim_047($1,$2,'approval-worker') claimed", [ids.outsider, approval.id])
    assert(crossUserExecution.claimed === null, 'Another user executed an approved run')
    const executable = await one(db, "select public.ls_ai_approval_claim_047($1,$2,'approval-worker') claimed", [ids.customer, approval.id])
    assert(executable.claimed.action.tool === 'rfq.create' && JSON.stringify(executable.claimed.action.payload) === JSON.stringify(executable.claimed.approval.payload), 'Approval action was not reconstructed exactly')
    await expectError(() => db.query("select public.ls_ai_approval_complete_047($1,'wrong-worker','executed','{}')", [approval.id]), /worker lease/, 'Wrong worker executed an approval')
    const executed = await one(db, "select public.ls_ai_approval_complete_047($1,'approval-worker','executed','{\"id\":\"sandbox-result\"}') completed", [approval.id])
    assert(executed.completed.approval.status === 'executed', 'Approved action did not complete')
    const run = await one(db, 'select status from public.ls_ai_runs_047 where id=$1', [created.run.id])
    assert(run.status === 'completed', 'Executed approval did not complete its run')

    const second = await aiRun(ids.customer, conversation.id)
    await asService(db)
    await db.query("select public.ls_ai_run_claim_047($1,'ai-worker',120)", [second.run.id])
    const expired = (await one(db, `select public.ls_ai_approval_create_047(
      $1,0::smallint,'rfq.create',$2::jsonb,'استعلام منقضی آزمون',now()+interval '30 minutes') approval`,
      [second.run.id, JSON.stringify(payload)])).approval.approval
    await aiComplete(second.run.id, 'ai-worker', { status: 'needs_approval', output })
    await asOwner(db)
    await db.query('update public.ls_ai_approvals_047 set expires_at=now()-interval \'1 minute\' where id=$1', [expired.id])
    await asService(db)
    await expectError(() => db.query("select public.ls_ai_approval_decide_047($1,$2,'approve','تصمیم پس از انقضا')", [ids.customer, expired.id]), /expired/, 'Expired approval decision')
    const blocked = await one(db, "select public.ls_ai_approval_claim_047($1,$2,'approval-worker') claimed", [ids.customer, expired.id])
    assert(blocked.claimed === null, 'Expired approval was executable')

    const third = await aiRun(ids.customer, conversation.id)
    await asService(db)
    await db.query("select public.ls_ai_run_claim_047($1,'ai-worker',120)", [third.run.id])
    const firstAction = (await one(db, `select public.ls_ai_approval_create_047(
      $1,0::smallint,'rfq.create',$2::jsonb,'اقدام نخست چندتأییدی',now()+interval '30 minutes') approval`,
      [third.run.id, JSON.stringify(payload)])).approval.approval
    const sibling = (await one(db, `select public.ls_ai_approval_create_047(
      $1,1::smallint,'rfq.create',$2::jsonb,'اقدام دوم چندتأییدی',now()+interval '30 minutes') approval`,
      [third.run.id, JSON.stringify(payload)])).approval.approval
    const multiOutput = aiOutput('buyer', { actions: [
      { tool: 'rfq.create', summary: firstAction.summary, payload },
      { tool: 'rfq.create', summary: sibling.summary, payload }
    ] })
    await aiComplete(third.run.id, 'ai-worker', { status: 'needs_approval', output: multiOutput })
    await db.query("select public.ls_ai_approval_decide_047($1,$2,'reject','رد یک اقدام، همهٔ اقدامات این اجرا را متوقف می‌کند.')", [ids.customer, firstAction.id])
    const rejected = await one(db, `select status,decision_note,decided_at from public.ls_ai_approvals_047 where id=$1`, [sibling.id])
    assert(rejected.status === 'rejected' && rejected.decision_note && rejected.decided_at, 'Sibling approval rejection lost its decision evidence')
    const deniedRun = await one(db, 'select status from public.ls_ai_runs_047 where id=$1', [third.run.id])
    assert(deniedRun.status === 'denied', 'Rejected multi-action run was not denied')
    await asOwner(db)
    const audits = await one(db, "select count(*)::int n from public.ls_audit_logs where entity_id=$1 and action like 'ai.approval_%'", [approval.id])
    assert(audits.n === 4, 'Approval audit history is incomplete')
  })

  await check('AI read tools and metrics stay inside existing commerce and admin boundaries', async () => {
    await asService(db)
    const catalog = (await one(db, "select public.ls_ai_catalog_search_047($1,'Product a1',10) items", [ids.customer])).items
    assert(catalog.length === 1 && catalog[0].vendor_name === 'Vendor A', 'AI catalog did not return real active inventory and price data')
    const reordered = (await one(db, "select public.ls_ai_catalog_search_047($1,'a1 Product',10) items", [ids.customer])).items
    assert(reordered.length === 1 && reordered[0].name === 'Product a1', 'AI catalog needed the words of a query in one order')
    const persianDigits = (await one(db, "select public.ls_ai_catalog_search_047($1,'Product a۱',10) items", [ids.customer])).items
    assert(persianDigits.length === 1 && persianDigits[0].name === 'Product a1', 'AI catalog missed a size written with Persian digits')
    const midWord = (await one(db, "select public.ls_ai_catalog_search_047($1,'roduct',10) items", [ids.customer])).items
    assert(midWord.length === 0, 'AI catalog matched letters from inside a product word')
    const unknownSize = (await one(db, "select public.ls_ai_catalog_search_047($1,'Product az',10) items", [ids.customer])).items
    assert(unknownSize.length === 0, 'AI catalog answered a size that no listed product carries')
    const ownOrder = (await one(db, 'select public.ls_ai_order_summary_047($1,$2) summary', [ids.customer, postOrder])).summary
    assert(ownOrder.id === postOrder && Array.isArray(ownOrder.items), 'Buyer could not read own order summary')
    await expectError(() => db.query('select public.ls_ai_order_summary_047($1,$2)', [ids.vendorA, postOrder]), /Order access denied/, 'Unrelated vendor read an order')
    await expectError(() => db.query('select public.ls_ai_vendor_summary_047($1)', [ids.customer]), /Vendor access denied/, 'Buyer read vendor-private summary')
    await expectError(() => db.query('select public.ls_ai_metrics_047($1,30)', [ids.customer]), /Administrator access required/, 'Non-admin read AI metrics')
    const metrics = (await one(db, 'select public.ls_ai_metrics_047($1,30) metrics', [ids.admin])).metrics
    assert(metrics.runs >= 4 && metrics.by_agent.length >= 1 && Number(metrics.cost_usd) >= 0, 'AI metrics omitted cost, latency or agent outcomes')
  })

  await check('appearance palette is public-read but admin-only, validated and audited', async () => {
    await asOwner(db)
    const acl = await one(db, `select
      has_table_privilege('anon','public.ls_appearance_settings_049','SELECT') anon_select,
      has_table_privilege('authenticated','public.ls_appearance_settings_049','SELECT') auth_select,
      has_table_privilege('authenticated','public.ls_appearance_settings_049','UPDATE') auth_update,
      has_function_privilege('anon','public.ls_save_appearance_049(text,text,text,timestamptz)','EXECUTE') anon_rpc,
      has_function_privilege('authenticated','public.ls_save_appearance_049(text,text,text,timestamptz)','EXECUTE') auth_rpc`)
    assert(acl.anon_select && acl.auth_select && !acl.auth_update && !acl.anon_rpc && acl.auth_rpc, 'Appearance ACL exposes direct mutation or hides public read')
    await db.exec('reset role; set role anon;')
    const publicPalette = await one(db, 'select primary_color,accent_color,background_color,updated_at::text as updated_at from public.ls_appearance_settings_049 where id=1')
    assert(publicPalette.primary_color === '#0B6B4F' && publicPalette.accent_color === '#F28C28' && publicPalette.background_color === '#FFFFFF', 'Default public palette is incorrect')
    await asUser(db, ids.outsider)
    await expectError(() => db.query("select public.ls_save_appearance_049('#111111','#222222','#333333',null::timestamptz)"), /Administrator access required/, 'Non-admin appearance update')
    await asUser(db, ids.admin)
    await expectError(() => db.query("select public.ls_save_appearance_049('red','#222222','#333333',null::timestamptz)"), /Invalid appearance color/, 'Invalid appearance color')
    await expectError(() => db.query("update public.ls_appearance_settings_049 set primary_color='#111111' where id=1"), /permission denied/, 'Direct appearance mutation')
    const saved = await one(db, "select public.ls_save_appearance_049('#123456','#F28C28','#FFFFFF',null::timestamptz) palette")
    assert(saved.palette.primary_color === '#123456' && saved.palette.accent_color === '#F28C28', 'Admin appearance update did not persist')
    await expectError(() => db.query(`select public.ls_save_appearance_049('#654321','#F28C28','#FFFFFF',${literal(publicPalette.updated_at)}::timestamptz)`), /changed concurrently/, 'Stale appearance update')
    await asOwner(db)
    const row = await one(db, `select primary_color,updated_by,(select count(*)::int from public.ls_audit_logs where actor_id=${literal(ids.admin)} and action='appearance.updated') audits from public.ls_appearance_settings_049 where id=1`)
    assert(row.primary_color === '#123456' && row.updated_by === ids.admin && row.audits === 1, 'Appearance update actor or audit evidence is missing')
  })

  await check('demo manifest exposes only tracked demo ids while a demo run is active', async () => {
    const demoA = products[0].id, demoB = products[1].id, real = products[2].id
    await asOwner(db)
    const run = await one(db, "insert into public.ls_demo_runs_070(summary) values ('{}'::jsonb) returning id")
    await db.query(`insert into public.ls_demo_objects_070(table_name,row_id)
      values ('ls_products',$1),('ls_products',$2),('ls_vendors',$3),('auth.users',$4)`,
      [demoA, demoB, vendorA, ids.customer])
    await db.exec('reset role; set role anon;')
    const publicRows = await one(db, 'select public.ls_demo_public_072() manifest')
    const manifest = publicRows.manifest
    assert(manifest.active === true, 'Active demo run was not reported')
    assert(manifest.product_ids.length === 2 && manifest.product_ids.includes(demoA) && manifest.product_ids.includes(demoB), 'Demo product ids were not returned exactly')
    assert(!manifest.product_ids.includes(real), 'Untracked real product was labelled as demo')
    assert(manifest.vendor_ids.length === 1 && manifest.vendor_ids[0] === vendorA && !manifest.vendor_ids.includes(vendorB), 'Demo vendor ids were not scoped to the manifest')
    await expectError(() => db.query('select * from public.ls_demo_objects_070'), /permission denied/, 'Anonymous manifest table read')
    await asOwner(db)
    await db.query('update public.ls_demo_runs_070 set purged_at=clock_timestamp() where id=$1', [run.id])
    const afterPurge = (await one(db, 'select public.ls_demo_public_072() manifest')).manifest
    assert(afterPurge.active === false && afterPurge.product_ids.length === 0 && afterPurge.vendor_ids.length === 0, 'Purged demo run still labels records')
    await db.exec('reset role; set role anon;')
    const acl = await one(db, `select
      has_function_privilege(current_user,'public.ls_demo_public_072()','EXECUTE') anon_exec`)
    assert(acl.anon_exec === true, 'Anonymous caller cannot read the demo manifest function')
    await asOwner(db)
    await db.exec('delete from public.ls_demo_objects_070')
    await db.query('delete from public.ls_demo_runs_070 where id=$1', [run.id])
  })

  console.log(`\nRESULT ${passed} passed, ${failed} failed`)
  if (failures.length) {
    console.error('\nFAILURES\n' + failures.join('\n'))
    process.exitCode = 1
  }
} finally {
  await asOwner(db).catch(() => {})
  await db.close()
}
