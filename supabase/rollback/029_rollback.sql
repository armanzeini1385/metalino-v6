-- Rollback 029: restore previous request_settlement (balance check only).
begin;
create or replace function public.ls_finance_request_settlement(p_vendor uuid, p_amount numeric, p_idempotency text)
 returns uuid language plpgsql security definer
 set search_path to 'pg_catalog','public','pg_temp'
as $function$
declare sid uuid; bal numeric;
begin
  if auth.uid() is null or not public.ls_is_vendor_member(p_vendor) then raise exception 'Vendor member only'; end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount,2) then raise exception 'Invalid amount'; end if;
  perform 1 from public.ls_vendors where id = p_vendor and status = 'active' for share;
  if not found then raise exception 'Vendor is not active'; end if;
  bal := public.ls_finance_vendor_balance(p_vendor);
  if p_amount > bal then raise exception 'Amount exceeds available balance'; end if;
  insert into public.ls_settlements (vendor_id, amount_requested, status, requested_by, idempotency_key)
  values (p_vendor, p_amount, 'requested', auth.uid(), p_idempotency)
  on conflict (idempotency_key) do nothing returning id into sid;
  if sid is null then select id into sid from public.ls_settlements where idempotency_key = p_idempotency; end if;
  return sid;
end $function$;
commit;
