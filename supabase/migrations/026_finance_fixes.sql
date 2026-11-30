-- 026: hardened payment recording/confirmation hand-off and settlement payout.
-- Function signatures are unchanged; all writes remain transactional and audited.
begin;
set local search_path = pg_catalog, public, pg_temp;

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
    if existing.order_id<>p_order or existing.amount<>p_amount or existing.method<>p_method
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
end $function$;

create or replace function public.ls_finance_pay_settlement(p_settlement uuid, p_bank_reference text)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  s public.ls_settlements%rowtype;
  e public.ls_finance_events%rowtype;
  bal numeric;
  outstanding numeric;
begin
  if auth.uid() is null or not coalesce(public.ls_is_admin(),false) then raise exception 'Admin only'; end if;
  p_bank_reference := trim(coalesce(p_bank_reference,''));
  if length(p_bank_reference) not between 4 and 120 then raise exception 'Bank reference required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ls:payout-ref:'||p_bank_reference,0));
  select * into s from public.ls_settlements where id=p_settlement for update;
  if not found then raise exception 'Settlement not found'; end if;
  if s.status='paid' then
    if s.bank_reference=p_bank_reference then return; end if;
    raise exception 'Settlement was already paid with another reference';
  end if;
  if s.status<>'approved' or s.amount_approved is null then raise exception 'Settlement is not approved'; end if;
  if exists(select 1 from public.ls_settlements where bank_reference=p_bank_reference and id<>s.id) then raise exception 'Duplicate bank reference'; end if;
  perform 1 from public.ls_vendors where id=s.vendor_id for update;
  bal := public.ls_finance_vendor_balance(s.vendor_id);
  select coalesce(sum(case when status='requested' then amount_requested else amount_approved end),0) into outstanding
  from public.ls_settlements where vendor_id=s.vendor_id and id<>s.id and status in ('requested','approved');
  if outstanding+s.amount_approved>bal then raise exception 'Approved amount exceeds current vendor balance'; end if;
  update public.ls_settlements set status='paid',bank_reference=p_bank_reference,paid_at=clock_timestamp(),updated_at=now() where id=s.id;
  insert into public.ls_finance_events(kind,direction,amount,vendor_id,settlement_id,idempotency_key,memo,created_by)
  values('payout',-1,s.amount_approved,s.vendor_id,s.id,'set:'||s.id,'Vendor settlement paid',auth.uid())
  on conflict(idempotency_key) do nothing;
  select * into e from public.ls_finance_events where idempotency_key='set:'||s.id;
  if not found or e.amount<>s.amount_approved or e.direction<>-1 or e.vendor_id<>s.vendor_id or e.settlement_id<>s.id then
    raise exception 'Settlement ledger conflict';
  end if;
end $function$;

revoke all on function public.ls_finance_record_payment(uuid,numeric,text,text,text,timestamptz,text) from public,anon,authenticated;
revoke all on function public.ls_finance_pay_settlement(uuid,text) from public,anon,authenticated;
grant execute on function public.ls_finance_record_payment(uuid,numeric,text,text,text,timestamptz,text) to authenticated;
grant execute on function public.ls_finance_pay_settlement(uuid,text) to authenticated;
commit;
