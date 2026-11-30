-- 043: fulfillment belongs to operations/QC; admin cancellation requires
-- complete finance reconciliation. Buyer-only final delivery remains intact.
begin;
set local search_path = pg_catalog, public, pg_temp;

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
      and p.status in ('confirmed','refunded')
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

commit;
