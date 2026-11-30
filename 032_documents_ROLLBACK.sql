-- Rollback 032: remove private-document schema only when no documents or files
-- remain and no later consumer exists. The bucket row is configuration: because
-- 032 may have updated a pre-existing bucket, its prior values cannot be proven.
-- A present bucket therefore aborts the rollback for manual backup restoration.
begin;
set local search_path = pg_catalog, public, pg_temp;

lock table public.ls_documents, storage.objects, storage.buckets
  in access exclusive mode;

do $preflight$
declare
  v_blockers text;
begin
  if exists (select 1 from public.ls_documents) then
    raise exception 'Rollback 032 refused: document metadata exists; preserve it and restore manually';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'sazeyar-docs') then
    raise exception 'Rollback 032 refused: files exist in sazeyar-docs; no storage object may be deleted';
  end if;
  if exists (select 1 from storage.buckets where id = 'sazeyar-docs') then
    raise exception 'Rollback 032 refused: sazeyar-docs bucket configuration exists and cannot be safely attributed or restored';
  end if;

  -- 033 and any custom consumer must be removed before the document helpers.
  select string_agg(n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ' order by n.nspname, p.proname)
    into v_blockers
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname not in ('pg_catalog', 'information_schema')
    and n.nspname !~ '^pg_toast'
    and p.prosrc is not null
    and p.proname not in (
      'ls_document_order_access', 'ls_document_upload_path_allowed',
      'ls_document_storage_readable', 'ls_document_storage_deletable',
      'ls_doc_review'
    )
    and (
      strpos(lower(p.prosrc), 'ls_documents') > 0
      or strpos(lower(p.prosrc), 'ls_document_') > 0
      or strpos(lower(p.prosrc), 'ls_doc_review') > 0
      or strpos(lower(p.prosrc), 'sazeyar-docs') > 0
    );
  if v_blockers is not null then
    raise exception 'Rollback 032 refused: downstream functions depend on documents: %', v_blockers;
  end if;

  if exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('v', 'm')
      and n.nspname not in ('pg_catalog', 'information_schema')
      and (
        strpos(lower(pg_get_viewdef(c.oid)), 'ls_documents') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_document_') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_doc_review') > 0
      )
  ) then
    raise exception 'Rollback 032 refused: a dependent document view exists';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_constraint con
    where con.contype = 'f'
      and con.confrelid = 'public.ls_documents'::regclass
      and con.conrelid <> 'public.ls_documents'::regclass
  ) then
    raise exception 'Rollback 032 refused: an external foreign key depends on ls_documents';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_trigger t
    where t.tgrelid = 'public.ls_documents'::regclass
      and not t.tgisinternal
  ) then
    raise exception 'Rollback 032 refused: a custom trigger depends on ls_documents';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_policy pol
    join pg_catalog.pg_class c on c.oid = pol.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'storage'
      and c.relname = 'objects'
      and pol.polname not in ('ls_docs_storage_select', 'ls_docs_storage_insert', 'ls_docs_storage_delete')
      and (
        strpos(lower(coalesce(pg_get_expr(pol.polqual, pol.polrelid), '')), 'ls_document_') > 0
        or strpos(lower(coalesce(pg_get_expr(pol.polwithcheck, pol.polrelid), '')), 'ls_document_') > 0
        or strpos(lower(coalesce(pg_get_expr(pol.polqual, pol.polrelid), '')), 'sazeyar-docs') > 0
        or strpos(lower(coalesce(pg_get_expr(pol.polwithcheck, pol.polrelid), '')), 'sazeyar-docs') > 0
      )
  ) then
    raise exception 'Rollback 032 refused: a later storage policy depends on document helpers';
  end if;
end
$preflight$;

-- Checks passed. Remove only 032-owned policies/helpers; RLS stays enabled.
drop policy if exists ls_docs_storage_select on storage.objects;
drop policy if exists ls_docs_storage_insert on storage.objects;
drop policy if exists ls_docs_storage_delete on storage.objects;

drop policy if exists ls_documents_select on public.ls_documents;
drop policy if exists ls_documents_insert on public.ls_documents;
drop policy if exists ls_documents_no_client_update on public.ls_documents;
drop policy if exists ls_documents_no_client_delete on public.ls_documents;

drop function if exists public.ls_document_storage_deletable(text);
drop function if exists public.ls_document_storage_readable(text);
drop function if exists public.ls_document_upload_path_allowed(text);
drop function if exists public.ls_doc_review(uuid,text,text);
drop function if exists public.ls_document_order_access(uuid);

drop table public.ls_documents;

commit;
