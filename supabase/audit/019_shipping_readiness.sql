-- Operator only, read-only, before 019. No address or phone in output.
select o.id,o.status,count(s.id) shipment_count,
 (o.status='shipped' or (o.status not in ('cancelled','delivered') and count(s.id)>0)) installation_blocker,
 (nullif(trim(o.delivery_city),'') is null) missing_order_city
from public.ls_orders o left join public.ls_shipments s on s.order_id=o.id
group by o.id,o.status,o.delivery_city
having o.status='shipped' or count(s.id)>0 or nullif(trim(o.delivery_city),'') is null;
