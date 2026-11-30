begin;
lock table public.ls_order_holds in access exclusive mode;
do $$ begin if exists(select from public.ls_order_holds) then raise exception 'Outstanding holds: rollback refused'; end if; end $$;
CREATE OR REPLACE FUNCTION public.ls_accept_quote_offer(p_offer_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET row_security TO 'off'
AS $function$
declare
  v_offer public.ls_quote_offers%rowtype;
  v_quote public.ls_quotes%rowtype;
  v_order_id uuid;
  v_order_number text;
  v_city text;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select * into v_offer from public.ls_quote_offers where id = p_offer_id for update;
  if not found then raise exception 'پیشنهاد قیمت پیدا نشد'; end if;
  select * into v_quote from public.ls_quotes where id = v_offer.quote_id for update;
  if not found or v_quote.customer_id is distinct from auth.uid() then raise exception 'این پیشنهاد متعلق به حساب شما نیست'; end if;
  if v_quote.status not in ('submitted'::public.ls_quote_status, 'priced'::public.ls_quote_status) then
    raise exception 'وضعیت درخواست اجازه انتخاب پیشنهاد نمی‌دهد';
  end if;
  if v_offer.status <> 'submitted' then raise exception 'این پیشنهاد دیگر قابل انتخاب نیست'; end if;
  if exists(select 1 from public.ls_orders o where o.quote_id = v_quote.id and o.status <> 'cancelled'::public.ls_order_status) then
    raise exception 'برای این درخواست قبلاً سفارش ایجاد شده است';
  end if;
  v_city := substring(coalesce(v_quote.notes,'') from 'شهر تحویل: ([^\n]+)');
  v_order_number := 'SY-' || to_char(now(),'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into public.ls_orders(order_number, customer_id, vendor_id, quote_id, status, total_amount, currency, delivery_city, eta)
  values (v_order_number, auth.uid(), v_offer.vendor_id, v_quote.id, 'pending'::public.ls_order_status,
          v_offer.total_amount, coalesce(v_offer.currency,'IRR'), v_city,
          case when v_offer.delivery_days is not null then now() + make_interval(days => v_offer.delivery_days) else null end)
  returning id into v_order_id;

  insert into public.ls_order_items(order_id,product_id,quantity,unit_price,unit)
  select v_order_id,product_id,quantity,unit_price,unit from public.ls_quote_offer_items where offer_id=v_offer.id;
  if not found then raise exception 'پیشنهاد فاقد اقلام است؛ سفارش ایجاد نشد'; end if;
  if exists(select 1 from public.ls_order_items where order_id=v_order_id and (product_id is null or quantity<=0 or unit_price is null or unit_price<=0 or nullif(trim(unit),'') is null)) or
    (select sum(round(quantity*unit_price,2)) from public.ls_order_items where order_id=v_order_id) is distinct from v_offer.total_amount then
    raise exception 'اقلام و مبلغ پیشنهاد سازگار نیستند';
  end if;
  update public.ls_quote_offers set status='accepted', updated_at=now() where id=v_offer.id;
  update public.ls_quotes set status='accepted'::public.ls_quote_status where id=v_quote.id;
  insert into public.ls_order_status_history(order_id,status,note,created_by)
  values(v_order_id,'pending'::public.ls_order_status,'سفارش با پذیرش پیشنهاد قیمت ایجاد شد',auth.uid());
  return v_order_id;
end;
$function$;
CREATE OR REPLACE FUNCTION public.ls_update_order_status(p_order_id uuid, p_status ls_order_status, p_note text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET row_security TO 'off'
AS $function$
declare
  v_order public.ls_orders%rowtype;
  v_allowed boolean := false;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select * into v_order from public.ls_orders where id=p_order_id for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if not public.ls_is_admin() and not public.ls_is_vendor_member(v_order.vendor_id) then
    raise exception 'شما مجاز به تغییر وضعیت این سفارش نیستید';
  end if;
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
  update public.ls_orders set status=p_status, updated_at=now() where id=p_order_id;
  insert into public.ls_order_status_history(order_id,status,note,created_by)
  values(p_order_id,p_status,nullif(trim(coalesce(p_note,'')),''),auth.uid());
  return true;
end;
$function$;
drop policy ls_rpc_only_update on public.ls_inventory;
drop policy ls_rpc_only_delete on public.ls_inventory;
drop policy ls_rpc_only_insert on public.ls_order_items;
drop policy ls_rpc_only_update on public.ls_order_items;
drop policy ls_rpc_only_delete on public.ls_order_items;
drop policy ls_rpc_only_insert on public.ls_order_status_history;
drop policy ls_rpc_only_update on public.ls_order_status_history;
drop policy ls_rpc_only_delete on public.ls_order_status_history;
drop policy ls_rpc_only_update on public.ls_orders;
drop policy ls_rpc_only_delete on public.ls_orders;
drop table public.ls_order_holds;
commit;
