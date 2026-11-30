-- Restore missing internal workflow functions and enforce operations-only fulfillment.
begin;
set local search_path = pg_catalog, public, pg_temp;

do $$
declare
  relation_name text;
begin
  foreach relation_name in array array[
    'public.ls_profiles',
    'public.ls_orders',
    'public.ls_order_holds',
    'public.ls_inventory',
    'public.ls_order_status_history',
    'public.ls_shipments',
    'public.ls_documents',
    'public.ls_delivery_confirmations_037',
    'public.ls_reservation_issues_017',
    'public.ls_payments',
    'public.ls_refunds'
  ] loop
    if to_regclass(relation_name) is null then
      raise exception 'Fulfillment remediation preflight failed: % is missing', relation_name;
    end if;
  end loop;
  if to_regprocedure('auth.uid()') is null then
    raise exception 'Fulfillment remediation preflight failed: auth.uid() is missing';
  end if;
  if not exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    join pg_enum e on e.enumtypid = t.oid
    where n.nspname = 'public'
      and t.typname = 'ls_order_status'
      and e.enumlabel in ('pending','confirmed','quality_check','loading','shipped','delivered','cancelled')
    having count(*) = 7
  ) then
    raise exception 'Fulfillment remediation preflight failed: order status enum is incomplete';
  end if;
end $$;

create or replace function public.ls_update_order_status_internal_038(
  p_order_id uuid,
  p_status public.ls_order_status,
  p_note text default null
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  v_order public.ls_orders%rowtype;
  h record;
  v_allowed boolean := false;
begin
  select * into v_order from public.ls_orders where id = p_order_id for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if v_order.status = p_status then return true; end if;
  if v_order.status in ('delivered','cancelled')
    or (v_order.status = 'shipped' and p_status <> 'delivered') then
    raise exception 'Terminal or dispatched order';
  end if;

  v_allowed := (v_order.status = 'pending' and p_status in ('confirmed','cancelled'))
    or (v_order.status = 'confirmed' and p_status in ('quality_check','cancelled'))
    or (v_order.status = 'quality_check' and p_status in ('loading','cancelled'))
    or (v_order.status = 'loading' and p_status = 'shipped')
    or (v_order.status = 'shipped' and p_status = 'delivered');
  if v_allowed is not true then raise exception 'تغییر وضعیت انتخاب‌شده مجاز نیست'; end if;
  if coalesce(length(p_note), 0) > 1000 then
    raise exception 'یادداشت تغییر وضعیت نمی‌تواند بیش از ۱۰۰۰ نویسه باشد';
  end if;
  if exists (
    select 1 from public.ls_reservation_issues_017 where order_id = p_order_id
  ) then raise exception 'Reconcile order reservations first'; end if;
  if p_status in ('cancelled','shipped') then
    for h in
      select * from public.ls_order_holds
      where order_id = p_order_id order by product_id for update
    loop
      perform set_config(
        'sazeyar.stock_context',
        jsonb_build_object(
          'kind', case when p_status = 'cancelled' then 'release' else 'dispatch' end,
          'reason', p_status,
          'product', h.product_id,
          'order', p_order_id
        )::text,
        true
      );
      update public.ls_inventory
      set reserved_qty = reserved_qty - h.qty,
          available_qty = available_qty + case when p_status = 'cancelled' then h.qty else 0 end,
          updated_at = now()
      where product_id = h.product_id
        and reserved_qty >= h.qty
        and reserved_qty < 'Infinity'::numeric
        and available_qty >= 0
        and available_qty < 'Infinity'::numeric;
      if not found then raise exception 'Inventory reconciliation required'; end if;
      delete from public.ls_order_holds
      where order_id = h.order_id and product_id = h.product_id;
    end loop;
  end if;
  update public.ls_orders set status = p_status, updated_at = now() where id = p_order_id;
  insert into public.ls_order_status_history(order_id, status, note, created_by)
  values (p_order_id, p_status, nullif(btrim(coalesce(p_note, '')), ''), auth.uid());
  return true;
end;
$function$;
revoke all on function public.ls_update_order_status_internal_038(uuid, public.ls_order_status, text)
  from public, anon, authenticated;

create or replace function public.ls_update_order_status(
  p_order_id uuid,
  p_status public.ls_order_status,
  p_note text default null
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  v_order public.ls_orders%rowtype;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select * into v_order from public.ls_orders where id = p_order_id for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if p_status = 'delivered'::public.ls_order_status then
    raise exception 'تحویل نهایی فقط با تأیید خریدار ثبت می‌شود';
  end if;
  if p_status <> 'cancelled'::public.ls_order_status then
    raise exception 'تغییر وضعیت سفارش فقط برای عملیات یا کنترل کیفیت مجاز است';
  end if;
  if not coalesce(public.ls_is_admin(), false) then
    raise exception 'لغو سفارش فقط توسط مدیر و پس از بررسی مالی مجاز است';
  end if;
  if exists (
    select 1
    from public.ls_payments p
    where p.order_id = p_order_id
      and p.status::text in ('confirmed','refunded')
      and p.amount <> coalesce((
        select sum(r.amount)
        from public.ls_refunds r
        where r.payment_id = p.id
          and r.status in ('approved','paid')
      ), 0)
  ) then
    raise exception 'Finance reconciliation required before cancellation';
  end if;
  return public.ls_update_order_status_internal_038(p_order_id, p_status, p_note);
end;
$function$;
revoke all on function public.ls_update_order_status(uuid, public.ls_order_status, text)
  from public, anon, authenticated;
grant execute on function public.ls_update_order_status(uuid, public.ls_order_status, text)
  to authenticated;

create or replace function public.ls_dispatch_internal_038(
  p_order uuid,
  p_city text,
  p_address text,
  p_recipient text,
  p_contact text,
  p_method text,
  p_cost numeric,
  p_carrier text,
  p_tracking text
)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  o public.ls_orders%rowtype;
begin
  select * into o from public.ls_orders where id = p_order for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if o.status <> 'loading' or exists (
    select 1 from public.ls_shipments where order_id = o.id
  ) then raise exception 'Already dispatched or not ready'; end if;
  if nullif(btrim(o.delivery_city), '') is not null
    and btrim(o.delivery_city) <> btrim(p_city) then
    raise exception 'Order destination differs';
  end if;
  insert into public.ls_shipments(
    order_id, status, eta, managed_019, destination_city, destination_address,
    recipient, contact, method, freight, freight_currency, carrier, tracking_code
  ) values (
    o.id, 'shipped', o.eta, true, btrim(p_city), btrim(p_address), btrim(p_recipient),
    btrim(p_contact), btrim(p_method), p_cost, o.currency,
    nullif(btrim(p_carrier), ''), nullif(btrim(p_tracking), '')
  );
  perform public.ls_update_order_status_internal_038(o.id, 'shipped', null);
end;
$function$;
revoke all on function public.ls_dispatch_internal_038(
  uuid, text, text, text, text, text, numeric, text, text
) from public, anon, authenticated;

create or replace function public.ls_dispatch_019(
  p_order uuid,
  p_city text,
  p_address text,
  p_recipient text,
  p_contact text,
  p_method text,
  p_cost numeric,
  p_carrier text,
  p_tracking text
)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  o public.ls_orders%rowtype;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select * into o from public.ls_orders where id = p_order for update;
  if not found or not (
    coalesce(public.ls_is_admin(), false)
    or exists (
      select 1 from public.ls_profiles
      where id = auth.uid() and role::text = 'operations'
    )
  ) then raise exception 'Dispatch not permitted'; end if;
  perform public.ls_dispatch_internal_038(
    p_order, p_city, p_address, p_recipient, p_contact, p_method, p_cost,
    p_carrier, p_tracking
  );
end;
$function$;
revoke all on function public.ls_dispatch_019(
  uuid, text, text, text, text, text, numeric, text, text
) from public, anon, authenticated;
grant execute on function public.ls_dispatch_019(
  uuid, text, text, text, text, text, numeric, text, text
) to authenticated;

create or replace function public.ls_operations_transition_037(
  p_order_id uuid,
  p_status public.ls_order_status,
  p_note text default null
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  v_order public.ls_orders%rowtype;
  v_role text;
  v_allowed boolean := false;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null or v_role not in ('operations','qc') then
    raise exception 'این تغییر وضعیت فقط برای عملیات یا کنترل کیفیت مجاز است';
  end if;
  if coalesce(length(p_note), 0) > 1000 then
    raise exception 'یادداشت تغییر وضعیت نمی‌تواند بیش از ۱۰۰۰ نویسه باشد';
  end if;
  select * into v_order from public.ls_orders where id = p_order_id for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;

  if v_role = 'operations' then
    v_allowed := (v_order.status = 'pending' and p_status = 'confirmed')
      or (v_order.status = 'confirmed' and p_status = 'confirmed');
  else
    v_allowed := (v_order.status = 'confirmed' and p_status = 'quality_check')
      or (v_order.status = 'quality_check' and p_status = 'quality_check')
      or (v_order.status = 'quality_check' and p_status = 'loading')
      or (v_order.status = 'loading' and p_status = 'loading');
  end if;
  if not v_allowed then raise exception 'تغییر وضعیت انتخاب‌شده برای این نقش مجاز نیست'; end if;
  return public.ls_update_order_status_internal_038(p_order_id, p_status, p_note);
end;
$function$;
revoke all on function public.ls_operations_transition_037(uuid, public.ls_order_status, text)
  from public, anon, authenticated;
grant execute on function public.ls_operations_transition_037(uuid, public.ls_order_status, text)
  to authenticated;

create or replace function public.ls_operations_dispatch_037(
  p_order uuid,
  p_city text,
  p_address text,
  p_recipient text,
  p_contact text,
  p_method text,
  p_cost numeric,
  p_carrier text,
  p_tracking text
)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  v_order public.ls_orders%rowtype;
  v_role text;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null or v_role not in ('operations','admin') then
    raise exception 'ثبت ارسال فقط برای عملیات یا مدیر مجاز است';
  end if;
  select * into v_order from public.ls_orders where id = p_order for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if v_order.status <> 'loading' then raise exception 'Already dispatched or not ready'; end if;
  perform public.ls_dispatch_internal_038(
    p_order, p_city, p_address, p_recipient, p_contact, p_method, p_cost,
    p_carrier, p_tracking
  );
end;
$function$;
revoke all on function public.ls_operations_dispatch_037(
  uuid, text, text, text, text, text, numeric, text, text
) from public, anon, authenticated;
grant execute on function public.ls_operations_dispatch_037(
  uuid, text, text, text, text, text, numeric, text, text
) to authenticated;

create or replace function public.ls_customer_confirm_delivery_037(
  p_order_id uuid,
  p_note text,
  p_document_id uuid default null
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  v_order public.ls_orders%rowtype;
  v_existing public.ls_delivery_confirmations_037%rowtype;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  if length(v_note) not between 5 and 2000 or v_note !~ '[A-Za-zآأإؤئابتثجحخدذرزسشصضطظعغفقكلمنهويىةپچژگکگیء]' then
    raise exception 'یادداشت تحویل باید بین ۵ تا ۲۰۰۰ نویسه و دارای متن معتبر باشد';
  end if;
  if v_note ~* '^(test|testing|sample|example|تست|آزمایشی|نمونه)([[:space:].!_-]*)$' then
    raise exception 'یادداشت تحویل باید شرح واقعی دریافت محموله باشد';
  end if;
  if not exists (
    select 1 from public.ls_profiles
    where id = auth.uid() and role::text = 'customer'
  ) then raise exception 'فقط حساب خریدار می‌تواند تحویل سفارش را تأیید کند'; end if;

  select * into v_order from public.ls_orders where id = p_order_id for update;
  if not found or v_order.customer_id <> auth.uid() then
    raise exception 'این سفارش متعلق به حساب شما نیست';
  end if;
  select * into v_existing
  from public.ls_delivery_confirmations_037 where order_id = p_order_id for update;
  if found then
    if v_existing.note <> v_note or v_existing.document_id is distinct from p_document_id then
      raise exception 'این سفارش قبلاً با یادداشت یا مدرک متفاوت تأیید شده است';
    end if;
    return jsonb_build_object(
      'order_id', v_existing.order_id,
      'confirmation_id', v_existing.order_id,
      'status', 'delivered',
      'already_confirmed', true,
      'confirmed_at', v_existing.confirmed_at
    );
  end if;
  if v_order.status <> 'shipped' then
    raise exception 'تأیید تحویل فقط برای سفارش ارسال‌شده مجاز است';
  end if;
  if p_document_id is not null then
    perform 1 from public.ls_documents d
    where d.id = p_document_id
      and d.owner_id = auth.uid()
      and d.order_id = p_order_id
      and d.status <> 'rejected'
    for share;
    if not found then
      raise exception 'مدرک انتخاب‌شده متعلق به شما و همین سفارش نیست';
    end if;
  end if;

  perform public.ls_update_order_status_internal_038(p_order_id, 'delivered', v_note);
  insert into public.ls_delivery_confirmations_037(
    order_id, confirmed_by, note, document_id
  ) values (
    p_order_id, auth.uid(), v_note, p_document_id
  );
  return jsonb_build_object(
    'order_id', p_order_id,
    'confirmation_id', p_order_id,
    'status', 'delivered',
    'already_confirmed', false,
    'confirmed_at', clock_timestamp()
  );
end;
$function$;
revoke all on function public.ls_customer_confirm_delivery_037(uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.ls_customer_confirm_delivery_037(uuid, text, uuid)
  to authenticated;

commit;
