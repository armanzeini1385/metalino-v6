-- 035: readable vendor assignments, final function hardening, serialized finance
-- mutations, and customer-controlled branch assignment for pending orders.
begin;
set local search_path = pg_catalog, public, pg_temp;

-- The foundation policies remain permissive, so related-access policies must be
-- restrictive; otherwise an assigned vendor could also read draft quotes.
drop policy if exists ls_quotes_select_related_002b on public.ls_quotes;
create policy ls_quotes_select_related_002b on public.ls_quotes
as restrictive for select to authenticated using (
  public.ls_is_admin()
  or customer_id = auth.uid()
  or (status = 'submitted' and public.ls_quote_has_vendor_assignment(id))
);

drop policy if exists ls_quote_items_select_related_002b on public.ls_quote_items;
create policy ls_quote_items_select_related_002b on public.ls_quote_items
as restrictive for select to authenticated using (
  exists(select 1 from public.ls_quotes q where q.id = quote_id and (
    public.ls_is_admin() or q.customer_id = auth.uid()
    or (q.status in ('submitted','priced','accepted') and public.ls_quote_has_vendor_assignment(q.id))
  ))
);

drop policy if exists ls_offers_select_related_002b on public.ls_quote_offers;
create policy ls_offers_select_related_002b on public.ls_quote_offers
for select to authenticated using (
  public.ls_is_admin() or public.ls_is_vendor_member(vendor_id)
  or exists(select 1 from public.ls_quotes q where q.id = quote_id
    and q.customer_id = auth.uid() and q.status <> 'draft')
);

drop policy if exists ls_offer_items_select_related_002b on public.ls_quote_offer_items;
create policy ls_offer_items_select_related_002b on public.ls_quote_offer_items
for select to authenticated using (
  exists(select 1 from public.ls_quote_offers o where o.id = offer_id and (
    public.ls_is_admin() or public.ls_is_vendor_member(o.vendor_id)
    or (o.status <> 'draft' and exists(select 1 from public.ls_quotes q where q.id = o.quote_id and q.customer_id = auth.uid()))
  ))
);

drop policy if exists ls_quote_assignments_select_002b on public.ls_quote_vendor_assignments;
create policy ls_quote_assignments_select_002b on public.ls_quote_vendor_assignments
for select to authenticated using (
  public.ls_is_admin() or public.ls_is_vendor_member(vendor_id)
  or exists(select 1 from public.ls_quotes q where q.id = quote_id and q.customer_id = auth.uid())
);

-- 010 replaced this function without preserving the security attributes set in
-- 004. Keep the final ordered definition explicit.
create or replace function public.ls_submit_itemized_offer(p_quote uuid,p_vendor uuid,p_days integer,p_note text,p_lines jsonb)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  oid_new uuid; qvendor uuid; qexpires timestamptz; line jsonb; pid uuid; seen uuid[] := '{}';
  qty numeric; price numeric; u text; amount numeric := 0;
begin
  if auth.uid() is null then raise exception 'ورود الزامی است'; end if;
  perform 1 from public.ls_vendor_users m join public.ls_vendors v on v.id=m.vendor_id
    where m.vendor_id=p_vendor and m.user_id=auth.uid() and v.status='active' and v.verified for share of m,v;
  if not found then raise exception 'فروشگاه مجاز نیست'; end if;
  select vendor_id,expires_at into qvendor,qexpires from public.ls_quotes where id=p_quote and status='submitted' for share;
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
    if coalesce(line->>'quantity','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$' or coalesce(line->>'unit_price','') !~ '^[0-9]{1,16}([.][0-9]{1,2})?$' then raise exception 'دقت مقدار یا قیمت نامعتبر'; end if;
    qty := (line->>'quantity')::numeric; price := (line->>'unit_price')::numeric; pid := (line->>'product_id')::uuid;
    if qty<=0 or price<=0 or round(qty*price,2)<=0 or pid=any(seen) then raise exception 'ردیف نامعتبر یا تکراری'; end if;
    select unit into u from public.ls_products where id=pid and vendor_id=p_vendor and status='active' for share;
    if not found or nullif(trim(u),'') is null then raise exception 'کالا برای این فروشگاه معتبر نیست'; end if;
    insert into public.ls_quote_offer_items(offer_id,product_id,unit,quantity,unit_price) values(oid_new,pid,u,qty,price);
    seen := array_append(seen,pid); amount := amount+round(qty*price,2);
  end loop;
  if amount <= 0 or amount >= 'Infinity'::numeric or amount <> round(amount,2) then raise exception 'Offer total is invalid'; end if;
  update public.ls_quote_offers set status='submitted', total_amount=amount, updated_at=now() where id=oid_new;
  return oid_new;
end;
$function$;
revoke all on function public.ls_submit_itemized_offer(uuid,uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.ls_submit_itemized_offer(uuid,uuid,integer,text,jsonb) to authenticated;

create or replace function public.ls_dispatch_019(p_order uuid,p_city text,p_address text,p_recipient text,p_contact text,p_method text,p_cost numeric,p_carrier text,p_tracking text)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare o public.ls_orders%rowtype;
begin
  select * into o from public.ls_orders where id=p_order for update;
  if auth.uid() is null or not found or not(coalesce(public.ls_is_admin(),false) or (coalesce(public.ls_is_vendor_member(o.vendor_id),false) and exists(select from public.ls_profiles where id=auth.uid() and role in ('vendor_owner','vendor_staff')))) then raise exception 'Dispatch not permitted'; end if;
  if o.status<>'loading' or exists(select from public.ls_shipments where order_id=o.id) then raise exception 'Already dispatched or not ready'; end if;
  if nullif(trim(o.delivery_city),'') is not null and trim(o.delivery_city)<>trim(p_city) then raise exception 'Order destination differs'; end if;
  insert into public.ls_shipments(order_id,status,eta,managed_019,destination_city,destination_address,recipient,contact,method,freight,freight_currency,carrier,tracking_code)
  values(o.id,'shipped',o.eta,true,trim(p_city),trim(p_address),trim(p_recipient),trim(p_contact),trim(p_method),p_cost,o.currency,nullif(trim(p_carrier),''),nullif(trim(p_tracking),''));
  perform public.ls_update_order_status(o.id,'shipped',null);
end;
$function$;
revoke all on function public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text) from public,anon,authenticated;
grant execute on function public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text) to authenticated;

revoke all on function public.ls_publish_ready(), public.ls_record_stock(),
  public.ls_shipping_transition_019() from public,anon,authenticated;

-- Payment confirmation participates in the same per-vendor serialization as
-- refunds and payouts.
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
    or o.status in ('cancelled','delivered') or o.currency <> 'IRR'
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
revoke all on function public.ls_finance_confirm_payment(uuid) from public,anon,authenticated;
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
  if o.customer_id is null or o.vendor_id is null or o.status in ('cancelled','delivered')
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
revoke all on function public.ls_finance_record_payment(uuid,numeric,text,text,text,timestamptz,text) from public,anon,authenticated;
grant execute on function public.ls_finance_record_payment(uuid,numeric,text,text,text,timestamptz,text) to authenticated;

create or replace function public.ls_finance_record_refund(p_payment uuid, p_amount numeric, p_reason text, p_idempotency text)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  p public.ls_payments%rowtype;
  o public.ls_orders%rowtype;
  r public.ls_refunds%rowtype;
  com public.ls_finance_events%rowtype;
  rid uuid;
  already numeric;
  cumulative numeric;
  prior_back numeric;
  mode text;
  target_back numeric;
  back numeric;
  bal numeric;
begin
  if auth.uid() is null or not coalesce(public.ls_is_admin(),false) then raise exception 'Admin only'; end if;
  p_idempotency := trim(coalesce(p_idempotency,''));
  if length(p_idempotency) not between 8 and 200 then raise exception 'Idempotency key required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ls:refund:'||p_idempotency,0));
  select * into r from public.ls_refunds where idempotency_key=p_idempotency;
  if found then
    if r.payment_id is distinct from p_payment or r.amount is distinct from p_amount
      or r.reason<>trim(coalesce(p_reason,'')) then raise exception 'Idempotency payload mismatch'; end if;
    return r.id;
  end if;
  select * into p from public.ls_payments where id = p_payment for update;
  if not found or p.status<>'confirmed' then raise exception 'Only confirmed payments can be refunded'; end if;
  if p_amount is null or p_amount<=0 or p_amount>='Infinity'::numeric or p_amount<>round(p_amount,2) then raise exception 'Invalid refund amount'; end if;
  p_reason := trim(coalesce(p_reason,''));
  if length(p_reason) not between 5 and 2000 then raise exception 'Refund reason required'; end if;
  select * into o from public.ls_orders where id=p.order_id for update;
  if not found or o.vendor_id is null then raise exception 'Refund order is missing'; end if;
  perform 1 from public.ls_vendors where id=o.vendor_id for update;
  select coalesce(sum(amount),0) into already from public.ls_refunds where payment_id=p_payment and status in ('approved','paid');
  if already+p_amount>p.amount then raise exception 'Refund exceeds the original payment'; end if;

  select value into mode from public.ls_finance_settings where key='refund_commission_mode' for share;
  mode := coalesce(mode,'keep');
  select * into com from public.ls_finance_events
  where payment_id=p.id and kind='commission' and direction=-1 order by created_at desc limit 1;
  cumulative := already+p_amount;
  if found and mode in ('proportional','refund') and p.amount>0 then
    select coalesce(sum(amount),0) into prior_back from public.ls_finance_events
    where payment_id=p.id and kind='commission' and direction=1 and reverses_event=com.id;
    if mode='proportional' then
      target_back := round(com.amount*cumulative/p.amount,2);
    else
      target_back := case when cumulative=p.amount then com.amount else 0 end;
    end if;
    back := greatest(least(target_back-prior_back,com.amount-prior_back),0);
  else
    back := 0;
  end if;
  bal := public.ls_finance_vendor_balance(o.vendor_id);
  if bal-p_amount+back<0 then
    raise exception 'Vendor balance cannot cover this refund; reconcile the vendor account first';
  end if;

  insert into public.ls_refunds(payment_id,order_id,amount,reason,status,approved_by,approved_at,idempotency_key,created_by)
  values(p_payment,p.order_id,p_amount,p_reason,'approved',auth.uid(),clock_timestamp(),p_idempotency,auth.uid())
  returning id into rid;
  insert into public.ls_finance_events(kind,direction,amount,order_id,vendor_id,customer_id,payment_id,refund_id,idempotency_key,memo,created_by)
  values('refund',-1,p_amount,o.id,o.vendor_id,p.customer_id,p.id,rid,'ref:'||rid,left(p_reason,200),auth.uid());
  if back>0 then
    insert into public.ls_finance_events(kind,direction,amount,order_id,vendor_id,customer_id,payment_id,refund_id,reverses_event,idempotency_key,memo,created_by)
    values('commission',1,back,com.order_id,com.vendor_id,com.customer_id,p.id,rid,com.id,'comrev:'||rid,'Commission returned on refund',auth.uid())
    on conflict(idempotency_key) do nothing;
  end if;
  update public.ls_payments set status=case when cumulative=p.amount then 'refunded'::public.ls_payment_status else 'confirmed'::public.ls_payment_status end,
    updated_at=now() where id=p.id;
  return rid;
end;
$function$;
revoke all on function public.ls_finance_record_refund(uuid,numeric,text,text) from public,anon,authenticated;
grant execute on function public.ls_finance_record_refund(uuid,numeric,text,text) to authenticated;

create or replace function public.ls_finance_request_settlement(p_vendor uuid, p_amount numeric, p_idempotency text)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  s public.ls_settlements%rowtype;
  sid uuid;
  bal numeric;
  outstanding numeric;
  min_amt numeric;
  min_days numeric;
  last_paid timestamptz;
begin
  if auth.uid() is null or not coalesce(public.ls_is_vendor_member(p_vendor),false) then raise exception 'Vendor member only'; end if;
  p_idempotency := trim(coalesce(p_idempotency,''));
  if length(p_idempotency) not between 8 and 200 then raise exception 'Idempotency key required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ls:settlement:'||p_idempotency,0));
  select * into s from public.ls_settlements where idempotency_key=p_idempotency;
  if found then
    if s.vendor_id is distinct from p_vendor or s.requested_by<>auth.uid()
      or s.amount_requested is distinct from p_amount then raise exception 'Idempotency payload mismatch'; end if;
    return s.id;
  end if;
  if p_amount is null or p_amount<=0 or p_amount>='Infinity'::numeric or p_amount<>round(p_amount,2) then raise exception 'Invalid amount'; end if;
  perform 1 from public.ls_vendors where id=p_vendor and status='active' and verified for update;
  if not found then raise exception 'Vendor is not active'; end if;
  bal := public.ls_finance_vendor_balance(p_vendor);
  select coalesce(sum(case when status='requested' then amount_requested else amount_approved end),0) into outstanding
  from public.ls_settlements where vendor_id=p_vendor and status in ('requested','approved');
  if outstanding+p_amount>bal then raise exception 'Amount exceeds uncommitted vendor balance'; end if;
  min_amt := public.ls_finance_setting_number_018('settlement_min_amount',0);
  if p_amount<min_amt then raise exception 'Amount is below the minimum settlement amount (%)',min_amt; end if;
  min_days := public.ls_finance_setting_number_018('settlement_min_days',0);
  if min_days>0 then
    select max(paid_at) into last_paid from public.ls_settlements where vendor_id=p_vendor and status='paid';
    if last_paid is not null and clock_timestamp()<last_paid+make_interval(days=>min_days::integer) then
      raise exception 'Settlement not allowed yet: minimum % days between settlements',min_days;
    end if;
  end if;
  insert into public.ls_settlements(vendor_id,amount_requested,status,requested_by,idempotency_key)
  values(p_vendor,p_amount,'requested',auth.uid(),p_idempotency) returning id into sid;
  return sid;
end;
$function$;
revoke all on function public.ls_finance_request_settlement(uuid,numeric,text) from public,anon,authenticated;
grant execute on function public.ls_finance_request_settlement(uuid,numeric,text) to authenticated;

create or replace function public.ls_assign_order_branch(p_order uuid, p_branch uuid)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  o public.ls_orders%rowtype;
  b public.ls_branches%rowtype;
  company_active boolean;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.ls_multi_company_enabled() then raise exception 'Multi-company feature is disabled'; end if;
  select * into o from public.ls_orders where id=p_order for update;
  if not found or not (o.customer_id=auth.uid() or coalesce(public.ls_is_admin(),false)) then
    raise exception 'Order access denied';
  end if;
  if o.status<>'pending' then raise exception 'Branch assignment is only allowed before order confirmation'; end if;
  if p_branch is null then
    update public.ls_orders set branch_id=null,updated_at=clock_timestamp() where id=o.id;
    return;
  end if;
  select * into b from public.ls_branches where id=p_branch and active for share;
  if not found then raise exception 'Active branch not found'; end if;
  select c.active into company_active from public.ls_companies c where c.id=b.company_id;
  if company_active is distinct from true then raise exception 'Company is not active'; end if;
  if not coalesce(public.ls_is_admin(),false)
    and not public.ls_is_company_owner(b.company_id)
    and not public.ls_is_branch_member(b.id) then
    raise exception 'Branch access denied';
  end if;
  update public.ls_orders set branch_id=p_branch,updated_at=clock_timestamp() where id=o.id;
end;
$function$;
revoke all on function public.ls_assign_order_branch(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ls_assign_order_branch(uuid,uuid) to authenticated;

update public.ls_finance_settings
set description='Reserved; no platform pricing calculation consumes this setting yet'
where key in ('platform_pricing_enabled','platform_pricing_default_markup');

commit;
