-- Functional rollback to the live security prestate captured at 2026-11-28T13:26:39Z.
-- Restores the previous known privilege drift and security-definer view. No business rows are changed.
begin;
set local search_path = pg_catalog, public, pg_temp;
set local statement_timeout = '10min';

do $$
begin
  if to_regclass('public.ls_reservation_issues_017') is null
    or to_regclass('public.ls_order_holds') is null
    or to_regclass('ls_acl_009.previous') is null then
    raise exception 'Security rollback preflight failed: required relations are missing';
  end if;
end $$;

create or replace view public.ls_reservation_issues_017 as
WITH req AS (
         SELECT i.order_id,
            i.product_id,
            sum(i.quantity) AS qty
           FROM ls_order_items i
             JOIN ls_orders o ON o.id = i.order_id
          WHERE o.status = ANY (ARRAY['pending'::ls_order_status, 'confirmed'::ls_order_status, 'quality_check'::ls_order_status, 'loading'::ls_order_status])
          GROUP BY i.order_id, i.product_id
        ), totals AS (
         SELECT ls_order_holds.product_id,
            sum(ls_order_holds.qty) AS qty
           FROM ls_order_holds
          GROUP BY ls_order_holds.product_id
        )
 SELECT 'reserved_total'::text AS problem,
    NULL::uuid AS order_id,
    COALESCE(i.product_id, t.product_id) AS product_id,
    COALESCE(t.qty, 0::numeric) AS expected,
    i.reserved_qty AS observed
   FROM ls_inventory i
     FULL JOIN totals t USING (product_id)
  WHERE i.reserved_qty IS DISTINCT FROM COALESCE(t.qty, 0::numeric)
UNION ALL
 SELECT 'hold_vs_items'::text AS problem,
    COALESCE(r.order_id, h.order_id) AS order_id,
    COALESCE(r.product_id, h.product_id) AS product_id,
    r.qty AS expected,
    h.qty AS observed
   FROM req r
     FULL JOIN ls_order_holds h USING (order_id, product_id)
  WHERE r.qty IS DISTINCT FROM h.qty OR r.product_id IS NULL OR h.product_id IS NULL
UNION ALL
 SELECT 'empty_active_order'::text AS problem,
    o.id AS order_id,
    NULL::uuid AS product_id,
    NULL::numeric AS expected,
    NULL::numeric AS observed
   FROM ls_orders o
  WHERE (o.status = ANY (ARRAY['pending'::ls_order_status, 'confirmed'::ls_order_status, 'quality_check'::ls_order_status, 'loading'::ls_order_status])) AND NOT (EXISTS ( SELECT
           FROM req
          WHERE req.order_id = o.id))
UNION ALL
 SELECT 'invalid_active_line'::text AS problem,
    i.order_id,
    i.product_id,
    NULL::numeric AS expected,
    i.quantity AS observed
   FROM ls_order_items i
     JOIN ls_orders o ON o.id = i.order_id
     LEFT JOIN ls_products p ON p.id = i.product_id
  WHERE (o.status = ANY (ARRAY['pending'::ls_order_status, 'confirmed'::ls_order_status, 'quality_check'::ls_order_status, 'loading'::ls_order_status])) AND (p.id IS NULL OR p.vendor_id IS DISTINCT FROM o.vendor_id OR i.quantity IS NULL OR NOT (i.quantity > 0::numeric AND i.quantity < 'Infinity'::numeric));;
revoke all on table public.ls_reservation_issues_017 from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.ls_reservation_issues_017 to "service_role";
grant INSERT, SELECT, UPDATE, DELETE on table public.ls_reservation_issues_017 to "authenticated";

drop policy if exists ls_order_holds_deny_client_049 on public.ls_order_holds;
revoke all on table public.ls_order_holds from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN on table public.ls_order_holds to "service_role";
grant INSERT, SELECT, UPDATE, DELETE on table public.ls_order_holds to "authenticated";
drop policy if exists ls_acl_previous_deny_client_049 on ls_acl_009.previous;

CREATE OR REPLACE FUNCTION public.guard_017_ls_inventory()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$begin
if tg_op <> 'INSERT' then if exists(select from public.ls_reservation_issues_017 where product_id=old.product_id and problem='reserved_total') then raise exception 'Reservation integrity failure'; end if; end if;
if tg_op <> 'DELETE' then if exists(select from public.ls_reservation_issues_017 where product_id=new.product_id and problem='reserved_total') then raise exception 'Reservation integrity failure'; end if; end if;
return null; end$function$;
CREATE OR REPLACE FUNCTION public.guard_017_ls_order_holds()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$begin
if tg_op <> 'INSERT' then if exists(select from public.ls_reservation_issues_017 where order_id=old.order_id) then raise exception 'Reservation integrity failure'; end if; end if;
if tg_op <> 'DELETE' then if exists(select from public.ls_reservation_issues_017 where order_id=new.order_id) then raise exception 'Reservation integrity failure'; end if; end if;
if tg_op <> 'INSERT' then if exists(select from public.ls_reservation_issues_017 where product_id=old.product_id and problem='reserved_total') then raise exception 'Reservation integrity failure'; end if; end if;
if tg_op <> 'DELETE' then if exists(select from public.ls_reservation_issues_017 where product_id=new.product_id and problem='reserved_total') then raise exception 'Reservation integrity failure'; end if; end if;
return null; end$function$;
CREATE OR REPLACE FUNCTION public.guard_017_ls_order_items()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$begin
if tg_op <> 'INSERT' then if exists(select from public.ls_reservation_issues_017 where order_id=old.order_id) then raise exception 'Reservation integrity failure'; end if; end if;
if tg_op <> 'DELETE' then if exists(select from public.ls_reservation_issues_017 where order_id=new.order_id) then raise exception 'Reservation integrity failure'; end if; end if;
return null; end$function$;
CREATE OR REPLACE FUNCTION public.guard_017_ls_orders()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$begin
if tg_op <> 'INSERT' then if exists(select from public.ls_reservation_issues_017 where order_id=old.id) then raise exception 'Reservation integrity failure'; end if; end if;
if tg_op <> 'DELETE' then if exists(select from public.ls_reservation_issues_017 where order_id=new.id) then raise exception 'Reservation integrity failure'; end if; end if;
return null; end$function$;
CREATE OR REPLACE FUNCTION public.ls_doc_log_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.ls_document_events(document_id,status,note,actor_id) values (new.id,new.status,'ثبت مدرک',new.owner_id);
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.ls_publish_ready()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare t timestamptz:=clock_timestamp();
begin
 if exists(select from public.ls_products where id=new.id and status='active') and
 (not exists(select from public.ls_inventory where product_id=new.id) or not exists(select from public.ls_product_prices where product_id=new.id and price>0 and price<'Infinity'::numeric and valid_from<=t and (valid_to is null or valid_to>t))) then raise exception 'انتشار نیازمند قیمت معتبر و رکورد موجودی است'; end if;
 return null;
end$function$;
CREATE OR REPLACE FUNCTION public.ls_record_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare ctx jsonb; v uuid; a numeric:=0; r numeric:=0;
begin
 if tg_op='UPDATE' then
  a:=old.available_qty;r:=old.reserved_qty;
  if new.product_id is distinct from old.product_id then raise exception 'Immutable inventory identity'; end if;
  if a is not distinct from new.available_qty and r is not distinct from new.reserved_qty then return null; end if;
  ctx:=nullif(current_setting('sazeyar.stock_context',true),'')::jsonb;
  if ctx is null or (ctx->>'product')::uuid is distinct from new.product_id then raise exception 'Missing stock movement context'; end if;
 else ctx:=jsonb_build_object('kind','opening','reason','ثبت موجودی اولیه'); end if;
 select vendor_id into strict v from public.ls_products where id=new.product_id;
 insert into public.ls_stock_journal values(coalesce((ctx->>'request')::uuid,gen_random_uuid()),new.product_id,v,auth.uid(),(ctx->>'order')::uuid,ctx->>'kind',ctx->>'reason',a,new.available_qty,r,new.reserved_qty,clock_timestamp());
 return null;
end$function$;
CREATE OR REPLACE FUNCTION public.ls_shipping_transition_019()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$declare sid uuid; begin
 if new.status in ('shipped','delivered') and new.status is distinct from old.status then
 select id into strict sid from public.ls_shipments where order_id=new.id and managed_019 and status='shipped' for update;
 if new.status='delivered' then update public.ls_shipments set status='delivered' where id=sid; end if;
 insert into public.ls_shipment_events(shipment_id,event_type) values(sid,new.status::text);
 end if;return new; end$function$;
CREATE OR REPLACE FUNCTION public.ls_touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin new.updated_at = now(); return new; end $function$;
CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

revoke all on function public."guard_017_ls_inventory"() from public, anon, authenticated, service_role;
grant EXECUTE on function public."guard_017_ls_inventory"() to "service_role";
grant EXECUTE on function public."guard_017_ls_inventory"() to "authenticated";
revoke all on function public."guard_017_ls_order_holds"() from public, anon, authenticated, service_role;
grant EXECUTE on function public."guard_017_ls_order_holds"() to "service_role";
grant EXECUTE on function public."guard_017_ls_order_holds"() to "authenticated";
revoke all on function public."guard_017_ls_order_items"() from public, anon, authenticated, service_role;
grant EXECUTE on function public."guard_017_ls_order_items"() to "service_role";
grant EXECUTE on function public."guard_017_ls_order_items"() to "authenticated";
revoke all on function public."guard_017_ls_orders"() from public, anon, authenticated, service_role;
grant EXECUTE on function public."guard_017_ls_orders"() to "service_role";
grant EXECUTE on function public."guard_017_ls_orders"() to "authenticated";
revoke all on function public."ls_doc_log_insert"() from public, anon, authenticated, service_role;
grant EXECUTE on function public."ls_doc_log_insert"() to public;
grant EXECUTE on function public."ls_doc_log_insert"() to "authenticated";
grant EXECUTE on function public."ls_doc_log_insert"() to "service_role";
revoke all on function public."ls_publish_ready"() from public, anon, authenticated, service_role;
grant EXECUTE on function public."ls_publish_ready"() to "authenticated";
grant EXECUTE on function public."ls_publish_ready"() to "service_role";
revoke all on function public."ls_record_stock"() from public, anon, authenticated, service_role;
grant EXECUTE on function public."ls_record_stock"() to "authenticated";
grant EXECUTE on function public."ls_record_stock"() to "service_role";
revoke all on function public."ls_shipping_transition_019"() from public, anon, authenticated, service_role;
grant EXECUTE on function public."ls_shipping_transition_019"() to "service_role";
grant EXECUTE on function public."ls_shipping_transition_019"() to "authenticated";
revoke all on function public."ls_touch_updated_at"() from public, anon, authenticated, service_role;
grant EXECUTE on function public."ls_touch_updated_at"() to "service_role";
revoke all on function public."rls_auto_enable"() from public, anon, authenticated, service_role;
grant EXECUTE on function public."rls_auto_enable"() to "authenticated";
grant EXECUTE on function public."rls_auto_enable"() to "service_role";
commit;

-- Post-rollback checks: verify legacy ACLs, mutable search paths and security-definer view behavior.
