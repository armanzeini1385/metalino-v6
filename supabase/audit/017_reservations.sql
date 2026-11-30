-- Operator only, read-only. NULL quantities mean missing evidence.
with req as (
 select i.order_id,i.product_id,sum(i.quantity) qty from public.ls_order_items i join public.ls_orders o on o.id=i.order_id where o.status in ('pending','confirmed','quality_check','loading') group by 1,2
), totals as (select product_id,sum(qty) qty from public.ls_order_holds group by 1)
select 'reserved_total' problem,null::uuid order_id,coalesce(i.product_id,t.product_id) product_id,coalesce(t.qty,0) expected,i.reserved_qty observed from public.ls_inventory i full join totals t using(product_id) where i.reserved_qty is distinct from coalesce(t.qty,0)
union all select 'hold_vs_items',coalesce(r.order_id,h.order_id),coalesce(r.product_id,h.product_id),r.qty,h.qty from req r full join public.ls_order_holds h using(order_id,product_id) where r.qty is distinct from h.qty or r.product_id is null or h.product_id is null
union all select 'empty_active_order',o.id,null,null,null from public.ls_orders o where o.status in ('pending','confirmed','quality_check','loading') and not exists(select from req where order_id=o.id)
union all select 'invalid_active_line',i.order_id,i.product_id,null,i.quantity from public.ls_order_items i join public.ls_orders o on o.id=i.order_id left join public.ls_products p on p.id=i.product_id where o.status in ('pending','confirmed','quality_check','loading') and (p.id is null or p.vendor_id is distinct from o.vendor_id or i.quantity is null or not(i.quantity>0 and i.quantity<'Infinity'::numeric));
