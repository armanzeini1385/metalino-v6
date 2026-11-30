begin;
-- 041: final delivery belongs to the buyer; staff may inspect but not forge it.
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
  if p_status = 'delivered'::public.ls_order_status then
    raise exception 'تحویل نهایی فقط با تأیید خریدار ثبت می‌شود';
  end if;
  select * into v_order from public.ls_orders where id = p_order_id for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if not coalesce(public.ls_is_admin(), false)
    and not (
      coalesce(public.ls_is_vendor_member(v_order.vendor_id), false)
      and exists (
        select 1 from public.ls_profiles
        where id = auth.uid() and role::text in ('vendor_staff','vendor_owner')
      )
    ) then
    raise exception 'شما مجاز به تغییر وضعیت این سفارش نیستید';
  end if;
  return public.ls_update_order_status_internal_038(p_order_id, p_status, p_note);
end;
$function$;
revoke all on function public.ls_update_order_status(uuid, public.ls_order_status, text)
  from public, anon, authenticated;
grant execute on function public.ls_update_order_status(uuid, public.ls_order_status, text)
  to authenticated;

commit;
