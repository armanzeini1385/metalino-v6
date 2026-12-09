import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATIONS = path.join(ROOT, 'supabase/migrations')
const ROLLBACKS = path.join(ROOT, 'supabase/rollback')
const read = name => fs.readFileSync(path.join(name.endsWith('_ROLLBACK.sql') ? ROLLBACKS : MIGRATIONS, name), 'utf8')
const MIGRATION = read('071_content_publishing.sql')
const ROLLBACK = read('071_content_publishing_ROLLBACK.sql')

const ids = {
  admin: '11111111-1111-4111-8111-111111111111',
  superAdmin: '22222222-2222-4222-8222-222222222222',
  operations: '33333333-3333-4333-8333-333333333333',
  author: '44444444-4444-4444-8444-444444444444',
  customer: '55555555-5555-4555-8555-555555555555'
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
grant execute on function auth.uid() to anon, authenticated;

create schema storage;
create table storage.buckets(id text primary key, name text not null, public boolean not null default false);
create table storage.objects(
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text
);
alter table storage.objects enable row level security;

create table public.ls_profiles(id uuid primary key, role text not null);
create table public.ls_audit_logs(
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table public.ls_workspaces_046(code text primary key);
insert into public.ls_workspaces_046(code) values ('content_seo');

create table public.ls_module_registry_050(key text primary key, permission text[] not null default '{}');
insert into public.ls_module_registry_050(key, permission) values ('marketing.content', array['admin','super_admin','operations']);
create table public.ls_role_permissions_053(
  role text not null,
  module_key text not null references public.ls_module_registry_050(key) on delete cascade,
  action text not null,
  allowed boolean not null,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (role, module_key, action)
);

create table public.ls_workspace_content_046(
  id uuid primary key default gen_random_uuid(),
  workspace text not null,
  locale text not null,
  source_locale text not null,
  content_type text not null,
  title text not null,
  slug text not null,
  body text not null,
  seo_title text,
  seo_description text,
  status text not null default 'draft',
  review_note text,
  created_by uuid,
  updated_by uuid,
  reviewed_by uuid,
  reviewed_at timestamptz,
  published_by uuid,
  published_at timestamptz,
  updated_at timestamptz not null default now()
);

create function public.ls_has_permission_053(p_module text, p_action text) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp set row_security = off as $$
  select exists (
    select 1 from public.ls_profiles p
    where p.id = auth.uid() and p.role in ('admin', 'super_admin', 'operations')
  )
$$;
grant execute on function public.ls_has_permission_053(text, text) to authenticated;
`

async function createDb() {
  const db = new PGlite()
  await db.exec(BASE)
  await db.query(
    `insert into public.ls_profiles(id, role) values ($1,'admin'),($2,'super_admin'),($3,'operations'),($4,'operations'),($5,'customer')`,
    [ids.admin, ids.superAdmin, ids.operations, ids.author, ids.customer]
  )
  await db.exec(MIGRATION)
  return db
}

async function asUser(db, uid, role = 'authenticated', claims = {}) {
  await db.exec('reset role; reset request.jwt.claim.sub; reset request.jwt.claim.role')
  await db.exec(`set role ${role}`)
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid])
  for (const [key, value] of Object.entries(claims)) {
    await db.query(`select set_config('request.jwt.claim.${key}', $1, false)`, [value])
  }
}

async function asPostgres(db) {
  await db.exec('reset role; reset request.jwt.claim.sub; reset request.jwt.claim.role')
}

async function save(db, payload) {
  const res = await db.query('select public.ls_content_job_save_071($1::jsonb) as out', [JSON.stringify(payload)])
  return res.rows[0].out
}

async function queue(db, id) {
  const res = await db.query('select public.ls_content_job_queue_071($1) as out', [id])
  return res.rows[0].out
}

const blogPayload = (extra = {}) => ({
  channel: 'blog',
  topic: 'قیمت میلگرد در بازار تهران',
  mode: 'publish',
  title: 'راهنمای خرید میلگرد آجدار A3',
  body: 'متن کامل مقاله دربارهٔ انتخاب میلگرد و روند قیمت‌گذاری در بازار فولاد تهران است.',
  summary: 'خلاصهٔ کوتاه مقاله برای نمایش در فهرست وبلاگ.',
  ...extra
})

test('071 seeds four channels with only blog enabled', async () => {
  const db = await createDb()
  const res = await db.query('select channel, enabled, credential_ref from public.ls_content_channels_071 order by channel')
  assert.equal(res.rows.length, 4)
  const byChannel = Object.fromEntries(res.rows.map(row => [row.channel, row]))
  assert.equal(byChannel.blog.enabled, true)
  assert.equal(byChannel.linkedin.enabled, false)
  assert.equal(byChannel.linkedin.credential_ref, 'LINKEDIN_ACCESS_TOKEN')
  assert.equal(byChannel.youtube.credential_ref, 'YOUTUBE_OAUTH_REFRESH_TOKEN')
  assert.equal(byChannel.aparat.credential_ref, 'APARAT_TOKEN')
  const perms = await db.query("select action from public.ls_role_permissions_053 where role = 'admin' and module_key = 'marketing.content' order by action")
  assert.deepEqual(perms.rows.map(row => row.action), ['create', 'edit', 'publish', 'view'])
  const opsPerms = await db.query("select action from public.ls_role_permissions_053 where role = 'operations' and module_key = 'marketing.content' order by action")
  assert.deepEqual(opsPerms.rows.map(row => row.action), ['create', 'edit', 'publish'])
  await db.close()
})

test('studio payload is permission gated and lists channels for operators', async () => {
  const db = await createDb()
  await asUser(db, ids.customer)
  await assert.rejects(() => db.query('select public.ls_content_studio_071() as out'), /Content studio permission required/)
  await asUser(db, ids.operations)
  const res = await db.query('select public.ls_content_studio_071() as out')
  const out = res.rows[0].out
  assert.equal(out.channels.length, 4)
  assert.equal(out.channels[0].channel, 'blog')
  assert.deepEqual(out.jobs, [])
  await db.close()
})

test('draft save is idempotent and audited once', async () => {
  const db = await createDb()
  await asUser(db, ids.operations)
  const first = await save(db, { channel: 'linkedin', topic: 'معرفی محصول جدید', body: 'متن معرفی محصول جدید متالینو برای انتشار در لینکدین.', idempotency_key: 'idem-071-0001' })
  const second = await save(db, { channel: 'linkedin', topic: 'معرفی محصول جدید', body: 'متن معرفی محصول جدید متالینو برای انتشار در لینکدین.', idempotency_key: 'idem-071-0001' })
  assert.equal(first.status, 'draft')
  assert.equal(second.id, first.id)
  await asPostgres(db)
  const audit = await db.query("select count(*)::int as total from public.ls_audit_logs where action = 'content.job_saved'")
  assert.equal(audit.rows[0].total, 2, 'both the original save and the idempotent retry are audited')
  const jobs = await db.query('select count(*)::int as total from public.ls_content_jobs_071')
  assert.equal(jobs.rows[0].total, 1)
  await db.close()
})

test('only the author or an administrator can edit a draft', async () => {
  const db = await createDb()
  await asUser(db, ids.operations)
  const job = await save(db, { channel: 'linkedin', topic: 'موضوع اولیه', body: 'متن اولیهٔ کافی برای ذخیره به‌عنوان پیش‌نویس.' })
  await asUser(db, ids.author)
  await assert.rejects(() => save(db, { id: job.id, channel: 'linkedin', topic: 'موضوع ویرایش', body: 'متن ویرایش‌شده توسط فرد دیگر برای آزمون.' }), /Only the author or an administrator/)
  await asUser(db, ids.admin)
  const edited = await save(db, { id: job.id, channel: 'linkedin', topic: 'موضوع ویرایش‌شده', body: 'متن ویرایش‌شده توسط مدیر برای آزمون دسترسی.' })
  assert.equal(edited.id, job.id)
  await asPostgres(db)
  const audit = await db.query("select count(*)::int as total from public.ls_audit_logs where action = 'content.job_updated'")
  assert.equal(audit.rows[0].total, 1)
  await db.close()
})

test('disabled channels block queueing with setup guidance', async () => {
  const db = await createDb()
  await asUser(db, ids.operations)
  const job = await save(db, { channel: 'linkedin', topic: 'انتشار آزمایشی', body: 'متن کافی برای صف انتشار در لینکدین و بررسی تنظیمات.' })
  await assert.rejects(() => queue(db, job.id), /CHANNEL_SETUP_REQUIRED/)
  await asUser(db, ids.admin)
  const ok = await db.query("select public.ls_content_channel_set_071('linkedin', true) as out")
  assert.equal(ok.rows[0].out, true)
  await asUser(db, ids.operations)
  const queued = await queue(db, job.id)
  assert.equal(queued.status, 'queued')
  await asPostgres(db)
  const row = await db.query("select status, attempts from public.ls_content_jobs_071 where id = $1", [job.id])
  assert.equal(row.rows[0].status, 'queued')
  assert.equal(row.rows[0].attempts, 1)
  const audit = await db.query("select count(*)::int as total from public.ls_audit_logs where action = 'content.job_queued'")
  assert.equal(audit.rows[0].total, 1)
  await db.close()
})

test('blog publish writes reviewed workspace content and is idempotent', async () => {
  const db = await createDb()
  await asUser(db, ids.operations)
  const job = await save(db, blogPayload())
  const published = await queue(db, job.id)
  assert.equal(published.status, 'published')
  assert.ok(published.content_id)
  const again = await queue(db, job.id)
  assert.equal(again.status, 'published')
  assert.equal(again.content_id, published.content_id)
  await asPostgres(db)
  const content = await db.query('select title, status, slug, reviewed_by, published_by, review_note from public.ls_workspace_content_046 where id = $1', [published.content_id])
  assert.equal(content.rows.length, 1)
  assert.equal(content.rows[0].status, 'published')
  assert.match(content.rows[0].slug, /^content-[0-9a-f]{24}$/)
  assert.equal(content.rows[0].published_by, ids.operations)
  assert.ok(content.rows[0].review_note)
  const audit = await db.query("select count(*)::int as total from public.ls_audit_logs where action = 'content.job_published'")
  assert.equal(audit.rows[0].total, 1)
  await db.close()
})

test('blog publish rejects incomplete articles', async () => {
  const db = await createDb()
  await asUser(db, ids.operations)
  const job = await save(db, blogPayload({ body: '', summary: '' }))
  await assert.rejects(() => queue(db, job.id), /CONTENT_INCOMPLETE/)
  await db.close()
})

test('blog summary is limited to the SEO description length', async () => {
  const db = await createDb()
  await asUser(db, ids.operations)
  await assert.rejects(() => save(db, blogPayload({ summary: 'م'.repeat(321) })), /320/)
  await asPostgres(db)
  const legacy = await db.query(
    "insert into public.ls_content_jobs_071 (channel, topic, title, body, summary, created_by) values ('blog', 'موضوع قدیمی', 'عنوان قدیمی مقاله', 'متن کافی برای آزمون رکورد قدیمی با خلاصهٔ بلند.', $1, $2) returning id",
    ['م'.repeat(321), ids.operations]
  )
  await asUser(db, ids.operations)
  await assert.rejects(() => queue(db, legacy.rows[0].id), /۳۲۰/)
  await db.close()
})

test('video channels require an uploaded media path before queueing', async () => {
  const db = await createDb()
  await asUser(db, ids.admin)
  await db.query("select public.ls_content_channel_set_071('youtube', true)")
  await asUser(db, ids.operations)
  const job = await save(db, { channel: 'youtube', topic: 'معرفی خط تولید', title: 'معرفی خط تولید متالینو', description: 'توضیحات ویدیو برای انتشار در یوتیوب متالینو.', mode: 'publish' })
  await assert.rejects(() => queue(db, job.id), /CONTENT_INCOMPLETE/)
  await db.close()
})

test('server callback accepts only the service role and records the result URL', async () => {
  const db = await createDb()
  await asUser(db, ids.admin)
  await db.query("select public.ls_content_channel_set_071('linkedin', true)")
  await asUser(db, ids.operations)
  const job = await save(db, { channel: 'linkedin', topic: 'خبر انتشار', body: 'متن کامل پست لینکدین برای آزمون بازخوانی سمت سرور.', mode: 'publish' })
  const queued = await queue(db, job.id)
  assert.equal(queued.status, 'queued')
  await assert.rejects(() => db.query("select public.ls_content_job_mark_071($1, 'published', 'https://example.test/post/1')", [job.id]), /permission denied|service role/)
  await asUser(db, '00000000-0000-0000-0000-000000000000', 'service_role', { role: 'service_role' })
  const marked = await db.query("select public.ls_content_job_mark_071($1, 'published', 'https://example.test/post/1') as out", [job.id])
  assert.equal(marked.rows[0].out, true)
  await asPostgres(db)
  const row = await db.query('select status, external_url, published_at from public.ls_content_jobs_071 where id = $1', [job.id])
  assert.equal(row.rows[0].status, 'published')
  assert.equal(row.rows[0].external_url, 'https://example.test/post/1')
  assert.ok(row.rows[0].published_at)
  const audit = await db.query("select actor_id from public.ls_audit_logs where action = 'content.job_published'")
  assert.equal(audit.rows.length, 1)
  assert.equal(audit.rows[0].actor_id, null)
  await db.close()
})

test('channel setup rejects secret values and non-admin callers', async () => {
  const db = await createDb()
  await asUser(db, ids.customer)
  await assert.rejects(() => db.query("select public.ls_content_channel_set_071('linkedin', true)"), /Administrator access required/)
  await asUser(db, ids.admin)
  await assert.rejects(() => db.query("select public.ls_content_channel_set_071('linkedin', true, 'Bearer abc123')"), /environment variable name/)
  const ok = await db.query("select public.ls_content_channel_set_071('linkedin', true, 'LINKEDIN_ACCESS_TOKEN') as out")
  assert.equal(ok.rows[0].out, true)
  await asPostgres(db)
  const row = await db.query("select enabled, credential_ref from public.ls_content_channels_071 where channel = 'linkedin'")
  assert.equal(row.rows[0].enabled, true)
  assert.equal(row.rows[0].credential_ref, 'LINKEDIN_ACCESS_TOKEN')
  const audit = await db.query("select count(*)::int as total from public.ls_audit_logs where action = 'content.channel_updated'")
  assert.equal(audit.rows[0].total, 1)
  await db.close()
})

test('employees cannot read the private tables directly', async () => {
  const db = await createDb()
  await asUser(db, ids.operations)
  await assert.rejects(() => db.query('select * from public.ls_content_jobs_071'), /permission denied/)
  await assert.rejects(() => db.query('select * from public.ls_content_channels_071'), /permission denied/)
  await db.close()
})

test('rollback removes functions and tables but keeps uploaded media bucket', async () => {
  const db = await createDb()
  await db.query("insert into storage.objects(bucket_id, name) values ('content-media', 'video.mp4')")
  await db.exec(ROLLBACK)
  const check = await db.query(`
    select to_regclass('public.ls_content_jobs_071') as jobs,
           to_regclass('public.ls_content_channels_071') as channels,
           to_regprocedure('public.ls_content_studio_071()') as studio,
           to_regprocedure('public.ls_content_job_mark_071(uuid,text,text,text)') as mark`)
  assert.equal(check.rows[0].jobs, null)
  assert.equal(check.rows[0].channels, null)
  assert.equal(check.rows[0].studio, null)
  assert.equal(check.rows[0].mark, null)
  const bucket = await db.query("select count(*)::int as total from storage.buckets where id = 'content-media'")
  assert.equal(bucket.rows[0].total, 1, 'bucket with objects is preserved for manual cleanup')
  await db.close()
})
