-- 032: مدارک خصوصی، بارگذاری کنترل‌شده و بررسی توسط مدیر سامانه
begin;

create table if not exists public.ls_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.ls_profiles(id) on delete cascade,
  order_id uuid references public.ls_orders(id) on delete set null,
  doc_type text not null check (doc_type in ('quality_cert','waybill','payment_receipt','legal','proforma','other')),
  file_name text not null check (length(btrim(file_name)) between 1 and 255),
  storage_path text not null check (length(storage_path) between 1 and 1024),
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png','image/webp')),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  status text not null default 'submitted' check (status in ('submitted','in_review','approved','rejected')),
  review_note text check (review_note is null or length(btrim(review_note)) between 1 and 1000),
  created_at timestamptz not null default now(),
  constraint ls_documents_rejection_reason check (status <> 'rejected' or nullif(btrim(review_note),'') is not null)
);
create unique index if not exists ls_documents_storage_path_idx on public.ls_documents(storage_path);
create index if not exists ls_documents_owner_created_idx on public.ls_documents(owner_id,created_at desc);
create index if not exists ls_documents_order_idx on public.ls_documents(order_id);
create index if not exists ls_documents_status_created_idx on public.ls_documents(status,created_at desc);

-- دسترسی به سفارش بدون حلقهٔ RLS؛ نقش فروشنده مطابق محدودیت 019 است.
create or replace function public.ls_document_order_access(p_order uuid)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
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
          or (
            public.ls_is_vendor_member(o.vendor_id)
            and exists (
              select 1 from public.ls_profiles p
              where p.id = auth.uid() and p.role in ('vendor_owner','vendor_staff')
            )
          )
        )
    )
  )
$$;

-- مسیرUpload باید متعلق به خود کاربر یا سفارش قابل‌دسترسی باشد.
create or replace function public.ls_document_upload_path_allowed(p_path text)
returns boolean
language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_order uuid;
begin
  if auth.uid() is null or p_path is null then return false; end if;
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
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and (
    public.ls_is_admin()
    or exists (
      select 1
      from public.ls_documents d
      where d.storage_path = p_path
        and (d.owner_id = auth.uid() or public.ls_document_order_access(d.order_id))
    )
  )
$$;

-- پاک‌سازی فقط برای فایل بارگذاری‌شده‌ای که هنوز رکورد مدرک ندارد.
create or replace function public.ls_document_storage_deletable(p_path text)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and (
    public.ls_is_admin()
    or (
      public.ls_document_upload_path_allowed(p_path)
      and not exists (select 1 from public.ls_documents d where d.storage_path = p_path)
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

alter table public.ls_documents enable row level security;
revoke all on public.ls_documents from public, anon, authenticated;
grant select, insert (owner_id,order_id,doc_type,file_name,storage_path,mime_type,size_bytes,status)
  on public.ls_documents to authenticated;

drop policy if exists ls_documents_select on public.ls_documents;
create policy ls_documents_select on public.ls_documents for select to authenticated using (
  owner_id = auth.uid()
  or public.ls_is_admin()
  or public.ls_document_order_access(order_id)
);

drop policy if exists ls_documents_insert on public.ls_documents;
create policy ls_documents_insert on public.ls_documents for insert to authenticated with check (
  auth.uid() is not null
  and (owner_id = auth.uid() or public.ls_is_admin())
  and status = 'submitted'
  and review_note is null
  and (order_id is null or public.ls_document_order_access(order_id))
  and (
    (order_id is null and storage_path like auth.uid()::text || '/%')
    or (order_id is not null and storage_path like 'order/' || order_id::text || '/%')
  )
);

-- تغییر وضعیت فقط با ls_doc_review انجام می‌شود.
drop policy if exists ls_documents_no_client_update on public.ls_documents;
create policy ls_documents_no_client_update on public.ls_documents as restrictive
  for update to authenticated using (false) with check (false);
drop policy if exists ls_documents_no_client_delete on public.ls_documents;
create policy ls_documents_no_client_delete on public.ls_documents as restrictive
  for delete to authenticated using (false);

create or replace function public.ls_doc_review(p_doc uuid, p_status text, p_note text default null)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_doc public.ls_documents%rowtype;
  v_note text := nullif(btrim(coalesce(p_note,'')),'');
begin
  if auth.uid() is null or not public.ls_is_admin() then
    raise exception 'فقط مدیر سامانه مجاز به بررسی مدرک است';
  end if;
  if p_doc is null then
    raise exception 'شناسهٔ مدرک الزامی است';
  end if;
  if p_status not in ('in_review','approved','rejected') then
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
  if not (
    (v_doc.status = 'submitted' and p_status in ('in_review','approved','rejected'))
    or (v_doc.status = 'in_review' and p_status in ('approved','rejected'))
  ) then
    raise exception 'این تغییر وضعیت برای مدرک مجاز نیست';
  end if;

  update public.ls_documents
  set status = p_status, review_note = v_note
  where id = p_doc;
  return true;
end
$$;
revoke all on function public.ls_doc_review(uuid,text,text) from public, anon, authenticated;
grant execute on function public.ls_doc_review(uuid,text,text) to authenticated;

-- باکت خصوصی؛ در Supabaseهای قدیمی‌تر ستون MIME نادیده گرفته می‌شود.
do $bucket$
declare
  v_has_mime boolean;
begin
  if to_regclass('storage.buckets') is null then
    raise exception 'سرویس Storage Supabase در دسترس نیست';
  end if;
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types'
  ) into v_has_mime;
  if v_has_mime then
    insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
    values ('sazeyar-docs','sazeyar-docs',false,10485760,
            array['application/pdf','image/jpeg','image/png','image/webp']::text[])
    on conflict(id) do update set
      public = false, file_size_limit = 10485760, allowed_mime_types = excluded.allowed_mime_types;
  else
    insert into storage.buckets(id,name,public,file_size_limit)
    values ('sazeyar-docs','sazeyar-docs',false,10485760)
    on conflict(id) do update set public = false, file_size_limit = 10485760;
  end if;
end
$bucket$;

alter table storage.objects enable row level security;
drop policy if exists ls_docs_storage_select on storage.objects;
create policy ls_docs_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'sazeyar-docs' and public.ls_document_storage_readable(name));
drop policy if exists ls_docs_storage_insert on storage.objects;
create policy ls_docs_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'sazeyar-docs' and public.ls_document_upload_path_allowed(name));
drop policy if exists ls_docs_storage_delete on storage.objects;
create policy ls_docs_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'sazeyar-docs' and public.ls_document_storage_deletable(name));

commit;
