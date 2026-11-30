-- Functional rollback to the read-only live finance prestate captured at 2026-11-28T12:19:47Z.
-- Requires a fresh restorable backup and explicit authorization. Never run against production automatically.
-- No financial rows are deleted. Additive columns and the failed/refunded enum labels are retained.
-- Rollback deliberately restores the previous known risks and broken finance functions.
begin;
set local search_path = pg_catalog, public, pg_temp;
set local statement_timeout = '10min';

do $$
begin
  if to_regclass('public.ls_payments') is null or to_regclass('public.ls_finance_events') is null then
    raise exception 'Finance rollback preflight failed: required relations are missing';
  end if;
end $$;

alter table public.ls_payments alter column created_by drop not null;
alter table public.ls_refunds alter column created_by drop not null;
alter table public.ls_settlements alter column requested_by drop not null;
alter table public.ls_finance_events alter column created_by drop not null;

drop trigger if exists "trg_ls_finance_events_immutable_048" on public."ls_payments";
drop trigger if exists "trg_ls_finance_events_immutable_048" on public."ls_refunds";
drop trigger if exists "trg_ls_finance_events_immutable_048" on public."ls_settlements";
drop trigger if exists "trg_ls_finance_events_immutable_048" on public."ls_finance_events";
drop trigger if exists "trg_ls_finance_events_immutable_048" on public."ls_finance_settings";
drop trigger if exists "trg_ls_finance_events_truncate_048" on public."ls_payments";
drop trigger if exists "trg_ls_finance_events_truncate_048" on public."ls_refunds";
drop trigger if exists "trg_ls_finance_events_truncate_048" on public."ls_settlements";
drop trigger if exists "trg_ls_finance_events_truncate_048" on public."ls_finance_events";
drop trigger if exists "trg_ls_finance_events_truncate_048" on public."ls_finance_settings";
drop trigger if exists "trg_ls_finance_settings_touch_018" on public."ls_payments";
drop trigger if exists "trg_ls_finance_settings_touch_018" on public."ls_refunds";
drop trigger if exists "trg_ls_finance_settings_touch_018" on public."ls_settlements";
drop trigger if exists "trg_ls_finance_settings_touch_018" on public."ls_finance_events";
drop trigger if exists "trg_ls_finance_settings_touch_018" on public."ls_finance_settings";
drop trigger if exists "trg_ls_settlements_legacy_sync_048" on public."ls_payments";
drop trigger if exists "trg_ls_settlements_legacy_sync_048" on public."ls_refunds";
drop trigger if exists "trg_ls_settlements_legacy_sync_048" on public."ls_settlements";
drop trigger if exists "trg_ls_settlements_legacy_sync_048" on public."ls_finance_events";
drop trigger if exists "trg_ls_settlements_legacy_sync_048" on public."ls_finance_settings";

drop policy if exists "ls_payments_read_048" on public."ls_payments";
drop policy if exists "ls_payments_read_048" on public."ls_refunds";
drop policy if exists "ls_payments_read_048" on public."ls_settlements";
drop policy if exists "ls_payments_read_048" on public."ls_finance_events";
drop policy if exists "ls_payments_read_048" on public."ls_finance_settings";
drop policy if exists "ls_refunds_read_048" on public."ls_payments";
drop policy if exists "ls_refunds_read_048" on public."ls_refunds";
drop policy if exists "ls_refunds_read_048" on public."ls_settlements";
drop policy if exists "ls_refunds_read_048" on public."ls_finance_events";
drop policy if exists "ls_refunds_read_048" on public."ls_finance_settings";
drop policy if exists "ls_settlements_read_048" on public."ls_payments";
drop policy if exists "ls_settlements_read_048" on public."ls_refunds";
drop policy if exists "ls_settlements_read_048" on public."ls_settlements";
drop policy if exists "ls_settlements_read_048" on public."ls_finance_events";
drop policy if exists "ls_settlements_read_048" on public."ls_finance_settings";
drop policy if exists "ls_finance_events_read_048" on public."ls_payments";
drop policy if exists "ls_finance_events_read_048" on public."ls_refunds";
drop policy if exists "ls_finance_events_read_048" on public."ls_settlements";
drop policy if exists "ls_finance_events_read_048" on public."ls_finance_events";
drop policy if exists "ls_finance_events_read_048" on public."ls_finance_settings";
drop policy if exists "ls_finance_settings_admin_048" on public."ls_payments";
drop policy if exists "ls_finance_settings_admin_048" on public."ls_refunds";
drop policy if exists "ls_finance_settings_admin_048" on public."ls_settlements";
drop policy if exists "ls_finance_settings_admin_048" on public."ls_finance_events";
drop policy if exists "ls_finance_settings_admin_048" on public."ls_finance_settings";

do $$
declare
  v_constraint text;
begin
  for v_constraint in select conname from pg_catalog.pg_constraint
    where conrelid=to_regclass('public.ls_payments') and contype='c'
  loop
    execute format('alter table public.%I drop constraint %I', 'ls_payments', v_constraint);
  end loop;
end $$;
alter table public."ls_payments" add constraint "ls_payments_amount_check" CHECK (amount > 0::numeric);
alter table public."ls_payments" add constraint "ls_payments_idempotency_key_check" CHECK (length(idempotency_key) >= 8 AND length(idempotency_key) <= 120);
alter table public."ls_payments" add constraint "ls_payments_method_check" CHECK (method = ANY (ARRAY['bank_transfer'::text, 'cash'::text, 'cheque'::text, 'other'::text]));

do $$
declare
  v_constraint text;
begin
  for v_constraint in select conname from pg_catalog.pg_constraint
    where conrelid=to_regclass('public.ls_refunds') and contype='c'
  loop
    execute format('alter table public.%I drop constraint %I', 'ls_refunds', v_constraint);
  end loop;
end $$;
alter table public."ls_refunds" add constraint "ls_refunds_amount_check" CHECK (amount > 0::numeric);
alter table public."ls_refunds" add constraint "ls_refunds_idempotency_key_check" CHECK (length(idempotency_key) >= 8 AND length(idempotency_key) <= 120);
alter table public."ls_refunds" add constraint "ls_refunds_reason_check" CHECK (length(TRIM(BOTH FROM reason)) >= 5 AND length(TRIM(BOTH FROM reason)) <= 1000);
alter table public."ls_refunds" add constraint "ls_refunds_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text]));

do $$
declare
  v_constraint text;
begin
  for v_constraint in select conname from pg_catalog.pg_constraint
    where conrelid=to_regclass('public.ls_settlements') and contype='c'
  loop
    execute format('alter table public.%I drop constraint %I', 'ls_settlements', v_constraint);
  end loop;
end $$;
alter table public."ls_settlements" add constraint "ls_settlements_amount_approved_check" CHECK (amount_approved > 0::numeric);
alter table public."ls_settlements" add constraint "ls_settlements_amount_requested_check" CHECK (amount_requested > 0::numeric);
alter table public."ls_settlements" add constraint "ls_settlements_idempotency_key_check" CHECK (length(idempotency_key) >= 8 AND length(idempotency_key) <= 120);

do $$
declare
  v_constraint text;
begin
  for v_constraint in select conname from pg_catalog.pg_constraint
    where conrelid=to_regclass('public.ls_finance_events') and contype='c'
  loop
    execute format('alter table public.%I drop constraint %I', 'ls_finance_events', v_constraint);
  end loop;
end $$;
alter table public."ls_finance_events" add constraint "ls_finance_events_amount_check" CHECK (amount > 0::numeric AND amount < '1000000000000000000'::bigint::numeric);
alter table public."ls_finance_events" add constraint "ls_finance_events_currency_check" CHECK (currency ~ '^[A-Z]{3}$'::text);
alter table public."ls_finance_events" add constraint "ls_finance_events_direction_check" CHECK (direction = ANY (ARRAY['-1'::integer, 1]));
alter table public."ls_finance_events" add constraint "ls_finance_events_idempotency_key_check" CHECK (length(idempotency_key) >= 8 AND length(idempotency_key) <= 120);

do $$
declare
  v_constraint text;
begin
  for v_constraint in select conname from pg_catalog.pg_constraint
    where conrelid=to_regclass('public.ls_finance_settings') and contype='c'
  loop
    execute format('alter table public.%I drop constraint %I', 'ls_finance_settings', v_constraint);
  end loop;
end $$;
alter table public."ls_finance_settings" add constraint "ls_finance_settings_value_check" CHECK (length(value) <= 200 AND
CASE key
    WHEN 'refund_commission_mode'::text THEN value = ANY (ARRAY['keep'::text, 'proportional'::text, 'refund'::text])
    WHEN 'commission_rate'::text THEN value ~ '^[0-9]{1,3}([.][0-9]{1,2})?$'::text AND value::numeric >= 0::numeric AND value::numeric <= 100::numeric
    WHEN 'settlement_min_amount'::text THEN value ~ '^[0-9]{1,18}([.][0-9]{1,2})?$'::text AND value::numeric >= 0::numeric
    WHEN 'settlement_min_days'::text THEN value ~ '^[0-9]{1,5}$'::text AND value::numeric >= 0::numeric AND value::numeric <= 36500::numeric
    WHEN 'checkout_deposit_percent'::text THEN value ~ '^[0-9]{1,3}([.][0-9]{1,2})?$'::text AND value::numeric >= 0::numeric AND value::numeric <= 100::numeric
    WHEN 'platform_pricing_enabled'::text THEN value = ANY (ARRAY['true'::text, 'false'::text])
    WHEN 'platform_pricing_default_markup'::text THEN value ~ '^[0-9]{1,3}([.][0-9]{1,2})?$'::text AND value::numeric >= 0::numeric AND value::numeric <= 100::numeric
    ELSE true
END);

alter table public.ls_finance_events drop constraint if exists ls_finance_events_payment_fkey_048;
alter table public.ls_finance_events drop constraint if exists ls_finance_events_refund_fkey_048;
alter table public.ls_finance_events drop constraint if exists ls_finance_events_settlement_fkey_048;

drop trigger if exists "trg_audit_ls_finance_events" on public."ls_finance_events";
drop trigger if exists "trg_ls_finance_events_immutable" on public."ls_finance_events";
drop trigger if exists "trg_audit_ls_refunds" on public."ls_refunds";
drop trigger if exists "trg_audit_ls_settlements" on public."ls_settlements";
CREATE TRIGGER trg_audit_ls_finance_events AFTER INSERT OR UPDATE ON ls_finance_events FOR EACH ROW EXECUTE FUNCTION ls_audit_rpc();
CREATE TRIGGER trg_ls_finance_events_immutable BEFORE DELETE OR UPDATE ON ls_finance_events FOR EACH ROW EXECUTE FUNCTION ls_finance_no_mutation();
CREATE TRIGGER trg_audit_ls_refunds AFTER INSERT OR UPDATE ON ls_refunds FOR EACH ROW EXECUTE FUNCTION ls_audit_rpc();
CREATE TRIGGER trg_audit_ls_settlements AFTER INSERT OR UPDATE ON ls_settlements FOR EACH ROW EXECUTE FUNCTION ls_audit_rpc();

drop function if exists public.ls_finance_settings_touch_018();
drop function if exists public.ls_finance_settlement_legacy_sync_048();

CREATE OR REPLACE FUNCTION public.ls_audit_rpc()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
begin
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), tg_table_name || ':' || lower(tg_op), tg_table_name, null,
          jsonb_build_object('schema', tg_table_schema));
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public.ls_finance_confirm_payment(p_payment uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET row_security TO 'off'
AS $function$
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

CREATE OR REPLACE FUNCTION public.ls_finance_decide_settlement(p_settlement uuid, p_approve boolean, p_amount numeric DEFAULT NULL::numeric, p_reference text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare s public.ls_settlements%rowtype; bal numeric;
begin
  if not public.ls_is_admin() then raise exception 'Admin only'; end if;
  select * into s from public.ls_settlements where id = p_settlement for update;
  if not found or s.status <> 'requested' then raise exception 'Settlement is not open'; end if;
  if not p_approve then
    update public.ls_settlements set status='rejected', approved_by=auth.uid(), approved_at=now(), note=coalesce(p_reference, note), updated_at=now() where id=p_settlement;
    return;
  end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount,2) or p_amount > s.amount_requested then
    raise exception 'Invalid approved amount';
  end if;
  bal := public.ls_finance_vendor_balance(s.vendor_id);
  if p_amount > bal then raise exception 'Amount exceeds current balance'; end if;
  update public.ls_settlements set status='approved', amount_approved=p_amount, approved_by=auth.uid(), approved_at=now(), updated_at=now()
   where id=p_settlement;
end $function$;

CREATE OR REPLACE FUNCTION public.ls_finance_no_mutation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
begin
  raise exception 'Financial history is append-only; record a reversing event instead';
end $function$;

CREATE OR REPLACE FUNCTION public.ls_finance_pay_settlement(p_settlement uuid, p_bank_reference text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET row_security TO 'off'
AS $function$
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

CREATE OR REPLACE FUNCTION public.ls_finance_record_payment(p_order uuid, p_amount numeric, p_method text, p_bank_reference text, p_tracking text, p_paid_at timestamp with time zone, p_idempotency text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET row_security TO 'off'
AS $function$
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

CREATE OR REPLACE FUNCTION public.ls_finance_record_refund(p_payment uuid, p_amount numeric, p_reason text, p_idempotency text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET row_security TO 'off'
AS $function$
declare
  p public.ls_payments%rowtype;
  r public.ls_refunds%rowtype;
  com public.ls_finance_events%rowtype;
  rid uuid;
  already numeric;
  cumulative numeric;
  prior_back numeric;
  mode text;
  target_back numeric;
  back numeric;
begin
  if auth.uid() is null or not coalesce(public.ls_is_admin(),false) then raise exception 'Admin only'; end if;
  p_idempotency := trim(coalesce(p_idempotency,''));
  if length(p_idempotency) not between 8 and 200 then raise exception 'Idempotency key required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ls:refund:'||p_idempotency,0));
  select * into r from public.ls_refunds where idempotency_key=p_idempotency;
  if found then
    if r.payment_id<>p_payment or r.amount<>p_amount or r.reason<>trim(coalesce(p_reason,'')) then raise exception 'Idempotency payload mismatch'; end if;
    return r.id;
  end if;
  select * into p from public.ls_payments where id=p_payment for update;
  if not found or p.status<>'confirmed' then raise exception 'Only confirmed payments can be refunded'; end if;
  if p_amount is null or p_amount<=0 or p_amount>='Infinity'::numeric or p_amount<>round(p_amount,2) then raise exception 'Invalid refund amount'; end if;
  p_reason := trim(coalesce(p_reason,''));
  if length(p_reason) not between 5 and 2000 then raise exception 'Refund reason required'; end if;
  select coalesce(sum(amount),0) into already from public.ls_refunds where payment_id=p_payment and status in ('approved','paid');
  if already+p_amount>p.amount then raise exception 'Refund exceeds the original payment'; end if;
  insert into public.ls_refunds(payment_id,order_id,amount,reason,status,approved_by,approved_at,idempotency_key,created_by)
  values(p_payment,p.order_id,p_amount,p_reason,'approved',auth.uid(),clock_timestamp(),p_idempotency,auth.uid())
  returning id into rid;
  insert into public.ls_finance_events(kind,direction,amount,order_id,vendor_id,customer_id,payment_id,refund_id,idempotency_key,memo,created_by)
  select 'refund',-1,p_amount,o.id,o.vendor_id,p.customer_id,p.id,rid,'ref:'||rid,left(p_reason,200),auth.uid()
  from public.ls_orders o where o.id=p.order_id;
  if not found then raise exception 'Refund order is missing'; end if;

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
    if back>0 then
      insert into public.ls_finance_events(kind,direction,amount,order_id,vendor_id,customer_id,payment_id,refund_id,reverses_event,idempotency_key,memo,created_by)
      values('commission',1,back,com.order_id,com.vendor_id,com.customer_id,p.id,rid,com.id,'comrev:'||rid,'Commission returned on refund',auth.uid())
      on conflict(idempotency_key) do nothing;
    end if;
  end if;
  update public.ls_payments set status=case when cumulative=p.amount then 'refunded'::public.ls_payment_status else 'confirmed'::public.ls_payment_status end,
    updated_at=now() where id=p.id;
  return rid;
end $function$;

CREATE OR REPLACE FUNCTION public.ls_finance_request_settlement(p_vendor uuid, p_amount numeric, p_idempotency text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare sid uuid; bal numeric; min_amt numeric; min_days numeric; last_paid timestamptz;
begin
  if auth.uid() is null or not public.ls_is_vendor_member(p_vendor) then raise exception 'Vendor member only'; end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount,2) then raise exception 'Invalid amount'; end if;
  perform 1 from public.ls_vendors where id = p_vendor and status = 'active' for share;
  if not found then raise exception 'Vendor is not active'; end if;
  bal := public.ls_finance_vendor_balance(p_vendor);
  if p_amount > bal then raise exception 'Amount exceeds available balance'; end if;

  select nullif(value,'')::numeric into min_amt from public.ls_finance_settings where key = 'settlement_min_amount';
  if min_amt is not null and p_amount < min_amt then
    raise exception 'Amount is below the minimum settlement amount (%)', min_amt;
  end if;
  select nullif(value,'')::numeric into min_days from public.ls_finance_settings where key = 'settlement_min_days';
  if min_days is not null and min_days > 0 then
    select max(paid_at) into last_paid from public.ls_settlements where vendor_id = p_vendor and status = 'paid';
    if last_paid is not null and now() < last_paid + make_interval(days => min_days::int) then
      raise exception 'Settlement not allowed yet: minimum % days between settlements', min_days;
    end if;
  end if;

  insert into public.ls_settlements (vendor_id, amount_requested, status, requested_by, idempotency_key)
  values (p_vendor, p_amount, 'requested', auth.uid(), p_idempotency)
  on conflict (idempotency_key) do nothing returning id into sid;
  if sid is null then select id into sid from public.ls_settlements where idempotency_key = p_idempotency; end if;
  return sid;
end $function$;

CREATE OR REPLACE FUNCTION public.ls_finance_setting_number_018(p_key text, p_default numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET row_security TO 'off'
AS $function$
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

CREATE OR REPLACE FUNCTION public.ls_finance_vendor_balance(p_vendor uuid)
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  select coalesce(sum(direction * amount), 0) from public.ls_finance_events e
   where e.vendor_id = p_vendor and (public.ls_is_admin() or public.ls_is_vendor_member(p_vendor))
$function$;

CREATE OR REPLACE FUNCTION public.ls_is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists(select 1 from ls_profiles where id=auth.uid() and role='admin');
$function$;

CREATE OR REPLACE FUNCTION public.ls_is_vendor_member(target_vendor uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$ select exists(select 1 from public.ls_vendor_users m join public.ls_profiles p on p.id=m.user_id join public.ls_vendors v on v.id=m.vendor_id where m.user_id=auth.uid() and m.vendor_id=target_vendor and p.role in ('vendor_owner','vendor_staff') and v.status='active' and v.verified); $function$;

CREATE OR REPLACE FUNCTION public.ls_post_settlement_order_036(p_order uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
 SET row_security TO 'off'
AS $function$
  select exists (
    select 1
    from public.ls_purchase_parts_021 pp
    join public.ls_purchases_021 p on p.id = pp.purchase_id
    where pp.order_id = p_order and p.checkout_method = 'post_settlement'
  )
$function$;

revoke all on table public."ls_payments" from public, "anon", "authenticated", "service_role";
grant DELETE, INSERT, SELECT, UPDATE on table public."ls_payments" to "authenticated";
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public."ls_payments" to "service_role";
revoke all on table public."ls_refunds" from public, "anon", "authenticated", "service_role";
grant DELETE, INSERT, SELECT, UPDATE on table public."ls_refunds" to "authenticated";
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public."ls_refunds" to "service_role";
revoke all on table public."ls_settlements" from public, "anon", "authenticated", "service_role";
grant DELETE, INSERT, SELECT, UPDATE on table public."ls_settlements" to "authenticated";
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public."ls_settlements" to "service_role";
revoke all on table public."ls_finance_events" from public, "anon", "authenticated", "service_role";
grant DELETE, INSERT, SELECT, UPDATE on table public."ls_finance_events" to "authenticated";
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public."ls_finance_events" to "service_role";
revoke all on table public."ls_finance_settings" from public, "anon", "authenticated", "service_role";
grant INSERT, SELECT, UPDATE on table public."ls_finance_settings" to "authenticated";
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public."ls_finance_settings" to "service_role";

drop policy if exists "admin_all_ls_finance_events" on public."ls_finance_events";
drop policy if exists "read_own_ls_finance_events" on public."ls_finance_events";
drop policy if exists "admin_all_ls_finance_settings" on public."ls_finance_settings";
drop policy if exists "admin_all_ls_payments" on public."ls_payments";
drop policy if exists "read_own_ls_payments" on public."ls_payments";
drop policy if exists "admin_all_ls_refunds" on public."ls_refunds";
drop policy if exists "read_own_ls_refunds" on public."ls_refunds";
drop policy if exists "admin_all_ls_settlements" on public."ls_settlements";
drop policy if exists "read_own_ls_settlements" on public."ls_settlements";
create policy "admin_all_ls_finance_events" on public."ls_finance_events" for all to "authenticated" using (ls_is_admin()) with check (ls_is_admin());
create policy "read_own_ls_finance_events" on public."ls_finance_events" for select to "authenticated" using (customer_id = auth.uid() OR vendor_id IS NOT NULL AND ls_is_vendor_member(vendor_id));
create policy "admin_all_ls_finance_settings" on public."ls_finance_settings" for all to "authenticated" using (ls_is_admin()) with check (ls_is_admin());
create policy "admin_all_ls_payments" on public."ls_payments" for all to "authenticated" using (ls_is_admin()) with check (ls_is_admin());
create policy "read_own_ls_payments" on public."ls_payments" for select to "authenticated" using (customer_id = auth.uid() OR (EXISTS ( SELECT 1
   FROM ls_orders o
  WHERE o.id = ls_payments.order_id AND ls_is_vendor_member(o.vendor_id))));
create policy "admin_all_ls_refunds" on public."ls_refunds" for all to "authenticated" using (ls_is_admin()) with check (ls_is_admin());
create policy "read_own_ls_refunds" on public."ls_refunds" for select to "authenticated" using ((EXISTS ( SELECT 1
   FROM ls_payments p
  WHERE p.id = ls_refunds.payment_id AND p.customer_id = auth.uid())));
create policy "admin_all_ls_settlements" on public."ls_settlements" for all to "authenticated" using (ls_is_admin()) with check (ls_is_admin());
create policy "read_own_ls_settlements" on public."ls_settlements" for select to "authenticated" using (ls_is_vendor_member(vendor_id));

revoke all on function public."ls_audit_rpc"() from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_audit_rpc"() to "authenticated";
grant EXECUTE on function public."ls_audit_rpc"() to "service_role";
revoke all on function public."ls_finance_confirm_payment"(p_payment uuid) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_finance_confirm_payment"(p_payment uuid) to "authenticated";
grant EXECUTE on function public."ls_finance_confirm_payment"(p_payment uuid) to "service_role";
revoke all on function public."ls_finance_decide_settlement"(p_settlement uuid, p_approve boolean, p_amount numeric, p_reference text) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_finance_decide_settlement"(p_settlement uuid, p_approve boolean, p_amount numeric, p_reference text) to "authenticated";
grant EXECUTE on function public."ls_finance_decide_settlement"(p_settlement uuid, p_approve boolean, p_amount numeric, p_reference text) to "service_role";
revoke all on function public."ls_finance_no_mutation"() from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_finance_no_mutation"() to public;
grant EXECUTE on function public."ls_finance_no_mutation"() to "anon";
grant EXECUTE on function public."ls_finance_no_mutation"() to "authenticated";
grant EXECUTE on function public."ls_finance_no_mutation"() to "service_role";
revoke all on function public."ls_finance_pay_settlement"(p_settlement uuid, p_bank_reference text) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_finance_pay_settlement"(p_settlement uuid, p_bank_reference text) to "authenticated";
grant EXECUTE on function public."ls_finance_pay_settlement"(p_settlement uuid, p_bank_reference text) to "service_role";
revoke all on function public."ls_finance_record_payment"(p_order uuid, p_amount numeric, p_method text, p_bank_reference text, p_tracking text, p_paid_at timestamp with time zone, p_idempotency text) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_finance_record_payment"(p_order uuid, p_amount numeric, p_method text, p_bank_reference text, p_tracking text, p_paid_at timestamp with time zone, p_idempotency text) to "authenticated";
grant EXECUTE on function public."ls_finance_record_payment"(p_order uuid, p_amount numeric, p_method text, p_bank_reference text, p_tracking text, p_paid_at timestamp with time zone, p_idempotency text) to "service_role";
revoke all on function public."ls_finance_record_refund"(p_payment uuid, p_amount numeric, p_reason text, p_idempotency text) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_finance_record_refund"(p_payment uuid, p_amount numeric, p_reason text, p_idempotency text) to "authenticated";
grant EXECUTE on function public."ls_finance_record_refund"(p_payment uuid, p_amount numeric, p_reason text, p_idempotency text) to "service_role";
revoke all on function public."ls_finance_request_settlement"(p_vendor uuid, p_amount numeric, p_idempotency text) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_finance_request_settlement"(p_vendor uuid, p_amount numeric, p_idempotency text) to "authenticated";
grant EXECUTE on function public."ls_finance_request_settlement"(p_vendor uuid, p_amount numeric, p_idempotency text) to "service_role";
revoke all on function public."ls_finance_setting_number_018"(p_key text, p_default numeric) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_finance_setting_number_018"(p_key text, p_default numeric) to "service_role";
revoke all on function public."ls_finance_vendor_balance"(p_vendor uuid) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_finance_vendor_balance"(p_vendor uuid) to "authenticated";
grant EXECUTE on function public."ls_finance_vendor_balance"(p_vendor uuid) to "service_role";
revoke all on function public."ls_is_admin"() from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_is_admin"() to "authenticated";
grant EXECUTE on function public."ls_is_admin"() to "service_role";
revoke all on function public."ls_is_vendor_member"(target_vendor uuid) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_is_vendor_member"(target_vendor uuid) to "authenticated";
grant EXECUTE on function public."ls_is_vendor_member"(target_vendor uuid) to "service_role";
revoke all on function public."ls_post_settlement_order_036"(p_order uuid) from public, "anon", "authenticated", "service_role";
grant EXECUTE on function public."ls_post_settlement_order_036"(p_order uuid) to "service_role";

create or replace view public."ls_finance_order_summary" as
SELECT o.id AS order_id,
    o.order_number,
    o.customer_id,
    o.vendor_id,
    o.total_amount,
    COALESCE(sum(e.amount) FILTER (WHERE e.kind = 'payment_in'::ls_finance_event_kind), 0::numeric) AS received,
    COALESCE(- sum(e.amount) FILTER (WHERE e.kind = 'refund'::ls_finance_event_kind), 0::numeric) AS refunded,
    COALESCE(- sum(e.amount) FILTER (WHERE e.kind = 'commission'::ls_finance_event_kind), 0::numeric) AS commission,
    COALESCE(sum(e.direction::numeric * e.amount), 0::numeric) AS net_position
   FROM ls_orders o
     LEFT JOIN ls_finance_events e ON e.order_id = o.id
  GROUP BY o.id, o.order_number, o.customer_id, o.vendor_id, o.total_amount;;
alter view public."ls_finance_order_summary" set (security_invoker = true);
revoke all on table public."ls_finance_order_summary" from public, "anon", "authenticated", "service_role";
grant SELECT on table public."ls_finance_order_summary" to "authenticated";
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public."ls_finance_order_summary" to "service_role";

commit;

-- Post-rollback checks: compare row counts, verify legacy ACLs/functions/view, and record the retained enum labels.
