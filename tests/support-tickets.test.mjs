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

const MIGRATION = read('064_support_tickets.sql')
const ROLLBACK = read('064_support_tickets_ROLLBACK.sql')

const ADMIN = '22222222-2222-4222-8222-222222222222'
const OPS = '55555555-5555-4555-8555-555555555555'
const SUPPORT = '66666666-6666-4666-8666-666666666666'
const QC = '77777777-7777-4777-8777-777777777777'
const CUSTOMER = '33333333-3333-4333-8333-333333333333'
const OTHER = '44444444-4444-4444-8444-444444444444'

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
  phone text,
  role text not null default 'customer',
  created_at timestamptz not null default now()
);
create table public.ls_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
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
  id uuid primary key default gen_random_uuid(),
  order_number text,
  customer_id uuid,
  status text not null default 'delivered',
  total_amount numeric,
  currency text,
  created_at timestamptz not null default now()
);
create table public.ls_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text not null unique,
  customer_id uuid not null,
  order_id uuid,
  assigned_to uuid,
  subject text not null,
  category text not null default 'general' check (category in ('general','order','shipping','payment','quality','account')),
  priority smallint not null default 2 check (priority between 1 and 3),
  status text not null default 'open' check (status in ('open','in_progress','waiting_customer','resolved','closed')),
  first_response_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.ls_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.ls_tickets(id) on delete cascade,
  author_id uuid,
  body text not null,
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);
insert into public.ls_module_registry_050(key, title, route, permission, phase, status, sort_order, description)
values ('support.ticketing','تیکت پشتیبانی',null,array['customer','support','admin','super_admin'],2,'planned',160,'تیکت و SLA');
insert into public.ls_profiles(id, full_name, phone, role) values
  ('${ADMIN}','مدیر','09120000009','admin'),
  ('${OPS}','کارشناس عملیات','09120000005','operations'),
  ('${SUPPORT}','کارشناس پشتیبانی','09120000006','support'),
  ('${QC}','کارشناس کیفیت','09120000007','qc'),
  ('${CUSTOMER}','مشتری الف','09120000003','customer'),
  ('${OTHER}','مشتری ب','09120000004','customer');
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

test('064 support ticketing: SLA, role gates, customer portal, internal notes, audit and rollback', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(`
    insert into public.ls_orders(id, order_number, customer_id) values
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','SY-1','${CUSTOMER}'),
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','SY-2','${OTHER}');
  `)
  await db.exec(MIGRATION)

  await t.test('registry is live on the tickets route and no table is created', async () => {
    const reg = await db.query(`select status, route, phase, permission from public.ls_module_registry_050 where key = 'support.ticketing'`)
    assert.equal(reg.rows[0].status, 'live')
    assert.equal(reg.rows[0].route, 'tickets')
    assert.equal(reg.rows[0].phase, 2)
    assert.deepEqual(reg.rows[0].permission, ['customer', 'vendor_owner', 'operations', 'support', 'admin', 'super_admin'])
    const tb = await db.query(`select count(*)::int as n from information_schema.tables where table_name like '%_064'`)
    assert.equal(tb.rows[0].n, 0)
  })

  await t.test('SLA policy computes due dates, overdue and late resolution', async () => {
    const s = await db.query(`
      select
        public.ls_ticket_sla_064(1::smallint, now() - interval '5 hours', null::timestamptz, null::timestamptz) as p1,
        public.ls_ticket_sla_064(2::smallint, now() - interval '25 hours', null::timestamptz, null::timestamptz) as p2,
        public.ls_ticket_sla_064(3::smallint, now() - interval '1 hour', null::timestamptz, null::timestamptz) as p3,
        public.ls_ticket_sla_064(1::smallint, now() - interval '30 hours', null::timestamptz, now() - interval '2 hours') as late,
        public.ls_ticket_sla_064(1::smallint, now() - interval '30 hours', null::timestamptz, now() - interval '20 hours') as ontime
    `).then(r => r.rows[0])
    assert.equal(s.p1.first_hours, 4)
    assert.equal(s.p1.resolution_hours, 24)
    assert.equal(s.p1.first_overdue, true)
    assert.equal(s.p1.state, 'overdue')
    assert.equal(s.p2.first_hours, 24)
    assert.equal(s.p2.resolution_hours, 72)
    assert.equal(s.p2.state, 'overdue')
    assert.equal(s.p3.first_hours, 72)
    assert.equal(s.p3.resolution_hours, 168)
    assert.equal(s.p3.state, 'pending')
    assert.equal(s.late.state, 'done_late')
    assert.equal(s.ontime.state, 'done')
  })

  await t.test('guests, anon, customers and quality staff are denied the staff desk', async () => {
    await clearActor(db)
    await assert.rejects(() => db.query(`select public.ls_tickets_overview_064()`), /وارد حساب شوید/)
    await db.exec(`set role anon`)
    await assert.rejects(() => db.query(`select public.ls_tickets_overview_064()`), /permission denied/)
    await db.exec(`reset role`)
    await rejects(db, CUSTOMER, `select public.ls_tickets_overview_064()`, [], /دسترسی میز پشتیبانی/)
    await rejects(db, QC, `select public.ls_tickets_overview_064()`, [], /دسترسی میز پشتیبانی/)
  })

  await t.test('customer creates a ticket linked to their own order; foreign orders are rejected', async () => {
    await rejects(db, CUSTOMER, `select public.ls_ticket_create_064('سفارش دیگری','متن','order','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')`, [], /متعلق به شما نیست/)
    await rejects(db, CUSTOMER, `select public.ls_ticket_create_064('ا','متن','general',null)`, [], /موضوع تیکت/)
    const created = (await as(db, CUSTOMER, `select public.ls_ticket_create_064('تأخیر در ارسال سفارش فولاد','سلام، سفارش من هنوز نرسیده.','shipping','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') as c`)).rows[0].c
    assert.match(created.ticket_number, /^SY-T-\d{8}-[0-9A-F]{6}$/)
    const t1 = await db.query(`select status, priority, customer_id, order_id, first_response_at from public.ls_tickets where id = $1`, [created.id])
    assert.equal(t1.rows[0].status, 'open')
    assert.equal(t1.rows[0].priority, 2)
    assert.equal(t1.rows[0].customer_id, CUSTOMER)
    assert.equal(t1.rows[0].order_id, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
    assert.equal(t1.rows[0].first_response_at, null)
    const audit = await db.query(`select action from public.ls_audit_logs where entity_id = $1 order by id`, [created.id])
    assert.deepEqual(audit.rows.map(r => r.action), ['ticket.created'])
  })

  await t.test('customer never sees other users tickets', async () => {
    await rejects(db, OTHER, `select public.ls_my_ticket_detail_064((select id from public.ls_tickets limit 1))`, [], /متعلق به شما نیست/)
    const my = (await as(db, CUSTOMER, `select public.ls_my_tickets_064() as m`)).rows[0].m
    assert.equal(my.role, 'customer')
    assert.equal(my.tickets.length, 1)
    assert.equal(my.tickets[0].status, 'open')
    assert.equal(Number(my.tickets[0].message_count), 1)
    assert.ok(my.tickets[0].sla.state === 'pending' || my.tickets[0].sla.state === 'due_soon')
  })

  await t.test('staff overview, filters, scopes, assignment rules and triage', async () => {
    const sid = (await db.query(`select id from public.ls_tickets limit 1`)).rows[0].id
    const o = (await as(db, SUPPORT, `select public.ls_tickets_overview_064() as o`)).rows[0].o
    assert.equal(o.role, 'support')
    assert.equal(o.stats.total, 1)
    assert.equal(o.stats.open, 1)
    assert.equal(o.stats.unassigned, 1)
    assert.equal(o.rows.length, 1)
    assert.equal(o.rows[0].customer_name, 'مشتری الف')
    assert.equal(o.rows[0].customer_phone, '09120000003')
    assert.equal(o.staff.length, 3)
    assert.equal(o.sla_policy.length, 3)
    assert.equal(o.total, 1)

    const filtered = (await as(db, SUPPORT, `select public.ls_tickets_overview_064('open'::text,'shipping'::text,2::smallint,'unassigned'::text,'فولاد'::text) as o`)).rows[0].o
    assert.equal(filtered.rows.length, 1)
    const empty = (await as(db, SUPPORT, `select public.ls_tickets_overview_064(null::text,null::text,null::smallint,'all'::text,'ناموجود'::text) as o`)).rows[0].o
    assert.equal(empty.rows.length, 0)
    await rejects(db, SUPPORT, `select public.ls_tickets_overview_064(null::text,'nope'::text,null::smallint,'all'::text,null::text)`, [], /دسته/)
    await rejects(db, SUPPORT, `select public.ls_tickets_overview_064('nope'::text,null::text,null::smallint,'all'::text,null::text)`, [], /وضعیت/)
    await rejects(db, SUPPORT, `select public.ls_tickets_overview_064(null::text,null::text,9::smallint,'all'::text,null::text)`, [], /اولویت/)

    await as(db, SUPPORT, `select public.ls_tickets_assign_064($1,$2)`, [sid, SUPPORT])
    await rejects(db, SUPPORT, `select public.ls_tickets_assign_064($1,$2)`, [sid, OPS], /فقط مدیر/)
    await rejects(db, SUPPORT, `select public.ls_tickets_assign_064($1,$2)`, [sid, CUSTOMER], /کارشناس پشتیبانی نیست/)
    await as(db, ADMIN, `select public.ls_tickets_assign_064($1,$2)`, [sid, OPS])
    const mine = (await as(db, OPS, `select public.ls_tickets_overview_064(null,null,null,'mine',null) as o`)).rows[0].o
    assert.equal(mine.rows.length, 1)
    assert.equal(mine.rows[0].assigned_name, 'کارشناس عملیات')

    await rejects(db, SUPPORT, `select public.ls_tickets_triage_064($1,0::smallint,null)`, [sid], /اولویت/)
    await as(db, SUPPORT, `select public.ls_tickets_triage_064($1,1::smallint,'payment')`, [sid])
    const tri = (await db.query(`select priority, category from public.ls_tickets where id = $1`, [sid])).rows[0]
    assert.equal(tri.priority, 1)
    assert.equal(tri.category, 'payment')
  })

  await t.test('staff reply sets first response and waiting_customer; internal notes stay private and do not respond', async () => {
    const sid = (await db.query(`select id from public.ls_tickets limit 1`)).rows[0].id
    await as(db, SUPPORT, `select public.ls_tickets_reply_064($1,$2,true)`, [sid, 'یادداشت داخلی: با انبار هماهنگ شد.'])
    const afterNote = (await db.query(`select status, first_response_at from public.ls_tickets where id = $1`, [sid])).rows[0]
    assert.equal(afterNote.status, 'open')
    assert.equal(afterNote.first_response_at, null)

    const custView = (await as(db, CUSTOMER, `select public.ls_my_ticket_detail_064($1) as d`, [sid])).rows[0].d
    assert.equal(custView.messages.length, 1)
    assert.ok(custView.messages.every(m => m.is_internal === undefined && m.body !== 'یادداشت داخلی: با انبار هماهنگ شد.'))

    await as(db, SUPPORT, `select public.ls_tickets_reply_064($1,$2,false)`, [sid, 'سلام، ارسال امروز انجام می‌شود.'])
    const afterReply = (await db.query(`select status, first_response_at from public.ls_tickets where id = $1`, [sid])).rows[0]
    assert.equal(afterReply.status, 'waiting_customer')
    assert.ok(afterReply.first_response_at)

    const staff = (await as(db, SUPPORT, `select public.ls_tickets_detail_064($1) as d`, [sid])).rows[0].d
    assert.equal(staff.messages.length, 3)
    assert.equal(staff.messages.filter(m => m.is_internal).length, 1)
    assert.equal(staff.messages.find(m => m.is_internal).author_name, 'کارشناس پشتیبانی')
    assert.equal(Number(staff.sla.priority), 1)
    assert.equal(staff.customer.name, 'مشتری الف')
  })

  await t.test('customer reply reopens the ticket and is audited', async () => {
    const sid = (await db.query(`select id from public.ls_tickets limit 1`)).rows[0].id
    await as(db, CUSTOMER, `select public.ls_my_ticket_reply_064($1,$2)`, [sid, 'ممنون، منتظر هستم.'])
    const st = (await db.query(`select status from public.ls_tickets where id = $1`, [sid])).rows[0]
    assert.equal(st.status, 'open')
    const acts = (await db.query(`select action from public.ls_audit_logs where entity_id = $1 order by id`, [sid])).rows.map(r => r.action)
    assert.deepEqual(acts, ['ticket.created', 'ticket.assigned', 'ticket.assigned', 'ticket.triaged', 'ticket.staff_replied', 'ticket.staff_replied', 'ticket.customer_replied'])
  })

  await t.test('status transitions guard closed/resolved tickets and set resolved_at', async () => {
    const sid = (await db.query(`select id from public.ls_tickets limit 1`)).rows[0].id
    await as(db, SUPPORT, `select public.ls_tickets_status_064($1,'resolved')`, [sid])
    let row = (await db.query(`select status, resolved_at from public.ls_tickets where id = $1`, [sid])).rows[0]
    assert.equal(row.status, 'resolved')
    assert.ok(row.resolved_at)
    await rejects(db, SUPPORT, `select public.ls_tickets_status_064($1,'open')`, [sid], /فقط برای مدیر/)
    await as(db, ADMIN, `select public.ls_tickets_status_064($1,'open')`, [sid])
    row = (await db.query(`select status, resolved_at from public.ls_tickets where id = $1`, [sid])).rows[0]
    assert.equal(row.status, 'open')
    assert.equal(row.resolved_at, null)
    await as(db, SUPPORT, `select public.ls_tickets_status_064($1,'closed')`, [sid])
    await rejects(db, SUPPORT, `select public.ls_tickets_status_064($1,'open')`, [sid], /فقط توسط مدیر/)
    await rejects(db, CUSTOMER, `select public.ls_my_ticket_reply_064($1,'پاسخ')`, [sid], /بسته است/)
  })

  await t.test('rollback removes only 064 objects, restores registry and keeps data', async () => {
    await db.exec(ROLLBACK)
    for (const fn of [
      'public.ls_tickets_overview_064(text,text,smallint,text,text,integer)',
      'public.ls_ticket_create_064(text,text,text,uuid)',
      'public.ls_ticket_sla_064(smallint,timestamptz,timestamptz,timestamptz,timestamptz)'
    ]) {
      const r = await db.query(`select to_regprocedure($1) as f`, [fn])
      assert.equal(r.rows[0].f, null)
    }
    const reg = await db.query(`select status, route, description from public.ls_module_registry_050 where key = 'support.ticketing'`)
    assert.equal(reg.rows[0].status, 'planned')
    assert.equal(reg.rows[0].route, null)
    assert.equal(reg.rows[0].description, 'تیکت و SLA')
    const tickets = await db.query(`select count(*)::int as n from public.ls_tickets`)
    assert.equal(tickets.rows[0].n, 1)
    const messages = await db.query(`select count(*)::int as n from public.ls_ticket_messages`)
    assert.equal(messages.rows[0].n, 4)
    const audits = await db.query(`select count(*)::int as n from public.ls_audit_logs where action like 'ticket.%'`)
    assert.equal(audits.rows[0].n, 10)
  })
})
