begin;
-- Read through existing order RLS. No backfill or duplicate event storage.
create function public.ls_customer_updates_020(before_time timestamptz default null, before_id uuid default null)
returns table(id uuid, occurred_at timestamptz, order_number text, status text)
language sql stable security invoker set search_path = '' as $$
 select h.id,h.created_at,o.order_number,h.status::text from public.ls_order_status_history h
 join public.ls_orders o on o.id=h.order_id where o.customer_id=(select auth.uid())
 and ((before_time is null and before_id is null) or (h.created_at,h.id)<(before_time,before_id))
 order by h.created_at desc,h.id desc limit 21
$$;
revoke all on function public.ls_customer_updates_020(timestamptz,uuid) from public,anon;
grant execute on function public.ls_customer_updates_020(timestamptz,uuid) to authenticated;
commit;
