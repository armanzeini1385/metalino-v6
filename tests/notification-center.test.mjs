import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = name => fs.readFileSync(path.join(ROOT, 'supabase/migrations', name), 'utf8')
const ROLLBACK = fs.readFileSync(path.join(ROOT, 'supabase/migrations', '054_notification_center_ROLLBACK.sql'), 'utf8')

const ids = {
  admin: '11111111-1111-4111-8111-111111111111',
  customer: '33333333-3333-4333-8333-333333333333',
  support: '44444444-4444-4444-8444-444444444444'
}

const BASE = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;

create table public.ls_profiles(id uuid primary key, role text not null);
create table public.ls_audit_logs(
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table public.ls_module_registry_050(
  key text primary key,
  status text not null default 'planned',
  route text,
  updated_at timestamptz not null default now()
);
insert into public.ls_module_registry_050(key, status) values ('control.notifications', 'planned');
`

async function createDb() {
  const db = new PGlite()
  await db.exec(BASE)
  await db.query(`insert into public.ls_profiles(id, role) values ($1,'admin'),($2,'customer'),($3,'support')`,
    [ids.admin, ids.customer, ids.support])
  await db.exec(read('054_notification_center.sql'))
  return db
}

async function asUser(db, uid, role = 'authenticated') {
  await db.exec('reset role; reset request.jwt.claim.sub')
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid}', false)`)
}

async function emit(db, recipient, kind = 'order', title = 'سفارش شما به‌روزرسانی شد', link = '#/orders') {
  await asUser(db, '', 'service_role')
  const res = await db.query('select public.ls_emit_notification_054($1,$2,$3,$4,$5,$6::jsonb) as id',
    [recipient, kind, title, 'متن اعلان', link, '{"order_id":"o-1"}'])
  return res.rows[0].id
}

async function list(db, limit = 20, unreadOnly = false) {
  const res = await db.query('select public.ls_list_notifications_054($1,$2) as out', [limit, unreadOnly])
  return res.rows[0].out
}

test('054 emits for service_role and scopes the inbox to its owner', async () => {
  const db = await createDb()
  const customerRow = await emit(db, ids.customer)
  assert.ok(customerRow)
  await emit(db, ids.admin, 'finance', 'تسویه تأیید شد', '#/finance')
  await asUser(db, ids.customer)
  const inbox = await list(db)
  assert.equal(inbox.unread, 1)
  assert.equal(inbox.items.length, 1)
  assert.equal(inbox.items[0].title, 'سفارش شما به‌روزرسانی شد')
  assert.equal(inbox.items[0].kind, 'order')
  assert.equal(inbox.items[0].link, '#/orders')
  assert.deepEqual(inbox.items[0].metadata, { order_id: 'o-1' })
  assert.equal(inbox.items[0].read_at, null)
  const direct = await db.query('select count(*)::int as total from public.ls_notifications_054')
  assert.equal(direct.rows[0].total, 1, 'RLS hides other recipients')
  await asUser(db, ids.support)
  const empty = await list(db)
  assert.equal(empty.unread, 0)
  assert.equal(empty.items.length, 0)
  await db.exec('reset role; reset request.jwt.claim.sub')
  const audit = await db.query("select metadata from public.ls_audit_logs where action = 'notification.emitted' order by created_at")
  assert.equal(audit.rows.length, 2)
  assert.equal(audit.rows[0].metadata.kind, 'order')
  await db.close()
})

test('054 marks one or all as read without touching other inboxes', async () => {
  const db = await createDb()
  const first = await emit(db, ids.customer, 'order', 'اعلان اول')
  await emit(db, ids.customer, 'document', 'اعلان دوم')
  await emit(db, ids.admin, 'finance', 'اعلان مدیر')
  await asUser(db, ids.customer)
  const marked = await db.query('select public.ls_mark_notification_054($1,true) as out', [first])
  assert.ok(marked.rows[0].out.read_at)
  const afterOne = await list(db)
  assert.equal(afterOne.unread, 1)
  const unreadOnly = await list(db, 20, true)
  assert.equal(unreadOnly.items.length, 1)
  assert.equal(unreadOnly.items[0].title, 'اعلان دوم')
  const all = await db.query('select public.ls_mark_all_notifications_054() as out')
  assert.equal(all.rows[0].out, 1)
  const cleared = await list(db)
  assert.equal(cleared.unread, 0)
  await db.exec('reset role; reset request.jwt.claim.sub')
  const admin = await db.query("select count(*)::int as total from public.ls_notifications_054 where recipient_id = $1 and read_at is null", [ids.admin])
  assert.equal(admin.rows[0].total, 1, 'other inbox stays unread')
  await db.close()
})

test('054 rejects foreign marking and direct client writes', async () => {
  const db = await createDb()
  const row = await emit(db, ids.customer)
  await asUser(db, ids.support)
  await assert.rejects(() => db.query('select public.ls_mark_notification_054($1,true) as out', [row]), /Notification not found/)
  await assert.rejects(() => db.query("insert into public.ls_notifications_054(recipient_id, kind, title) values ($1,'order','x')", [ids.support]), /permission denied/)
  await assert.rejects(() => db.query("update public.ls_notifications_054 set read_at = now()"), /permission denied/)
  await db.exec('reset role; reset request.jwt.claim.sub')
  await db.exec("set role anon; select set_config('request.jwt.claim.sub', '', false)")
  await assert.rejects(() => list(db), /permission denied|Authentication required/)
  await db.close()
})

test('054 validates emitter targets and keeps emission server-only', async () => {
  const db = await createDb()
  await assert.rejects(() => emit(db, ids.customer, 'spam'), /Unknown notification kind/)
  await assert.rejects(() => emit(db, ids.customer, 'order', ''), /Invalid notification title/)
  await assert.rejects(() => emit(db, ids.customer, 'order', 'عنوان', 'https://example.com'), /Invalid notification link/)
  await assert.rejects(() => emit(db, '99999999-9999-4999-8999-999999999999'), /Recipient not found/)
  await asUser(db, ids.customer)
  await assert.rejects(() => db.query('select public.ls_emit_notification_054($1,$2,$3) as id', [ids.customer, 'order', 'خودم']), /permission denied/)
  await db.close()
})

test('054 lists newest first, clamps limits, and activates the registry row', async () => {
  const db = await createDb()
  await emit(db, ids.customer, 'order', 'قدیمی‌تر')
  await db.exec('select pg_sleep(0.01)')
  await emit(db, ids.customer, 'payment', 'تازه‌تر')
  await asUser(db, ids.customer)
  const inbox = await list(db, 0)
  assert.equal(inbox.items.length, 1, 'zero limit clamps to one row')
  assert.equal(inbox.items[0].title, 'تازه‌تر')
  const full = await list(db, 500)
  assert.deepEqual(full.items.map(item => item.title), ['تازه‌تر', 'قدیمی‌تر'])
  await db.exec('reset role; reset request.jwt.claim.sub')
  const active = await db.query("select status, route from public.ls_module_registry_050 where key = 'control.notifications'")
  assert.equal(active.rows[0].status, 'beta')
  assert.equal(active.rows[0].route, 'control')
  await db.exec(ROLLBACK)
  const restored = await db.query("select status, route from public.ls_module_registry_050 where key = 'control.notifications'")
  assert.equal(restored.rows[0].status, 'planned')
  assert.equal(restored.rows[0].route, null)
  const fn = await db.query("select to_regprocedure('public.ls_list_notifications_054(integer,boolean)') as fn")
  assert.equal(fn.rows[0].fn, null)
  await db.close()
})