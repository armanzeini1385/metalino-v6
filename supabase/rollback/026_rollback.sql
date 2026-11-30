-- Rollback 026: restores the previous function bodies (as read from DB). Re-introduces the known issues.
begin;
create or replace function public.ls_finance_record_payment(p_order uuid, p_amount numeric, p_method text, p_bank_reference text, p_tracking text, p_paid_at timestamp with time zone, p_idempotency text)
 returns uuid language plpgsql security definer
 set search_path to 'pg_catalog','public','pg_temp'
as $function$
declare o public.ls_orders%rowtype; pid uuid; total_paid numeric; existing public.ls_payments%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into existing from public.ls_payments where idempotency_key = p_idempotency;
  if found then return existing.id; end if;
  select * into o from public.ls_orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if not (o.customer_id = auth.uid() or public.ls_is_admin() or public.ls_is_vendor_member(o.vendor_id)) then
    raise exception 'Not allowed for this order';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then raise exception 'Invalid amount'; end if;
  if p_method not in ('bank_transfer','cash','cheque','other') then raise exception 'Invalid method'; end if;
  if coalesce(length(trim(p_bank_reference)),0) > 120 or coalesce(length(trim(p_tracking)),0) > 120 then
    raise exception 'Reference too long';
  end if;
  select coalesce(sum(amount),0) into total_paid from public.ls_payments
   where order_id = p_order and status in ('pending','confirmed');
  if total_paid + p_amount > o.total_amount then raise exception 'Payment exceeds order total'; end if;
  insert into public.ls_payments (order_id, customer_id, amount, method, bank_reference, tracking_code, paid_at, status, created_by, idempotency_key)
  values (p_order, o.customer_id, p_amount, p_method, nullif(trim(p_bank_reference),''), nullif(trim(p_tracking),''),
          coalesce(p_paid_at, now()), case when public.ls_is_admin() then 'confirmed'::public.ls_payment_status else 'pending'::public.ls_payment_status end,
          auth.uid(), p_idempotency)
  returning id into pid;
  return pid;
end $function$;

create or replace function public.ls_finance_pay_settlement(p_settlement uuid, p_bank_reference text)
 returns void language plpgsql security definer
 set search_path to 'pg_catalog','public','pg_temp'
as $function$
declare s public.ls_settlements%rowtype;
begin
  if not public.ls_is_admin() then raise exception 'Admin only'; end if;
  if coalesce(length(trim(p_bank_reference)),0) < 4 then raise exception 'Bank reference required'; end if;
  select * into s from public.ls_settlements where id = p_settlement for update;
  if not found or s.status <> 'approved' then raise exception 'Settlement is not approved'; end if;
  if exists (select 1 from public.ls_settlements where bank_reference = trim(p_bank_reference) and id <> p_settlement) then
    raise exception 'Duplicate bank reference';
  end if;
  update public.ls_settlements set status='paid', bank_reference=trim(p_bank_reference), paid_at=now(), updated_at=now() where id=p_settlement;
  insert into public.ls_finance_events (kind, direction, amount, vendor_id, settlement_id, idempotency_key, memo, created_by)
  values ('payout', -1, s.amount_approved, s.vendor_id, s.id, 'set:'||s.id, 'Vendor settlement paid', auth.uid())
  on conflict (idempotency_key) do nothing;
end $function$;
commit;
