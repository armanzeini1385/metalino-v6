import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATION = path.join(ROOT, 'supabase/migrations/048_catalog_visibility_hardening.sql')
const ROLLBACK = path.join(ROOT, 'supabase/rollback/048_catalog_visibility_hardening_ROLLBACK.sql')
const ids = {
  admin: '11111111-1111-4111-8111-111111111111',
  customer: '22222222-2222-4222-8222-222222222222',
  vendorA: '33333333-3333-4333-8333-333333333333',
  vendorB: '44444444-4444-4444-8444-444444444444',
  vendorU: '55555555-5555-4555-8555-555555555555',
  vendorS: '66666666-6666-4666-8666-666666666666',
  va: 'aaaaaaaa-1111-4111-8111-111111111111',
  vb: 'aaaaaaaa-2222-4222-8222-222222222222',
  vu: 'aaaaaaaa-3333-4333-8333-333333333333',
  vs: 'aaaaaaaa-4444-4444-8444-444444444444',
  publicA: 'bbbbbbbb-1111-4111-8111-111111111111',
  draftA: 'bbbbbbbb-2222-4222-8222-222222222222',
  publicB: 'bbbbbbbb-3333-4333-8333-333333333333',
  draftB: 'bbbbbbbb-4444-4444-8444-444444444444',
  unverified: 'bbbbbbbb-5555-4555-8555-555555555555',
  suspended: 'bbbbbbbb-6666-4666-8666-666666666666'
}
const productIds = Object.entries(ids).filter(([key]) => !['admin', 'customer', 'vendorA', 'vendorB', 'vendorU', 'vendorS', 'va', 'vb', 'vu', 'vs'].includes(key)).map(([, value]) => value)

const BASE = `
create role anon nologin;
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;

create type public.ls_vendor_status as enum ('pending','active','suspended');
create type public.ls_product_status as enum ('draft','active','rejected','archived');
create table public.ls_profiles(id uuid primary key, role text not null);
create table public.ls_vendors(id uuid primary key, owner_id uuid, status public.ls_vendor_status not null, verified boolean not null);
create table public.ls_vendor_users(vendor_id uuid, user_id uuid, primary key(vendor_id,user_id));
create table public.ls_products(id uuid primary key, vendor_id uuid, status public.ls_product_status not null);
create table public.ls_product_images(id uuid primary key, product_id uuid not null, url text not null);
create table public.ls_inventory(product_id uuid primary key, available_qty numeric not null, reserved_qty numeric not null default 0);

create function public.ls_is_admin() returns boolean language sql stable security definer
set search_path=pg_catalog,pg_temp set row_security=off as $$
  select exists(select 1 from public.ls_profiles where id=auth.uid() and role='admin')
$$;
create function public.ls_is_vendor_member(target_vendor uuid) returns boolean language sql stable security definer
set search_path=pg_catalog,pg_temp set row_security=off as $$
  select exists(
    select 1 from public.ls_vendor_users m
    join public.ls_profiles p on p.id=m.user_id
    join public.ls_vendors v on v.id=m.vendor_id
    where m.user_id=auth.uid() and m.vendor_id=target_vendor
      and p.role in ('vendor_owner','vendor_staff')
      and v.status='active' and v.verified
  )
$$;
grant execute on function public.ls_is_admin(), public.ls_is_vendor_member(uuid) to public;

alter table public.ls_vendors enable row level security;
alter table public.ls_products enable row level security;
alter table public.ls_product_images enable row level security;
alter table public.ls_inventory enable row level security;
grant select on public.ls_vendors, public.ls_products, public.ls_product_images to anon, authenticated;
create policy ls_guest_visible on public.ls_vendors for select to anon using(status='active' and verified);
create policy "ls vendors public read" on public.ls_vendors for select to authenticated using(status='active' and verified);
create policy ls_visible on public.ls_vendors as restrictive for select to authenticated using(public.ls_is_admin() or public.ls_is_vendor_member(id) or (status='active' and verified));
grant select,insert,update,delete on public.ls_inventory to authenticated;
grant select,insert,update,delete on public.ls_product_images to authenticated;

create policy "admin all ls_products" on public.ls_products for all to authenticated using(public.ls_is_admin()) with check(public.ls_is_admin());
create policy "ls products public read" on public.ls_products for select to authenticated using(status='active');
create policy ls_guest_visible on public.ls_products for select to anon using(status='active' and exists(select 1 from public.ls_vendors v where v.id=vendor_id and v.status='active' and v.verified));
create policy ls_visible on public.ls_products as restrictive for select to authenticated using(public.ls_is_admin() or public.ls_is_vendor_member(vendor_id) or (status='active' and exists(select 1 from public.ls_vendors v where v.id=vendor_id and v.status='active' and v.verified)));

create policy "admin all ls_product_images" on public.ls_product_images for all to authenticated using(public.ls_is_admin()) with check(public.ls_is_admin());
create policy "ls images public read" on public.ls_product_images for select to authenticated using(true);
create policy ls_guest_visible on public.ls_product_images for select to anon using(exists(select 1 from public.ls_products p where p.id=product_id and p.status='active'));
create policy "ls vendor images update own product" on public.ls_product_images for update to authenticated using(exists(select 1 from public.ls_products p where p.id=product_id and public.ls_is_vendor_member(p.vendor_id))) with check(exists(select 1 from public.ls_products p where p.id=product_id and public.ls_is_vendor_member(p.vendor_id)));

create policy "admin all ls_inventory" on public.ls_inventory for all using(public.ls_is_admin()) with check(public.ls_is_admin());
create policy "ls inventory public active products read" on public.ls_inventory for select to anon,authenticated using(exists(select 1 from public.ls_products p where p.id=product_id and p.status='active'));
create policy "ls inventory vendor manage own" on public.ls_inventory for all to authenticated using(public.ls_is_admin() or exists(select 1 from public.ls_products p where p.id=product_id and public.ls_is_vendor_member(p.vendor_id))) with check(public.ls_is_admin() or exists(select 1 from public.ls_products p where p.id=product_id and public.ls_is_vendor_member(p.vendor_id)));
create policy "ls inventory vendor read" on public.ls_inventory for select using(exists(select 1 from public.ls_products p where p.id=product_id and (public.ls_is_vendor_member(p.vendor_id) or public.ls_is_admin())));
create policy ls_initial_stock on public.ls_inventory as restrictive for insert to authenticated with check(false);
create policy ls_rpc_only_update on public.ls_inventory as restrictive for update to authenticated using(false);
create policy ls_rpc_only_delete on public.ls_inventory as restrictive for delete to authenticated using(false);

insert into public.ls_profiles values
  ('${ids.admin}','admin'),('${ids.customer}','customer'),('${ids.vendorA}','vendor_owner'),
  ('${ids.vendorB}','vendor_owner'),('${ids.vendorU}','vendor_owner'),('${ids.vendorS}','vendor_owner');
insert into public.ls_vendors values
  ('${ids.va}','${ids.vendorA}','active',true),('${ids.vb}','${ids.vendorB}','active',true),
  ('${ids.vu}','${ids.vendorU}','active',false),('${ids.vs}','${ids.vendorS}','suspended',true);
insert into public.ls_vendor_users values
  ('${ids.va}','${ids.vendorA}'),('${ids.vb}','${ids.vendorB}'),('${ids.vu}','${ids.vendorU}'),('${ids.vs}','${ids.vendorS}');
insert into public.ls_products values
  ('${ids.publicA}','${ids.va}','active'),('${ids.draftA}','${ids.va}','draft'),
  ('${ids.publicB}','${ids.vb}','active'),('${ids.draftB}','${ids.vb}','draft'),
  ('${ids.unverified}','${ids.vu}','active'),('${ids.suspended}','${ids.vs}','active');
insert into public.ls_product_images
  select gen_random_uuid(), id, '/local/' || id || '.webp' from public.ls_products;
insert into public.ls_inventory select id, 10, 0 from public.ls_products;
`

async function asUser(db, uid, role = 'authenticated') {
  await db.exec('reset role')
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid}', false)`)
}

async function visibleIds(db, table, column) {
  const result = await db.query(`select ${column} from public.${table} order by ${column}`)
  return result.rows.map(row => row[column]).sort()
}

async function fixture() {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(fs.readFileSync(MIGRATION, 'utf8'))
  return db
}

function expected(values) { return [...values].sort() }
const publicProducts = expected([ids.publicA, ids.publicB])

test('anon and buyers see only active products from active verified vendors', async () => {
  const db = await fixture()
  try {
    for (const role of ['anon', 'authenticated']) {
      await asUser(db, role === 'anon' ? '' : ids.customer, role)
      assert.deepEqual(await visibleIds(db, 'ls_products', 'id'), publicProducts)
      if (role === 'anon') await assert.rejects(visibleIds(db, 'ls_inventory', 'product_id'), error => error.code === '42501')
      else assert.deepEqual(await visibleIds(db, 'ls_inventory', 'product_id'), publicProducts)
      const images = await visibleIds(db, 'ls_product_images', 'product_id')
      assert.deepEqual(images, publicProducts)
    }
  } finally { await db.close() }
})

test('vendors retain own draft visibility without seeing another vendor draft', async () => {
  const db = await fixture()
  try {
    await asUser(db, ids.vendorA)
    const own = expected([ids.publicA, ids.draftA, ids.publicB])
    assert.deepEqual(await visibleIds(db, 'ls_products', 'id'), own)
    assert.deepEqual(await visibleIds(db, 'ls_inventory', 'product_id'), own)
    assert.deepEqual(await visibleIds(db, 'ls_product_images', 'product_id'), own)
    await asUser(db, ids.vendorB)
    const other = expected([ids.publicA, ids.publicB, ids.draftB])
    assert.deepEqual(await visibleIds(db, 'ls_products', 'id'), other)
    assert.deepEqual(await visibleIds(db, 'ls_inventory', 'product_id'), other)
    assert.deepEqual(await visibleIds(db, 'ls_product_images', 'product_id'), other)
  } finally { await db.close() }
})

test('administrators retain full visibility and direct inventory mutation stays blocked', async () => {
  const db = await fixture()
  try {
    await asUser(db, ids.admin)
    assert.deepEqual(await visibleIds(db, 'ls_products', 'id'), expected(productIds))
    assert.deepEqual(await visibleIds(db, 'ls_inventory', 'product_id'), expected(productIds))
    assert.deepEqual(await visibleIds(db, 'ls_product_images', 'product_id'), expected(productIds))
    const update = await db.query(`update public.ls_inventory set available_qty=99 where product_id='${ids.publicA}' returning product_id`)
    assert.equal(update.rows.length, 0)
    await asUser(db, ids.vendorA)
    const vendorUpdate = await db.query(`update public.ls_inventory set available_qty=88 where product_id='${ids.draftA}' returning product_id`)
    assert.equal(vendorUpdate.rows.length, 0)
  } finally { await db.close() }
})

test('image writes remain scoped to the owning active vendor and administrator', async () => {
  const db = await fixture()
  try {
    await asUser(db, ids.vendorA)
    const own = await db.query(`update public.ls_product_images set url='/local/owned.webp' where product_id='${ids.draftA}' returning product_id`)
    assert.deepEqual(own.rows.map(row => row.product_id), [ids.draftA])
    const other = await db.query(`update public.ls_product_images set url='/local/forged.webp' where product_id='${ids.draftB}' returning product_id`)
    assert.equal(other.rows.length, 0)
    await asUser(db, ids.customer)
    const buyer = await db.query(`update public.ls_product_images set url='/local/buyer.webp' where product_id='${ids.publicA}' returning product_id`)
    assert.equal(buyer.rows.length, 0)
  } finally { await db.close() }
})

test('rollback restores the exact prior read policies without deleting rows and allows reapply', async () => {
  const db = await fixture()
  try {
    await db.exec('reset role')
    const before = await db.query('select (select count(*) from public.ls_products) products, (select count(*) from public.ls_product_images) images, (select count(*) from public.ls_inventory) inventory')
    assert.deepEqual(Object.values(before.rows[0]), [6, 6, 6])
    await db.exec(fs.readFileSync(ROLLBACK, 'utf8'))
    await asUser(db, ids.customer)
    assert.equal((await visibleIds(db, 'ls_product_images', 'product_id')).length, 6)
    assert.equal((await visibleIds(db, 'ls_inventory', 'product_id')).length, 2)
    await asUser(db, '', 'anon')
    assert.equal((await visibleIds(db, 'ls_product_images', 'product_id')).length, 2)
    await db.exec('reset role')
    await db.exec(fs.readFileSync(MIGRATION, 'utf8'))
    await asUser(db, ids.customer)
    assert.deepEqual(await visibleIds(db, 'ls_product_images', 'product_id'), publicProducts)
    assert.deepEqual(await visibleIds(db, 'ls_inventory', 'product_id'), publicProducts)
    await db.exec('reset role')
    const after = await db.query('select (select count(*) from public.ls_products) products, (select count(*) from public.ls_product_images) images, (select count(*) from public.ls_inventory) inventory')
    assert.deepEqual(Object.values(after.rows[0]), [6, 6, 6])
  } finally { await db.close() }
})
