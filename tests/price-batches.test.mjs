import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'

const ROOT = dirname(fileURLToPath(import.meta.url))
const MIGRATIONS = join(ROOT, '..', 'supabase', 'migrations')
const read = name => readFileSync(join(MIGRATIONS, name), 'utf8')

const VOWNER = 'd0000000-0000-4000-8000-000000000001'
const VSTAFF = 'd0000000-0000-4000-8000-000000000002'
const OFFICE = 'd0000000-0000-4000-8000-000000000003'
const ADMIN = 'd0000000-0000-4000-8000-000000000004'
const CUSTOMER = 'd0000000-0000-4000-8000-000000000005'
const VENDOR_A = 'e0000000-0000-4000-8000-000000000001'
const VENDOR_B = 'e0000000-0000-4000-8000-000000000002'
const P_A = 'f0000000-0000-4000-8000-000000000001'
const P_B = 'f0000000-0000-4000-8000-000000000002'
const CAT_SHEET = 'a0000000-0000-4000-8000-000000000001'
const CAT_SUB = 'a0000000-0000-4000-8000-000000000002'

const BASE = `
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema auth to anon, authenticated;

create type public.ls_role as enum ('customer','vendor_owner','vendor_staff','admin','operations','support','qc','super_admin');

create table public.ls_profiles (
  id uuid primary key,
  full_name text,
  phone text,
  role public.ls_role not null default 'customer',
  created_at timestamptz not null default now()
);
create function public.ls_is_admin() returns boolean language sql stable security definer
set search_path=pg_catalog,pg_temp set row_security=off as $$
  select exists(select 1 from public.ls_profiles p where p.id=auth.uid() and p.role::text in ('admin','super_admin'))
$$;
grant execute on function public.ls_is_admin() to public;

create table public.ls_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.ls_module_registry_050 (
  key text primary key,
  title text not null default '',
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
insert into public.ls_module_registry_050(key,title,route,permission,status) values
  ('sales.crm','مدیریت مشتریان','crm',array['operations','admin','super_admin'],'live'),
  ('core.market','بازار','products',array['customer','admin','super_admin'],'live'),
  ('core.rfq','استعلام','rfq',array['admin','super_admin'],'live'),
  ('core.orders','سفارش','orders',array['customer','admin','super_admin'],'live'),
  ('core.ai_gateway','دستیار','ai',array['customer','admin','super_admin'],'live'),
  ('core.guide','راهنما','guide',array['customer','admin','super_admin'],'live'),
  ('core.documents','مدارک','documents',array['customer','admin','super_admin'],'live'),
  ('core.operations','عملیات','operations',array['operations','admin','super_admin'],'live'),
  ('core.finance','مالی','finance',array['admin','super_admin'],'live'),
  ('sales.preinvoice','پیش‌فاکتور','preinvoice',array['sales_agent','admin','super_admin'],'live');

create table public.ls_vendors (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  name text not null,
  slug text unique not null,
  city text,
  status text not null default 'active',
  verified boolean not null default false
);
create table public.ls_vendor_users (
  vendor_id uuid not null references public.ls_vendors(id) on delete cascade,
  user_id uuid not null references public.ls_profiles(id) on delete cascade,
  is_manager boolean not null default false,
  created_at timestamptz not null default now(),
  primary key(vendor_id, user_id)
);
create table public.ls_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  parent_id uuid references public.ls_categories(id) on delete set null,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.ls_products (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid references public.ls_vendors(id) on delete set null,
  category_id uuid references public.ls_categories(id) on delete set null,
  sku text unique not null,
  name text not null,
  slug text unique not null,
  specification text,
  unit text not null default 'kg',
  status text not null default 'draft',
  brand text,
  city text,
  attributes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.ls_product_prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.ls_products(id) on delete cascade,
  price numeric(18,2) not null,
  currency text not null default 'IRR',
  price_type text not null default 'spot',
  valid_from timestamptz not null default now(),
  valid_to timestamptz,
  source text,
  created_at timestamptz not null default now()
);

create table public.ls_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text,
  customer_id uuid,
  status text not null default 'delivered',
  total_amount numeric,
  currency text,
  created_at timestamptz not null default now()
);
`

async function as(db, uuid, sql, params = []) {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uuid])
  return db.query(sql, params)
}

async function clearActor(db) {
  await db.query(`select set_config('request.jwt.claim.sub', '', false)`)
}

async function rejects(db, uuid, sql, params, pattern) {
  await as(db, uuid, 'select 1')
  await assert.rejects(() => db.query(sql, params), pattern)
  await clearActor(db)
}

test('082: batch price import, history and catalog scoping', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(read('053_rbac_matrix.sql'))
  await db.exec(read('060_crm.sql'))
  await db.exec(read('076_team_role_enum.sql'))
  await db.exec(read('077_team_roles.sql'))
  await db.exec(read('082_price_batches.sql'))

  await db.query(`insert into public.ls_profiles(id, full_name, phone, role) values
    ($1,'فروشنده الف','09120000021','vendor_owner'),
    ($2,'کارمند فروشگاه','09120000022','vendor_staff'),
    ($3,'کارمند اداری','09120000023','office_agent'),
    ($4,'مدیر','09120000024','admin'),
    ($5,'مشتری','09120000025','customer')`, [VOWNER, VSTAFF, OFFICE, ADMIN, CUSTOMER])
  await db.query(`insert into public.ls_vendors(id, owner_id, name, slug, city, status, verified) values
    ($1,$3,'فروشگاه الف','vendor-a','تهران','active',true),
    ($2,null,'کاتالوگ مرجع','vendor-b','تهران','active',true)`, [VENDOR_A, VENDOR_B, VOWNER])
  await db.query(`insert into public.ls_vendor_users(vendor_id, user_id, is_manager) values
    ($1,$2,true), ($1,$3,false)`, [VENDOR_A, VOWNER, VSTAFF])
  await db.query(`insert into public.ls_categories(id, name, slug) values
    ($1,'ورق','sheet'), ($2,'ورق سیاه','sheet-black')`, [CAT_SHEET, CAT_SUB])
  await db.query(`update public.ls_categories set parent_id = $1 where id = $2`, [CAT_SHEET, CAT_SUB])
  await db.query(`insert into public.ls_products(id, vendor_id, category_id, sku, name, slug, specification, status, brand) values
    ($1,$3,$5,'DEMOA-1','ورق سیاه ۲ میل','demoa-1','ST37','active','مبارکه'),
    ($2,$4,$6,'CAT-0001','ورق گالوانیزه ۰٫۵','cat-0001','عرض ۱۰۰','active','چین')`,
    [P_A, P_B, VENDOR_A, VENDOR_B, CAT_SUB, CAT_SUB])
  await db.query(`insert into public.ls_product_prices(product_id, price, currency, valid_from, source)
    values ($1, 500000, 'IRR', now() - interval '2 days', 'قبلی')`, [P_A])

  await t.test('preview validates rows without writing anything', async () => {
    const preview = await as(db, OFFICE, `select public.ls_price_preview_082($1::jsonb) as r`, [JSON.stringify([
      { sku: 'cat-0001', price: '۱,۲۰۰,۰۰۰' },
      { sku: 'DEMOA-1', price: '0' },
      { sku: 'NOPE-9', price: '10' }
    ])])
    const r = preview.rows[0].r
    assert.equal(r.ok, false)
    assert.equal(r.total, 3)
    assert.equal(r.ok_count, 1)
    assert.equal(r.rows[0].status, 'ok')
    assert.equal(Number(r.rows[0].price), 1200000)
    assert.equal(r.rows[0].product_id, P_B)
    assert.match(r.rows[1].problem, /بزرگ‌تر از صفر/)
    assert.match(r.rows[2].problem, /پیدا نشد/)
    const prices = await db.query(`select count(*)::int as n from public.ls_product_prices`)
    assert.equal(prices.rows[0].n, 1)
    const batches = await db.query(`select count(*)::int as n from public.ls_price_batches_082`)
    assert.equal(batches.rows[0].n, 0)
  })

  await t.test('duplicate sku lines and foreign products are rejected', async () => {
    const dup = await as(db, OFFICE, `select public.ls_price_preview_082($1::jsonb) as r`, [JSON.stringify([
      { sku: 'CAT-0001', price: '1000' },
      { sku: 'CAT-0001', price: '2000' }
    ])])
    assert.match(dup.rows[0].r.rows[1].problem, /تکرار/)

    const foreign = await as(db, VSTAFF, `select public.ls_price_preview_082($1::jsonb) as r`, [JSON.stringify([
      { sku: 'CAT-0001', price: '1000' }
    ])])
    assert.match(foreign.rows[0].r.rows[0].problem, /تعلق ندارد/)

    const own = await as(db, VSTAFF, `select public.ls_price_preview_082($1::jsonb) as r`, [JSON.stringify([
      { sku: 'DEMOA-1', price: '900000' }
    ])])
    assert.equal(own.rows[0].r.ok, true)
  })

  await t.test('apply is all-or-nothing and roles are enforced', async () => {
    await rejects(db, CUSTOMER, `select public.ls_price_preview_082('[]'::jsonb)`, [], /مجاز نیست/)
    await rejects(db, OFFICE, `select public.ls_price_apply_082($1::jsonb)`, [JSON.stringify([
      { sku: 'CAT-0001', price: '1200000' },
      { sku: 'DEMOA-1', price: '0' }
    ])], /ردیف 2 نامعتبر/)
    const batches = await db.query(`select count(*)::int as n from public.ls_price_batches_082`)
    assert.equal(batches.rows[0].n, 0)
    const open = await db.query(`select count(*)::int as n from public.ls_product_prices where valid_to is null`)
    assert.equal(open.rows[0].n, 1)
    const empty = await rejects(db, OFFICE, `select public.ls_price_apply_082('[]'::jsonb)`, [], /خالی/)
    assert.equal(empty, undefined)
  })

  await t.test('apply closes the previous price, writes history and audits', async () => {
    const applied = await as(db, OFFICE, `select public.ls_price_apply_082($1::jsonb, $2, $3) as r`, [
      JSON.stringify([{ sku: 'CAT-0001', price: '۱٬۲۰۰٬۰۰۰' }, { sku: 'DEMOA-1', price: '640000' }]),
      'قیمت‌نامه ۱۲ آذر', 'به‌روزرسانی روزانه'
    ])
    const r = applied.rows[0].r
    assert.equal(r.applied, 2)
    assert.ok(r.id)

    const previous = await db.query(`select valid_to from public.ls_product_prices where product_id = $1 and source = 'قبلی'`, [P_A])
    assert.ok(previous.rows[0].valid_to)
    const current = await db.query(`select price, source, valid_to from public.ls_product_prices
      where product_id = $1 and valid_to is null`, [P_A])
    assert.equal(Number(current.rows[0].price), 640000)
    assert.equal(current.rows[0].source, 'قیمت‌نامه ۱۲ آذر')

    const audit = await db.query(`select action, metadata->>'rows' as rows from public.ls_audit_logs where action = 'price.batch.created'`)
    assert.equal(audit.rows[0].rows, '2')

    const history = await as(db, OFFICE, `select public.ls_price_batches_082(10) as r`)
    assert.equal(history.rows[0].r.length, 1)
    assert.equal(history.rows[0].r[0].row_count, 2)
    assert.equal(history.rows[0].r[0].creator_name, 'کارمند اداری')

    const detail = await as(db, OFFICE, `select public.ls_price_batch_get_082($1) as r`, [r.id])
    assert.equal(detail.rows[0].r.rows.length, 2)
    assert.equal(detail.rows[0].r.rows[0].sku, 'CAT-0001')

    await rejects(db, VSTAFF, `select public.ls_price_batch_get_082($1)`, [r.id], /تعلق ندارد/)
  })

  await t.test('catalog lists latest prices and respects vendor scope', async () => {
    const office = await as(db, OFFICE, `select public.ls_price_catalog_082($1::jsonb) as r`, [
      JSON.stringify({ q: 'ورق', page_size: 10 })
    ])
    const catalog = office.rows[0].r
    assert.equal(catalog.total, 2)
    const cat = catalog.rows.find(row => row.sku === 'CAT-0001')
    assert.equal(Number(cat.price), 1200000)
    assert.equal(cat.category, 'ورق سیاه')
    assert.equal(cat.vendor, 'کاتالوگ مرجع')

    const search = await as(db, OFFICE, `select public.ls_price_catalog_082($1::jsonb) as r`, [
      JSON.stringify({ q: 'DEMOA', page_size: 10 })
    ])
    assert.equal(search.rows[0].r.total, 1)
    assert.equal(Number(search.rows[0].r.rows[0].price), 640000)

    const byCat = await as(db, OFFICE, `select public.ls_price_catalog_082($1::jsonb) as r`, [
      JSON.stringify({ category: CAT_SHEET, page_size: 10 })
    ])
    assert.equal(byCat.rows[0].r.total, 2)

    const vendor = await as(db, VSTAFF, `select public.ls_price_catalog_082('{}'::jsonb) as r`)
    assert.equal(vendor.rows[0].r.total, 1)
    assert.equal(vendor.rows[0].r.rows[0].sku, 'DEMOA-1')

    const cats = await as(db, OFFICE, `select public.ls_price_categories_082() as r`)
    assert.equal(cats.rows[0].r.tops.length, 1)
    assert.equal(cats.rows[0].r.subs.length, 1)

    const paged = await as(db, OFFICE, `select public.ls_price_catalog_082($1::jsonb) as r`, [
      JSON.stringify({ page: 2, page_size: 1 })
    ])
    assert.equal(paged.rows[0].r.total, 2)
    assert.equal(paged.rows[0].r.rows.length, 1)
    assert.equal(paged.rows[0].r.page, 2)
  })

  await t.test('registry and permission seeds are in place', async () => {
    const reg = await db.query(`select permission, status from public.ls_module_registry_050 where key = 'sales.prices'`)
    assert.equal(reg.rows[0].status, 'beta')
    assert.ok(reg.rows[0].permission.includes('office_agent'))
    const staff = await db.query(`select allowed from public.ls_role_permissions_053 where role = 'vendor_staff' and module_key = 'sales.prices' and action = 'edit'`)
    assert.equal(staff.rows[0].allowed, true)
    const customer = await db.query(`select count(*)::int as n from public.ls_role_permissions_053 where role = 'customer' and module_key = 'sales.prices'`)
    assert.equal(customer.rows[0].n, 0)
  })
})

test('083: chunked catalog import creates categories, vendor and products', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(read('053_rbac_matrix.sql'))
  await db.exec(read('060_crm.sql'))
  await db.exec(read('076_team_role_enum.sql'))
  await db.exec(read('077_team_roles.sql'))
  await db.exec(read('082_price_batches.sql'))
  await db.exec(read('083_catalog_import.sql'))

  await db.query(`insert into public.ls_profiles(id, full_name, phone, role) values
    ($1,'کارمند اداری','09120000031','office_agent'),
    ($2,'فروشنده الف','09120000032','vendor_owner'),
    ($3,'مشتری','09120000033','customer')`, [OFFICE, VOWNER, CUSTOMER])
  await db.query(`insert into public.ls_categories(id, name, slug) values
    ('a0000000-0000-4000-8000-0000000000aa','ورق','sheet')`)

  const rows = [
    { sku: 'AH-0001', main_cat: 'ورق', sub_cat: 'ورق سیاه', name: 'ورق سیاه ۲ میل', size: 'ST37', brand: 'مبارکه', specs: 'کارخانه: مبارکه؛ حالت: فولادی', city: 'تهران' },
    { sku: 'AH-0002', main_cat: 'کابل', sub_cat: 'کابل مسی', name: 'کابل مسی ۲×۱٫۵', size: '۲×۱٫۵', brand: 'چین', specs: 'کارخانه: چین', city: '' }
  ]

  await t.test('central intake only', async () => {
    await rejects(db, CUSTOMER, `select public.ls_catalog_import_083($1::jsonb)`, [JSON.stringify(rows)], /میز قیمت/)
    await rejects(db, VOWNER, `select public.ls_catalog_import_083($1::jsonb)`, [JSON.stringify(rows)], /میز قیمت/)
  })

  await t.test('import reuses existing categories and creates missing ones', async () => {
    const first = await as(db, OFFICE, `select public.ls_catalog_import_083($1::jsonb) as r`, [JSON.stringify(rows)])
    const r = first.rows[0].r
    assert.equal(r.rows, 2)
    assert.equal(r.products, 2)
    assert.equal(r.categories_created, 3)

    const tops = await db.query(`select count(*)::int as n from public.ls_categories where parent_id is null`)
    assert.equal(tops.rows[0].n, 2)
    const vendor = await db.query(`select name, verified from public.ls_vendors where slug = 'catalog-metalino'`)
    assert.equal(vendor.rows[0].name, 'کاتالوگ مرجع متالینو')
    assert.equal(vendor.rows[0].verified, true)
    const products = await db.query(`select sku, unit, slug, specification, brand, city, attributes->>'group' as grp
      from public.ls_products order by sku`)
    assert.equal(products.rows.length, 2)
    assert.equal(products.rows[0].unit, 'kg')
    assert.equal(products.rows[0].slug, 'ahan-ah-0001')
    assert.equal(products.rows[0].grp, 'ورق / ورق سیاه')
    assert.equal(products.rows[1].unit, 'm')

    const sheet = await db.query(`select id from public.ls_categories where slug = 'sheet'`)
    const prod = await db.query(`select category_id from public.ls_products where sku = 'AH-0001'`)
    const parent = await db.query(`select parent_id from public.ls_categories where id = $1`, [prod.rows[0].category_id])
    assert.equal(parent.rows[0].parent_id, sheet.rows[0].id)
  })

  await t.test('re-import updates by SKU and rejects bad rows', async () => {
    const again = await as(db, OFFICE, `select public.ls_catalog_import_083($1::jsonb) as r`, [
      JSON.stringify([{ ...rows[0], name: 'ورق سیاه ۲ میل اصلاح‌شده' }])
    ])
    assert.equal(again.rows[0].r.products, 1)
    const updated = await db.query(`select name from public.ls_products where sku = 'AH-0001'`)
    assert.equal(updated.rows[0].name, 'ورق سیاه ۲ میل اصلاح‌شده')
    const count = await db.query(`select count(*)::int as n from public.ls_products`)
    assert.equal(count.rows[0].n, 2)

    await as(db, OFFICE, 'select 1')
    await assert.rejects(() => db.query(`select public.ls_catalog_import_083($1::jsonb)`, [
      JSON.stringify([{ ...rows[0], sku: 'BAD-1' }])
    ]), /کد کالا/)
    const big = Array.from({ length: 501 }, (_, i) => ({ ...rows[0], sku: 'AH-' + String(i + 100).padStart(4, '0') }))
    await assert.rejects(() => db.query(`select public.ls_catalog_import_083($1::jsonb)`, [JSON.stringify(big)]), /۵۰۰/)
    await clearActor(db)
  })

  await t.test('imported catalog is searchable and priced through 082', async () => {
    const catalog = await as(db, OFFICE, `select public.ls_price_catalog_082($1::jsonb) as r`, [
      JSON.stringify({ q: 'کابل', page_size: 10 })
    ])
    assert.equal(catalog.rows[0].r.total, 1)
    assert.equal(catalog.rows[0].r.rows[0].sku, 'AH-0002')
    assert.equal(catalog.rows[0].r.rows[0].unit, 'm')

    const applied = await as(db, OFFICE, `select public.ls_price_apply_082($1::jsonb, 'کاتالوگ', null) as r`, [
      JSON.stringify([{ sku: 'AH-0002', price: '250000' }])
    ])
    assert.equal(applied.rows[0].r.applied, 1)
    const priced = await as(db, OFFICE, `select public.ls_price_catalog_082($1::jsonb) as r`, [
      JSON.stringify({ q: 'AH-0002' })
    ])
    assert.equal(Number(priced.rows[0].r.rows[0].price), 250000)

    const cats = await as(db, OFFICE, `select public.ls_price_categories_082() as r`)
    assert.equal(cats.rows[0].r.tops.length, 2)
  })
})
