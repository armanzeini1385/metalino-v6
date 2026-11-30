-- Functional rollback to the read-only live fulfillment prestate captured at 2026-11-28T12:47:32.341262+00:00.
-- Project ID: rdbutldpcxrdjhderowv
-- Snapshot SHA-256: 09a8afb063fb87d3e6b5418792e5695685933822f58dbc4a0d49e0965699d1c1
-- REQUIRES EXPLICIT AUTHORIZATION. This empty, function-only remediation needs no full data backup; use the captured snapshot and fresh prechecks.
-- No business rows are deleted. No tables, policies, triggers, helpers, or other live-only objects are modified or dropped.
-- Deliberately restores the known-broken/security-weak prestate: vendor fulfillment access returns, and ls_update_order_status
-- again calls public.ls_update_order_status_internal_038, which is dropped by this rollback and therefore remains missing.
-- Only the two candidate-created internal functions are dropped, after all five wrapper definitions and ACLs are restored.
-- DROP FUNCTION deliberately omits CASCADE: any dependency that blocks a drop aborts the entire transaction.
begin;
set local search_path = pg_catalog, public, pg_temp;
set local statement_timeout = '10min';
set local lock_timeout = '30s';

do $rollback_preflight$
declare
  v_relation text;
begin
  if current_user <> 'postgres' then
    raise exception 'Fulfillment rollback preflight failed: current_user must be postgres';
  end if;
  if current_database() <> 'postgres' then
    raise exception 'Fulfillment rollback preflight failed: current database must be postgres';
  end if;
  foreach v_relation in array array[
    'public.ls_profiles',
    'public.ls_orders',
    'public.ls_order_holds',
    'public.ls_inventory',
    'public.ls_order_status_history',
    'public.ls_shipments',
    'public.ls_documents',
    'public.ls_delivery_confirmations_037',
    'public.ls_reservation_issues_017',
    'public.ls_payments',
    'public.ls_refunds'
  ] loop
    if to_regclass(v_relation) is null then
      raise exception 'Fulfillment rollback preflight failed: % is missing', v_relation;
    end if;
  end loop;
  if to_regtype('public.ls_order_status') is null then
    raise exception 'Fulfillment rollback preflight failed: public.ls_order_status is missing';
  end if;
  if to_regprocedure('auth.uid()') is null then
    raise exception 'Fulfillment rollback preflight failed: auth.uid() is missing';
  end if;
  if to_regprocedure('public.ls_is_admin()') is null then
    raise exception 'Fulfillment rollback preflight failed: public.ls_is_admin() is missing';
  end if;
  if to_regprocedure('public.ls_is_vendor_member(uuid)') is null then
    raise exception 'Fulfillment rollback preflight failed: public.ls_is_vendor_member(uuid) is missing';
  end if;
  if to_regprocedure('public.ls_order_transition_context_037(uuid,public.ls_order_status)') is null then
    raise exception 'Fulfillment rollback preflight failed: public.ls_order_transition_context_037(uuid,public.ls_order_status) is missing';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = to_regprocedure('public.ls_update_order_status(uuid,public.ls_order_status,text)')
      and pg_get_userbyid(p.proowner) = 'postgres'
      and position('ls_update_order_status_internal_038' in pg_get_functiondef(p.oid)) > 0
  ) then
    raise exception 'Fulfillment rollback preflight failed: ls_update_order_status identity, owner, or candidate body changed';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = to_regprocedure('public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text)')
      and pg_get_userbyid(p.proowner) = 'postgres'
      and position('ls_dispatch_internal_038' in pg_get_functiondef(p.oid)) > 0
  ) then
    raise exception 'Fulfillment rollback preflight failed: ls_dispatch_019 identity, owner, or candidate body changed';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = to_regprocedure('public.ls_operations_transition_037(uuid,public.ls_order_status,text)')
      and pg_get_userbyid(p.proowner) = 'postgres'
      and position('ls_update_order_status_internal_038' in pg_get_functiondef(p.oid)) > 0
  ) then
    raise exception 'Fulfillment rollback preflight failed: ls_operations_transition_037 identity, owner, or candidate body changed';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = to_regprocedure('public.ls_operations_dispatch_037(uuid,text,text,text,text,text,numeric,text,text)')
      and pg_get_userbyid(p.proowner) = 'postgres'
      and position('ls_dispatch_internal_038' in pg_get_functiondef(p.oid)) > 0
  ) then
    raise exception 'Fulfillment rollback preflight failed: ls_operations_dispatch_037 identity, owner, or candidate body changed';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = to_regprocedure('public.ls_customer_confirm_delivery_037(uuid,text,uuid)')
      and pg_get_userbyid(p.proowner) = 'postgres'
      and position('ls_update_order_status_internal_038' in pg_get_functiondef(p.oid)) > 0
  ) then
    raise exception 'Fulfillment rollback preflight failed: ls_customer_confirm_delivery_037 identity, owner, or candidate body changed';
  end if;
  if to_regprocedure('public.ls_dispatch_internal_038(uuid,text,text,text,text,text,numeric,text,text)') is null then
    raise exception 'Fulfillment rollback preflight failed: candidate-created ls_dispatch_internal_038 is missing';
  end if;
  if to_regprocedure('public.ls_update_order_status_internal_038(uuid,public.ls_order_status,text)') is null then
    raise exception 'Fulfillment rollback preflight failed: candidate-created ls_update_order_status_internal_038 is missing';
  end if;
end $rollback_preflight$;

-- Restore the five exact prestate wrapper definitions. pg_get_functiondef output receives a terminating semicolon here.
-- ls_update_order_status (prestate OID 18810, definition MD5 64369432684b0e7ce8aa828e37c60755)
CREATE OR REPLACE FUNCTION public.ls_update_order_status(p_order_id uuid, p_status ls_order_status, p_note text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET row_security TO 'off'
AS $function$
declare
  v_order public.ls_orders%rowtype;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  if p_status = 'delivered'::public.ls_order_status then
    raise exception 'تحویل نهایی فقط با تأیید خریدار ثبت می‌شود';
  end if;
  select * into v_order from public.ls_orders where id = p_order_id for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if not coalesce(public.ls_is_admin(), false)
    and not (
      coalesce(public.ls_is_vendor_member(v_order.vendor_id), false)
      and exists (
        select 1 from public.ls_profiles
        where id = auth.uid() and role::text in ('vendor_staff','vendor_owner')
      )
    ) then
    raise exception 'شما مجاز به تغییر وضعیت این سفارش نیستید';
  end if;
  return public.ls_update_order_status_internal_038(p_order_id, p_status, p_note);
end;
$function$;

-- ls_dispatch_019 (prestate OID 34138, definition MD5 2b550cf56c3fcdec4438709682e4ec55)
CREATE OR REPLACE FUNCTION public.ls_dispatch_019(p_order uuid, p_city text, p_address text, p_recipient text, p_contact text, p_method text, p_cost numeric, p_carrier text, p_tracking text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET row_security TO 'off'
AS $function$
declare
  o public.ls_orders%rowtype;
begin
  select * into o from public.ls_orders where id = p_order for update;
  if auth.uid() is null or not found
    or not (
      coalesce(public.ls_is_admin(), false)
      or (
        coalesce(public.ls_is_vendor_member(o.vendor_id), false)
        and exists (
          select 1 from public.ls_profiles
          where id = auth.uid() and role::text in ('vendor_owner','vendor_staff')
        )
      )
      or public.ls_order_transition_context_037(p_order, 'shipped'::public.ls_order_status)
    ) then raise exception 'Dispatch not permitted'; end if;
  if o.status <> 'loading' or exists (
    select 1 from public.ls_shipments where order_id = o.id
  ) then raise exception 'Already dispatched or not ready'; end if;
  if nullif(btrim(o.delivery_city), '') is not null
    and btrim(o.delivery_city) <> btrim(p_city) then
    raise exception 'Order destination differs';
  end if;
  insert into public.ls_shipments(
    order_id, status, eta, managed_019, destination_city, destination_address,
    recipient, contact, method, freight, freight_currency, carrier, tracking_code
  ) values (
    o.id, 'shipped', o.eta, true, btrim(p_city), btrim(p_address), btrim(p_recipient),
    btrim(p_contact), btrim(p_method), p_cost, o.currency,
    nullif(btrim(p_carrier), ''), nullif(btrim(p_tracking), '')
  );
  perform public.ls_update_order_status(o.id, 'shipped', null);
end
$function$;

-- ls_operations_transition_037 (prestate OID 35209, definition MD5 b39ff8a0ee6113fb8444cc2745d4d9f8)
CREATE OR REPLACE FUNCTION public.ls_operations_transition_037(p_order_id uuid, p_status ls_order_status, p_note text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET row_security TO 'off'
AS $function$
declare
  v_order public.ls_orders%rowtype;
  v_role text;
  v_scope text;
  v_allowed boolean := false;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null or v_role not in ('operations','qc') then
    raise exception 'این تغییر وضعیت فقط برای عملیات یا کنترل کیفیت مجاز است';
  end if;
  if coalesce(length(p_note), 0) > 1000 then
    raise exception 'یادداشت تغییر وضعیت نمی‌تواند بیش از ۱۰۰۰ نویسه باشد';
  end if;
  select * into v_order from public.ls_orders where id = p_order_id for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;

  if v_role = 'operations' then
    v_scope := 'operations_transition_037';
    v_allowed := (v_order.status = 'pending' and p_status = 'confirmed')
      or (v_order.status = 'confirmed' and p_status = 'confirmed');
  else
    v_scope := 'qc_transition_037';
    v_allowed := (v_order.status = 'confirmed' and p_status = 'quality_check')
      or (v_order.status = 'quality_check' and p_status = 'quality_check')
      or (v_order.status = 'quality_check' and p_status = 'loading')
      or (v_order.status = 'loading' and p_status = 'loading');
  end if;
  if not v_allowed then raise exception 'تغییر وضعیت انتخاب‌شده برای این نقش مجاز نیست'; end if;
  if v_order.status = p_status then return true; end if;

  perform set_config(
    'sazeyar.order_transition_037',
    jsonb_build_object(
      'actor', auth.uid(),
      'order_id', p_order_id,
      'status', p_status::text,
      'scope', v_scope
    )::text,
    true
  );
  begin
    perform public.ls_update_order_status(p_order_id, p_status, p_note);
  exception when others then
    perform set_config('sazeyar.order_transition_037', '', true);
    raise;
  end;
  perform set_config('sazeyar.order_transition_037', '', true);
  return true;
end
$function$;

-- ls_operations_dispatch_037 (prestate OID 35210, definition MD5 3fcbf3479b96b7084edd450035c2455e)
CREATE OR REPLACE FUNCTION public.ls_operations_dispatch_037(p_order uuid, p_city text, p_address text, p_recipient text, p_contact text, p_method text, p_cost numeric, p_carrier text, p_tracking text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET row_security TO 'off'
AS $function$
declare
  v_order public.ls_orders%rowtype;
  v_role text;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null or v_role not in ('operations','admin') then
    raise exception 'ثبت ارسال فقط برای عملیات یا مدیر مجاز است';
  end if;
  select * into v_order from public.ls_orders where id = p_order for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if v_order.status <> 'loading' then raise exception 'Already dispatched or not ready'; end if;

  perform set_config(
    'sazeyar.order_transition_037',
    jsonb_build_object(
      'actor', auth.uid(),
      'order_id', p_order,
      'status', 'shipped',
      'scope', 'dispatch_037'
    )::text,
    true
  );
  begin
    perform public.ls_dispatch_019(
      p_order, p_city, p_address, p_recipient, p_contact, p_method, p_cost,
      p_carrier, p_tracking
    );
  exception when others then
    perform set_config('sazeyar.order_transition_037', '', true);
    raise;
  end;
  perform set_config('sazeyar.order_transition_037', '', true);
end
$function$;

-- ls_customer_confirm_delivery_037 (prestate OID 35214, definition MD5 7fd04dea98e44376b8d39fe509b65579)
CREATE OR REPLACE FUNCTION public.ls_customer_confirm_delivery_037(p_order_id uuid, p_note text, p_document_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET row_security TO 'off'
AS $function$
declare
  v_order public.ls_orders%rowtype;
  v_existing public.ls_delivery_confirmations_037%rowtype;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  if length(v_note) not between 5 and 2000 or v_note !~ '[A-Za-zآأإؤئابتثجحخدذرزسشصضطظعغفقكلمنهويىةپچژگکگیء]' then
    raise exception 'یادداشت تحویل باید بین ۵ تا ۲۰۰۰ نویسه و دارای متن معتبر باشد';
  end if;
  if v_note ~* '^(test|testing|sample|example|تست|آزمایشی|نمونه)([[:space:].!_-]*)$' then
    raise exception 'یادداشت تحویل باید شرح واقعی دریافت محموله باشد';
  end if;
  if not exists (
    select 1 from public.ls_profiles
    where id = auth.uid() and role::text = 'customer'
  ) then raise exception 'فقط حساب خریدار می‌تواند تحویل سفارش را تأیید کند'; end if;

  select * into v_order from public.ls_orders where id = p_order_id for update;
  if not found or v_order.customer_id <> auth.uid() then
    raise exception 'این سفارش متعلق به حساب شما نیست';
  end if;
  select * into v_existing
  from public.ls_delivery_confirmations_037 where order_id = p_order_id for update;
  if found then
    if v_existing.note <> v_note or v_existing.document_id is distinct from p_document_id then
      raise exception 'این سفارش قبلاً با یادداشت یا مدرک متفاوت تأیید شده است';
    end if;
    return jsonb_build_object(
      'order_id', v_existing.order_id,
      'confirmation_id', v_existing.order_id,
      'status', 'delivered',
      'already_confirmed', true,
      'confirmed_at', v_existing.confirmed_at
    );
  end if;
  if v_order.status <> 'shipped' then
    raise exception 'تأیید تحویل فقط برای سفارش ارسال‌شده مجاز است';
  end if;
  if p_document_id is not null then
    perform 1 from public.ls_documents d
    where d.id = p_document_id
      and d.owner_id = auth.uid()
      and d.order_id = p_order_id
      and d.status <> 'rejected'
    for share;
    if not found then
      raise exception 'مدرک انتخاب‌شده متعلق به شما و همین سفارش نیست';
    end if;
  end if;

  perform set_config(
    'sazeyar.order_transition_037',
    jsonb_build_object(
      'actor', auth.uid(),
      'order_id', p_order_id,
      'status', 'delivered',
      'scope', 'customer_delivery_037'
    )::text,
    true
  );
  begin
    perform public.ls_update_order_status(p_order_id, 'delivered', v_note);
  exception when others then
    perform set_config('sazeyar.order_transition_037', '', true);
    raise;
  end;
  perform set_config('sazeyar.order_transition_037', '', true);
  insert into public.ls_delivery_confirmations_037(
    order_id, confirmed_by, note, document_id
  ) values (
    p_order_id, auth.uid(), v_note, p_document_id
  );
  return jsonb_build_object(
    'order_id', p_order_id,
    'confirmation_id', p_order_id,
    'status', 'delivered',
    'already_confirmed', false,
    'confirmed_at', clock_timestamp()
  );
end
$function$;

-- Restore exact prestate function ACLs. PUBLIC is emitted as the unquoted role public when present.
-- ACL ls_update_order_status
revoke all on function public.ls_update_order_status(uuid,public.ls_order_status,text) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public.ls_update_order_status(uuid,public.ls_order_status,text) to "authenticated" granted by "postgres";
grant EXECUTE on function public.ls_update_order_status(uuid,public.ls_order_status,text) to "service_role" granted by "postgres";

-- ACL ls_dispatch_019
revoke all on function public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text) to "authenticated" granted by "postgres";
grant EXECUTE on function public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text) to "service_role" granted by "postgres";

-- ACL ls_operations_transition_037
revoke all on function public.ls_operations_transition_037(uuid,public.ls_order_status,text) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public.ls_operations_transition_037(uuid,public.ls_order_status,text) to "authenticated" granted by "postgres";
grant EXECUTE on function public.ls_operations_transition_037(uuid,public.ls_order_status,text) to "service_role" granted by "postgres";

-- ACL ls_operations_dispatch_037
revoke all on function public.ls_operations_dispatch_037(uuid,text,text,text,text,text,numeric,text,text) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public.ls_operations_dispatch_037(uuid,text,text,text,text,text,numeric,text,text) to "authenticated" granted by "postgres";
grant EXECUTE on function public.ls_operations_dispatch_037(uuid,text,text,text,text,text,numeric,text,text) to "service_role" granted by "postgres";

-- ACL ls_customer_confirm_delivery_037
revoke all on function public.ls_customer_confirm_delivery_037(uuid,text,uuid) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public.ls_customer_confirm_delivery_037(uuid,text,uuid) to "authenticated" granted by "postgres";
grant EXECUTE on function public.ls_customer_confirm_delivery_037(uuid,text,uuid) to "service_role" granted by "postgres";

-- Drop only the candidate-created internal functions, dispatch first. No CASCADE and no IF EXISTS.
drop function public.ls_dispatch_internal_038(uuid,text,text,text,text,text,numeric,text,text);
drop function public.ls_update_order_status_internal_038(uuid,public.ls_order_status,text);

do $rollback_verify$
begin
  if md5(pg_get_functiondef(to_regprocedure('public.ls_update_order_status(uuid,public.ls_order_status,text)'))) <> '64369432684b0e7ce8aa828e37c60755' then
    raise exception 'Fulfillment rollback verification failed: ls_update_order_status definition differs from prestate';
  end if;
  if (
    select count(*) from (
      (select
        case when a.grantee = 0 then 'public' else pg_get_userbyid(a.grantee) end as grantee,
        pg_get_userbyid(a.grantor) as grantor,
        a.privilege_type,
        a.is_grantable
      from pg_catalog.pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.oid = to_regprocedure('public.ls_update_order_status(uuid,public.ls_order_status,text)'))
      except
      select * from (values
      ('postgres', 'postgres', 'EXECUTE', false),
      ('authenticated', 'postgres', 'EXECUTE', false),
      ('service_role', 'postgres', 'EXECUTE', false)
      ) as expected(grantee, grantor, privilege_type, is_grantable)
    ) as actual_only
  ) <> 0 or (
    select count(*) from (
      select * from (values
      ('postgres', 'postgres', 'EXECUTE', false),
      ('authenticated', 'postgres', 'EXECUTE', false),
      ('service_role', 'postgres', 'EXECUTE', false)
      ) as expected(grantee, grantor, privilege_type, is_grantable)
      except
      (select
        case when a.grantee = 0 then 'public' else pg_get_userbyid(a.grantee) end as grantee,
        pg_get_userbyid(a.grantor) as grantor,
        a.privilege_type,
        a.is_grantable
      from pg_catalog.pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.oid = to_regprocedure('public.ls_update_order_status(uuid,public.ls_order_status,text)'))
    ) as expected_only
  ) <> 0 then
    raise exception 'Fulfillment rollback verification failed: ls_update_order_status ACL differs from prestate';
  end if;
  if md5(pg_get_functiondef(to_regprocedure('public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text)'))) <> '2b550cf56c3fcdec4438709682e4ec55' then
    raise exception 'Fulfillment rollback verification failed: ls_dispatch_019 definition differs from prestate';
  end if;
  if (
    select count(*) from (
      (select
        case when a.grantee = 0 then 'public' else pg_get_userbyid(a.grantee) end as grantee,
        pg_get_userbyid(a.grantor) as grantor,
        a.privilege_type,
        a.is_grantable
      from pg_catalog.pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.oid = to_regprocedure('public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text)'))
      except
      select * from (values
      ('postgres', 'postgres', 'EXECUTE', false),
      ('authenticated', 'postgres', 'EXECUTE', false),
      ('service_role', 'postgres', 'EXECUTE', false)
      ) as expected(grantee, grantor, privilege_type, is_grantable)
    ) as actual_only
  ) <> 0 or (
    select count(*) from (
      select * from (values
      ('postgres', 'postgres', 'EXECUTE', false),
      ('authenticated', 'postgres', 'EXECUTE', false),
      ('service_role', 'postgres', 'EXECUTE', false)
      ) as expected(grantee, grantor, privilege_type, is_grantable)
      except
      (select
        case when a.grantee = 0 then 'public' else pg_get_userbyid(a.grantee) end as grantee,
        pg_get_userbyid(a.grantor) as grantor,
        a.privilege_type,
        a.is_grantable
      from pg_catalog.pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.oid = to_regprocedure('public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text)'))
    ) as expected_only
  ) <> 0 then
    raise exception 'Fulfillment rollback verification failed: ls_dispatch_019 ACL differs from prestate';
  end if;
  if md5(pg_get_functiondef(to_regprocedure('public.ls_operations_transition_037(uuid,public.ls_order_status,text)'))) <> 'b39ff8a0ee6113fb8444cc2745d4d9f8' then
    raise exception 'Fulfillment rollback verification failed: ls_operations_transition_037 definition differs from prestate';
  end if;
  if (
    select count(*) from (
      (select
        case when a.grantee = 0 then 'public' else pg_get_userbyid(a.grantee) end as grantee,
        pg_get_userbyid(a.grantor) as grantor,
        a.privilege_type,
        a.is_grantable
      from pg_catalog.pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.oid = to_regprocedure('public.ls_operations_transition_037(uuid,public.ls_order_status,text)'))
      except
      select * from (values
      ('postgres', 'postgres', 'EXECUTE', false),
      ('authenticated', 'postgres', 'EXECUTE', false),
      ('service_role', 'postgres', 'EXECUTE', false)
      ) as expected(grantee, grantor, privilege_type, is_grantable)
    ) as actual_only
  ) <> 0 or (
    select count(*) from (
      select * from (values
      ('postgres', 'postgres', 'EXECUTE', false),
      ('authenticated', 'postgres', 'EXECUTE', false),
      ('service_role', 'postgres', 'EXECUTE', false)
      ) as expected(grantee, grantor, privilege_type, is_grantable)
      except
      (select
        case when a.grantee = 0 then 'public' else pg_get_userbyid(a.grantee) end as grantee,
        pg_get_userbyid(a.grantor) as grantor,
        a.privilege_type,
        a.is_grantable
      from pg_catalog.pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.oid = to_regprocedure('public.ls_operations_transition_037(uuid,public.ls_order_status,text)'))
    ) as expected_only
  ) <> 0 then
    raise exception 'Fulfillment rollback verification failed: ls_operations_transition_037 ACL differs from prestate';
  end if;
  if md5(pg_get_functiondef(to_regprocedure('public.ls_operations_dispatch_037(uuid,text,text,text,text,text,numeric,text,text)'))) <> '3fcbf3479b96b7084edd450035c2455e' then
    raise exception 'Fulfillment rollback verification failed: ls_operations_dispatch_037 definition differs from prestate';
  end if;
  if (
    select count(*) from (
      (select
        case when a.grantee = 0 then 'public' else pg_get_userbyid(a.grantee) end as grantee,
        pg_get_userbyid(a.grantor) as grantor,
        a.privilege_type,
        a.is_grantable
      from pg_catalog.pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.oid = to_regprocedure('public.ls_operations_dispatch_037(uuid,text,text,text,text,text,numeric,text,text)'))
      except
      select * from (values
      ('postgres', 'postgres', 'EXECUTE', false),
      ('authenticated', 'postgres', 'EXECUTE', false),
      ('service_role', 'postgres', 'EXECUTE', false)
      ) as expected(grantee, grantor, privilege_type, is_grantable)
    ) as actual_only
  ) <> 0 or (
    select count(*) from (
      select * from (values
      ('postgres', 'postgres', 'EXECUTE', false),
      ('authenticated', 'postgres', 'EXECUTE', false),
      ('service_role', 'postgres', 'EXECUTE', false)
      ) as expected(grantee, grantor, privilege_type, is_grantable)
      except
      (select
        case when a.grantee = 0 then 'public' else pg_get_userbyid(a.grantee) end as grantee,
        pg_get_userbyid(a.grantor) as grantor,
        a.privilege_type,
        a.is_grantable
      from pg_catalog.pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.oid = to_regprocedure('public.ls_operations_dispatch_037(uuid,text,text,text,text,text,numeric,text,text)'))
    ) as expected_only
  ) <> 0 then
    raise exception 'Fulfillment rollback verification failed: ls_operations_dispatch_037 ACL differs from prestate';
  end if;
  if md5(pg_get_functiondef(to_regprocedure('public.ls_customer_confirm_delivery_037(uuid,text,uuid)'))) <> '7fd04dea98e44376b8d39fe509b65579' then
    raise exception 'Fulfillment rollback verification failed: ls_customer_confirm_delivery_037 definition differs from prestate';
  end if;
  if (
    select count(*) from (
      (select
        case when a.grantee = 0 then 'public' else pg_get_userbyid(a.grantee) end as grantee,
        pg_get_userbyid(a.grantor) as grantor,
        a.privilege_type,
        a.is_grantable
      from pg_catalog.pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.oid = to_regprocedure('public.ls_customer_confirm_delivery_037(uuid,text,uuid)'))
      except
      select * from (values
      ('postgres', 'postgres', 'EXECUTE', false),
      ('authenticated', 'postgres', 'EXECUTE', false),
      ('service_role', 'postgres', 'EXECUTE', false)
      ) as expected(grantee, grantor, privilege_type, is_grantable)
    ) as actual_only
  ) <> 0 or (
    select count(*) from (
      select * from (values
      ('postgres', 'postgres', 'EXECUTE', false),
      ('authenticated', 'postgres', 'EXECUTE', false),
      ('service_role', 'postgres', 'EXECUTE', false)
      ) as expected(grantee, grantor, privilege_type, is_grantable)
      except
      (select
        case when a.grantee = 0 then 'public' else pg_get_userbyid(a.grantee) end as grantee,
        pg_get_userbyid(a.grantor) as grantor,
        a.privilege_type,
        a.is_grantable
      from pg_catalog.pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.oid = to_regprocedure('public.ls_customer_confirm_delivery_037(uuid,text,uuid)'))
    ) as expected_only
  ) <> 0 then
    raise exception 'Fulfillment rollback verification failed: ls_customer_confirm_delivery_037 ACL differs from prestate';
  end if;
  if to_regprocedure('public.ls_dispatch_internal_038(uuid,text,text,text,text,text,numeric,text,text)') is not null then
    raise exception 'Fulfillment rollback verification failed: ls_dispatch_internal_038 was not dropped';
  end if;
  if to_regprocedure('public.ls_update_order_status_internal_038(uuid,public.ls_order_status,text)') is not null then
    raise exception 'Fulfillment rollback verification failed: ls_update_order_status_internal_038 was not dropped';
  end if;
end $rollback_verify$;

commit;

-- Verification above runs before COMMIT. Any failed check or blocked DROP rolls back all changes.
