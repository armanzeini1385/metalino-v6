-- 044: additive structured RFQ lines with exact, server-enforced offer matching.
begin;
set local search_path = pg_catalog, public, pg_temp;

alter table public.ls_quotes
  add column if not exists request_mode text not null default 'text';
do $$ begin
  if not exists(select 1 from pg_catalog.pg_constraint where conname='ls_quotes_request_mode_044' and conrelid='public.ls_quotes'::regclass) then
    alter table public.ls_quotes add constraint ls_quotes_request_mode_044 check(request_mode in ('text','structured'));
  end if;
end $$;

alter table public.ls_quote_items
  add column if not exists requested_unit text;
do $$ begin
  if not exists(select 1 from pg_catalog.pg_constraint where conname='ls_quote_items_requested_quantity_044' and conrelid='public.ls_quote_items'::regclass) then
    alter table public.ls_quote_items add constraint ls_quote_items_requested_quantity_044
      check(requested_quantity > 0 and requested_quantity < 'Infinity'::numeric and requested_quantity=round(requested_quantity,3)) not valid;
  end if;
  if not exists(select 1 from pg_catalog.pg_constraint where conname='ls_quote_items_requested_unit_044' and conrelid='public.ls_quote_items'::regclass) then
    alter table public.ls_quote_items add constraint ls_quote_items_requested_unit_044
      check(requested_unit is null or (nullif(trim(requested_unit),'') is not null and length(requested_unit)<=50));
  end if;
end $$;

alter table public.ls_order_items
  add column if not exists offer_item_id uuid references public.ls_quote_offer_items(id) on delete set null;
create index if not exists ls_order_items_offer_item_044 on public.ls_order_items(offer_item_id);

create or replace function public.ls_quote_direct_write_guard_002b()
returns trigger
language plpgsql security invoker
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if current_user = 'authenticated' and not coalesce(public.ls_is_admin(),false) then
    if old.status <> 'draft' or new.status <> 'draft' then
      raise exception 'Direct quote changes are limited to drafts';
    end if;
    if new.id is distinct from old.id
      or new.customer_id is distinct from old.customer_id
      or new.requested_at is distinct from old.requested_at
      or new.expires_at is distinct from old.expires_at
      or new.request_mode is distinct from old.request_mode
      or (old.vendor_id is null and new.vendor_id is not null)
      or (old.vendor_id is not null and new.vendor_id is distinct from old.vendor_id) then
      raise exception 'Protected quote fields';
    end if;
    if new.vendor_id is not null and not exists(
      select 1 from public.ls_vendors v where v.id=new.vendor_id and v.status='active' and v.verified
    ) then raise exception 'Vendor is not eligible'; end if;
    if coalesce(length(new.notes),0) > 20000 then
      raise exception 'Quote notes are too long';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.ls_quote_direct_write_guard_002b() from public, anon, authenticated;

create or replace function public.ls_submit_structured_quote(p_notes text,p_vendor_ids uuid[],p_lines jsonb)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_quote uuid; v_vendor uuid; v_role text; line jsonb; pid uuid; qty numeric; u text;
  seen uuid[] := '{}';
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select role::text into v_role from public.ls_profiles where id=auth.uid();
  if coalesce(v_role,'') <> 'customer' and not coalesce(public.ls_is_admin(),false) then
    raise exception 'فقط حساب خریدار می‌تواند درخواست قیمت ساختاریافته ثبت کند';
  end if;
  if coalesce(length(trim(p_notes)),0) not between 5 and 20000 then raise exception 'جزئیات درخواست کامل نیست'; end if;
  if p_vendor_ids is null or cardinality(p_vendor_ids)<>1 or p_vendor_ids[1] is null then
    raise exception 'درخواست ساختاریافته باید دقیقاً یک فروشنده داشته باشد';
  end if;
  v_vendor := p_vendor_ids[1];
  perform 1 from public.ls_vendors where id=v_vendor and status='active' and verified for share;
  if not found then raise exception 'فروشنده انتخاب‌شده فعال و تأییدشده نیست'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 100 then
    raise exception 'تعداد اقلام درخواست نامعتبر است';
  end if;

  insert into public.ls_quotes(customer_id,vendor_id,status,notes,request_mode)
  values(auth.uid(),v_vendor,'submitted'::public.ls_quote_status,trim(p_notes),'structured')
  returning id into v_quote;

  for line in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(line) is distinct from 'object'
      or coalesce(line->>'product_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      or coalesce(line->>'quantity','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$' then
      raise exception 'کالا، مقدار یا ساختار قلم درخواست نامعتبر است';
    end if;
    pid := (line->>'product_id')::uuid; qty := (line->>'quantity')::numeric;
    if qty<=0 or pid=any(seen) then raise exception 'ردیف درخواست نامعتبر یا تکراری است'; end if;
    select p.unit into u from public.ls_products p where p.id=pid and p.vendor_id=v_vendor and p.status='active' for share;
    if not found or nullif(trim(u),'') is null or length(u)>50 then raise exception 'کالا برای این فروشنده معتبر نیست'; end if;
    insert into public.ls_quote_items(quote_id,product_id,requested_quantity,requested_unit,notes)
    values(v_quote,pid,qty,u,nullif(trim(coalesce(line->>'notes','')),''));
    seen := array_append(seen,pid);
  end loop;
  insert into public.ls_quote_vendor_assignments(quote_id,vendor_id) values(v_quote,v_vendor);
  insert into public.ls_audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'rfq.structured_submitted','ls_quotes',v_quote,jsonb_build_object('request_mode','structured','vendor_id',v_vendor,'line_count',jsonb_array_length(p_lines)));
  return v_quote;
end;
$$;
revoke all on function public.ls_submit_structured_quote(text,uuid[],jsonb) from public,anon,authenticated;
grant execute on function public.ls_submit_structured_quote(text,uuid[],jsonb) to authenticated;

create or replace function public.ls_validate_structured_offer_044(p_offer uuid)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  o public.ls_quote_offers%rowtype; q public.ls_quotes%rowtype; line_total numeric;
begin
  select * into o from public.ls_quote_offers where id=p_offer for share;
  if not found then raise exception 'پیشنهاد قیمت پیدا نشد'; end if;
  select * into q from public.ls_quotes where id=o.quote_id for share;
  if not found then raise exception 'درخواست قیمت پیدا نشد'; end if;
  if q.request_mode='text' then return; end if;
  if q.request_mode is distinct from 'structured' or q.vendor_id is distinct from o.vendor_id then
    raise exception 'حالت یا فروشنده درخواست ساختاریافته نامعتبر است';
  end if;
  if (select count(*) from public.ls_quote_items where quote_id=q.id) not between 1 and 100
    or (select count(*) from public.ls_quote_offer_items where offer_id=o.id)
      is distinct from (select count(*) from public.ls_quote_items where quote_id=q.id) then
    raise exception 'پیشنهاد باید دقیقاً همه اقلام درخواست را پوشش دهد';
  end if;
  if exists(select product_id from public.ls_quote_items where quote_id=q.id group by product_id having count(*)<>1)
    or exists(select quote_item_id from public.ls_quote_offer_items where offer_id=o.id and quote_item_id is null)
    or exists(select quote_item_id from public.ls_quote_offer_items where offer_id=o.id group by quote_item_id having count(*)<>1)
    or exists(select product_id from public.ls_quote_offer_items where offer_id=o.id and product_id is null)
    or exists(select product_id from public.ls_quote_offer_items where offer_id=o.id group by product_id having count(*)<>1) then
    raise exception 'اقلام ساختاریافته تکراری یا ناقص هستند';
  end if;
  if exists(
    select 1 from public.ls_quote_items qi
    full join public.ls_quote_offer_items oi on oi.offer_id=o.id and oi.quote_item_id=qi.id
    where (qi.quote_id=q.id or oi.offer_id=o.id) and (
      qi.id is null or oi.id is null or qi.product_id is null or oi.product_id is distinct from qi.product_id
      or oi.quantity is distinct from qi.requested_quantity
      or nullif(trim(qi.requested_unit),'') is null or oi.unit is distinct from qi.requested_unit
    )
  ) or exists(
    select 1 from public.ls_quote_offer_items oi join public.ls_products p on p.id=oi.product_id
    where oi.offer_id=o.id and (p.vendor_id is distinct from o.vendor_id or p.status<>'active' or p.unit is distinct from oi.unit)
  ) then raise exception 'کالا، واحد یا مقدار پیشنهاد با درخواست تطبیق ندارد'; end if;
  select coalesce(sum(round(oi.quantity*oi.unit_price,2)),0) into line_total
  from public.ls_quote_offer_items oi where oi.offer_id=o.id;
  if o.total_amount is distinct from line_total or o.total_amount<=0 or o.total_amount>='Infinity'::numeric then
    raise exception 'مبلغ پیشنهاد با مجموع اقلام تطبیق ندارد';
  end if;
end;
$$;
revoke all on function public.ls_validate_structured_offer_044(uuid) from public,anon,authenticated;

create or replace function public.ls_structured_offer_submit_guard_044()
returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
begin
  perform public.ls_validate_structured_offer_044(new.id);
  return new;
end;
$$;
revoke all on function public.ls_structured_offer_submit_guard_044() from public,anon,authenticated;
drop trigger if exists trg_ls_structured_offer_submit_044 on public.ls_quote_offers;
create trigger trg_ls_structured_offer_submit_044
before update of status on public.ls_quote_offers
for each row when(old.status is distinct from new.status and new.status='submitted')
execute function public.ls_structured_offer_submit_guard_044();

create or replace function public.ls_submit_itemized_offer(p_quote uuid,p_vendor uuid,p_days integer,p_note text,p_lines jsonb)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  oid_new uuid; qvendor uuid; qexpires timestamptz; qmode text; line jsonb; pid uuid; qitem uuid;
  seen uuid[] := '{}'; qty numeric; price numeric; u text; amount numeric := 0;
  requested public.ls_quote_items%rowtype;
begin
  if auth.uid() is null then raise exception 'ورود الزامی است'; end if;
  perform 1 from public.ls_vendor_users m join public.ls_vendors v on v.id=m.vendor_id
    where m.vendor_id=p_vendor and m.user_id=auth.uid() and v.status='active' and v.verified for share of m,v;
  if not found then raise exception 'فروشگاه مجاز نیست'; end if;
  select vendor_id,expires_at,request_mode into qvendor,qexpires,qmode from public.ls_quotes where id=p_quote and status='submitted' for share;
  if not found or (qexpires is not null and qexpires<=clock_timestamp()) then raise exception 'استعلام باز نیست'; end if;
  if qvendor is distinct from p_vendor then
    perform 1 from public.ls_quote_vendor_assignments where quote_id=p_quote and vendor_id=p_vendor for share;
    if not found then raise exception 'استعلام به این فروشگاه تخصیص ندارد'; end if;
  end if;
  if p_days is null or p_days not between 1 and 3650 or coalesce(length(p_note),0)>2000 or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'پیشنهاد نامعتبر'; end if;
  if jsonb_array_length(p_lines) not between 1 and 100 then raise exception 'تعداد اقلام نامعتبر'; end if;
  insert into public.ls_quote_offers(quote_id,vendor_id,status,total_amount,currency,delivery_days,notes)
    values(p_quote,p_vendor,'draft',0,'IRR',p_days,nullif(trim(p_note),'')) returning id into oid_new;
  for line in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(line) is distinct from 'object'
      or coalesce(line->>'quantity','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$'
      or coalesce(line->>'unit_price','') !~ '^[0-9]{1,16}([.][0-9]{1,2})?$' then raise exception 'دقت مقدار یا قیمت نامعتبر'; end if;
    qty := (line->>'quantity')::numeric; price := (line->>'unit_price')::numeric; pid := (line->>'product_id')::uuid;
    if qty<=0 or price<=0 or round(qty*price,2)<=0 or pid=any(seen) then raise exception 'ردیف نامعتبر یا تکراری'; end if;
    select unit into u from public.ls_products where id=pid and vendor_id=p_vendor and status='active' for share;
    if not found or nullif(trim(u),'') is null then raise exception 'کالا برای این فروشگاه معتبر نیست'; end if;
    qitem := null;
    if qmode='structured' then
      if coalesce(line->>'quote_item_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
        raise exception 'شناسه قلم درخواست الزامی است';
      end if;
      qitem := (line->>'quote_item_id')::uuid;
      select * into requested from public.ls_quote_items where id=qitem and quote_id=p_quote for share;
      if not found or requested.product_id is distinct from pid or requested.requested_quantity is distinct from qty
        or nullif(trim(requested.requested_unit),'') is null or requested.requested_unit is distinct from u then
        raise exception 'قلم پیشنهاد با درخواست تطبیق ندارد';
      end if;
    end if;
    insert into public.ls_quote_offer_items(offer_id,quote_item_id,product_id,unit,quantity,unit_price)
    values(oid_new,qitem,pid,u,qty,price);
    seen := array_append(seen,pid); amount := amount+round(qty*price,2);
  end loop;
  if amount <= 0 or amount >= 'Infinity'::numeric or amount <> round(amount,2) then raise exception 'Offer total is invalid'; end if;
  update public.ls_quote_offers set total_amount=amount, updated_at=now() where id=oid_new;
  update public.ls_quote_offers set status='submitted', updated_at=now() where id=oid_new;
  return oid_new;
end;
$function$;
revoke all on function public.ls_submit_itemized_offer(uuid,uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.ls_submit_itemized_offer(uuid,uuid,integer,text,jsonb) to authenticated;

create or replace function public.ls_accept_quote_offer_internal_036(p_offer_id uuid)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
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
  perform public.ls_validate_structured_offer_044(v_offer.id);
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

  insert into public.ls_order_items(order_id,offer_item_id,product_id,quantity,unit_price,unit)
  select v_order_id,id,product_id,quantity,unit_price,unit from public.ls_quote_offer_items where offer_id=v_offer.id;
  if not found then raise exception 'پیشنهاد فاقد اقلام است؛ سفارش ایجاد نشد'; end if;
  if exists(select 1 from public.ls_order_items where order_id=v_order_id and (product_id is null or quantity<=0 or unit_price is null or unit_price<=0 or nullif(trim(unit),'') is null)) or
    (select sum(round(quantity*unit_price,2)) from public.ls_order_items where order_id=v_order_id) is distinct from v_offer.total_amount then
    raise exception 'اقلام و مبلغ پیشنهاد سازگار نیستند';
  end if;
  perform p.id from public.ls_products p where exists(select 1 from public.ls_order_items i where i.order_id=v_order_id and i.product_id=p.id) order by p.id for share;
  for row_item in select i.product_id,sum(i.quantity) qty, bool_and(p.vendor_id=v_offer.vendor_id and p.status='active' and p.unit=i.unit) ok from public.ls_order_items i join public.ls_products p on p.id=i.product_id where i.order_id=v_order_id group by i.product_id order by i.product_id loop
    if row_item.ok is not true then raise exception 'Product, store or unit mismatch'; end if;
    perform set_config('sazeyar.stock_context',jsonb_build_object('kind','reserve','reason','order accepted','product',row_item.product_id,'order',v_order_id)::text,true);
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
revoke all on function public.ls_accept_quote_offer_internal_036(uuid) from public, anon, authenticated;

commit;
