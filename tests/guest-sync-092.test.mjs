import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATION = fs.readFileSync(path.join(ROOT, 'supabase/migrations/092_guest_sync_phase1.sql'), 'utf8')
const ROLLBACK = fs.readFileSync(path.join(ROOT, 'supabase/rollback/092_guest_sync_phase1_ROLLBACK.sql'), 'utf8')

const STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create table public.ls_profiles (id uuid primary key, role text not null);
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant select on public.ls_profiles to authenticated;
`

const OFFICE = '11111111-1111-4111-8111-111111111111'
const ADMIN = '22222222-2222-4222-8222-222222222222'
const SALES = '33333333-3333-4333-8333-333333333333'
const CUSTOMER = '44444444-4444-4444-8444-444444444444'

async function withDb(fn) {
  const db = new PGlite()
  try {
    await db.exec(STUB)
    await db.exec(MIGRATION)
    await db.exec(`
      insert into public.ls_profiles (id, role) values
        ('${OFFICE}', 'office_agent'), ('${ADMIN}', 'admin'), ('${SALES}', 'sales_agent'), ('${CUSTOMER}', 'customer');
    `)
    await fn(db)
  } finally {
    await db.close()
  }
}

async function asUser(db, role, uid, sql, params = []) {
  await db.exec('begin')
  try {
    if (uid) await db.query("select set_config('request.jwt.claim.sub', $1, true)", [uid])
    else await db.query("select set_config('request.jwt.claim.sub', '', true)")
    await db.exec(`set local role ${role}`)
    const res = await db.query(sql, params)
    await db.exec('commit')
    return res
  } catch (err) {
    await db.exec('rollback')
    throw err
  }
}

test('migration 092: tables, RLS, revokes, sync for cart/request/inquiry', async () => {
  await withDb(async db => {
    const tables = await db.query("select relname, relrowsecurity from pg_class where relname in ('ls_guest_carts_092','ls_guest_requests_092') order by relname")
    assert.equal(tables.rows.length, 2)
    for (const row of tables.rows) assert.equal(row.relrowsecurity, true)
    const priv = await db.query(`
      select has_table_privilege('anon','public.ls_guest_carts_092','select') as anon_cart,
             has_table_privilege('authenticated','public.ls_guest_carts_092','insert') as auth_cart,
             has_table_privilege('authenticated','public.ls_guest_requests_092','select') as auth_req
    `)
    assert.equal(priv.rows[0].anon_cart, false)
    assert.equal(priv.rows[0].auth_cart, false)
    assert.equal(priv.rows[0].auth_req, false)

    const cart = await asUser(db, 'anon', null,
      `select public.ls_guest_sync_phase1_092($1,$2,$3::jsonb,$4::timestamptz) as out`,
      ['gs-1', 'cart', JSON.stringify({ cart: [{ sku: 'MP-0001', qty: 2 }] }), '2026-12-15T08:00:00Z'])
    assert.equal(cart.rows[0].out.ok, true)
    assert.equal(cart.rows[0].out.kind, 'cart')

    await asUser(db, 'anon', null,
      `select public.ls_guest_sync_phase1_092($1,$2,$3::jsonb,$4::timestamptz)`,
      ['gs-1', 'cart', JSON.stringify({ cart: [{ sku: 'MP-0001', qty: 5 }] }), '2026-12-15T09:00:00Z'])
    const storedCart = await db.query("select cart, updated_at from public.ls_guest_carts_092 where session_id = 'gs-1'")
    assert.equal(storedCart.rows.length, 1)
    assert.equal(storedCart.rows[0].cart[0].qty, 5)
    assert.equal(new Date(storedCart.rows[0].updated_at).toISOString(), '2026-12-15T09:00:00.000Z')

    const req = await asUser(db, 'anon', null,
      `select public.ls_guest_sync_phase1_092($1,$2,$3::jsonb,$4::timestamptz) as out`,
      ['gs-1', 'request', JSON.stringify({ request: { id: 'gpf-1', name: 'علی رضایی', phone: '09121234567', items: [] } }), '2026-12-15T09:05:00Z'])
    assert.equal(req.rows[0].out.id, 'gpf-1')

    await asUser(db, 'authenticated', CUSTOMER,
      `select public.ls_guest_sync_phase1_092($1,$2,$3::jsonb,$4::timestamptz)`,
      ['gs-1', 'request', JSON.stringify({ request: { id: 'gpf-1', name: 'علی رضایی', phone: '09121234567', items: [{ sku: 'MP-0001', qty: 1 }] } }), '2026-12-15T09:06:00Z'])
    const inq = await asUser(db, 'anon', null,
      `select public.ls_guest_sync_phase1_092($1,$2,$3::jsonb,$4::timestamptz) as out`,
      ['gs-2', 'inquiry', JSON.stringify({ inquiry: { id: 'inq-1', sku: 'MP-0001' } }), '2026-12-15T09:07:00Z'])
    assert.equal(inq.rows[0].out.kind, 'inquiry')

    const all = await db.query('select session_id, kind, external_id, payload from public.ls_guest_requests_092 order by updated_at')
    assert.equal(all.rows.length, 2)
    assert.equal(all.rows[0].kind, 'request')
    assert.equal(all.rows[0].payload.items[0].qty, 1)
    assert.equal(all.rows[1].kind, 'inquiry')
  })
})

test('migration 092: input validation rejects bad session/kind/payload/id', async () => {
  await withDb(async db => {
    const bad = [
      ['', 'cart', { cart: [] }],
      ['x'.repeat(129), 'cart', { cart: [] }],
      ['gs-1', 'weird', {}],
      ['gs-1', 'cart', { cart: 'not-array' }],
      ['gs-1', 'cart', []],
      ['gs-1', 'request', { request: {} }],
      ['gs-1', 'request', { request: { id: '' } }],
      ['gs-1', 'inquiry', { inquiry: { id: 'x'.repeat(161) } }]
    ]
    for (const [session, kind, payload] of bad) {
      await assert.rejects(
        asUser(db, 'anon', null, 'select public.ls_guest_sync_phase1_092($1,$2,$3::jsonb)', [session, kind, JSON.stringify(payload)]),
        err => err.code === '22023',
        `${kind}:${session.slice(0, 8)}`
      )
    }
    const count = await db.query('select count(*)::int as n from public.ls_guest_requests_092')
    assert.equal(count.rows[0].n, 0)
  })
})

test('migration 092: guest reads are limited to office_agent/admin/super_admin', async () => {
  await withDb(async db => {
    await asUser(db, 'anon', null,
      'select public.ls_guest_sync_phase1_092($1,$2,$3::jsonb)',
      ['gs-1', 'request', JSON.stringify({ request: { id: 'gpf-1', name: 'مشتری' } })])
    await asUser(db, 'anon', null,
      'select public.ls_guest_sync_phase1_092($1,$2,$3::jsonb)',
      ['gs-1', 'cart', JSON.stringify({ cart: [{ sku: 'MP-0001' }] })])

    await assert.rejects(asUser(db, 'anon', null, 'select public.ls_guest_requests_list_092(10)'), err => err.code === '42501')
    await assert.rejects(asUser(db, 'anon', null, 'select public.ls_guest_carts_list_092(10)'), err => err.code === '42501')
    await assert.rejects(asUser(db, 'authenticated', null, 'select public.ls_guest_requests_list_092(10)'), err => /وارد حساب/.test(err.message))
    await assert.rejects(asUser(db, 'authenticated', CUSTOMER, 'select public.ls_guest_requests_list_092(10)'), err => err.code === '42501')
    await assert.rejects(asUser(db, 'authenticated', SALES, 'select public.ls_guest_carts_list_092(10)'), err => err.code === '42501')

    const officeReq = await asUser(db, 'authenticated', OFFICE, 'select public.ls_guest_requests_list_092(10) as out')
    assert.equal(officeReq.rows[0].out.length, 1)
    assert.equal(officeReq.rows[0].out[0].external_id, 'gpf-1')
    const officeCarts = await asUser(db, 'authenticated', OFFICE, 'select public.ls_guest_carts_list_092(10) as out')
    assert.equal(officeCarts.rows[0].out.length, 1)
    assert.equal(officeCarts.rows[0].out[0].session_id, 'gs-1')
    const adminReq = await asUser(db, 'authenticated', ADMIN, 'select public.ls_guest_requests_list_092(10) as out')
    assert.equal(adminReq.rows[0].out.length, 1)
    await db.query("update public.ls_profiles set role = 'super_admin' where id = $1", [ADMIN])
    const superCarts = await asUser(db, 'authenticated', ADMIN, 'select public.ls_guest_carts_list_092(10) as out')
    assert.equal(superCarts.rows[0].out.length, 1)
    const fnPriv = await db.query(`
      select has_function_privilege('anon','public.ls_guest_sync_phase1_092(text,text,jsonb,timestamptz)','execute') as anon_sync,
             has_function_privilege('anon','public.ls_guest_requests_list_092(integer)','execute') as anon_list,
             has_function_privilege('anon','public.ls_guest_carts_list_092(integer)','execute') as anon_carts
    `)
    assert.equal(fnPriv.rows[0].anon_sync, true)
    assert.equal(fnPriv.rows[0].anon_list, false)
    assert.equal(fnPriv.rows[0].anon_carts, false)
  })
})

test('migration 092 rollback removes functions and tables cleanly', async () => {
  await withDb(async db => {
    await db.exec(ROLLBACK)
    const tables = await db.query("select relname from pg_class where relname in ('ls_guest_carts_092','ls_guest_requests_092')")
    assert.equal(tables.rows.length, 0)
    const fns = await db.query("select proname from pg_proc where proname in ('ls_guest_sync_phase1_092','ls_guest_requests_list_092','ls_guest_carts_list_092')")
    assert.equal(fns.rows.length, 0)
  })
})
