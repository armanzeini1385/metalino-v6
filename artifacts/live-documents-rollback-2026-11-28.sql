begin;

do $rollback_preflight$
declare
  v_status_type text;
begin
  select format_type(a.atttypid, a.atttypmod) into v_status_type
  from pg_catalog.pg_attribute a
  where a.attrelid = 'public.ls_documents'::regclass
    and a.attname = 'status'
    and a.attnum > 0
    and not a.attisdropped;
  if v_status_type is distinct from 'ls_doc_status' then
    raise exception 'Rollback requires the live ls_doc_status document schema';
  end if;
  if to_regprocedure('public.ls_doc_review(uuid,text,text)') is null
    or to_regprocedure('public.ls_document_finalize(uuid,text,text,text,text,bigint)') is null then
    raise exception 'Document remediation functions are not in the expected state';
  end if;
end
$rollback_preflight$;

drop function public.ls_document_finalize(uuid, text, text, text, text, bigint);

drop policy if exists ls_documents_rpc_only_insert_050 on public.ls_documents;
drop policy if exists ls_documents_rpc_only_update_050 on public.ls_documents;
drop policy if exists ls_documents_rpc_only_delete_050 on public.ls_documents;
drop policy if exists ls_documents_select on public.ls_documents;
create policy ls_documents_select on public.ls_documents for select to authenticated using (
  owner_id = auth.uid()
  or public.ls_is_admin()
  or (order_id is not null and public.ls_doc_order_party(order_id))
);
create policy ls_documents_insert on public.ls_documents for insert to authenticated with check (
  owner_id = auth.uid()
  and status = 'submitted'
  and (order_id is null or public.ls_doc_order_party(order_id))
);

drop policy if exists ls_document_events_rpc_only_insert_050 on public.ls_document_events;
drop policy if exists ls_document_events_rpc_only_update_050 on public.ls_document_events;
drop policy if exists ls_document_events_rpc_only_delete_050 on public.ls_document_events;
drop policy if exists ls_document_events_select on public.ls_document_events;
create policy ls_document_events_select on public.ls_document_events for select to authenticated using (
  exists (
    select 1 from public.ls_documents d
    where d.id = ls_document_events.document_id
      and (
        d.owner_id = auth.uid()
        or public.ls_is_admin()
        or (d.order_id is not null and public.ls_doc_order_party(d.order_id))
      )
  )
);

drop policy if exists ls_docs_storage_select on storage.objects;
drop policy if exists ls_docs_storage_insert on storage.objects;
drop policy if exists ls_docs_storage_update on storage.objects;
drop policy if exists ls_docs_storage_delete on storage.objects;
create policy sy_docs_select on storage.objects for select to authenticated
  using (bucket_id = 'sazeyar-docs' and public.ls_docs_can_access(name));
create policy sy_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'sazeyar-docs' and public.ls_docs_can_access(name));
create policy sy_docs_update on storage.objects for update to authenticated
  using (bucket_id = 'sazeyar-docs' and public.ls_docs_can_access(name))
  with check (bucket_id = 'sazeyar-docs' and public.ls_docs_can_access(name));
create policy sy_docs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'sazeyar-docs' and public.ls_is_admin());

drop function public.ls_doc_review(uuid, text, text);
create or replace function public.ls_doc_review(
  p_doc uuid,
  p_status ls_doc_status,
  p_note text default null
)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.ls_is_admin() then raise exception 'فقط ادمین مجاز است'; end if;
  if p_status = 'submitted' then raise exception 'وضعیت نامعتبر'; end if;
  if p_status = 'rejected' and coalesce(btrim(p_note),'')='' then raise exception 'دلیل رد الزامی است'; end if;
  update public.ls_documents
    set status=p_status, review_note=p_note,
        reviewed_by=auth.uid(), reviewed_at=now()
    where id=p_doc;
  if not found then raise exception 'مدرک پیدا نشد'; end if;
  insert into public.ls_document_events(document_id,status,note,actor_id)
    values (p_doc,p_status,p_note,auth.uid());
end
$$;
revoke all on function public.ls_doc_review(uuid, ls_doc_status, text) from public, anon, authenticated;
grant execute on function public.ls_doc_review(uuid, ls_doc_status, text) to authenticated, service_role;

create or replace function public.ls_doc_log_insert()
returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  insert into public.ls_document_events(document_id,status,note,actor_id)
    values (new.id,new.status,'ثبت مدرک',new.owner_id);
  return new;
end
$$;
revoke all on function public.ls_doc_log_insert() from public, anon, authenticated;
grant execute on function public.ls_doc_log_insert() to service_role;

create or replace function public.ls_doc_order_party(p_order uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.ls_orders o where o.id=p_order and (
    o.customer_id=auth.uid()
    or exists (select 1 from public.ls_vendor_users vu where vu.vendor_id=o.vendor_id and vu.user_id=auth.uid())
    or exists (select 1 from public.ls_vendors v where v.id=o.vendor_id and v.owner_id=auth.uid()))
  )
$$;
revoke all on function public.ls_doc_order_party(uuid) from public, anon, authenticated;
grant execute on function public.ls_doc_order_party(uuid) to authenticated, service_role;

create or replace function public.ls_docs_can_access(p_name text)
returns boolean
language plpgsql stable security definer
set search_path = public
as $$
declare
  parts text[];
  oid uuid;
begin
  if auth.uid() is null then return false; end if;
  if public.ls_is_admin() then return true; end if;
  parts := string_to_array(p_name,'/');
  if parts[1] = auth.uid()::text then return true; end if;
  if parts[1] = 'order' and parts[2] ~ '^[0-9a-fA-F-]{36}$' then
    oid := parts[2]::uuid;
    return exists (select 1 from public.ls_orders o
      where o.id=oid and (
        o.customer_id=auth.uid()
        or exists (select 1 from public.ls_vendor_users vu where vu.vendor_id=o.vendor_id and vu.user_id=auth.uid())
        or exists (select 1 from public.ls_vendors v where v.id=o.vendor_id and v.owner_id=auth.uid())));
  end if;
  return false;
end
$$;
revoke all on function public.ls_docs_can_access(text) from public, anon, authenticated;
grant execute on function public.ls_docs_can_access(text) to authenticated, service_role;

drop function if exists public.ls_document_order_access(uuid);
drop function if exists public.ls_document_upload_path_allowed(text);
drop function if exists public.ls_document_storage_readable(text);
drop function if exists public.ls_document_storage_deletable(text);

revoke all on public.ls_documents from public, anon, authenticated;
grant select, insert, update, delete on public.ls_documents to authenticated;
revoke all on public.ls_document_events from public, anon, authenticated;
grant select, insert, update, delete on public.ls_document_events to authenticated;

commit;
