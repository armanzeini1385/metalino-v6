begin;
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
  row_item record;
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
  perform p.id from public.ls_products p where exists(select 1 from public.ls_order_items i where i.order_id=v_order_id and i.product_id=p.id) order by p.id for share;
  for row_item in select i.product_id,sum(i.quantity) qty, bool_and(p.vendor_id=v_offer.vendor_id and p.status='active' and p.unit=i.unit) ok from public.ls_order_items i join public.ls_products p on p.id=i.product_id where i.order_id=v_order_id group by i.product_id order by i.product_id loop
    if row_item.ok is not true then raise exception 'Product, store or unit mismatch'; end if;
    update public.ls_inventory set available_qty=available_qty-row_item.qty,reserved_qty=reserved_qty+row_item.qty,updated_at=now() where product_id=row_item.product_id and available_qty>=row_item.qty and reserved_qty>=0 and available_qty<'Infinity'::numeric and reserved_qty<'Infinity'::numeric;
    if not found then raise exception 'Insufficient or invalid inventory'; end if;
    insert into public.ls_order_holds values(v_order_id,row_item.product_id,row_item.qty);
  end loop;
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
create or replace function public.ls_manage_product_value(p_product uuid,p_action text,p_value numeric) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v uuid; t timestamptz;
begin
 select vendor_id into v from public.ls_products where id=p_product for update;
 if auth.uid() is null or v is null or not(coalesce(public.ls_is_admin(),false) or (coalesce(public.ls_is_vendor_member(v),false) and exists(select from public.ls_profiles where id=auth.uid() and role in ('vendor_owner','vendor_staff')))) then raise exception 'Store access denied'; end if;
 if p_action='price' then
  if p_value is null or not(p_value>0 and p_value<1e16 and round(p_value,2)=p_value) then raise exception 'Invalid price'; end if;
  t:=clock_timestamp();
  if exists(select from public.ls_product_prices where product_id=p_product and (valid_from>=t or ((valid_to is null or valid_to>t) and (price_type<>'spot' or currency<>'IRR')))) then raise exception 'Scheduled or nonstandard prices require reconciliation'; end if;
  update public.ls_product_prices set valid_to=t where product_id=p_product and valid_from<t and (valid_to is null or valid_to>t);
  insert into public.ls_product_prices(product_id,price,currency,price_type,valid_from,source) values(p_product,p_value,'IRR','spot',t,'panel-revision');
 elsif p_action='stock' then
  if p_value is null or not(abs(p_value)>0 and abs(p_value)<1e11 and round(p_value,3)=p_value) then raise exception 'Invalid stock adjustment'; end if;
  update public.ls_inventory set available_qty=available_qty+p_value,updated_at=clock_timestamp() where product_id=p_product and available_qty>=0 and available_qty+p_value>=0 and available_qty+p_value<1e11;
  if not found then raise exception 'Missing stock row or adjustment outside available balance'; end if;
 else raise exception 'Unknown operation'; end if;
end$$;
drop trigger ls_publish_ready on public.ls_products;
drop function public.ls_publish_ready();
drop trigger ls_record_stock on public.ls_inventory;
drop function public.ls_record_stock();
drop function public.ls_adjust_free(uuid,numeric,text,uuid);
-- Preserve immutable history, including all previous idempotency receipts.
revoke select on public.ls_stock_journal from authenticated;
alter table public.ls_stock_journal rename to ls_stock_journal_016_archive;
commit;
