-- 036: six checkout/payment workflows with persisted terms, review gates and
-- idempotent order creation. Existing purchases keep NULL terms and remain valid.
begin;
set local search_path = pg_catalog, public, pg_temp;

alter table public.ls_purchases_021
  add column if not exists checkout_method text,
  add column if not exists deposit_percent numeric(5,2),
  add column if not exists total_amount numeric(20,2),
  add column if not exists review_status text,
  add column if not exists review_note text,
  add column if not exists reviewed_by uuid references public.ls_profiles(id),
  add column if not exists reviewed_at timestamptz;

do $$
begin
  alter table public.ls_purchases_021 drop constraint if exists ls_purchases_checkout_method_036;
  alter table public.ls_purchases_021 add constraint ls_purchases_checkout_method_036 check (
    checkout_method is null or checkout_method in (
      'direct_payment','proforma','expert_confirmation','post_settlement','deposit','approved_credit'
    )
  );
  alter table public.ls_purchases_021 drop constraint if exists ls_purchases_deposit_036;
  alter table public.ls_purchases_021 add constraint ls_purchases_deposit_036 check (
    deposit_percent is null or (deposit_percent > 0 and deposit_percent <= 100 and deposit_percent = round(deposit_percent,2))
  );
  alter table public.ls_purchases_021 drop constraint if exists ls_purchases_total_036;
  alter table public.ls_purchases_021 add constraint ls_purchases_total_036 check (
    total_amount is null or (total_amount > 0 and total_amount < 1e18 and total_amount = round(total_amount,2))
  );
  alter table public.ls_purchases_021 drop constraint if exists ls_purchases_review_036;
  alter table public.ls_purchases_021 add constraint ls_purchases_review_036 check (
    (review_status is null and reviewed_by is null and reviewed_at is null and review_note is null)
    or (review_status = 'pending' and reviewed_by is null and reviewed_at is null and review_note is null)
    or (review_status in ('approved','rejected') and reviewed_by is not null and reviewed_at is not null
      and (review_status <> 'rejected' or nullif(btrim(review_note),'') is not null))
  );
end
$$;

create index if not exists ls_purchases_review_036 on public.ls_purchases_021(review_status,created_at desc)
where review_status = 'pending';
create index if not exists ls_purchase_parts_order_036 on public.ls_purchase_parts_021(order_id);

do $$
begin
  alter table public.ls_finance_settings drop constraint if exists ls_finance_settings_value_check;
  alter table public.ls_finance_settings add constraint ls_finance_settings_value_check check (
    length(value) <= 200 and case key
      when 'refund_commission_mode' then value in ('keep','proportional','refund')
      when 'commission_rate' then value ~ '^[0-9]{1,3}([.][0-9]{1,2})?$' and value::numeric between 0 and 100
      when 'settlement_min_amount' then value ~ '^[0-9]{1,18}([.][0-9]{1,2})?$' and value::numeric >= 0
      when 'settlement_min_days' then value ~ '^[0-9]{1,5}$' and value::numeric between 0 and 36500
      when 'checkout_deposit_percent' then value ~ '^[0-9]{1,3}([.][0-9]{1,2})?$' and value::numeric between 0 and 100
      when 'platform_pricing_enabled' then value in ('true','false')
      when 'platform_pricing_default_markup' then value ~ '^[0-9]{1,3}([.][0-9]{1,2})?$' and value::numeric between 0 and 100
      else true end
  );
end
$$;

insert into public.ls_finance_settings(key,value,description)
values ('checkout_deposit_percent','30','Default deposit percentage for deposit checkout; each purchase stores its accepted percentage')
on conflict(key) do nothing;

create or replace function public.ls_finance_setting_number_018(p_key text, p_default numeric)
returns numeric
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  v_value numeric;
begin
  if p_key not in ('commission_rate','settlement_min_amount','settlement_min_days','checkout_deposit_percent') then
    raise exception 'Unknown numeric finance setting';
  end if;
  select s.value::numeric into v_value from public.ls_finance_settings s where s.key = p_key;
  return coalesce(v_value,p_default);
end;
$function$;
revoke all on function public.ls_finance_setting_number_018(text,numeric) from public, anon, authenticated;

create or replace function public.ls_purchase_access_036(p_purchase uuid)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $function$
  select auth.uid() is not null and (
    public.ls_is_admin()
    or exists (
      select 1 from public.ls_purchases_021 p
      where p.id = p_purchase and p.customer_id = auth.uid()
    )
    or exists (
      select 1
      from public.ls_purchase_parts_021 pp
      join public.ls_orders o on o.id = pp.order_id
      where pp.purchase_id = p_purchase and public.ls_is_vendor_member(o.vendor_id)
    )
    or exists (
      select 1
      from public.ls_purchases_021 p
      join public.ls_profiles actor on actor.id = auth.uid()
      where p.id = p_purchase and actor.role = 'operations' and p.checkout_method = 'expert_confirmation'
    )
  )
$function$;
revoke all on function public.ls_purchase_access_036(uuid) from public, anon;
grant execute on function public.ls_purchase_access_036(uuid) to authenticated;

drop policy if exists ls_purchases_related_read_036 on public.ls_purchases_021;
create policy ls_purchases_related_read_036 on public.ls_purchases_021
for select to authenticated using (public.ls_purchase_access_036(id));
drop policy if exists ls_purchase_parts_related_read_036 on public.ls_purchase_parts_021;
create policy ls_purchase_parts_related_read_036 on public.ls_purchase_parts_021
for select to authenticated using (public.ls_purchase_access_036(purchase_id));
drop policy if exists ls_purchases_no_client_insert_036 on public.ls_purchases_021;
create policy ls_purchases_no_client_insert_036 on public.ls_purchases_021 as restrictive
for insert to authenticated with check (false);
drop policy if exists ls_purchases_no_client_update_036 on public.ls_purchases_021;
create policy ls_purchases_no_client_update_036 on public.ls_purchases_021 as restrictive
for update to authenticated using (false) with check (false);
drop policy if exists ls_purchases_no_client_delete_036 on public.ls_purchases_021;
create policy ls_purchases_no_client_delete_036 on public.ls_purchases_021 as restrictive
for delete to authenticated using (false);
drop policy if exists ls_purchase_parts_no_client_insert_036 on public.ls_purchase_parts_021;
create policy ls_purchase_parts_no_client_insert_036 on public.ls_purchase_parts_021 as restrictive
for insert to authenticated with check (false);
drop policy if exists ls_purchase_parts_no_client_update_036 on public.ls_purchase_parts_021;
create policy ls_purchase_parts_no_client_update_036 on public.ls_purchase_parts_021 as restrictive
for update to authenticated using (false) with check (false);
drop policy if exists ls_purchase_parts_no_client_delete_036 on public.ls_purchase_parts_021;
create policy ls_purchase_parts_no_client_delete_036 on public.ls_purchase_parts_021 as restrictive
for delete to authenticated using (false);

create or replace function public.ls_checkout_config_036()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return jsonb_build_object(
    'deposit_percent', public.ls_finance_setting_number_018('checkout_deposit_percent',30),
    'methods', jsonb_build_array(
      'direct_payment','proforma','expert_confirmation','post_settlement','deposit','approved_credit'
    )
  );
end;
$function$;
revoke all on function public.ls_checkout_config_036() from public, anon;
grant execute on function public.ls_checkout_config_036() to authenticated;

create or replace function public.ls_review_purchase_036(p_purchase uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  purchase public.ls_purchases_021%rowtype;
  v_note text := nullif(btrim(coalesce(p_note,'')),'');
  v_allowed boolean;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_approve is null or (v_note is not null and length(v_note) > 1000)
    or (p_approve is false and (v_note is null or length(v_note) < 3)) then
    raise exception 'Invalid review decision';
  end if;
  select * into purchase from public.ls_purchases_021 where id = p_purchase for update;
  if not found then raise exception 'Purchase not found'; end if;
  if purchase.review_status <> 'pending' or purchase.checkout_method not in ('expert_confirmation','approved_credit') then
    raise exception 'Purchase is not awaiting review';
  end if;
  v_allowed := coalesce(public.ls_is_admin(),false);
  if not v_allowed and purchase.checkout_method = 'expert_confirmation' then
    select exists (
      select 1 from public.ls_profiles p
      where p.id = auth.uid() and p.role = 'operations'
    ) into v_allowed;
  end if;
  if not v_allowed then raise exception 'Review access denied'; end if;
  update public.ls_purchases_021
  set review_status = case when p_approve then 'approved' else 'rejected' end,
      review_note = v_note,
      reviewed_by = auth.uid(),
      reviewed_at = clock_timestamp()
  where id = purchase.id;
end;
$function$;
revoke all on function public.ls_review_purchase_036(uuid,boolean,text) from public, anon;
grant execute on function public.ls_review_purchase_036(uuid,boolean,text) to authenticated;

create or replace function public.ls_post_settlement_order_036(p_order uuid)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $function$
  select exists (
    select 1
    from public.ls_purchase_parts_021 pp
    join public.ls_purchases_021 p on p.id = pp.purchase_id
    where pp.order_id = p_order and p.checkout_method = 'post_settlement'
  )
$function$;
revoke all on function public.ls_post_settlement_order_036(uuid) from public, anon, authenticated;

create or replace function public.ls_checkout_gate_036()
returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  v_purchase_id uuid;
  purchase public.ls_purchases_021%rowtype;
  paid numeric;
  refunded numeric;
  required numeric;
begin
  if old.status = 'pending' and new.status = 'confirmed' then
    select pp.purchase_id into v_purchase_id
    from public.ls_purchase_parts_021 pp where pp.order_id = new.id;
    if found then
      select * into purchase from public.ls_purchases_021 where id = v_purchase_id for update;
      if not found then raise exception 'Checkout reconciliation required'; end if;
      if purchase.checkout_method is null then return new; end if;
      if new.total_amount is null or new.total_amount <= 0 or new.total_amount >= 'Infinity'::numeric then
        raise exception 'Order is not finance-ready';
      end if;
      if purchase.checkout_method in ('direct_payment','deposit') then
        select coalesce(sum(p.amount),0) into paid from public.ls_payments p
        where p.order_id = new.id and p.status = 'confirmed';
        select coalesce(sum(r.amount),0) into refunded
        from public.ls_refunds r
        where r.order_id = new.id and r.status in ('approved','paid');
        required := case when purchase.checkout_method = 'deposit'
          then round(new.total_amount * purchase.deposit_percent / 100,2)
          else new.total_amount end;
        if required is null or paid - refunded < required then
          raise exception 'Payment requirement is not met';
        end if;
      elsif purchase.checkout_method = 'proforma' then
        if not exists (
          select 1 from public.ls_documents d
          where d.order_id = new.id and d.doc_type = 'proforma' and d.status = 'approved'
        ) then raise exception 'Approved proforma is required'; end if;
      elsif purchase.checkout_method in ('expert_confirmation','approved_credit') then
        if purchase.review_status <> 'approved' then raise exception 'Purchase review approval is required'; end if;
      elsif purchase.checkout_method <> 'post_settlement' then
        raise exception 'Unsupported checkout method';
      end if;
    end if;
  end if;
  return new;
end;
$function$;
revoke all on function public.ls_checkout_gate_036() from public, anon, authenticated;
drop trigger if exists trg_ls_checkout_gate_036 on public.ls_orders;
create trigger trg_ls_checkout_gate_036 before update of status on public.ls_orders
for each row execute function public.ls_checkout_gate_036();

create or replace function public.ls_quote_offer_write_guard_002b()
returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  q public.ls_quotes%rowtype;
  assigned boolean;
  customer_acceptance boolean := false;
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id or new.quote_id <> old.quote_id or new.vendor_id <> old.vendor_id
      or new.created_at <> old.created_at then
      raise exception 'Offer identity is immutable';
    end if;
    if not (
      (old.status = 'draft' and new.status in ('draft','submitted','rejected','withdrawn'))
      or (old.status = 'submitted' and new.status in ('submitted','accepted','rejected','expired','withdrawn'))
      or (old.status in ('accepted','rejected','expired','withdrawn') and new.status = old.status)
    ) then
      raise exception 'Invalid offer transition';
    end if;
  end if;

  if tg_op = 'INSERT' or new.status in ('draft','submitted','accepted') then
    select * into q from public.ls_quotes where id = new.quote_id for share;
    if not found or q.status <> 'submitted'
      or (q.expires_at is not null and q.expires_at <= clock_timestamp()) then
      raise exception 'Quote is not open for offers';
    end if;
    if tg_op = 'UPDATE' and old.status = 'submitted' and new.status = 'accepted'
      and (q.customer_id = auth.uid() or coalesce(public.ls_is_admin(),false)) then
      customer_acceptance := true;
    end if;
    if not customer_acceptance then
      select exists(
        select 1 from public.ls_vendors v
        join public.ls_vendor_users vu on vu.vendor_id = v.id
        where v.id = new.vendor_id and vu.user_id = auth.uid()
          and v.status = 'active' and v.verified
      ) into assigned;
      if not assigned then
        select exists(
          select 1 from public.ls_quote_vendor_assignments a
          join public.ls_vendors v on v.id = a.vendor_id
          join public.ls_vendor_users vu on vu.vendor_id = v.id
          where a.quote_id = new.quote_id and a.vendor_id = new.vendor_id
            and vu.user_id = auth.uid() and v.status = 'active' and v.verified
        ) into assigned;
      end if;
      if not assigned then raise exception 'Vendor is not assigned to this quote'; end if;
    end if;
  end if;

  if new.status in ('submitted','accepted') then
    if new.total_amount is null or new.total_amount <= 0
      or new.total_amount >= 'Infinity'::numeric
      or (new.valid_until is not null and new.valid_until <= clock_timestamp()) then
      raise exception 'Offer amount or validity is invalid';
    end if;
  end if;
  return new;
end;
$function$;
revoke all on function public.ls_quote_offer_write_guard_002b() from public, anon, authenticated;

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

create or replace function public.ls_create_checkout_036(
  p_offers uuid[], p_method text, p_deposit_percent numeric, p_single boolean
) returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  ids uuid[];
  pid uuid;
  item uuid;
  child uuid;
  offer_row public.ls_quote_offers%rowtype;
  quote_row public.ls_quotes%rowtype;
  existing public.ls_purchases_021%rowtype;
  seen_quotes uuid[] := '{}';
  seen_vendors uuid[] := '{}';
  v_method text;
  v_deposit numeric(5,2);
  v_total numeric := 0;
  v_review text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_offers is null or cardinality(p_offers) < 1 or cardinality(p_offers) > 32
    or (p_single is false and cardinality(p_offers) < 2) or (p_single is true and cardinality(p_offers) <> 1) then
    raise exception 'Invalid selection';
  end if;
  select array_agg(distinct a order by a) into ids from unnest(p_offers) a;
  if cardinality(ids) <> cardinality(p_offers) or array_position(ids,null) is not null then
    raise exception 'Duplicate or missing offer';
  end if;
  v_method := lower(btrim(coalesce(p_method,'')));
  if v_method not in ('direct_payment','proforma','expert_confirmation','post_settlement','deposit','approved_credit') then
    raise exception 'Invalid checkout method';
  end if;
  if v_method = 'deposit' then
    if p_deposit_percent is null then
      v_deposit := round(public.ls_finance_setting_number_018('checkout_deposit_percent',30),2);
    else
      if p_deposit_percent <= 0 or p_deposit_percent > 100 or p_deposit_percent <> round(p_deposit_percent,2) then
        raise exception 'Invalid deposit percentage';
      end if;
      v_deposit := round(p_deposit_percent,2);
    end if;
    if v_deposit <= 0 then raise exception 'Invalid deposit percentage'; end if;
  else
    if p_deposit_percent is not null then raise exception 'Deposit percentage is only valid for deposit checkout'; end if;
    v_deposit := null;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    'ls:checkout:' || auth.uid()::text || ':' || array_to_string(ids,','), 0
  ));
  select * into existing from public.ls_purchases_021
  where customer_id = auth.uid() and offers = ids for update;
  if found then
    if existing.checkout_method is distinct from v_method or existing.deposit_percent is distinct from v_deposit then
      raise exception 'Idempotency payload mismatch';
    end if;
    if (select count(*) from public.ls_purchase_parts_021 where purchase_id = existing.id) <> cardinality(ids) then
      raise exception 'Checkout reconciliation required';
    end if;
    return existing.id;
  end if;

  foreach item in array ids loop
    select * into offer_row from public.ls_quote_offers where id = item for update;
    if not found then raise exception 'Duplicate or missing offer'; end if;
    select * into quote_row from public.ls_quotes where id = offer_row.quote_id for update;
    if not found or quote_row.customer_id <> auth.uid() then raise exception 'Offer access denied'; end if;
    if quote_row.status not in ('submitted'::public.ls_quote_status,'priced'::public.ls_quote_status)
      or offer_row.status <> 'submitted' then raise exception 'Offer is no longer available'; end if;
    if quote_row.id = any(seen_quotes) then raise exception 'Choose one offer per request'; end if;
    if not (offer_row.vendor_id = any(seen_vendors)) then
      seen_vendors := array_append(seen_vendors,offer_row.vendor_id);
    end if;
    seen_quotes := array_append(seen_quotes,quote_row.id);
    if offer_row.vendor_id is null or coalesce(offer_row.currency,'IRR') <> 'IRR'
      or offer_row.total_amount is null or offer_row.total_amount <= 0
      or offer_row.total_amount >= 1e18 or offer_row.total_amount <> round(offer_row.total_amount,2) then
      raise exception 'Offer is not finance-ready';
    end if;
    if exists(select 1 from public.ls_orders o where o.quote_id = quote_row.id and o.status <> 'cancelled'::public.ls_order_status) then
      raise exception 'An active order already exists for this request';
    end if;
    v_total := v_total + offer_row.total_amount;
  end loop;
  if p_single is false and cardinality(seen_vendors) < 2 then
    raise exception 'Choose one offer per request from at least two vendors';
  end if;
  if v_total <= 0 or v_total >= 1e18 or v_total <> round(v_total,2) then raise exception 'Invalid checkout total'; end if;
  v_review := case when v_method in ('expert_confirmation','approved_credit') then 'pending' else null end;

  insert into public.ls_purchases_021(customer_id,offers,checkout_method,deposit_percent,total_amount,review_status)
  values(auth.uid(),ids,v_method,v_deposit,v_total,v_review)
  on conflict(customer_id,offers) do nothing returning id into pid;
  if pid is null then
    select * into existing from public.ls_purchases_021
    where customer_id = auth.uid() and offers = ids for update;
    if existing.checkout_method is distinct from v_method or existing.deposit_percent is distinct from v_deposit then
      raise exception 'Idempotency payload mismatch';
    end if;
    if (select count(*) from public.ls_purchase_parts_021 where purchase_id = existing.id) <> cardinality(ids) then
      raise exception 'Checkout reconciliation required';
    end if;
    return existing.id;
  end if;

  foreach item in array ids loop
    child := public.ls_accept_quote_offer_internal_036(item);
    insert into public.ls_purchase_parts_021(purchase_id,order_id) values(pid,child);
  end loop;
  if (select count(*) from public.ls_purchase_parts_021 where purchase_id = pid) <> cardinality(ids)
    or (select coalesce(sum(o.total_amount),0) from public.ls_purchase_parts_021 pp join public.ls_orders o on o.id=pp.order_id where pp.purchase_id=pid) <> v_total then
    raise exception 'Checkout reconciliation required';
  end if;
  return pid;
end;
$function$;
revoke all on function public.ls_create_checkout_036(uuid[],text,numeric,boolean) from public, anon, authenticated;

create or replace function public.ls_checkout_single_036(p_offer uuid, p_method text, p_deposit_percent numeric default null)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
begin
  return public.ls_create_checkout_036(array[p_offer],p_method,p_deposit_percent,true);
end;
$function$;
revoke all on function public.ls_checkout_single_036(uuid,text,numeric) from public, anon;
grant execute on function public.ls_checkout_single_036(uuid,text,numeric) to authenticated;

create or replace function public.ls_checkout_021(p_offers uuid[])
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
begin
  return public.ls_create_checkout_036(p_offers,'direct_payment',null,false);
end;
$function$;
revoke all on function public.ls_checkout_021(uuid[]) from public, anon, authenticated;
grant execute on function public.ls_checkout_021(uuid[]) to authenticated;

create or replace function public.ls_checkout_021(p_offers uuid[], p_method text, p_deposit_percent numeric default null)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
begin
  return public.ls_create_checkout_036(p_offers,p_method,p_deposit_percent,false);
end;
$function$;
revoke all on function public.ls_checkout_021(uuid[],text,numeric) from public, anon;
grant execute on function public.ls_checkout_021(uuid[],text,numeric) to authenticated;

create or replace function public.ls_accept_quote_offer(p_offer_id uuid)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  v_purchase uuid;
  v_order uuid;
begin
  v_purchase := public.ls_checkout_single_036(p_offer_id,'direct_payment',null);
  select pp.order_id into v_order from public.ls_purchase_parts_021 pp where pp.purchase_id = v_purchase;
  if not found then raise exception 'Checkout reconciliation required'; end if;
  return v_order;
end;
$function$;
revoke all on function public.ls_accept_quote_offer(uuid) from public, anon, authenticated;
grant execute on function public.ls_accept_quote_offer(uuid) to authenticated;

create or replace function public.ls_finance_confirm_payment(p_payment uuid)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  p public.ls_payments%rowtype;
  o public.ls_orders%rowtype;
  refunded numeric;
  rate numeric;
  commission numeric;
  paid numeric;
begin
  if auth.uid() is null or not coalesce(public.ls_is_admin(),false) then raise exception 'Admin only'; end if;
  select * into p from public.ls_payments where id = p_payment for update;
  if not found then raise exception 'Payment not found'; end if;
  if p.status = 'confirmed' then return; end if;
  if p.status = 'refunded' then raise exception 'Fully refunded payments cannot be confirmed again'; end if;
  if p.status <> 'pending' then raise exception 'Only pending payments can be confirmed'; end if;
  select * into o from public.ls_orders where id = p.order_id for update;
  if not found or o.customer_id <> p.customer_id or o.vendor_id is null
    or o.status = 'cancelled'
    or (o.status = 'delivered' and not public.ls_post_settlement_order_036(o.id))
    or o.currency <> 'IRR'
    or o.total_amount is null or o.total_amount <= 0
    or o.total_amount >= 'Infinity'::numeric then raise exception 'Order is not finance-ready'; end if;
  perform 1 from public.ls_vendors where id=o.vendor_id for update;
  select coalesce(sum(r.amount),0) into refunded from public.ls_refunds r where r.payment_id=p.id and r.status in ('approved','paid');
  if refunded>0 then raise exception 'Refunded payments cannot be confirmed again'; end if;
  select coalesce(sum(amount),0) into paid from public.ls_payments
  where order_id = p.order_id and status = 'confirmed';
  if paid + p.amount > o.total_amount then raise exception 'Payment exceeds order total'; end if;
  rate := public.ls_finance_setting_number_018('commission_rate',0);
  commission := round(p.amount * rate / 100,2);
  if commission < 0 or commission > p.amount then raise exception 'Invalid commission rate'; end if;

  insert into public.ls_finance_events(kind,direction,amount,order_id,vendor_id,customer_id,payment_id,idempotency_key,memo,created_by)
  values('payment_in',1,p.amount,o.id,o.vendor_id,o.customer_id,p.id,'pay:'||p.id,'Customer payment confirmed',auth.uid())
  on conflict(idempotency_key) do nothing;
  if commission > 0 then
    insert into public.ls_finance_events(kind,direction,amount,order_id,vendor_id,customer_id,payment_id,idempotency_key,memo,created_by)
    values('commission',-1,commission,o.id,o.vendor_id,o.customer_id,p.id,'com:'||p.id,'Platform commission',auth.uid())
    on conflict(idempotency_key) do nothing;
  end if;
  if not exists(select 1 from public.ls_finance_events where idempotency_key='pay:'||p.id and amount=p.amount and direction=1)
    or (commission > 0 and not exists(select 1 from public.ls_finance_events where idempotency_key='com:'||p.id and amount=commission and direction=-1))
    or (commission = 0 and exists(select 1 from public.ls_finance_events where idempotency_key='com:'||p.id)) then
    raise exception 'Payment ledger conflict';
  end if;
  update public.ls_payments set status='confirmed',confirmed_by=auth.uid(),confirmed_at=clock_timestamp(),updated_at=now()
  where id=p.id;
end;
$function$;
revoke all on function public.ls_finance_confirm_payment(uuid) from public, anon, authenticated;
grant execute on function public.ls_finance_confirm_payment(uuid) to authenticated;

create or replace function public.ls_finance_record_payment(
  p_order uuid, p_amount numeric, p_method text, p_bank_reference text,
  p_tracking text, p_paid_at timestamp with time zone, p_idempotency text
) returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  o public.ls_orders%rowtype;
  existing public.ls_payments%rowtype;
  pid uuid;
  paid numeric;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  p_idempotency := trim(coalesce(p_idempotency,''));
  if length(p_idempotency) not between 8 and 200 then raise exception 'Idempotency key required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ls:payment:'||p_idempotency,0));
  select * into existing from public.ls_payments where idempotency_key=p_idempotency;
  if found then
    if existing.created_by is distinct from auth.uid() and not coalesce(public.ls_is_admin(),false) then
      raise exception 'Idempotency key already used';
    end if;
    if existing.order_id is distinct from p_order or existing.amount is distinct from p_amount
      or existing.method is distinct from p_method
      or coalesce(existing.bank_reference,'')<>coalesce(trim(p_bank_reference),'')
      or coalesce(existing.tracking_code,'')<>coalesce(trim(p_tracking),'')
      or (p_paid_at is not null and existing.paid_at<>p_paid_at) then
      raise exception 'Idempotency payload mismatch';
    end if;
    return existing.id;
  end if;
  select * into o from public.ls_orders where id=p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if not (o.customer_id=auth.uid() or coalesce(public.ls_is_admin(),false) or coalesce(public.ls_is_vendor_member(o.vendor_id),false)) then
    raise exception 'Not allowed for this order';
  end if;
  if p_amount is null or p_amount<=0 or p_amount>='Infinity'::numeric or p_amount<>round(p_amount,2) then raise exception 'Invalid amount'; end if;
  if p_method not in ('bank_transfer','cash','cheque','other') then raise exception 'Invalid method'; end if;
  if coalesce(length(trim(p_bank_reference)),0)>120 or coalesce(length(trim(p_tracking)),0)>120 then raise exception 'Reference too long'; end if;
  if p_paid_at is not null and p_paid_at>clock_timestamp() then raise exception 'Payment date is in the future'; end if;
  if o.customer_id is null or o.vendor_id is null or o.status='cancelled'
    or (o.status='delivered' and not public.ls_post_settlement_order_036(o.id))
    or o.currency<>'IRR' or o.total_amount is null or o.total_amount<=0 or o.total_amount>='Infinity'::numeric then raise exception 'Order is not finance-ready'; end if;
  select coalesce(sum(amount),0) into paid from public.ls_payments
  where order_id=p_order and status in ('pending','confirmed');
  if paid+p_amount>o.total_amount then raise exception 'Payment exceeds order total'; end if;
  insert into public.ls_payments(order_id,customer_id,amount,method,bank_reference,tracking_code,paid_at,status,created_by,idempotency_key)
  values(p_order,o.customer_id,p_amount,p_method,nullif(trim(p_bank_reference),''),nullif(trim(p_tracking),''),
    coalesce(p_paid_at,now()),'pending'::public.ls_payment_status,auth.uid(),p_idempotency)
  returning id into pid;
  if coalesce(public.ls_is_admin(),false) then perform public.ls_finance_confirm_payment(pid); end if;
  return pid;
end;
$function$;
revoke all on function public.ls_finance_record_payment(uuid,numeric,text,text,text,timestamptz,text) from public, anon, authenticated;
grant execute on function public.ls_finance_record_payment(uuid,numeric,text,text,text,timestamptz,text) to authenticated;

commit;
