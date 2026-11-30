begin;

do $preflight$
begin
  if to_regclass('public.ls_documents') is null
    or to_regclass('public.ls_orders') is null
    or to_regclass('public.ls_vendors') is null
    or to_regclass('public.ls_vendor_users') is null
    or to_regclass('storage.objects') is null
    or to_regclass('storage.buckets') is null then
    raise exception 'Document remediation prerequisites are missing';
  end if;
  if not exists (select 1 from storage.buckets where id = 'sazeyar-docs' and public = false) then
    raise exception 'The private sazeyar-docs bucket is required';
  end if;
end
$preflight$;

create table if not exists public.ls_document_events (
  id bigserial primary key,
  document_id uuid not null references public.ls_documents(id) on delete cascade,
  status text not null,
  previous_status text,
  note text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
alter table public.ls_document_events enable row level security;
alter table public.ls_document_events add column if not exists previous_status text;
create index if not exists ls_document_events_document_created_idx
  on public.ls_document_events(document_id, created_at desc);

create or replace function public.ls_document_order_access(p_order uuid)
returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and (
    public.ls_is_admin()
    or exists (
      select 1
      from public.ls_orders o
      where o.id = p_order
        and (
          o.customer_id = auth.uid()
          or exists (
            select 1 from public.ls_vendor_users vu
            where vu.vendor_id = o.vendor_id and vu.user_id = auth.uid()
          )
          or exists (
            select 1 from public.ls_vendors v
            where v.id = o.vendor_id and v.owner_id = auth.uid()
          )
        )
    )
  )
$$;

create or replace function public.ls_document_upload_path_allowed(p_path text)
returns boolean
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_order uuid;
begin
  if auth.uid() is null or p_path is null or length(p_path) > 1024 then return false; end if;
  if p_path ~ ('^' || auth.uid()::text || '/[^/]+\.(pdf|jpe?g|png|webp)$') then
    return true;
  end if;
  if p_path ~ '^order/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+\.(pdf|jpe?g|png|webp)$' then
    v_order := substring(p_path from '^order/([^/]+)/')::uuid;
    return public.ls_document_order_access(v_order);
  end if;
  return false;
end
$$;

create or replace function public.ls_document_storage_readable(p_path text)
returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and (
    public.ls_is_admin()
    or exists (
      select 1
      from public.ls_documents d
      where d.storage_path = p_path
        and (
          d.owner_id = auth.uid()
          or public.ls_document_order_access(d.order_id)
        )
    )
    or (
      not exists (
        select 1 from public.ls_documents d where d.storage_path = p_path
      )
      and exists (
        select 1
        from storage.objects o
        where o.bucket_id = 'sazeyar-docs'
          and o.name = p_path
          and coalesce(to_jsonb(o) ->> 'owner', to_jsonb(o) ->> 'owner_id') = auth.uid()::text
          and to_jsonb(o) ->> 'archived_at' is null
          and coalesce(to_jsonb(o) ->> 'is_delete_marker', 'false') <> 'true'
      )
    )
  )
$$;

create or replace function public.ls_document_storage_deletable(p_path text)
returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and (
    public.ls_is_admin()
    or (
      public.ls_document_upload_path_allowed(p_path)
      and not exists (
        select 1 from public.ls_documents d where d.storage_path = p_path
      )
    )
  )
$$;

revoke all on function public.ls_document_order_access(uuid),
  public.ls_document_upload_path_allowed(text),
  public.ls_document_storage_readable(text),
  public.ls_document_storage_deletable(text) from public, anon, authenticated;
grant execute on function public.ls_document_order_access(uuid),
  public.ls_document_upload_path_allowed(text),
  public.ls_document_storage_readable(text),
  public.ls_document_storage_deletable(text) to authenticated;

do $review_signature$
declare
  v_status_type text;
  v_signature text;
begin
  select format_type(a.atttypid, a.atttypmod)
    into v_status_type
  from pg_catalog.pg_attribute a
  where a.attrelid = 'public.ls_documents'::regclass
    and a.attname = 'status'
    and a.attnum > 0
    and not a.attisdropped;
  v_signature := format('public.ls_doc_review(uuid,%s,text)', v_status_type);
  if to_regprocedure(v_signature) is not null then
    execute format('drop function public.ls_doc_review(uuid,%s,text)', v_status_type);
  end if;
end
$review_signature$;

create or replace function public.ls_doc_review(
  p_doc uuid,
  p_status text,
  p_note text default null
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_doc public.ls_documents%rowtype;
  v_next public.ls_documents.status%type;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_actor uuid := auth.uid();
  v_has_review_columns boolean;
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'فقط مدیر سامانه مجاز به بررسی مدرک است';
  end if;
  if p_doc is null then
    raise exception 'شناسهٔ مدرک الزامی است';
  end if;
  if p_status not in ('in_review', 'approved', 'rejected') then
    raise exception 'وضعیت بررسی نامعتبر است';
  end if;
  if p_status = 'rejected' and (v_note is null or length(v_note) < 3) then
    raise exception 'دلیل رد مدرک الزامی و باید حداقل ۳ نویسه باشد';
  end if;
  if v_note is not null and length(v_note) > 1000 then
    raise exception 'یادداشت بررسی نمی‌تواند بیش از ۱۰۰۰ نویسه باشد';
  end if;

  select * into v_doc from public.ls_documents where id = p_doc for update;
  if not found then
    raise exception 'مدرک پیدا نشد';
  end if;
  if v_doc.status::text = p_status and v_doc.review_note is not distinct from v_note then
    return true;
  end if;
  if not (
    (v_doc.status::text = 'submitted' and p_status in ('in_review', 'approved', 'rejected'))
    or (v_doc.status::text = 'in_review' and p_status in ('approved', 'rejected'))
  ) then
    raise exception 'این تغییر وضعیت برای مدرک مجاز نیست';
  end if;

  v_next := p_status;
  update public.ls_documents
    set status = v_next, review_note = v_note
    where id = v_doc.id;

  select exists (
    select 1 from pg_catalog.pg_attribute
    where attrelid = 'public.ls_documents'::regclass
      and attname = 'reviewed_by'
      and attnum > 0
      and not attisdropped
  ) into v_has_review_columns;
  if v_has_review_columns then
    execute 'update public.ls_documents set reviewed_by = $1, reviewed_at = now() where id = $2'
      using v_actor, p_doc;
  end if;

  insert into public.ls_document_events(document_id, status, previous_status, note, actor_id)
    values (v_doc.id, v_next, v_doc.status::text, v_note, v_actor);
  return true;
end
$$;

revoke all on function public.ls_doc_review(uuid, text, text) from public, anon, authenticated;
grant execute on function public.ls_doc_review(uuid, text, text) to authenticated, service_role;

create or replace function public.ls_doc_log_insert()
returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
begin
  insert into public.ls_document_events(document_id, status, note, actor_id)
    values (new.id, new.status, 'ثبت مدرک', new.owner_id);
  return new;
end
$$;
revoke all on function public.ls_doc_log_insert() from public, anon, authenticated;
grant execute on function public.ls_doc_log_insert() to service_role;
drop trigger if exists ls_doc_log_insert_t on public.ls_documents;
create trigger ls_doc_log_insert_t after insert on public.ls_documents
  for each row execute function public.ls_doc_log_insert();

create or replace function public.ls_document_finalize(
  p_order_id uuid,
  p_doc_type text,
  p_file_name text,
  p_storage_path text,
  p_mime_type text,
  p_size_bytes bigint
)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_doc public.ls_documents%rowtype;
  v_id uuid;
  v_order uuid;
  v_owner text;
  v_mime text;
  v_size numeric;
  v_archived text;
  v_deleted text;
  v_extension text;
begin
  if v_actor is null then
    raise exception 'برای ثبت مدرک باید وارد حساب خود شوید';
  end if;
  if p_doc_type is null or p_doc_type not in ('quality_cert', 'waybill', 'payment_receipt', 'legal', 'proforma', 'other') then
    raise exception 'نوع مدرک نامعتبر است';
  end if;
  if p_file_name is null or length(btrim(p_file_name)) not between 1 and 255 then
    raise exception 'نام فایل نامعتبر است';
  end if;
  if p_storage_path is null or length(p_storage_path) not between 1 and 1024 then
    raise exception 'مسیر فایل نامعتبر است';
  end if;
  if p_mime_type is null or p_mime_type not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp') then
    raise exception 'نوع فایل پشتیبانی نمی‌شود';
  end if;
  if p_size_bytes is null or p_size_bytes <= 0 or p_size_bytes > 10485760 then
    raise exception 'حجم فایل باید بین ۱ بایت و ۱۰ مگابایت باشد';
  end if;
  if not public.ls_document_upload_path_allowed(p_storage_path) then
    raise exception 'مسیر فایل برای این کاربر یا سفارش مجاز نیست';
  end if;

  v_extension := case p_mime_type
    when 'application/pdf' then 'pdf'
    when 'image/jpeg' then 'jpe?g'
    when 'image/png' then 'png'
    when 'image/webp' then 'webp'
  end;
  if p_storage_path !~ ('\.(' || v_extension || ')$') then
    raise exception 'پسوند فایل با نوع محتوای آن سازگار نیست';
  end if;

  if p_storage_path like 'order/%' then
    v_order := substring(p_storage_path from '^order/([^/]+)/')::uuid;
    if p_order_id is null or p_order_id <> v_order then
      raise exception 'سفارش انتخاب‌شده با مسیر فایل یکسان نیست';
    end if;
  elsif p_order_id is not null then
    raise exception 'فایل شخصی نمی‌تواند به سفارش دیگری متصل شود';
  end if;

  if p_order_id is not null then
    if not exists (select 1 from public.ls_orders where id = p_order_id) then
      raise exception 'سفارش پیدا نشد';
    end if;
    if not public.ls_document_order_access(p_order_id) then
      raise exception 'دسترسی به این سفارش ندارید';
    end if;
  end if;

  select
    coalesce(to_jsonb(o) ->> 'owner', to_jsonb(o) ->> 'owner_id'),
    to_jsonb(o) -> 'metadata' ->> 'mimetype',
    nullif(to_jsonb(o) -> 'metadata' ->> 'size', '')::numeric,
    to_jsonb(o) ->> 'archived_at',
    to_jsonb(o) ->> 'is_delete_marker'
    into v_owner, v_mime, v_size, v_archived, v_deleted
  from storage.objects o
  where o.bucket_id = 'sazeyar-docs' and o.name = p_storage_path
  for update;

  if not found then
    raise exception 'فایل بارگذاری‌شده در فضای خصوصی پیدا نشد';
  end if;
  if v_archived is not null or v_deleted = 'true' then
    raise exception 'فایل بارگذاری‌شده قابل ثبت نیست';
  end if;
  if v_owner is distinct from v_actor::text then
    raise exception 'مالک فایل با کاربر واردشده یکسان نیست';
  end if;
  if lower(v_mime) is distinct from lower(p_mime_type) then
    raise exception 'نوع محتوای فایل با اطلاعات ارسالی یکسان نیست';
  end if;
  if v_size is null or v_size <> p_size_bytes::numeric then
    raise exception 'حجم فایل با اطلاعات ارسالی یکسان نیست';
  end if;

  select * into v_doc from public.ls_documents where storage_path = p_storage_path for update;
  if found then
    if v_doc.owner_id is not distinct from v_actor
      and v_doc.order_id is not distinct from p_order_id
      and v_doc.doc_type = p_doc_type
      and v_doc.file_name = p_file_name
      and v_doc.storage_path = p_storage_path
      and v_doc.mime_type::text = p_mime_type
      and v_doc.size_bytes = p_size_bytes then
      return v_doc.id;
    end if;
    raise exception using errcode = '23505', message = 'این مسیر فایل قبلاً برای مدرک دیگری ثبت شده است';
  end if;

  insert into public.ls_documents(
    owner_id, order_id, doc_type, file_name, storage_path, mime_type, size_bytes, status
  ) values (
    v_actor, p_order_id, p_doc_type, p_file_name, p_storage_path, p_mime_type, p_size_bytes, 'submitted'
  ) returning id into v_id;
  return v_id;
end
$$;
revoke all on function public.ls_document_finalize(uuid, text, text, text, text, bigint) from public, anon, authenticated;
grant execute on function public.ls_document_finalize(uuid, text, text, text, text, bigint) to authenticated;

do $legacy_helpers$
begin
  if to_regprocedure('public.ls_doc_order_party(uuid)') is not null then
    create or replace function public.ls_doc_order_party(p_order uuid)
    returns boolean
    language sql stable security definer
    set search_path = pg_catalog, pg_temp
    set row_security = off
    as $$
      select public.ls_document_order_access(p_order)
    $$;
  end if;
  if to_regprocedure('public.ls_docs_can_access(text)') is not null then
    create or replace function public.ls_docs_can_access(p_name text)
    returns boolean
    language sql stable security definer
    set search_path = pg_catalog, pg_temp
    set row_security = off
    as $$
      select public.ls_document_storage_readable(p_name)
    $$;
  end if;
end
$legacy_helpers$;

revoke all on public.ls_documents from public, anon, authenticated;
grant select on public.ls_documents to authenticated;
revoke all on public.ls_document_events from public, anon, authenticated;
grant select on public.ls_document_events to authenticated;

drop policy if exists ls_documents_select on public.ls_documents;
create policy ls_documents_select on public.ls_documents for select to authenticated using (
  owner_id = auth.uid()
  or public.ls_is_admin()
  or (order_id is not null and public.ls_document_order_access(order_id))
);
drop policy if exists ls_documents_insert on public.ls_documents;
drop policy if exists ls_documents_no_client_update on public.ls_documents;
drop policy if exists ls_documents_no_client_delete on public.ls_documents;
drop policy if exists ls_documents_rpc_only_insert_050 on public.ls_documents;
drop policy if exists ls_documents_rpc_only_update_050 on public.ls_documents;
drop policy if exists ls_documents_rpc_only_delete_050 on public.ls_documents;
create policy ls_documents_rpc_only_insert_050 on public.ls_documents as restrictive
  for insert to authenticated with check (false);
create policy ls_documents_rpc_only_update_050 on public.ls_documents as restrictive
  for update to authenticated using (false) with check (false);
create policy ls_documents_rpc_only_delete_050 on public.ls_documents as restrictive
  for delete to authenticated using (false);

drop policy if exists ls_document_events_select on public.ls_document_events;
create policy ls_document_events_select on public.ls_document_events for select to authenticated using (
  exists (
    select 1 from public.ls_documents d where d.id = ls_document_events.document_id
  )
);
drop policy if exists ls_document_events_rpc_only_insert_050 on public.ls_document_events;
drop policy if exists ls_document_events_rpc_only_update_050 on public.ls_document_events;
drop policy if exists ls_document_events_rpc_only_delete_050 on public.ls_document_events;
create policy ls_document_events_rpc_only_insert_050 on public.ls_document_events as restrictive
  for insert to authenticated with check (false);
create policy ls_document_events_rpc_only_update_050 on public.ls_document_events as restrictive
  for update to authenticated using (false) with check (false);
create policy ls_document_events_rpc_only_delete_050 on public.ls_document_events as restrictive
  for delete to authenticated using (false);

drop policy if exists ls_docs_storage_select on storage.objects;
drop policy if exists ls_docs_storage_insert on storage.objects;
drop policy if exists ls_docs_storage_update on storage.objects;
drop policy if exists ls_docs_storage_delete on storage.objects;
drop policy if exists sy_docs_select on storage.objects;
drop policy if exists sy_docs_insert on storage.objects;
drop policy if exists sy_docs_update on storage.objects;
drop policy if exists sy_docs_delete on storage.objects;
create policy ls_docs_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'sazeyar-docs' and public.ls_document_storage_readable(name));
create policy ls_docs_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'sazeyar-docs' and public.ls_document_upload_path_allowed(name));
create policy ls_docs_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'sazeyar-docs' and public.ls_document_storage_deletable(name));

commit;
