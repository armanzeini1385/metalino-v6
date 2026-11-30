-- 025: create any missing reporting views without replacing an existing view,
-- then enforce invoker security and least-privilege grants. No data changes.
begin;
set local search_path = pg_catalog, public, pg_temp;

do $$
declare v regclass;
begin
  v := to_regclass('public.ls_crm_customer_360');
  if v is null then
    execute $view$ create view public.ls_crm_customer_360 with (security_invoker=true) as
      select p.id as user_id,p.full_name,p.phone,
        count(o.id)::bigint as order_count,
        coalesce(sum(o.total_amount) filter(where o.currency='IRR'),0)::numeric as lifetime_amount_irr,
        max(o.created_at) as last_order_at
      from public.ls_profiles p left join public.ls_orders o on o.customer_id=p.id
      group by p.id,p.full_name,p.phone $view$;
  elsif not exists(select 1 from pg_class where oid=v and relkind='v') then
    raise exception 'ls_crm_customer_360 exists but is not a view';
  end if;

  v := to_regclass('public.ls_finance_order_summary');
  if v is null then
    execute $view$ create view public.ls_finance_order_summary with (security_invoker=true) as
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
      left join refunds r on r.order_id=o.id $view$;
  elsif not exists(select 1 from pg_class where oid=v and relkind='v') then
    raise exception 'ls_finance_order_summary exists but is not a view';
  end if;

  v := to_regclass('public.ls_market_products');
  if v is null then
    execute $view$ create view public.ls_market_products with (security_invoker=true) as
      select p.id,p.sku,p.name,p.slug,p.specification,p.unit,p.brand,p.city,
        c.name as category_name,v.id as vendor_id,v.name as vendor_name,v.city as vendor_city,v.verified,
        i.available_qty,pp.price,pp.currency,pp.valid_from
      from public.ls_products p
      left join public.ls_categories c on c.id=p.category_id
      left join public.ls_vendors v on v.id=p.vendor_id
      left join public.ls_inventory i on i.product_id=p.id
      left join lateral (
        select price,currency,valid_from from public.ls_product_prices x
        where x.product_id=p.id and x.valid_from<=clock_timestamp() and (x.valid_to is null or x.valid_to>clock_timestamp())
        order by x.valid_from desc limit 1
      ) pp on true
      where p.status='active' $view$;
  elsif not exists(select 1 from pg_class where oid=v and relkind='v') then
    raise exception 'ls_market_products exists but is not a view';
  end if;
end $$;

alter view public.ls_crm_customer_360 set (security_invoker = true);
alter view public.ls_finance_order_summary set (security_invoker = true);
alter view public.ls_market_products set (security_invoker = true);

revoke all on public.ls_crm_customer_360 from public, anon, authenticated;
revoke all on public.ls_finance_order_summary from public, anon, authenticated;
revoke all on public.ls_market_products from public, anon, authenticated;
grant select on public.ls_crm_customer_360 to authenticated;
grant select on public.ls_finance_order_summary to authenticated;
grant select on public.ls_market_products to anon, authenticated;
commit;
