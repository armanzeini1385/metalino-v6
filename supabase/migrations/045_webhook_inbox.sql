-- 045: server-only signed webhook inbox, idempotent evidence and bounded workers.
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_webhook_inbox_045 (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('payment','logistics')),
  event_id text not null check (length(event_id) between 1 and 200),
  event_type text not null check (event_type in (
    'payment.succeeded','payment.failed','payment.refunded',
    'shipment.accepted','shipment.in_transit','shipment.delivered','shipment.exception'
  )),
  payload_hash text not null check (payload_hash ~ '^[a-f0-9]{64}$'),
  payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=262144),
  occurred_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','processing','processed','dead','conflict')),
  attempts integer not null default 0 check (attempts>=0),
  next_attempt_at timestamptz not null default now(),
  lease_owner text,
  lease_until timestamptz,
  last_error text check (last_error is null or length(last_error)<=500),
  result jsonb,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique(provider,event_id),
  check ((status='processing') = (lease_owner is not null and lease_until is not null)),
  check (status<>'processed' or processed_at is not null)
);

create index if not exists ls_webhook_inbox_ready_045
  on public.ls_webhook_inbox_045(next_attempt_at,received_at)
  where status in ('pending','processing');
create index if not exists ls_webhook_inbox_provider_045
  on public.ls_webhook_inbox_045(provider,event_type,received_at desc);

create table if not exists public.ls_payment_provider_links_045 (
  provider text not null check (provider='payment'),
  provider_payment_id text not null check (length(provider_payment_id) between 1 and 200),
  payment_id uuid not null references public.ls_payments(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key(provider,provider_payment_id),
  unique(payment_id,provider)
);

create table if not exists public.ls_webhook_payment_evidence_045 (
  inbox_id uuid not null references public.ls_webhook_inbox_045(id) on delete restrict,
  payment_id uuid not null references public.ls_payments(id) on delete restrict,
  provider_payment_id text not null,
  event_type text not null check (event_type in ('payment.succeeded','payment.failed','payment.refunded')),
  created_at timestamptz not null default now(),
  primary key(inbox_id),
  unique(payment_id,provider_payment_id,event_type)
);

alter table public.ls_webhook_inbox_045 enable row level security;
alter table public.ls_payment_provider_links_045 enable row level security;
alter table public.ls_webhook_payment_evidence_045 enable row level security;
revoke all on table public.ls_webhook_inbox_045 from public,anon,authenticated;
revoke all on table public.ls_payment_provider_links_045 from public,anon,authenticated;
revoke all on table public.ls_webhook_payment_evidence_045 from public,anon,authenticated;

create or replace function public.ls_webhook_enqueue_045(
  p_provider text,p_event_id text,p_event_type text,p_payload_hash text,p_payload jsonb,p_occurred_at timestamptz
)
returns text
language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_existing public.ls_webhook_inbox_045%rowtype;
  v_id uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Integration server role required'; end if;
  if p_provider not in ('payment','logistics')
    or coalesce(length(trim(p_event_id)),0) not between 1 and 200
    or p_payload_hash !~ '^[a-f0-9]{64}$'
    or jsonb_typeof(p_payload) is distinct from 'object'
    or octet_length(p_payload::text)>262144
    or p_occurred_at is null
    or p_occurred_at>clock_timestamp()+interval '1 day' then
    raise exception 'Invalid webhook envelope';
  end if;
  if (p_provider='payment' and p_event_type not in ('payment.succeeded','payment.failed','payment.refunded'))
    or (p_provider='logistics' and p_event_type not in ('shipment.accepted','shipment.in_transit','shipment.delivered','shipment.exception')) then
    raise exception 'Event type does not belong to this provider';
  end if;

  insert into public.ls_webhook_inbox_045(provider,event_id,event_type,payload_hash,payload,occurred_at)
  values(p_provider,trim(p_event_id),p_event_type,p_payload_hash,p_payload,p_occurred_at)
  on conflict(provider,event_id) do nothing
  returning id into v_id;
  if v_id is not null then return 'accepted'; end if;

  select * into v_existing from public.ls_webhook_inbox_045
    where provider=p_provider and event_id=trim(p_event_id) for update;
  if v_existing.payload_hash<>p_payload_hash then
    update public.ls_webhook_inbox_045
      set status='conflict',lease_owner=null,lease_until=null,
          last_error='Event id reused with a different canonical payload hash',processed_at=now()
      where id=v_existing.id;
    return 'conflict';
  end if;
  return 'duplicate';
end;
$$;
revoke all on function public.ls_webhook_enqueue_045(text,text,text,text,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.ls_webhook_enqueue_045(text,text,text,text,jsonb,timestamptz) to service_role;

create or replace function public.ls_webhook_claim_045(p_worker text,p_limit integer default 10,p_lease_seconds integer default 120)
returns table(id uuid,provider text,event_type text,attempts integer)
language sql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  with claimed_rows as (
    update public.ls_webhook_inbox_045 as inbox
      set status='processing',attempts=inbox.attempts+1,
          lease_owner=p_worker,lease_until=clock_timestamp()+(p_lease_seconds||' seconds')::interval,
          next_attempt_at=clock_timestamp()+(p_lease_seconds||' seconds')::interval,
          last_error=null
      where inbox.id in (
        select candidate.id from public.ls_webhook_inbox_045 as candidate
        where (candidate.status='pending' and candidate.next_attempt_at<=clock_timestamp() and candidate.attempts<8)
           or (candidate.status='processing' and candidate.lease_until<=clock_timestamp())
        order by candidate.next_attempt_at,candidate.received_at
        limit p_limit
        for update skip locked
      )
      returning inbox.*
  )
  select claimed_rows.id,claimed_rows.provider,claimed_rows.event_type,claimed_rows.attempts
  from claimed_rows
  order by claimed_rows.received_at;
$$;
revoke all on function public.ls_webhook_claim_045(text,integer,integer) from public,anon,authenticated;
grant execute on function public.ls_webhook_claim_045(text,integer,integer) to service_role;

create or replace function public.ls_webhook_apply_045(p_inbox public.ls_webhook_inbox_045)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_data jsonb; v_payment uuid; v_provider_payment text; v_shipment uuid;
  v_payment_row public.ls_payments%rowtype; v_amount numeric; v_currency text; v_result jsonb;
begin
  v_data := coalesce(p_inbox.payload->'data','{}'::jsonb);
  if jsonb_typeof(v_data)<>'object' then raise exception 'Webhook data must be an object'; end if;

  if p_inbox.provider='logistics' then
    if coalesce(v_data->>'shipment_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception 'A valid shipment_id is required';
    end if;
    v_shipment := (v_data->>'shipment_id')::uuid;
    perform 1 from public.ls_shipments where id=v_shipment for share;
    if not found then raise exception 'Shipment not found'; end if;
    insert into public.ls_shipment_events(shipment_id,event_type,description,event_at)
    values(v_shipment,'carrier_'||replace(p_inbox.event_type,'.','_')||'_observation',
      left('provider='||p_inbox.provider||' event='||p_inbox.event_id,500),p_inbox.occurred_at);
    return jsonb_build_object('effect','shipment_observation_recorded','shipment_id',v_shipment,'order_status_unchanged',true,'delivery_confirmed',false);
  end if;

  if coalesce(v_data->>'payment_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    or coalesce(length(trim(v_data->>'provider_payment_id')),0) not between 1 and 200 then
    raise exception 'A valid payment_id and provider_payment_id are required';
  end if;
  v_payment := (v_data->>'payment_id')::uuid;
  v_provider_payment := trim(v_data->>'provider_payment_id');
  select * into v_payment_row from public.ls_payments where id=v_payment for update;
  if not found then raise exception 'Payment not found'; end if;
  if v_data ? 'amount' then
    if coalesce(v_data->>'amount','') !~ '^[0-9]{1,18}([.][0-9]{1,2})?$' then raise exception 'Invalid provider amount'; end if;
    v_amount := (v_data->>'amount')::numeric;
    if v_amount<=0 or v_amount is distinct from v_payment_row.amount then raise exception 'Provider amount does not match payment'; end if;
  end if;
  if v_data ? 'currency' then
    v_currency := upper(trim(v_data->>'currency'));
    if v_currency !~ '^[A-Z]{3}$' or v_currency<>v_payment_row.currency then raise exception 'Provider currency does not match payment'; end if;
  end if;

  insert into public.ls_payment_provider_links_045(provider,provider_payment_id,payment_id)
  values('payment',v_provider_payment,v_payment)
  on conflict(provider,provider_payment_id) do nothing;
  if not exists(select 1 from public.ls_payment_provider_links_045
    where provider='payment' and provider_payment_id=v_provider_payment and payment_id=v_payment) then
    raise exception 'Provider payment id is linked to another internal payment';
  end if;
  insert into public.ls_webhook_payment_evidence_045(inbox_id,payment_id,provider_payment_id,event_type)
  values(p_inbox.id,v_payment,v_provider_payment,p_inbox.event_type)
  on conflict do nothing;

  if p_inbox.event_type='payment.failed' and v_payment_row.status='pending' then
    update public.ls_payments set status='failed',updated_at=now() where id=v_payment and status='pending';
    v_result := jsonb_build_object('effect','pending_payment_marked_failed','payment_id',v_payment,'payment_status','failed','finance_confirmed',false);
  else
    v_result := jsonb_build_object('effect','payment_evidence_recorded','payment_id',v_payment,'payment_status',v_payment_row.status,'finance_review_required',true,'finance_confirmed',false);
  end if;
  return v_result;
end;
$$;
revoke all on function public.ls_webhook_apply_045(public.ls_webhook_inbox_045) from public,anon,authenticated,service_role;

create or replace function public.ls_webhook_process_045(p_inbox uuid,p_worker text)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_row public.ls_webhook_inbox_045%rowtype; v_result jsonb; v_status text;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Integration server role required'; end if;
  if coalesce(length(trim(p_worker)),0) not between 1 and 120 then raise exception 'Invalid worker identity'; end if;
  select * into v_row from public.ls_webhook_inbox_045 where id=p_inbox for update;
  if not found then raise exception 'Webhook inbox item not found'; end if;
  if v_row.status='processed' then return coalesce(v_row.result,'{"status":"processed"}'::jsonb); end if;
  if v_row.status<>'processing' or v_row.lease_owner<>p_worker or v_row.lease_until<=clock_timestamp() then
    raise exception 'Webhook lease is not owned by this worker';
  end if;

  begin
    v_result := public.ls_webhook_apply_045(v_row);
    update public.ls_webhook_inbox_045
      set status='processed',processed_at=now(),result=v_result,last_error=null,
          lease_owner=null,lease_until=null
      where id=v_row.id;
  exception when others then
    v_status := case when v_row.attempts>=8 then 'dead' else 'pending' end;
    update public.ls_webhook_inbox_045
      set status=v_status,attempts=v_row.attempts,
          next_attempt_at=case when v_status='pending' then clock_timestamp()+(least(900,30*power(2,least(v_row.attempts-1,5)))||' seconds')::interval else clock_timestamp() end,
          last_error=left(SQLERRM,500),lease_owner=null,lease_until=null
      where id=v_row.id;
    insert into public.ls_audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(null,'integration.webhook_retry_scheduled','ls_webhook_inbox_045',v_row.id,
      jsonb_build_object('provider',v_row.provider,'event_type',v_row.event_type,'attempt',v_row.attempts,'status',v_status));
    return jsonb_build_object('status',case when v_status='dead' then 'dead_letter' else 'retry_scheduled' end,'inbox_id',v_row.id,'attempt',v_row.attempts);
  end;

  insert into public.ls_audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(null,'integration.webhook_processed','ls_webhook_inbox_045',v_row.id,
    jsonb_build_object('provider',v_row.provider,'event_type',v_row.event_type,'attempt',v_row.attempts,'result',v_result));
  return jsonb_build_object('status','processed','inbox_id',v_row.id,'attempt',v_row.attempts,'result',v_result);
end;
$$;
revoke all on function public.ls_webhook_process_045(uuid,text) from public,anon,authenticated;
grant execute on function public.ls_webhook_process_045(uuid,text) to service_role;

commit;
