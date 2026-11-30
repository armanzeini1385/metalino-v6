-- 009: snapshot inherited EXECUTE grants, then enforce least privilege.
-- Trigger functions remain executable by their table owner, not by clients.
begin;
set local search_path = pg_catalog, public, pg_temp;

create schema if not exists ls_acl_009;
revoke all on schema ls_acl_009 from public, anon, authenticated;
create table if not exists ls_acl_009.previous (
  sig text not null,
  grantee oid not null,
  is_grantable boolean not null,
  primary key(sig,grantee)
);
create unique index if not exists ls_acl_009_previous_key on ls_acl_009.previous(sig,grantee);

do $$
declare
  f regprocedure;
  v_proacl aclitem[];
  v_owner oid;
begin
  foreach f in array array[
    'public.ls_accept_quote_offer(uuid)'::regprocedure,
    'public.ls_admin_approve_vendor(uuid)'::regprocedure,
    'public.ls_bootstrap_profile()'::regprocedure,
    'public.ls_guard_profile_role()'::regprocedure,
    'public.ls_is_admin()'::regprocedure,
    'public.ls_is_vendor_member(uuid)'::regprocedure,
    'public.ls_my_vendor_application()'::regprocedure,
    'public.ls_quote_has_vendor_assignment(uuid)'::regprocedure,
    'public.ls_request_vendor_account(text,text,text)'::regprocedure,
    'public.ls_submit_itemized_offer(uuid,uuid,integer,text,jsonb)'::regprocedure,
    'public.ls_submit_quote(text,uuid[])'::regprocedure,
    'public.ls_touch_updated_at()'::regprocedure,
    'public.ls_update_order_status(uuid,public.ls_order_status,text)'::regprocedure
  ] loop
    select p.proacl,p.proowner into v_proacl,v_owner
    from pg_catalog.pg_proc p where p.oid=f;
    insert into ls_acl_009.previous(sig,grantee,is_grantable)
    select f::text,a.grantee,a.is_grantable
    from aclexplode(coalesce(v_proacl,acldefault('f',v_owner))) a
    where a.grantee in (0,'anon'::regrole,'authenticated'::regrole)
      and a.privilege_type='EXECUTE'
    on conflict(sig,grantee) do nothing;

    if f in (
      'public.ls_submit_itemized_offer(uuid,uuid,integer,text,jsonb)'::regprocedure,
      'public.ls_accept_quote_offer(uuid)'::regprocedure
    ) then
      execute format('alter function %s security definer set search_path to pg_catalog, pg_temp set row_security = off',f);
    end if;
    execute format('revoke execute on function %s from public,anon,authenticated',f);
    if f in (
      'public.ls_accept_quote_offer(uuid)'::regprocedure,
      'public.ls_admin_approve_vendor(uuid)'::regprocedure,
      'public.ls_is_admin()'::regprocedure,
      'public.ls_is_vendor_member(uuid)'::regprocedure,
      'public.ls_my_vendor_application()'::regprocedure,
      'public.ls_quote_has_vendor_assignment(uuid)'::regprocedure,
      'public.ls_request_vendor_account(text,text,text)'::regprocedure,
      'public.ls_submit_itemized_offer(uuid,uuid,integer,text,jsonb)'::regprocedure,
      'public.ls_submit_quote(text,uuid[])'::regprocedure,
      'public.ls_update_order_status(uuid,public.ls_order_status,text)'::regprocedure
    ) then
      execute format('grant execute on function %s to authenticated',f);
    end if;
    if has_function_privilege('anon',f,'EXECUTE') then
      raise exception 'Unexpected inherited EXECUTE for %',f;
    end if;
  end loop;
end $$;
commit;
