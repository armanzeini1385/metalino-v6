-- 031: تاریخچه‌ی قیمت محصول برای نمودار خرید (فقط خواندنی، بدون تغییر داده)
-- تاریخچه فقط برای کاربر لاگین‌شده، محصول فعال و فروشنده‌ی فعال/تأییدشده است.
begin;
set local search_path = pg_catalog, public, pg_temp;

create or replace function public.ls_product_price_history(p_product uuid, p_limit int default 60)
returns table(price numeric, currency text, valid_from timestamptz, valid_to timestamptz)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 60), 200));
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.ls_products p
    join public.ls_vendors v on v.id = p.vendor_id
    where p.id = p_product
      and p.status = 'active'::public.ls_product_status
      and v.status = 'active'::public.ls_vendor_status
      and v.verified
  ) then
    return;
  end if;

  return query
  select pr.price, pr.currency, pr.valid_from, pr.valid_to
  from public.ls_product_prices pr
  where pr.product_id = p_product
    and pr.price_type = 'spot'
    and pr.currency ~ '^[A-Z]{3}$'
    and pr.price > 0
    and pr.price < 'Infinity'::numeric
    and pr.valid_from <= now()
    and (pr.valid_to is null or pr.valid_to > pr.valid_from)
  order by pr.valid_from desc
  limit v_limit;
end;
$$;

revoke all on function public.ls_product_price_history(uuid,integer) from public, anon;
grant execute on function public.ls_product_price_history(uuid,integer) to authenticated;

commit;
