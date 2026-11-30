begin;
drop trigger guard_017 on public.ls_orders; drop function public.guard_017_ls_orders();
drop trigger guard_017 on public.ls_order_items; drop function public.guard_017_ls_order_items();
drop trigger guard_017 on public.ls_inventory; drop function public.guard_017_ls_inventory();
drop trigger guard_017 on public.ls_order_holds; drop function public.guard_017_ls_order_holds();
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
  if not coalesce(public.ls_is_admin(),false) and not coalesce(public.ls_is_vendor_member(v_order.vendor_id),false) then
    raise exception 'شما مجاز به تغییر وضعیت این سفارش نیستید';
  end if;
  if v_order.status=p_status then return true; end if;
  if v_order.status in ('delivered','cancelled') or (v_order.status='shipped' and p_status<>'delivered') then raise exception 'Terminal or dispatched order'; end if;
  if public.ls_is_admin() then
    v_allowed := true;
  else
    v_allowed := (v_order.status='pending' and p_status in ('confirmed','cancelled'))
      or (v_order.status='confirmed' and p_status in ('quality_check','cancelled'))
      or (v_order.status='quality_check' and p_status in ('loading','cancelled'))
      or (v_order.status='loading' and p_status='shipped')
      or (v_order.status='shipped' and p_status='delivered');
  end if;
  if not v_allowed then raise exception 'تغییر وضعیت انتخاب‌شده مجاز نیست'; end if;
  if p_status in ('cancelled','shipped','delivered') then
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
drop policy ls_orders_insert_017 on public.ls_orders; drop view public.ls_reservation_issues_017; drop index public.ls_holds_product_017; commit;
