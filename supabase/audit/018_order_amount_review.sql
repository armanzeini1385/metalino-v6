-- Read-only, for an authorized auditor with full visibility. No rows does not prove payment.
with lines as (
 select order_id,count(*) as n,sum(round(quantity*unit_price,2)) as line_total,
 bool_or(quantity is null or unit_price is null or not(quantity>0 and quantity<'Infinity'::numeric and unit_price>0 and unit_price<'Infinity'::numeric)) as invalid_line
 from public.ls_order_items group by order_id
)
select o.id,o.status,o.currency,o.total_amount,l.line_total,coalesce(l.n,0) as line_count,
 array_remove(array[
 case when o.customer_id is null or o.vendor_id is null then 'missing_party' end,
 case when nullif(trim(o.currency),'') is null then 'missing_currency' end,
 case when l.n is null then 'no_order_lines' end,
 case when l.invalid_line then 'invalid_line' end,
 case when o.total_amount is null or not(o.total_amount>0 and o.total_amount<'Infinity'::numeric) then 'invalid_amount' end,
 case when l.n>0 and l.line_total is distinct from o.total_amount then 'total_mismatch' end
 ],null) reasons
from public.ls_orders o left join lines l on l.order_id=o.id
where o.customer_id is null or o.vendor_id is null or nullif(trim(o.currency),'') is null or l.n is null or l.invalid_line or o.total_amount is null or not(o.total_amount>0 and o.total_amount<'Infinity'::numeric) or l.line_total is distinct from o.total_amount;
