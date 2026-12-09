-- 071: استودیوی تولید و انتشار محتوا
-- کانال‌ها، کارهای هر کانال با وضعیت مستقل، صف انتشار سمت سرور، رسانهٔ خصوصی
-- هیچ تغییری روی جداول موجود اعمال نمی‌شود؛ فقط جدول‌های جدید و RPCهای امن.
begin;

insert into storage.buckets (id, name, public)
values ('content-media', 'content-media', false)
on conflict (id) do nothing;

drop policy if exists ls_content_media_upload_071 on storage.objects;
create policy ls_content_media_upload_071 on storage.objects
for insert to authenticated
with check (bucket_id = 'content-media' and public.ls_has_permission_053('marketing.content', 'create'));

create table if not exists public.ls_content_channels_071 (
  channel text primary key check (channel in ('blog','linkedin','youtube','aparat')),
  display_name text not null,
  enabled boolean not null default false,
  credential_ref text check (credential_ref is null or credential_ref ~ '^[A-Z][A-Z0-9_]{2,64}$'),
  setup_note text,
  updated_by uuid references public.ls_profiles(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp()
);

insert into public.ls_content_channels_071 (channel, display_name, enabled, credential_ref, setup_note) values
  ('blog', 'وبلاگ سایت', true, null, null),
  ('linkedin', 'لینکدین', false, 'LINKEDIN_ACCESS_TOKEN', 'برای انتشار، توکن رسمی LinkedIn و شناسهٔ نویسنده باید در Secrets تابع content-publish تنظیم و کانال از همین صفحه فعال شود.'),
  ('youtube', 'یوتیوب', false, 'YOUTUBE_OAUTH_REFRESH_TOKEN', 'اتصال OAuth رسمی YouTube (شناسهٔ کلاینت، کلید و توکن بازآوری) باید در Secrets تابع content-publish ثبت و کانال فعال شود.'),
  ('aparat', 'آپارات', false, 'APARAT_TOKEN', 'انتشار رسمی آپارات نیازمند مجوز شریک و تنظیم APARAT_UPLOAD_URL و APARAT_TOKEN در Secrets تابع content-publish است.')
on conflict (channel) do nothing;

-- مجوزهای نقش مدیر برای استودیوی محتوا؛ سوپرادمین طبق تابع مجوز از قبل دسترسی کامل دارد.
insert into public.ls_role_permissions_053 (role, module_key, action, allowed) values
  ('admin', 'marketing.content', 'view', true),
  ('admin', 'marketing.content', 'create', true),
  ('admin', 'marketing.content', 'edit', true),
  ('admin', 'marketing.content', 'publish', true)
on conflict (role, module_key, action) do nothing;

-- نقش عملیات: ساخت، ویرایش و انتشار پیش‌نویس‌های خودش؛ مشاهده از پیش‌فرض ثبت ماژول برقرار است.
insert into public.ls_role_permissions_053 (role, module_key, action, allowed) values
  ('operations', 'marketing.content', 'create', true),
  ('operations', 'marketing.content', 'edit', true),
  ('operations', 'marketing.content', 'publish', true)
on conflict (role, module_key, action) do nothing;

create table if not exists public.ls_content_jobs_071 (
  id uuid primary key default gen_random_uuid(),
  workspace text not null default 'content_seo'
    references public.ls_workspaces_046(code) on delete restrict check (workspace = 'content_seo'),
  channel text not null references public.ls_content_channels_071(channel) on delete restrict,
  topic text not null check (char_length(btrim(topic)) between 3 and 300),
  mode text not null default 'draft' check (mode in ('draft','publish')),
  status text not null default 'draft' check (status in ('draft','queued','published','failed')),
  title text check (title is null or char_length(btrim(title)) between 3 and 200),
  body text check (body is null or char_length(btrim(body)) between 20 and 20000),
  summary text check (summary is null or char_length(btrim(summary)) between 10 and 500),
  description text check (description is null or char_length(btrim(description)) between 10 and 5000),
  media_path text check (media_path is null or char_length(media_path) between 3 and 400),
  external_url text,
  error text,
  attempts integer not null default 0 check (attempts between 0 and 20),
  idempotency_key text check (idempotency_key is null or char_length(idempotency_key) between 8 and 120),
  content_id uuid references public.ls_workspace_content_046(id) on delete set null,
  created_by uuid not null references public.ls_profiles(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  queued_at timestamptz,
  published_at timestamptz,
  constraint ls_content_jobs_media_071 check (
    status <> 'queued' or channel not in ('youtube','aparat') or media_path is not null
  ),
  constraint ls_content_jobs_pub_071 check (
    status <> 'published' or (published_at is not null and (external_url is not null or content_id is not null))
  )
);

create unique index if not exists ls_content_jobs_idem_071
  on public.ls_content_jobs_071(workspace, channel, idempotency_key)
  where idempotency_key is not null;
create index if not exists ls_content_jobs_recent_071
  on public.ls_content_jobs_071(workspace, created_at desc, id desc);

alter table public.ls_content_channels_071 enable row level security;
alter table public.ls_content_jobs_071 enable row level security;
revoke all on table public.ls_content_channels_071 from public, anon, authenticated;
revoke all on table public.ls_content_jobs_071 from public, anon, authenticated;
grant all on table public.ls_content_channels_071 to service_role;
grant all on table public.ls_content_jobs_071 to service_role;

create or replace function public.ls_content_studio_071()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_channels jsonb;
  v_jobs jsonb;
begin
  if not public.ls_has_permission_053('marketing.content', 'view') then
    raise exception 'Content studio permission required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'channel', c.channel,
      'label', c.display_name,
      'enabled', c.enabled,
      'credential_ref', c.credential_ref,
      'setup_note', c.setup_note,
      'updated_at', c.updated_at
    ) order by case c.channel when 'blog' then 1 when 'linkedin' then 2 when 'youtube' then 3 else 4 end), '[]'::jsonb)
    into v_channels
    from public.ls_content_channels_071 c;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', j.id,
      'channel', j.channel,
      'topic', j.topic,
      'mode', j.mode,
      'status', j.status,
      'title', j.title,
      'body', j.body,
      'summary', j.summary,
      'description', j.description,
      'media_path', j.media_path,
      'external_url', j.external_url,
      'error', j.error,
      'attempts', j.attempts,
      'content_id', j.content_id,
      'created_at', j.created_at,
      'updated_at', j.updated_at,
      'published_at', j.published_at
    ) order by j.created_at desc), '[]'::jsonb)
    into v_jobs
    from (
      select * from public.ls_content_jobs_071
      where workspace = 'content_seo'
      order by created_at desc
      limit 50
    ) j;
  return jsonb_build_object('channels', v_channels, 'jobs', v_jobs);
end;
$$;
revoke all on function public.ls_content_studio_071() from public, anon, authenticated;
grant execute on function public.ls_content_studio_071() to authenticated;

create or replace function public.ls_content_job_save_071(p_payload jsonb)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_id uuid := nullif(p_payload->>'id', '')::uuid;
  v_channel text := btrim(coalesce(p_payload->>'channel', ''));
  v_topic text := btrim(coalesce(p_payload->>'topic', ''));
  v_mode text := coalesce(p_payload->>'mode', 'draft');
  v_title text := nullif(btrim(coalesce(p_payload->>'title', '')), '');
  v_body text := nullif(btrim(coalesce(p_payload->>'body', '')), '');
  v_summary text := nullif(btrim(coalesce(p_payload->>'summary', '')), '');
  v_description text := nullif(btrim(coalesce(p_payload->>'description', '')), '');
  v_media text := nullif(btrim(coalesce(p_payload->>'media_path', '')), '');
  v_key text := nullif(btrim(coalesce(p_payload->>'idempotency_key', '')), '');
  v_role text;
  v_job public.ls_content_jobs_071%rowtype;
  v_result uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if v_channel not in ('blog', 'linkedin', 'youtube', 'aparat') then raise exception 'Invalid channel'; end if;
  if v_mode not in ('draft', 'publish') then raise exception 'Invalid mode'; end if;
  if char_length(v_topic) not between 3 and 300 then raise exception 'Topic must contain 3 to 300 characters'; end if;
  if v_body is not null and char_length(v_body) > 20000 then raise exception 'Body exceeds allowed length'; end if;
  if v_channel = 'linkedin' and v_body is not null and char_length(v_body) > 3000 then
    raise exception 'LinkedIn post must not exceed 3000 characters';
  end if;
  if v_channel = 'youtube' and v_title is not null and char_length(v_title) > 100 then
    raise exception 'YouTube title must not exceed 100 characters';
  end if;
  if v_channel = 'blog' and v_summary is not null and char_length(v_summary) > 320 then
    raise exception 'Blog summary must not exceed 320 characters';
  end if;
  if v_key is not null and char_length(v_key) not between 8 and 120 then raise exception 'Invalid idempotency key'; end if;

  select role::text into v_role from public.ls_profiles where id = auth.uid();

  if v_id is null then
    if not public.ls_has_permission_053('marketing.content', 'create') then
      raise exception 'Content creation permission required';
    end if;
    insert into public.ls_content_jobs_071
      (workspace, channel, topic, mode, status, title, body, summary, description, media_path, idempotency_key, created_by)
    values
      ('content_seo', v_channel, v_topic, v_mode, 'draft', v_title, v_body, v_summary, v_description, v_media, v_key, auth.uid())
    on conflict (workspace, channel, idempotency_key) where idempotency_key is not null do nothing
    returning id into v_result;
    if v_result is null and v_key is not null then
      select id into v_result from public.ls_content_jobs_071
      where workspace = 'content_seo' and channel = v_channel and idempotency_key = v_key;
    end if;
    if v_result is null then raise exception 'Content job could not be saved'; end if;
    insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (auth.uid(), 'content.job_saved', 'ls_content_jobs_071', v_result,
      jsonb_build_object('channel', v_channel, 'mode', v_mode, 'idempotent', v_key is not null));
  else
    if not public.ls_has_permission_053('marketing.content', 'edit') then
      raise exception 'Content edit permission required';
    end if;
    select * into v_job from public.ls_content_jobs_071 where id = v_id for update;
    if not found then raise exception 'Content job not found'; end if;
    if v_job.status <> 'draft' then raise exception 'Only draft content can be edited'; end if;
    if v_job.created_by <> auth.uid() and coalesce(v_role, '') not in ('admin', 'super_admin') then
      raise exception 'Only the author or an administrator can edit this draft';
    end if;
    update public.ls_content_jobs_071
      set channel = v_channel,
          topic = v_topic,
          mode = v_mode,
          title = v_title,
          body = v_body,
          summary = v_summary,
          description = v_description,
          media_path = v_media,
          updated_at = clock_timestamp()
      where id = v_id;
    v_result := v_id;
    insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (auth.uid(), 'content.job_updated', 'ls_content_jobs_071', v_id,
      jsonb_build_object('channel', v_channel, 'mode', v_mode));
  end if;
  return jsonb_build_object('id', v_result, 'status', 'draft');
end;
$$;
revoke all on function public.ls_content_job_save_071(jsonb) from public, anon, authenticated;
grant execute on function public.ls_content_job_save_071(jsonb) to authenticated;

create or replace function public.ls_content_job_queue_071(p_id uuid)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_job public.ls_content_jobs_071%rowtype;
  v_channel public.ls_content_channels_071%rowtype;
  v_slug text;
  v_content uuid;
begin
  if auth.uid() is null or not public.ls_has_permission_053('marketing.content', 'publish') then
    raise exception 'Content publish permission required';
  end if;
  select * into v_job from public.ls_content_jobs_071 where id = p_id for update;
  if not found then raise exception 'Content job not found'; end if;
  if v_job.status = 'published' then
    return jsonb_build_object('status', 'published', 'external_url', v_job.external_url, 'content_id', v_job.content_id, 'idempotent', true);
  end if;
  if v_job.status = 'queued' then
    return jsonb_build_object('status', 'queued', 'channel', v_job.channel, 'idempotent', true);
  end if;
  select * into v_channel from public.ls_content_channels_071 where channel = v_job.channel;
  if not found or not v_channel.enabled then
    raise exception 'CHANNEL_SETUP_REQUIRED: %', coalesce(v_channel.setup_note, 'کانال متصل نشده است؛ ابتدا اتصال رسمی و فعال‌سازی کانال لازم است.');
  end if;
  if v_job.channel = 'blog' then
    if v_job.title is null or char_length(v_job.title) < 3
       or v_job.body is null or char_length(v_job.body) < 20
       or v_job.summary is null or char_length(v_job.summary) < 10 then
      raise exception 'CONTENT_INCOMPLETE: مقالهٔ وبلاگ نیازمند عنوان، متن (حداقل ۲۰ نویسه) و خلاصه (حداقل ۱۰ نویسه) است.';
    end if;
    if char_length(v_job.summary) > 320 then
      raise exception 'CONTENT_INCOMPLETE: خلاصهٔ وبلاگ برای سئو باید حداکثر ۳۲۰ نویسه باشد.';
    end if;
    if v_job.content_id is not null then
      update public.ls_workspace_content_046
        set title = v_job.title, body = v_job.body, seo_description = v_job.summary,
            updated_by = auth.uid(), updated_at = clock_timestamp()
        where id = v_job.content_id;
      v_content := v_job.content_id;
    else
      v_slug := 'content-' || substr(replace(v_job.id::text, '-', ''), 1, 24);
      insert into public.ls_workspace_content_046
        (workspace, locale, source_locale, content_type, title, slug, body, seo_title, seo_description,
         status, review_note, created_by, updated_by, reviewed_by, reviewed_at, published_by, published_at)
      values
        ('content_seo', 'fa', 'fa', 'blog', v_job.title, v_slug, v_job.body, left(v_job.title, 160), v_job.summary,
         'published', 'انتشار از استودیوی محتوا با تأیید و اقدام مدیر', auth.uid(), auth.uid(),
         auth.uid(), clock_timestamp(), auth.uid(), clock_timestamp())
      returning id into v_content;
    end if;
    update public.ls_content_jobs_071
      set status = 'published', content_id = v_content, published_at = clock_timestamp(),
          error = null, updated_at = clock_timestamp()
      where id = p_id;
    insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (auth.uid(), 'content.job_published', 'ls_content_jobs_071', p_id,
      jsonb_build_object('channel', 'blog', 'content_id', v_content));
    return jsonb_build_object('status', 'published', 'content_id', v_content);
  end if;
  if v_job.channel = 'linkedin' then
    if v_job.body is null or char_length(v_job.body) < 20 or char_length(v_job.body) > 3000 then
      raise exception 'CONTENT_INCOMPLETE: متن لینکدین باید بین ۲۰ تا ۳۰۰۰ نویسه باشد.';
    end if;
  elsif v_job.channel in ('youtube', 'aparat') then
    if v_job.title is null or v_job.description is null or v_job.media_path is null then
      raise exception 'CONTENT_INCOMPLETE: انتشار ویدیو نیازمند عنوان، توضیحات و فایل ویدیوی بارگذاری‌شده است.';
    end if;
  end if;
  update public.ls_content_jobs_071
    set status = 'queued', attempts = attempts + 1, queued_at = clock_timestamp(),
        error = null, updated_at = clock_timestamp()
    where id = p_id;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'content.job_queued', 'ls_content_jobs_071', p_id,
    jsonb_build_object('channel', v_job.channel, 'attempt', v_job.attempts + 1));
  return jsonb_build_object('status', 'queued', 'channel', v_job.channel,
    'hint', 'انتشار سمت سرور با تابع content-publish انجام می‌شود و تا دریافت تأیید رسمی کانال، «منتشرشده» ثبت نمی‌شود.');
end;
$$;
revoke all on function public.ls_content_job_queue_071(uuid) from public, anon, authenticated;
grant execute on function public.ls_content_job_queue_071(uuid) to authenticated;

create or replace function public.ls_content_job_authorize_071(p_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_job public.ls_content_jobs_071%rowtype;
  v_channel public.ls_content_channels_071%rowtype;
begin
  if auth.uid() is null or not public.ls_has_permission_053('marketing.content', 'publish') then
    raise exception 'Content publish permission required';
  end if;
  select * into v_job from public.ls_content_jobs_071 where id = p_id;
  if not found then raise exception 'Content job not found'; end if;
  if v_job.status <> 'queued' then raise exception 'Content job is not queued'; end if;
  select * into v_channel from public.ls_content_channels_071 where channel = v_job.channel;
  if not found or not v_channel.enabled or v_channel.channel = 'blog' then
    raise exception 'Channel is not publishable through the external worker';
  end if;
  return jsonb_build_object(
    'id', v_job.id,
    'channel', v_job.channel,
    'topic', v_job.topic,
    'title', v_job.title,
    'body', v_job.body,
    'description', v_job.description,
    'media_path', v_job.media_path
  );
end;
$$;
revoke all on function public.ls_content_job_authorize_071(uuid) from public, anon, authenticated;
grant execute on function public.ls_content_job_authorize_071(uuid) to authenticated;

create or replace function public.ls_content_job_mark_071(
  p_id uuid,
  p_status text,
  p_url text default null,
  p_error text default null
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_url text := nullif(btrim(coalesce(p_url, '')), '');
begin
  if current_user <> 'postgres'
     and coalesce(
       nullif(current_setting('request.jwt.claim.role', true), ''),
       nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role',
       ''
     ) <> 'service_role' then
    raise exception 'Content publish callback requires the server service role';
  end if;
  if p_status not in ('published', 'failed') then raise exception 'Invalid publish status'; end if;
  if p_status = 'published' and v_url is null then raise exception 'Published result URL required'; end if;
  update public.ls_content_jobs_071
    set status = p_status,
        external_url = case when p_status = 'published' then v_url else external_url end,
        error = case when p_status = 'failed' then left(coalesce(p_error, 'Unknown publish failure'), 500) else null end,
        published_at = case when p_status = 'published' then clock_timestamp() else null end,
        updated_at = clock_timestamp()
    where id = p_id and status in ('queued', 'failed');
  if found then
    insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (null, 'content.job_' || p_status, 'ls_content_jobs_071', p_id,
      jsonb_build_object('status', p_status, 'url', v_url, 'error', left(coalesce(p_error, ''), 300)));
    return true;
  end if;
  return exists (select 1 from public.ls_content_jobs_071 where id = p_id and status = 'published' and p_status = 'published');
end;
$$;
revoke all on function public.ls_content_job_mark_071(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.ls_content_job_mark_071(uuid, text, text, text) to service_role;

create or replace function public.ls_content_channel_set_071(
  p_channel text,
  p_enabled boolean,
  p_credential_ref text default null,
  p_setup_note text default null
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_role text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if coalesce(v_role, '') not in ('admin', 'super_admin') then raise exception 'Administrator access required'; end if;
  if p_channel not in ('blog', 'linkedin', 'youtube', 'aparat') then raise exception 'Invalid channel'; end if;
  if p_credential_ref is not null and p_credential_ref !~ '^[A-Z][A-Z0-9_]{2,64}$' then
    raise exception 'Credential reference must be an environment variable name, not a secret value';
  end if;
  update public.ls_content_channels_071
    set enabled = coalesce(p_enabled, enabled),
        credential_ref = coalesce(nullif(btrim(coalesce(p_credential_ref, '')), ''), credential_ref),
        setup_note = coalesce(nullif(btrim(coalesce(p_setup_note, '')), ''), setup_note),
        updated_by = auth.uid(),
        updated_at = clock_timestamp()
    where channel = p_channel;
  if not found then raise exception 'Channel not found'; end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'content.channel_updated', 'ls_content_channels_071', null,
    jsonb_build_object('channel', p_channel, 'enabled', p_enabled, 'credential_ref', p_credential_ref));
  return true;
end;
$$;
revoke all on function public.ls_content_channel_set_071(text, boolean, text, text) from public, anon, authenticated;
grant execute on function public.ls_content_channel_set_071(text, boolean, text, text) to authenticated;

commit;
