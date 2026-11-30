-- 029: settlement limits, idempotency and protection against over-committing
-- the same vendor balance through concurrent requests.
begin;
set local search_path = pg_catalog, public, pg_temp;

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
    if s.vendor_id<>p_vendor or s.requested_by<>auth.uid() or s.amount_requested<>p_amount then raise exception 'Idempotency payload mismatch'; end if;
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
end $function$;

revoke all on function public.ls_finance_request_settlement(uuid,numeric,text) from public,anon,authenticated;
grant execute on function public.ls_finance_request_settlement(uuid,numeric,text) to authenticated;
commit;
