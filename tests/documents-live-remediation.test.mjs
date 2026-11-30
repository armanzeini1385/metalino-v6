import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATION = path.join(ROOT, 'supabase/migrations/20261128140000_documents_live_remediation.sql')
const ROLLBACK = path.join(ROOT, 'artifacts/live-documents-rollback-2026-11-28.sql')
const ids = {
  customer: '11111111-1111-4111-8111-111111111111',
  vendor: '22222222-2222-4222-8222-222222222222',
  staff: '33333333-3333-4333-8333-333333333333',
  admin: '44444444-4444-4444-8444-444444444444',
  outsider: '55555555-5555-4555-8555-555555555555',
  order: 'aaaaaaaa-1111-4111-8111-111111111111',
  otherOrder: 'aaaaaaaa-2222-4222-8222-222222222222',
  vendorId: 'bbbbbbbb-1111-4111-8111-111111111111'
}

const BASE = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
create schema storage;
create table storage.buckets(
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects(
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text not null,
  owner uuid,
  owner_id text,
  metadata jsonb not null default '{}'::jsonb,
  archived_at timestamptz,
  is_delete_marker boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(bucket_id,name)
);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('sazeyar-docs','sazeyar-docs',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp']);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant select,insert,update,delete on storage.objects to authenticated, service_role;

create table public.ls_profiles(id uuid primary key, role text not null);
create table public.ls_orders(id uuid primary key, customer_id uuid, vendor_id uuid);
create table public.ls_vendors(id uuid primary key, owner_id uuid);
create table public.ls_vendor_users(vendor_id uuid, user_id uuid, primary key(vendor_id,user_id));
create function public.ls_is_admin() returns boolean language sql stable security definer
set search_path=pg_catalog,pg_temp set row_security=off as $$
  select exists(select 1 from public.ls_profiles p where p.id=auth.uid() and p.role='admin')
$$;
grant execute on function public.ls_is_admin() to public;

create table public.ls_documents(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  order_id uuid,
  doc_type text not null,
  file_name text not null,
  storage_path text not null unique,
  mime_type text,
  size_bytes bigint,
  status text not null default 'submitted',
  review_note text,
  created_at timestamptz not null default now()
);
alter table public.ls_documents enable row level security;
grant select,insert,update,delete on public.ls_documents to authenticated, service_role;
create policy ls_documents_select on public.ls_documents for select to authenticated
using(owner_id=auth.uid() or public.ls_is_admin() or (order_id is not null and exists(select 1 from public.ls_orders o where o.id=order_id and o.customer_id=auth.uid())));
create policy ls_documents_insert on public.ls_documents for insert to authenticated
with check(owner_id=auth.uid() and status='submitted');
`

const LIVE = `
create type public.ls_doc_status as enum ('submitted','in_review','approved','rejected');
drop policy ls_documents_select on public.ls_documents;
drop policy ls_documents_insert on public.ls_documents;
alter table public.ls_documents alter column status drop default;
alter table public.ls_documents alter column status type public.ls_doc_status using status::public.ls_doc_status;
alter table public.ls_documents alter column status set default 'submitted';
alter table public.ls_documents add column vendor_id uuid, add column reviewed_by uuid, add column reviewed_at timestamptz;
drop policy if exists ls_documents_select on public.ls_documents;
drop policy if exists ls_documents_insert on public.ls_documents;
create table public.ls_document_events(
  id bigserial primary key,
  document_id uuid not null,
  status public.ls_doc_status not null,
  note text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
alter table public.ls_document_events enable row level security;
grant select,insert,update,delete on public.ls_document_events to authenticated, service_role;
create function public.ls_doc_order_party(p_order uuid) returns boolean language sql stable security definer
set search_path=public as $$
  select exists(select 1 from public.ls_orders o where o.id=p_order and (
    o.customer_id=auth.uid()
    or exists(select 1 from public.ls_vendor_users vu where vu.vendor_id=o.vendor_id and vu.user_id=auth.uid())
    or exists(select 1 from public.ls_vendors v where v.id=o.vendor_id and v.owner_id=auth.uid())))
$$;
grant execute on function public.ls_doc_order_party(uuid) to authenticated, service_role;
create policy ls_documents_select on public.ls_documents for select to authenticated using(
  owner_id=auth.uid() or public.ls_is_admin() or (order_id is not null and public.ls_doc_order_party(order_id))
);
create policy ls_documents_insert on public.ls_documents for insert to authenticated with check(
  owner_id=auth.uid() and status='submitted' and (order_id is null or public.ls_doc_order_party(order_id))
);
create policy ls_document_events_select on public.ls_document_events for select to authenticated using(
  exists(select 1 from public.ls_documents d where d.id=ls_document_events.document_id and (
    d.owner_id=auth.uid() or public.ls_is_admin() or (d.order_id is not null and public.ls_doc_order_party(d.order_id))
  ))
);
create function public.ls_docs_can_access(p_name text) returns boolean language plpgsql stable security definer
set search_path=public as $$
declare parts text[]; oid uuid;
begin
  if auth.uid() is null then return false; end if;
  if public.ls_is_admin() then return true; end if;
  parts:=string_to_array(p_name,'/');
  if parts[1]=auth.uid()::text then return true; end if;
  if parts[1]='order' and parts[2] ~ '^[0-9a-fA-F-]{36}$' then
    oid:=parts[2]::uuid;
    return public.ls_doc_order_party(oid);
  end if;
  return false;
end $$;
grant execute on function public.ls_docs_can_access(text) to authenticated, service_role;
create policy sy_docs_select on storage.objects for select to authenticated
using(bucket_id='sazeyar-docs' and public.ls_docs_can_access(name));
create policy sy_docs_insert on storage.objects for insert to authenticated
with check(bucket_id='sazeyar-docs' and public.ls_docs_can_access(name));
create policy sy_docs_update on storage.objects for update to authenticated
using(bucket_id='sazeyar-docs' and public.ls_docs_can_access(name))
with check(bucket_id='sazeyar-docs' and public.ls_docs_can_access(name));
create policy sy_docs_delete on storage.objects for delete to authenticated
using(bucket_id='sazeyar-docs' and public.ls_is_admin());
create function public.ls_doc_log_insert() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
begin
  insert into public.ls_document_events(document_id,status,note,actor_id)
  values(new.id,new.status,'ثبت مدرک',new.owner_id);
  return new;
end $$;
revoke all on function public.ls_doc_log_insert() from public, anon, authenticated;
grant execute on function public.ls_doc_log_insert() to service_role;
create trigger ls_doc_log_insert_t after insert on public.ls_documents
for each row execute function public.ls_doc_log_insert();
create function public.ls_doc_review(p_doc uuid,p_status public.ls_doc_status,p_note text default null)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.ls_is_admin() then raise exception 'فقط ادمین مجاز است'; end if;
  if p_status='submitted' then raise exception 'وضعیت نامعتبر'; end if;
  if p_status='rejected' and coalesce(btrim(p_note),'')='' then raise exception 'دلیل رد الزامی است'; end if;
  update public.ls_documents set status=p_status,review_note=p_note,reviewed_by=auth.uid(),reviewed_at=now() where id=p_doc;
  if not found then raise exception 'مدرک پیدا نشد'; end if;
  insert into public.ls_document_events(document_id,status,note,actor_id) values(p_doc,p_status,p_note,auth.uid());
end $$;
grant execute on function public.ls_doc_review(uuid,public.ls_doc_status,text) to authenticated, service_role;
`

async function createDb(live = true) {
  const db = new PGlite()
  await db.exec(BASE)
  if (live) await db.exec(LIVE)
  await seed(db)
  return db
}

async function seed(db) {
  await db.query(`insert into public.ls_profiles(id,role) values
    ($1,'customer'),($2,'vendor_owner'),($3,'vendor_staff'),($4,'admin'),($5,'customer')`,
    [ids.customer, ids.vendor, ids.staff, ids.admin, ids.outsider])
  await db.query(`insert into public.ls_orders(id,customer_id,vendor_id) values
    ($1,$2,$3),($4,$5,null)`, [ids.order, ids.customer, ids.vendorId, ids.otherOrder, ids.outsider])
  await db.query('insert into public.ls_vendors(id,owner_id) values($1,$2)', [ids.vendorId, ids.vendor])
  await db.query('insert into public.ls_vendor_users(vendor_id,user_id) values($1,$2)', [ids.vendorId, ids.staff])
}

async function asUser(db, uid, role = 'authenticated') {
  await db.exec('reset role')
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid}', false)`)
}

async function asOwner(db) {
  await db.exec('reset role')
  await db.exec("select set_config('request.jwt.claim.sub', '', false)")
}

async function scalar(db, query, params) {
  const result = await db.query(query, params)
  return Object.values(result.rows[0])[0]
}

async function createObject(db, name, owner = ids.customer, options = {}) {
  await asOwner(db)
  await db.query(`insert into storage.objects(bucket_id,name,owner,owner_id,metadata,archived_at,is_delete_marker)
    values('sazeyar-docs',$1,$2::uuid,$2::text,$3::jsonb,$4,$5)`, [
      name, owner,
      JSON.stringify({ mimetype: options.mime || 'application/pdf', size: options.size ?? 1000 }),
      options.archived ? new Date().toISOString() : null,
      Boolean(options.deleted)
    ])
}

function payload(overrides = {}) {
  return {
    p_order_id: null,
    p_doc_type: 'legal',
    p_file_name: 'document.pdf',
    p_storage_path: `${ids.customer}/document.pdf`,
    p_mime_type: 'application/pdf',
    p_size_bytes: 1000,
    ...overrides
  }
}

async function finalize(db, uid, overrides = {}) {
  await asUser(db, uid)
  const input = payload(overrides)
  return scalar(db, `select public.ls_document_finalize($1,$2,$3,$4,$5,$6)`, [
    input.p_order_id, input.p_doc_type, input.p_file_name, input.p_storage_path, input.p_mime_type, input.p_size_bytes
  ])
}

async function applyMigration(db) {
  await asOwner(db)
  await db.exec(fs.readFileSync(MIGRATION, 'utf8'))
}

test('live-style finalization binds Storage metadata and is idempotent', async () => {
  const db = await createDb()
  try {
    await createObject(db, payload().p_storage_path)
    await applyMigration(db)
    const id = await finalize(db, ids.customer)
    assert.equal(typeof id, 'string')
    assert.equal(await finalize(db, ids.customer), id)
    assert.equal(await scalar(db, 'select count(*) from public.ls_documents'), 1)
    assert.equal(await scalar(db, 'select count(*) from public.ls_document_events'), 1)
    assert.deepEqual((await db.query(`select status::text,previous_status,actor_id from public.ls_document_events`)).rows, [
      { status: 'submitted', previous_status: null, actor_id: ids.customer }
    ])
    await asUser(db, ids.customer)
    await assert.rejects(() => db.query(`insert into public.ls_documents(owner_id,doc_type,file_name,storage_path,status)
      values($1,'legal','direct.pdf',$2,'submitted')`, [ids.customer, `${ids.customer}/direct.pdf`]), /permission denied/)
    assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_documents','INSERT')`), false)
    assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_documents','UPDATE')`), false)
    assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_document_events','INSERT')`), false)
    assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_document_events','UPDATE')`), false)
    assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_document_events','DELETE')`), false)
  } finally { await db.close() }
})

test('finalization rejects missing, mismatched, archived and unauthorized objects', async () => {
  const db = await createDb()
  try {
    await applyMigration(db)
    const cases = [
      { input: payload(), object: null },
      { input: payload(), object: { owner: ids.outsider } },
      { input: payload(), object: { mime: 'image/png' } },
      { input: payload(), object: { size: 1001 } },
      { input: payload(), object: { archived: true } },
      { input: payload(), object: { deleted: true } },
      { input: payload({ p_storage_path: `${ids.customer}/document.png` }), object: {} },
      { input: payload({ p_order_id: ids.order }), object: {} },
      { input: payload({ p_order_id: ids.otherOrder, p_storage_path: `order/${ids.order}/document.pdf` }), object: {} },
      { input: payload({ p_order_id: ids.otherOrder, p_storage_path: `order/${ids.otherOrder}/document.pdf` }), object: {} },
      { input: payload({ p_doc_type: 'invalid' }), object: {} }
    ]
    for (const [index, entry] of cases.entries()) {
      const name = entry.input.p_storage_path
      if (entry.object) await createObject(db, name, entry.object.owner || ids.customer, entry.object)
      await assert.rejects(() => finalize(db, ids.customer, entry.input), undefined, `case ${index}`)
      assert.equal(await scalar(db, 'select count(*) from public.ls_documents'), 0, `case ${index} inserted a document`)
      await asOwner(db)
      await db.query(`delete from storage.objects where bucket_id='sazeyar-docs' and name=$1`, [name])
    }
    const name = `${ids.customer}/document.pdf`
    await createObject(db, name)
    const id = await finalize(db, ids.customer)
    await assert.rejects(() => finalize(db, ids.customer, { p_file_name: 'different.pdf' }), /23505|قبلاً/)
    assert.equal(await scalar(db, 'select id from public.ls_documents'), id)
    assert.equal(await scalar(db, 'select count(*) from public.ls_document_events'), 1)
  } finally { await db.close() }
})

test('review transitions are authorized and append actor and previous status', async () => {
  const db = await createDb()
  try {
    await createObject(db, payload().p_storage_path)
    await applyMigration(db)
    const id = await finalize(db, ids.customer)
    await asUser(db, ids.customer)
    await assert.rejects(() => db.query(`select public.ls_doc_review($1,'approved',null)`, [id]), /فقط مدیر/)
    await asUser(db, ids.admin)
    assert.equal(await scalar(db, `select public.ls_doc_review($1,'in_review',null)`, [id]), true)
    assert.equal(await scalar(db, `select public.ls_doc_review($1,'in_review',null)`, [id]), true)
    assert.equal(await scalar(db, `select public.ls_doc_review($1,'approved',null)`, [id]), true)
    await assert.rejects(() => db.query(`select public.ls_doc_review($1,'in_review',null)`, [id]), /مجاز نیست/)
    assert.deepEqual((await db.query(`select status::text,previous_status,actor_id from public.ls_document_events where document_id=$1 order by id`, [id])).rows, [
      { status: 'submitted', previous_status: null, actor_id: ids.customer },
      { status: 'in_review', previous_status: 'submitted', actor_id: ids.admin },
      { status: 'approved', previous_status: 'in_review', actor_id: ids.admin }
    ])
    assert.equal(await scalar(db, `select reviewed_by from public.ls_documents where id=$1`, [id]), ids.admin)
    assert.equal(await scalar(db, `select reviewed_at is not null from public.ls_documents where id=$1`, [id]), true)

    const rejectedPath = `${ids.customer}/rejected.pdf`
    await createObject(db, rejectedPath)
    const rejectedId = await finalize(db, ids.customer, { p_storage_path: rejectedPath, p_file_name: 'rejected.pdf' })
    await asUser(db, ids.admin)
    await assert.rejects(() => db.query(`select public.ls_doc_review($1,'rejected','خ')`, [rejectedId]), /حداقل/)
    assert.equal(await scalar(db, `select public.ls_doc_review($1,'rejected','مدرک ناقص است')`, [rejectedId]), true)
    assert.deepEqual((await db.query(`select status::text,previous_status,note from public.ls_document_events where document_id=$1 order by id desc limit 1`, [rejectedId])).rows, [
      { status: 'rejected', previous_status: 'submitted', note: 'مدرک ناقص است' }
    ])
  } finally { await db.close() }
})

test('shared order documents and audit respect buyer, vendor and outsider boundaries', async () => {
  const db = await createDb()
  try {
    const name = `order/${ids.order}/shared.pdf`
    await createObject(db, name, ids.staff)
    await applyMigration(db)
    const id = await finalize(db, ids.staff, { p_order_id: ids.order, p_storage_path: name })
    for (const uid of [ids.customer, ids.vendor, ids.staff, ids.admin]) {
      await asUser(db, uid)
      assert.equal(await scalar(db, 'select count(*) from public.ls_documents where id=$1', [id]), 1, uid)
      assert.equal(await scalar(db, 'select count(*) from public.ls_document_events where document_id=$1', [id]), 1, uid)
    }
    await asUser(db, ids.outsider)
    assert.equal(await scalar(db, 'select count(*) from public.ls_documents where id=$1', [id]), 0)
    assert.equal(await scalar(db, 'select count(*) from public.ls_document_events where document_id=$1', [id]), 0)
    await asUser(db, ids.customer)
    assert.equal(await scalar(db, `select count(*) from storage.objects where bucket_id='sazeyar-docs' and name=$1`, [name]), 1)
    assert.equal((await db.query(`delete from storage.objects where bucket_id='sazeyar-docs' and name=$1`, [name])).affectedRows, 0)
    assert.equal((await db.query(`update storage.objects set metadata='{}' where bucket_id='sazeyar-docs' and name=$1`, [name])).affectedRows, 0)
    await asOwner(db)
    assert.equal(await scalar(db, `select count(*) from storage.objects where bucket_id='sazeyar-docs' and name=$1`, [name]), 1)

    const unregistered = `${ids.customer}/unregistered.pdf`
    await createObject(db, unregistered)
    await asUser(db, ids.customer)
    assert.equal(await scalar(db, `select count(*) from storage.objects where bucket_id='sazeyar-docs' and name=$1`, [unregistered]), 1)
    await asUser(db, ids.outsider)
    assert.equal(await scalar(db, `select count(*) from storage.objects where bucket_id='sazeyar-docs' and name=$1`, [unregistered]), 0)
    await asUser(db, ids.customer)
    assert.equal((await db.query(`delete from storage.objects where bucket_id='sazeyar-docs' and name=$1`, [unregistered])).affectedRows, 1)
  } finally { await db.close() }
})

test('canonical text schema gains audit and the same finalize contract', async () => {
  const db = await createDb(false)
  try {
    await createObject(db, payload().p_storage_path)
    await applyMigration(db)
    const id = await finalize(db, ids.customer)
    await asUser(db, ids.admin)
    assert.equal(await scalar(db, `select public.ls_doc_review($1,'approved',null)`, [id]), true)
    assert.deepEqual((await db.query(`select status,previous_status from public.ls_document_events where document_id=$1 order by id`, [id])).rows, [
      { status: 'submitted', previous_status: null },
      { status: 'approved', previous_status: 'submitted' }
    ])
    assert.equal(await scalar(db, `select to_regprocedure('public.ls_doc_review(uuid,text,text)') is not null`), true)
    assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_documents','INSERT')`), false)
  } finally { await db.close() }
})

test('rollback restores live prestate without deleting documents or audit and allows reapply', async () => {
  const db = await createDb()
  try {
    await createObject(db, payload().p_storage_path)
    await applyMigration(db)
    const id = await finalize(db, ids.customer)
    await asOwner(db)
    await db.exec(fs.readFileSync(ROLLBACK, 'utf8'))
    assert.equal(await scalar(db, `select to_regprocedure('public.ls_document_finalize(uuid,text,text,text,text,bigint)') is null`), true)
    assert.equal(await scalar(db, `select to_regprocedure('public.ls_doc_review(uuid,text,text)') is null`), true)
    assert.equal(await scalar(db, `select to_regprocedure('public.ls_doc_review(uuid,ls_doc_status,text)') is not null`), true)
    assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_documents','INSERT')`), true)
    assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_document_events','INSERT')`), true)
    assert.equal(await scalar(db, `select count(*) from pg_policy where polrelid='public.ls_documents'::regclass and polname like 'ls_documents_rpc_only%'`), 0)
    assert.equal(await scalar(db, `select count(*) from pg_policy where polrelid='storage.objects'::regclass and polname='sy_docs_update'`), 1)
    assert.equal(await scalar(db, `select exists(select 1 from pg_attribute where attrelid='public.ls_document_events'::regclass and attname='previous_status')`), true)
    assert.equal(await scalar(db, 'select count(*) from public.ls_documents where id=$1', [id]), 1)
    assert.equal(await scalar(db, 'select count(*) from public.ls_document_events where document_id=$1', [id]), 1)

    await asUser(db, ids.customer)
    const direct = await scalar(db, `insert into public.ls_documents(owner_id,doc_type,file_name,storage_path,status)
      values($1,'legal','direct.pdf',$2,'submitted') returning id`, [ids.customer, `${ids.customer}/direct.pdf`])
    assert.equal(typeof direct, 'string')
    await applyMigration(db)
    assert.equal(await scalar(db, `select has_table_privilege('authenticated','public.ls_documents','INSERT')`), false)
    assert.equal(await scalar(db, `select to_regprocedure('public.ls_doc_review(uuid,text,text)') is not null`), true)
    assert.equal(await scalar(db, 'select count(*) from public.ls_documents'), 2)
  } finally { await db.close() }
})
