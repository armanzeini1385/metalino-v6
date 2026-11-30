-- Rollback 027: restore previous refund function. Settings table kept (data-safe); drop manually only if desired.
begin;
create or replace function public.ls_finance_record_refund(p_payment uuid, p_amount numeric, p_reason text, p_idempotency text)
 returns uuid language plpgsql security definer
 set search_path to 'pg_catalog','public','pg_temp'
as $function$
declare p public.ls_payments%rowtype; rid uuid; already numeric;
begin
  if not public.ls_is_admin() then raise exception 'Admin only'; end if;
  select * into p from public.ls_payments where id = p_payment for update;
  if not found or p.status <> 'confirmed' then raise exception 'Only confirmed payments can be refunded'; end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount,2) then raise exception 'Invalid refund amount'; end if;
  if coalesce(length(trim(p_reason)),0) < 5 then raise exception 'Refund reason required'; end if;
  select coalesce(sum(amount),0) into already from public.ls_refunds where payment_id = p_payment and status <> 'rejected';
  if already + p_amount > p.amount then raise exception 'Refund exceeds the original payment'; end if;
  insert into public.ls_refunds (payment_id, order_id, amount, reason, status, approved_by, approved_at, idempotency_key, created_by)
  values (p_payment, p.order_id, p_amount, trim(p_reason), 'approved', auth.uid(), now(), p_idempotency, auth.uid())
  on conflict (idempotency_key) do nothing returning id into rid;
  if rid is null then select id into rid from public.ls_refunds where idempotency_key = p_idempotency; return rid; end if;
  insert into public.ls_finance_events (kind, direction, amount, order_id, vendor_id, customer_id, payment_id, refund_id, idempotency_key, memo, created_by)
  select 'refund', -1, p_amount, p.order_id, o.vendor_id, p.customer_id, p.id, rid, 'ref:'||rid, left(p_reason,200), auth.uid()
    from public.ls_orders o where o.id = p.order_id;
  return rid;
end $function$;
commit;
