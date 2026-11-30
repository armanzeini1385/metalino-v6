begin;
lock table public.ls_orders,public.ls_inventory,public.ls_order_items,public.ls_order_holds,public.ls_products in share row exclusive mode;
create index ls_holds_product_017 on public.ls_order_holds(product_id);
create view public.ls_reservation_issues_017 as
-- Operator only, read-only. NULL quantities mean missing evidence.
with req as (
 select i.order_id,i.product_id,sum(i.quantity) qty from public.ls_order_items i join public.ls_orders o on o.id=i.order_id where o.status in ('pending','confirmed','quality_check','loading') group by 1,2
), totals as (select product_id,sum(qty) qty from public.ls_order_holds group by 1)
select 'reserved_total' problem,null::uuid order_id,coalesce(i.product_id,t.product_id) product_id,coalesce(t.qty,0) expected,i.reserved_qty observed from public.ls_inventory i full join totals t using(product_id) where i.reserved_qty is distinct from coalesce(t.qty,0)
union all select 'hold_vs_items',coalesce(r.order_id,h.order_id),coalesce(r.product_id,h.product_id),r.qty,h.qty from req r full join public.ls_order_holds h using(order_id,product_id) where r.qty is distinct from h.qty or r.product_id is null or h.product_id is null
union all select 'empty_active_order',o.id,null,null,null from public.ls_orders o where o.status in ('pending','confirmed','quality_check','loading') and not exists(select from req where order_id=o.id)
union all select 'invalid_active_line',i.order_id,i.product_id,null,i.quantity from public.ls_order_items i join public.ls_orders o on o.id=i.order_id left join public.ls_products p on p.id=i.product_id where o.status in ('pending','confirmed','quality_check','loading') and (p.id is null or p.vendor_id is distinct from o.vendor_id or i.quantity is null or not(i.quantity>0 and i.quantity<'Infinity'::numeric));
revoke all on public.ls_reservation_issues_017 from public,anon,authenticated;
do $$begin if exists(select from public.ls_reservation_issues_017) then raise exception '017 blocked: run audit/017_reservations.sql and reconcile manually'; end if; end$$;
create policy ls_orders_insert_017 on public.ls_orders as restrictive for insert to authenticated with check(false);
CREATE OR REPLACE FUNCTION public.ls_update_order_status(p_order_id uuid, p_status ls_order_status, p_note text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET row_security TO 'off'
AS $function$
declare
  v_order public.ls_orders%rowtype;
  h record;
  v_allowed boolean := false;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select * into v_order from public.ls_orders where id=p_order_id for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if not coalesce(public.ls_is_admin(),false) and not (coalesce(public.ls_is_vendor_member(v_order.vendor_id),false) and exists(select from public.ls_profiles where id=auth.uid() and role in ('vendor_staff','vendor_owner'))) then
    raise exception 'شما مجاز به تغییر وضعیت این سفارش نیستید';
  end if;
  if v_order.status=p_status then return true; end if;
  if v_order.status in ('delivered','cancelled') or (v_order.status='shipped' and p_status<>'delivered') then raise exception 'Terminal or dispatched order'; end if;
  
    v_allowed := (v_order.status='pending' and p_status in ('confirmed','cancelled'))
      or (v_order.status='confirmed' and p_status in ('quality_check','cancelled'))
      or (v_order.status='quality_check' and p_status in ('loading','cancelled'))
      or (v_order.status='loading' and p_status='shipped')
      or (v_order.status='shipped' and p_status='delivered');
  if v_allowed is not true then raise exception 'تغییر وضعیت انتخاب‌شده مجاز نیست'; end if;
  if exists(select from public.ls_reservation_issues_017 where order_id=p_order_id) then raise exception 'Reconcile order reservations first'; end if;
  if p_status in ('cancelled','shipped') then
    for h in select * from public.ls_order_holds where order_id=p_order_id order by product_id for update loop
      perform set_config('sazeyar.stock_context',jsonb_build_object('kind',case when p_status='cancelled' then 'release' else 'dispatch' end,'reason',p_status,'product',h.product_id,'order',p_order_id)::text,true);
      update public.ls_inventory set reserved_qty=reserved_qty-h.qty,available_qty=available_qty+case when p_status='cancelled' then h.qty else 0 end,updated_at=now() where product_id=h.product_id and reserved_qty>=h.qty and reserved_qty<'Infinity'::numeric and available_qty>=0 and available_qty<'Infinity'::numeric;
      if not found then raise exception 'Inventory reconciliation required'; end if;
      delete from public.ls_order_holds where order_id=h.order_id and product_id=h.product_id;
    end loop;
  end if;
  update public.ls_orders set status=p_status, updated_at=now() where id=p_order_id;
  insert into public.ls_order_status_history(order_id,status,note,created_by)
  values(p_order_id,p_status,nullif(trim(coalesce(p_note,'')),''),auth.uid());
  return true;
end;
$function$;
create function public.guard_017_ls_orders() returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$begin
if tg_op <> 'INSERT' then if exists(select from public.ls_reservation_issues_017 where order_id=old.id) then raise exception 'Reservation integrity failure'; end if; end if;
if tg_op <> 'DELETE' then if exists(select from public.ls_reservation_issues_017 where order_id=new.id) then raise exception 'Reservation integrity failure'; end if; end if;
return null; end$$;
revoke all on function public.guard_017_ls_orders() from public,anon,authenticated;
create constraint trigger guard_017 after insert or update or delete on public.ls_orders deferrable initially deferred for each row execute function public.guard_017_ls_orders();
create function public.guard_017_ls_order_items() returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$begin
if tg_op <> 'INSERT' then if exists(select from public.ls_reservation_issues_017 where order_id=old.order_id) then raise exception 'Reservation integrity failure'; end if; end if;
if tg_op <> 'DELETE' then if exists(select from public.ls_reservation_issues_017 where order_id=new.order_id) then raise exception 'Reservation integrity failure'; end if; end if;
return null; end$$;
revoke all on function public.guard_017_ls_order_items() from public,anon,authenticated;
create constraint trigger guard_017 after insert or update or delete on public.ls_order_items deferrable initially deferred for each row execute function public.guard_017_ls_order_items();
create function public.guard_017_ls_inventory() returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$begin
if tg_op <> 'INSERT' then if exists(select from public.ls_reservation_issues_017 where product_id=old.product_id and problem='reserved_total') then raise exception 'Reservation integrity failure'; end if; end if;
if tg_op <> 'DELETE' then if exists(select from public.ls_reservation_issues_017 where product_id=new.product_id and problem='reserved_total') then raise exception 'Reservation integrity failure'; end if; end if;
return null; end$$;
revoke all on function public.guard_017_ls_inventory() from public,anon,authenticated;
create constraint trigger guard_017 after insert or update or delete on public.ls_inventory deferrable initially deferred for each row execute function public.guard_017_ls_inventory();
create function public.guard_017_ls_order_holds() returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$begin
if tg_op <> 'INSERT' then if exists(select from public.ls_reservation_issues_017 where order_id=old.order_id) then raise exception 'Reservation integrity failure'; end if; end if;
if tg_op <> 'DELETE' then if exists(select from public.ls_reservation_issues_017 where order_id=new.order_id) then raise exception 'Reservation integrity failure'; end if; end if;
if tg_op <> 'INSERT' then if exists(select from public.ls_reservation_issues_017 where product_id=old.product_id and problem='reserved_total') then raise exception 'Reservation integrity failure'; end if; end if;
if tg_op <> 'DELETE' then if exists(select from public.ls_reservation_issues_017 where product_id=new.product_id and problem='reserved_total') then raise exception 'Reservation integrity failure'; end if; end if;
return null; end$$;
revoke all on function public.guard_017_ls_order_holds() from public,anon,authenticated;
create constraint trigger guard_017 after insert or update or delete on public.ls_order_holds deferrable initially deferred for each row execute function public.guard_017_ls_order_holds();
commit;
