begin;
set local search_path = pg_catalog, public, pg_temp;

CREATE OR REPLACE FUNCTION public.ls_accept_quote_offer(p_offer_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO pg_catalog, pg_temp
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
  if v_quote.expires_at is not null and v_quote.expires_at <= clock_timestamp() then
    raise exception 'مهلت استعلام به پایان رسیده است';
  end if;
  if v_offer.status <> 'submitted' then raise exception 'این پیشنهاد دیگر قابل انتخاب نیست'; end if;
  if v_offer.valid_until is not null and v_offer.valid_until <= clock_timestamp() then
    raise exception 'مهلت پیشنهاد قیمت به پایان رسیده است';
  end if;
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
revoke all on function public.ls_accept_quote_offer(uuid) from public, anon, authenticated;
grant execute on function public.ls_accept_quote_offer(uuid) to authenticated;
commit;
