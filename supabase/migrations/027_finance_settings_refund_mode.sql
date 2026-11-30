-- 027: validated finance settings and refund commission modes.
-- keep: no commission return; proportional: pro-rata return; refund: return all
-- commission once cumulative refunds equal the original confirmed payment.
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_finance_settings (
  key text primary key,
  value text not null,
  description text,
  updated_by uuid references public.ls_profiles(id) on delete restrict,
  updated_at timestamptz not null default now()
);
alter table public.ls_finance_settings enable row level security;
do $$
begin
  alter table public.ls_finance_settings drop constraint if exists ls_finance_settings_value_check;
  alter table public.ls_finance_settings add constraint ls_finance_settings_value_check check (
    length(value) <= 200 and case key
      when 'refund_commission_mode' then value in ('keep','proportional','refund')
      when 'commission_rate' then value ~ '^[0-9]{1,3}([.][0-9]{1,2})?$' and value::numeric between 0 and 100
      when 'settlement_min_amount' then value ~ '^[0-9]{1,18}([.][0-9]{1,2})?$' and value::numeric >= 0
      when 'settlement_min_days' then value ~ '^[0-9]{1,5}$' and value::numeric between 0 and 36500
      when 'platform_pricing_enabled' then value in ('true','false')
      when 'platform_pricing_default_markup' then value ~ '^[0-9]{1,3}([.][0-9]{1,2})?$' and value::numeric between 0 and 100
      else true end
  );
end $$;

drop policy if exists admin_all_ls_finance_settings on public.ls_finance_settings;
drop policy if exists ls_finance_settings_admin_018 on public.ls_finance_settings;
create policy admin_all_ls_finance_settings on public.ls_finance_settings
for all to authenticated using(public.ls_is_admin()) with check(public.ls_is_admin());
revoke all on public.ls_finance_settings from public,anon,authenticated;
grant select,insert,update on public.ls_finance_settings to authenticated;

insert into public.ls_finance_settings(key,value,description)
values('refund_commission_mode','keep','keep = retain commission; proportional = pro-rata return; refund = return all commission on full payment refund')
on conflict(key) do update set description=excluded.description;

create or replace function public.ls_finance_record_refund(p_payment uuid, p_amount numeric, p_reason text, p_idempotency text)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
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

revoke all on function public.ls_finance_record_refund(uuid,numeric,text,text) from public,anon,authenticated;
grant execute on function public.ls_finance_record_refund(uuid,numeric,text,text) to authenticated;
commit;
