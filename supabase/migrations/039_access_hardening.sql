-- 039: fail closed for disabled branch access, historical quote reads and missing profiles.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop policy if exists "ls orders access" on public.ls_orders;
create policy "ls orders access" on public.ls_orders
for select to authenticated using (
  customer_id = auth.uid()
  or public.ls_is_admin()
  or public.ls_is_vendor_member(vendor_id)
  or (
    public.ls_multi_company_enabled()
    and branch_id is not null
    and (public.ls_is_branch_member(branch_id) or public.ls_can_manage_branch(branch_id))
  )
);

-- Submitted quotes expire; priced and accepted quotes remain readable to their active, verified vendors.
create or replace function public.ls_quote_vendor_access_039(target_quote_id uuid)
returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.ls_quotes q
    where q.id = target_quote_id
      and q.status in ('submitted','priced','accepted')
      and (q.status <> 'submitted' or q.expires_at is null or q.expires_at > clock_timestamp())
      and (
        exists (
          select 1
          from public.ls_vendors v
          join public.ls_vendor_users vu on vu.vendor_id = v.id
          where v.id = q.vendor_id and vu.user_id = auth.uid()
            and v.status = 'active' and v.verified
        )
        or exists (
          select 1
          from public.ls_quote_vendor_assignments a
          join public.ls_vendors v on v.id = a.vendor_id
          join public.ls_vendor_users vu on vu.vendor_id = v.id
          where a.quote_id = q.id and vu.user_id = auth.uid()
            and v.status = 'active' and v.verified
        )
      )
  );
$$;
revoke all on function public.ls_quote_vendor_access_039(uuid) from public, anon, authenticated;
grant execute on function public.ls_quote_vendor_access_039(uuid) to authenticated;

drop policy if exists ls_quotes_select_related_002b on public.ls_quotes;
create policy ls_quotes_select_related_002b on public.ls_quotes
as restrictive for select to authenticated using (
  public.ls_is_admin()
  or customer_id = auth.uid()
  or public.ls_quote_vendor_access_039(id)
);

drop policy if exists ls_quote_items_select_related_002b on public.ls_quote_items;
create policy ls_quote_items_select_related_002b on public.ls_quote_items
as restrictive for select to authenticated using (
  exists(select 1 from public.ls_quotes q where q.id = quote_id and (
    public.ls_is_admin() or q.customer_id = auth.uid()
    or public.ls_quote_vendor_access_039(q.id)
  ))
);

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

commit;
