-- 018: transactional finance core. All amounts are IRR; no gateway callback is
-- implied. Direct table writes are denied and every mutation is an audited RPC.
begin;
set local search_path = pg_catalog, public, pg_temp;

do $$ begin
  create type public.ls_payment_status as enum ('pending','confirmed','failed','refunded');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.ls_refund_status as enum ('pending','approved','rejected','paid');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.ls_settlement_status as enum ('requested','approved','rejected','paid');
exception when duplicate_object then null; end $$;

create table if not exists public.ls_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.ls_orders(id) on delete restrict,
  customer_id uuid not null references public.ls_profiles(id) on delete restrict,
  amount numeric(20,2) not null,
  currency text not null default 'IRR',
  method text not null,
  bank_reference text,
  tracking_code text,
  paid_at timestamptz not null default now(),
  status public.ls_payment_status not null default 'pending',
  created_by uuid not null references public.ls_profiles(id) on delete restrict,
  idempotency_key text not null unique,
  confirmed_by uuid references public.ls_profiles(id) on delete restrict,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ls_payments_amount_check check (amount > 0 and amount < 'Infinity'::numeric and amount = round(amount,2)),
  constraint ls_payments_currency_check check (currency = 'IRR'),
  constraint ls_payments_method_check check (method in ('bank_transfer','cash','cheque','other')),
  constraint ls_payments_reference_check check (coalesce(length(bank_reference),0) <= 120 and coalesce(length(tracking_code),0) <= 120),
  constraint ls_payments_idempotency_check check (length(idempotency_key) between 8 and 200),
  constraint ls_payments_confirmation_check check (
    (status in ('confirmed','refunded') and confirmed_by is not null and confirmed_at is not null)
    or (status in ('pending','failed') and confirmed_by is null and confirmed_at is null)
  )
);

create table if not exists public.ls_refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.ls_payments(id) on delete restrict,
  order_id uuid not null references public.ls_orders(id) on delete restrict,
  amount numeric(20,2) not null,
  reason text not null,
  status public.ls_refund_status not null default 'pending',
  approved_by uuid references public.ls_profiles(id) on delete restrict,
  approved_at timestamptz,
  created_by uuid not null references public.ls_profiles(id) on delete restrict,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ls_refunds_amount_check check (amount > 0 and amount < 'Infinity'::numeric and amount = round(amount,2)),
  constraint ls_refunds_reason_check check (length(trim(reason)) between 5 and 2000),
  constraint ls_refunds_idempotency_check check (length(idempotency_key) between 8 and 200),
  constraint ls_refunds_approval_check check (
    (status in ('approved','paid') and approved_by is not null and approved_at is not null)
    or (status in ('pending','rejected') and approved_by is null and approved_at is null)
  )
);
create index if not exists ls_refunds_payment_018 on public.ls_refunds(payment_id,status);

create table if not exists public.ls_settlements (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.ls_vendors(id) on delete restrict,
  amount_requested numeric(20,2) not null,
  amount_approved numeric(20,2),
  currency text not null default 'IRR',
  status public.ls_settlement_status not null default 'requested',
  requested_by uuid not null references public.ls_profiles(id) on delete restrict,
  decided_by uuid references public.ls_profiles(id) on delete restrict,
  decided_at timestamptz,
  decision_note text,
  bank_reference text,
  paid_at timestamptz,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ls_settlements_requested_check check (amount_requested > 0 and amount_requested < 'Infinity'::numeric and amount_requested = round(amount_requested,2)),
  constraint ls_settlements_approved_check check (amount_approved is null or (amount_approved > 0 and amount_approved <= amount_requested and amount_approved = round(amount_approved,2))),
  constraint ls_settlements_currency_check check (currency = 'IRR'),
  constraint ls_settlements_idempotency_check check (length(idempotency_key) between 8 and 200),
  constraint ls_settlements_state_check check (
    (status = 'requested' and amount_approved is null and decided_by is null and decided_at is null and paid_at is null and bank_reference is null)
    or (status = 'approved' and amount_approved is not null and decided_by is not null and decided_at is not null and paid_at is null and bank_reference is null)
    or (status = 'rejected' and amount_approved is null and decided_by is not null and decided_at is not null and paid_at is null and bank_reference is null)
    or (status = 'paid' and amount_approved is not null and decided_by is not null and decided_at is not null and paid_at is not null and length(trim(bank_reference)) between 4 and 120)
  ),
  constraint ls_settlements_note_check check (decision_note is null or length(decision_note) <= 500)
);
create index if not exists ls_settlements_vendor_state_018 on public.ls_settlements(vendor_id,status,created_at);
create unique index if not exists ls_settlements_bank_reference_018
  on public.ls_settlements(bank_reference) where bank_reference is not null;

create table if not exists public.ls_finance_events (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  direction smallint not null,
  amount numeric(20,2) not null,
  currency text not null default 'IRR',
  order_id uuid references public.ls_orders(id) on delete restrict,
  vendor_id uuid references public.ls_vendors(id) on delete restrict,
  customer_id uuid references public.ls_profiles(id) on delete restrict,
  payment_id uuid references public.ls_payments(id) on delete restrict,
  refund_id uuid references public.ls_refunds(id) on delete restrict,
  settlement_id uuid references public.ls_settlements(id) on delete restrict,
  reverses_event uuid references public.ls_finance_events(id) on delete restrict,
  idempotency_key text not null unique,
  memo text,
  created_by uuid not null references public.ls_profiles(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  constraint ls_finance_events_kind_check check (kind in ('payment_in','commission','refund','payout','adjustment')),
  constraint ls_finance_events_direction_check check (direction in (-1,1)),
  constraint ls_finance_events_amount_check check (amount > 0 and amount < 'Infinity'::numeric and amount = round(amount,2)),
  constraint ls_finance_events_currency_check check (currency = 'IRR'),
  constraint ls_finance_events_idempotency_check check (length(idempotency_key) between 3 and 200),
  constraint ls_finance_events_memo_check check (memo is null or length(memo) <= 500),
  constraint ls_finance_events_flow_check check (
    (kind = 'payment_in' and direction = 1 and payment_id is not null and order_id is not null and vendor_id is not null)
    or (kind = 'commission' and payment_id is not null and order_id is not null and vendor_id is not null)
    or (kind = 'refund' and direction = -1 and payment_id is not null and refund_id is not null and order_id is not null and vendor_id is not null)
    or (kind = 'payout' and direction = -1 and settlement_id is not null and vendor_id is not null)
    or kind = 'adjustment'
  )
);
create index if not exists ls_finance_events_vendor_018 on public.ls_finance_events(vendor_id,created_at desc);
create index if not exists ls_finance_events_order_018 on public.ls_finance_events(order_id,created_at);
create unique index if not exists ls_finance_events_payout_018
  on public.ls_finance_events(settlement_id) where kind = 'payout';

create table if not exists public.ls_finance_settings (
  key text primary key,
  value text not null,
  description text,
  updated_by uuid references public.ls_profiles(id) on delete restrict,
  updated_at timestamptz not null default now(),
  constraint ls_finance_settings_key_check check (length(key) between 1 and 100),
  constraint ls_finance_settings_value_check check (
    length(value) <= 200 and case key
      when 'refund_commission_mode' then value in ('keep','proportional','refund')
      when 'commission_rate' then value ~ '^[0-9]{1,3}([.][0-9]{1,2})?$' and value::numeric between 0 and 100
      when 'settlement_min_amount' then value ~ '^[0-9]{1,18}([.][0-9]{1,2})?$' and value::numeric >= 0
      when 'settlement_min_days' then value ~ '^[0-9]{1,5}$' and value::numeric between 0 and 36500
      when 'platform_pricing_enabled' then value in ('true','false')
      when 'platform_pricing_default_markup' then value ~ '^[0-9]{1,3}([.][0-9]{1,2})?$' and value::numeric between 0 and 100
      else true end
  )
);

insert into public.ls_finance_settings(key,value,description) values
  ('commission_rate','0','Platform commission percentage; zero until an approved rate is configured'),
  ('refund_commission_mode','keep','keep = retain commission; proportional = pro-rata return; refund = return all commission when the payment is fully refunded'),
  ('settlement_min_amount','100000','Minimum vendor settlement request in IRR'),
  ('settlement_min_days','7','Minimum days between paid settlements'),
  ('platform_pricing_enabled','false','Reserved platform pricing switch'),
  ('platform_pricing_default_markup','0','Reserved platform markup percentage (0-100)')
on conflict (key) do nothing;

-- Reapply the value constraint on databases where 027 created the table first.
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

create or replace function public.ls_finance_settings_touch_018()
returns trigger language plpgsql security invoker
set search_path = pg_catalog, public, pg_temp
as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
revoke all on function public.ls_finance_settings_touch_018() from public, anon, authenticated;
drop trigger if exists trg_ls_finance_settings_touch_018 on public.ls_finance_settings;
create trigger trg_ls_finance_settings_touch_018 before update on public.ls_finance_settings
for each row execute function public.ls_finance_settings_touch_018();

create or replace function public.ls_finance_setting_number_018(p_key text, p_default numeric)
returns numeric
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_value numeric;
begin
  if p_key not in ('commission_rate','settlement_min_amount','settlement_min_days') then
    raise exception 'Unknown numeric finance setting';
  end if;
  select s.value::numeric into v_value from public.ls_finance_settings s where s.key = p_key;
  return coalesce(v_value,p_default);
end;
$$;
revoke all on function public.ls_finance_setting_number_018(text,numeric) from public, anon, authenticated;

create or replace function public.ls_finance_vendor_balance(p_vendor uuid)
returns numeric
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
begin
  if auth.uid() is null or not (
    coalesce(public.ls_is_admin(),false) or coalesce(public.ls_is_vendor_member(p_vendor),false)
  ) then raise exception 'Not allowed to read this vendor balance'; end if;
  return coalesce((select sum(e.amount * e.direction) from public.ls_finance_events e
    where e.vendor_id=p_vendor and e.currency='IRR'),0)::numeric;
end;
$$;

create or replace function public.ls_finance_confirm_payment(p_payment uuid)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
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
$$;

create or replace function public.ls_finance_record_payment(
  p_order uuid, p_amount numeric, p_method text, p_bank_reference text,
  p_tracking text, p_paid_at timestamptz, p_idempotency text
) returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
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
    if existing.order_id <> p_order or existing.amount <> p_amount or existing.method <> p_method
      or coalesce(existing.bank_reference,'') <> coalesce(trim(p_bank_reference),'')
      or coalesce(existing.tracking_code,'') <> coalesce(trim(p_tracking),'')
      or (p_paid_at is not null and existing.paid_at <> p_paid_at) then
      raise exception 'Idempotency payload mismatch';
    end if;
    return existing.id;
  end if;
  select * into o from public.ls_orders where id=p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if not (o.customer_id=auth.uid() or coalesce(public.ls_is_admin(),false) or coalesce(public.ls_is_vendor_member(o.vendor_id),false)) then
    raise exception 'Not allowed for this order';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount >= 'Infinity'::numeric or p_amount <> round(p_amount,2) then raise exception 'Invalid amount'; end if;
  if p_method not in ('bank_transfer','cash','cheque','other') then raise exception 'Invalid method'; end if;
  if coalesce(length(trim(p_bank_reference)),0) > 120 or coalesce(length(trim(p_tracking)),0) > 120 then raise exception 'Reference too long'; end if;
  if p_paid_at is not null and p_paid_at > clock_timestamp() then raise exception 'Payment date is in the future'; end if;
  if o.customer_id is null or o.vendor_id is null or o.status in ('cancelled','delivered')
    or o.currency <> 'IRR' or o.total_amount is null or o.total_amount <= 0
    or o.total_amount >= 'Infinity'::numeric then raise exception 'Order is not finance-ready'; end if;
  select coalesce(sum(amount),0) into paid from public.ls_payments
  where order_id=p_order and status in ('pending','confirmed');
  if paid + p_amount > o.total_amount then raise exception 'Payment exceeds order total'; end if;
  insert into public.ls_payments(order_id,customer_id,amount,method,bank_reference,tracking_code,paid_at,status,created_by,idempotency_key)
  values(p_order,o.customer_id,p_amount,p_method,nullif(trim(p_bank_reference),''),nullif(trim(p_tracking),''),coalesce(p_paid_at,now()),'pending',auth.uid(),p_idempotency)
  returning id into pid;
  if coalesce(public.ls_is_admin(),false) then perform public.ls_finance_confirm_payment(pid); end if;
  return pid;
end;
$$;

create or replace function public.ls_finance_decide_settlement(
  p_settlement uuid, p_approve boolean, p_amount numeric, p_reference text
) returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  s public.ls_settlements%rowtype;
  approved numeric;
  bal numeric;
  outstanding numeric;
begin
  if auth.uid() is null or not coalesce(public.ls_is_admin(),false) then raise exception 'Admin only'; end if;
  if p_approve is null or coalesce(length(p_reference),0) > 500 then raise exception 'Invalid decision'; end if;
  select * into s from public.ls_settlements where id=p_settlement for update;
  if not found or s.status <> 'requested' then raise exception 'Settlement is not pending'; end if;
  perform 1 from public.ls_vendors where id=s.vendor_id for update;
  if not p_approve then
    update public.ls_settlements set status='rejected',decided_by=auth.uid(),decided_at=clock_timestamp(),
      decision_note=coalesce(nullif(trim(p_reference),''),'Rejected by admin'),updated_at=now() where id=s.id;
    return;
  end if;
  approved := coalesce(p_amount,s.amount_requested);
  if approved <= 0 or approved > s.amount_requested or approved >= 'Infinity'::numeric or approved <> round(approved,2) then
    raise exception 'Invalid approved amount';
  end if;
  bal := public.ls_finance_vendor_balance(s.vendor_id);
  select coalesce(sum(case when status='requested' then amount_requested else amount_approved end),0) into outstanding
  from public.ls_settlements where vendor_id=s.vendor_id and id<>s.id and status in ('requested','approved');
  if outstanding + approved > bal then raise exception 'Approved amount exceeds available vendor balance'; end if;
  update public.ls_settlements set status='approved',amount_approved=approved,decided_by=auth.uid(),decided_at=clock_timestamp(),
    decision_note=nullif(trim(p_reference),''),updated_at=now() where id=s.id;
end;
$$;

create or replace function public.ls_finance_request_settlement(p_vendor uuid, p_amount numeric, p_idempotency text)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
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
  if p_amount is null or p_amount <= 0 or p_amount >= 'Infinity'::numeric or p_amount <> round(p_amount,2) then raise exception 'Invalid amount'; end if;
  perform 1 from public.ls_vendors where id=p_vendor and status='active' and verified for update;
  if not found then raise exception 'Vendor is not active'; end if;
  bal := public.ls_finance_vendor_balance(p_vendor);
  select coalesce(sum(case when status='requested' then amount_requested else amount_approved end),0) into outstanding
  from public.ls_settlements where vendor_id=p_vendor and status in ('requested','approved');
  if outstanding + p_amount > bal then raise exception 'Amount exceeds uncommitted vendor balance'; end if;
  min_amt := public.ls_finance_setting_number_018('settlement_min_amount',0);
  if p_amount < min_amt then raise exception 'Amount is below the minimum settlement amount (%)',min_amt; end if;
  min_days := public.ls_finance_setting_number_018('settlement_min_days',0);
  if min_days > 0 then
    select max(paid_at) into last_paid from public.ls_settlements where vendor_id=p_vendor and status='paid';
    if last_paid is not null and clock_timestamp() < last_paid + make_interval(days=>min_days::integer) then
      raise exception 'Settlement not allowed yet: minimum % days between settlements',min_days;
    end if;
  end if;
  insert into public.ls_settlements(vendor_id,amount_requested,status,requested_by,idempotency_key)
  values(p_vendor,p_amount,'requested',auth.uid(),p_idempotency) returning id into sid;
  return sid;
end;
$$;

create or replace function public.ls_finance_pay_settlement(p_settlement uuid, p_bank_reference text)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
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
  if s.status <> 'approved' or s.amount_approved is null then raise exception 'Settlement is not approved'; end if;
  if exists(select 1 from public.ls_settlements where bank_reference=p_bank_reference and id<>s.id) then raise exception 'Duplicate bank reference'; end if;
  perform 1 from public.ls_vendors where id=s.vendor_id for update;
  bal := public.ls_finance_vendor_balance(s.vendor_id);
  select coalesce(sum(case when status='requested' then amount_requested else amount_approved end),0) into outstanding
  from public.ls_settlements where vendor_id=s.vendor_id and id<>s.id and status in ('requested','approved');
  if outstanding + s.amount_approved > bal then raise exception 'Approved amount exceeds current vendor balance'; end if;
  update public.ls_settlements set status='paid',bank_reference=p_bank_reference,paid_at=clock_timestamp(),updated_at=now() where id=s.id;
  insert into public.ls_finance_events(kind,direction,amount,vendor_id,settlement_id,idempotency_key,memo,created_by)
  values('payout',-1,s.amount_approved,s.vendor_id,s.id,'set:'||s.id,'Vendor settlement paid',auth.uid())
  on conflict(idempotency_key) do nothing;
  select * into e from public.ls_finance_events where idempotency_key='set:'||s.id;
  if not found or e.amount<>s.amount_approved or e.direction<>-1 or e.vendor_id<>s.vendor_id then raise exception 'Settlement ledger conflict'; end if;
end;
$$;

create or replace function public.ls_finance_record_refund(p_payment uuid, p_amount numeric, p_reason text, p_idempotency text)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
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
  if not found or p.status <> 'confirmed' then raise exception 'Only confirmed payments can be refunded'; end if;
  if p_amount is null or p_amount <= 0 or p_amount >= 'Infinity'::numeric or p_amount <> round(p_amount,2) then raise exception 'Invalid refund amount'; end if;
  p_reason := trim(coalesce(p_reason,''));
  if length(p_reason) not between 5 and 2000 then raise exception 'Refund reason required'; end if;
  select coalesce(sum(amount),0) into already from public.ls_refunds where payment_id=p_payment and status in ('approved','paid');
  if already + p_amount > p.amount then raise exception 'Refund exceeds the original payment'; end if;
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
  where payment_id=p.id and kind='commission' and direction=-1
  order by created_at desc limit 1;
  cumulative := already + p_amount;
  if found and mode in ('proportional','refund') and p.amount>0 then
    select coalesce(sum(amount),0) into prior_back from public.ls_finance_events
    where payment_id=p.id and kind='commission' and direction=1 and reverses_event=com.id;
    if mode='proportional' then
      target_back := round(com.amount * cumulative / p.amount,2);
    else
      target_back := case when cumulative=p.amount then com.amount else 0 end;
    end if;
    back := greatest(least(target_back - prior_back,com.amount-prior_back),0);
    if back > 0 then
      insert into public.ls_finance_events(kind,direction,amount,order_id,vendor_id,customer_id,payment_id,refund_id,reverses_event,idempotency_key,memo,created_by)
      values('commission',1,back,com.order_id,com.vendor_id,com.customer_id,p.id,rid,com.id,'comrev:'||rid,'Commission returned on refund',auth.uid())
      on conflict(idempotency_key) do nothing;
    end if;
  end if;
  update public.ls_payments set status=case when cumulative=p.amount then 'refunded'::public.ls_payment_status else 'confirmed'::public.ls_payment_status end,
    updated_at=now() where id=p.id;
  return rid;
end;
$$;

create or replace function public.ls_finance_events_immutable_018()
returns trigger language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$ begin raise exception 'Finance ledger is immutable'; end; $$;
revoke all on function public.ls_finance_events_immutable_018() from public, anon, authenticated;
drop trigger if exists trg_ls_finance_events_immutable_018 on public.ls_finance_events;
create trigger trg_ls_finance_events_immutable_018 before update or delete on public.ls_finance_events
for each row execute function public.ls_finance_events_immutable_018();
drop trigger if exists trg_ls_finance_events_truncate_018 on public.ls_finance_events;
create trigger trg_ls_finance_events_truncate_018 before truncate on public.ls_finance_events
execute function public.ls_finance_events_immutable_018();

alter table public.ls_payments enable row level security;
alter table public.ls_refunds enable row level security;
alter table public.ls_settlements enable row level security;
alter table public.ls_finance_events enable row level security;
alter table public.ls_finance_settings enable row level security;
revoke all on public.ls_payments, public.ls_refunds, public.ls_settlements, public.ls_finance_events
  from public, anon, authenticated;
revoke all on public.ls_finance_settings from public, anon, authenticated;
grant select on public.ls_payments, public.ls_refunds, public.ls_settlements, public.ls_finance_events to authenticated;
grant select, insert, update on public.ls_finance_settings to authenticated;

drop policy if exists ls_payments_read_018 on public.ls_payments;
create policy ls_payments_read_018 on public.ls_payments for select to authenticated using (
  public.ls_is_admin() or customer_id=auth.uid()
  or exists(select 1 from public.ls_orders o where o.id=order_id and public.ls_is_vendor_member(o.vendor_id))
);
drop policy if exists ls_refunds_read_018 on public.ls_refunds;
create policy ls_refunds_read_018 on public.ls_refunds for select to authenticated using (
  public.ls_is_admin() or exists(select 1 from public.ls_payments p where p.id=payment_id and p.customer_id=auth.uid())
);
drop policy if exists ls_settlements_read_018 on public.ls_settlements;
create policy ls_settlements_read_018 on public.ls_settlements for select to authenticated using (
  public.ls_is_admin() or public.ls_is_vendor_member(vendor_id)
);
drop policy if exists ls_finance_events_read_018 on public.ls_finance_events;
create policy ls_finance_events_read_018 on public.ls_finance_events for select to authenticated using (
  public.ls_is_admin() or public.ls_is_vendor_member(vendor_id)
  or (customer_id=auth.uid() and kind in ('payment_in','refund'))
);
drop policy if exists ls_finance_settings_admin_018 on public.ls_finance_settings;
create policy ls_finance_settings_admin_018 on public.ls_finance_settings
for all to authenticated using(public.ls_is_admin()) with check(public.ls_is_admin());

do $$
declare f regprocedure;
begin
  foreach f in array array[
    'public.ls_finance_vendor_balance(uuid)'::regprocedure,
    'public.ls_finance_confirm_payment(uuid)'::regprocedure,
    'public.ls_finance_record_payment(uuid,numeric,text,text,text,timestamptz,text)'::regprocedure,
    'public.ls_finance_decide_settlement(uuid,boolean,numeric,text)'::regprocedure,
    'public.ls_finance_request_settlement(uuid,numeric,text)'::regprocedure,
    'public.ls_finance_pay_settlement(uuid,text)'::regprocedure,
    'public.ls_finance_record_refund(uuid,numeric,text,text)'::regprocedure
  ] loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
    -- Authorization is enforced inside each RPC. The UI needs vendor balance
    -- and vendor-originated payment/settlement requests as well as admin calls.
    execute format('grant execute on function %s to authenticated',f);
  end loop;
end $$;

create or replace view public.ls_finance_order_summary
with (security_invoker=true) as
with lines as (
  select order_id,count(*)::bigint as line_count,sum(round(quantity*unit_price,2)) as line_total
  from public.ls_order_items group by order_id
), payments as (
  select order_id,sum(amount) as payment_total from public.ls_payments
  where status in ('confirmed','refunded') group by order_id
), refunds as (
  select order_id,sum(amount) as refund_total from public.ls_refunds
  where status in ('approved','paid') group by order_id
)
select o.id,o.order_number,o.customer_id,o.vendor_id,o.status,o.currency,o.total_amount,o.created_at,
  coalesce(l.line_count,0)::bigint as line_count,l.line_total,
  coalesce(p.payment_total,0)::numeric as payment_total,
  coalesce(r.refund_total,0)::numeric as refund_total,
  (coalesce(p.payment_total,0)-coalesce(r.refund_total,0))::numeric as net_paid,
  case when l.line_total is null then false when l.line_total=o.total_amount then true else false end as amount_matches
from public.ls_orders o
left join lines l on l.order_id=o.id
left join payments p on p.order_id=o.id
left join refunds r on r.order_id=o.id;

create or replace view public.ls_crm_customer_360
with (security_invoker=true) as
select p.id as user_id,p.full_name,p.phone,
  count(o.id)::bigint as order_count,
  coalesce(sum(o.total_amount) filter(where o.currency='IRR'),0)::numeric as lifetime_amount_irr,
  max(o.created_at) as last_order_at
from public.ls_profiles p
left join public.ls_orders o on o.customer_id=p.id
group by p.id,p.full_name,p.phone;

revoke all on public.ls_finance_order_summary, public.ls_crm_customer_360 from public, anon, authenticated;
grant select on public.ls_finance_order_summary, public.ls_crm_customer_360 to authenticated;
commit;
