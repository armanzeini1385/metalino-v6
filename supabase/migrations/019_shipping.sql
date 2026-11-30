begin;
lock table public.ls_orders,public.ls_shipments in share row exclusive mode;
do $$begin if to_regprocedure('public.guard_017_ls_orders()') is null then raise exception '017 required'; end if;
if exists(select from public.ls_orders o where o.status='shipped' or (o.status not in ('cancelled','delivered') and exists(select from public.ls_shipments s where s.order_id=o.id))) then raise exception 'Review active legacy shipments before installing 019'; end if; end$$;
alter table public.ls_shipments add column managed_019 boolean not null default false, add column destination_city text, add column destination_address text, add column recipient text, add column contact text, add column method text, add column freight numeric, add column freight_currency text,
 add constraint shipment_fields_019 check(not managed_019 or (coalesce(length(trim(destination_city)),0) between 2 and 100 and coalesce(length(trim(destination_address)),0) between 8 and 500 and coalesce(length(trim(recipient)),0) between 2 and 120 and coalesce(contact,'') ~ '^\+?[0-9]{10,15}$' and coalesce(length(trim(method)),0) between 2 and 80 and freight is not null and freight>=0 and freight<1000000000000000000 and freight=round(freight,2) and nullif(trim(freight_currency),'') is not null and length(coalesce(carrier,''))<=120 and length(coalesce(tracking_code,''))<=120 and status in ('shipped','delivered')));
create unique index shipment_order_019 on public.ls_shipments(order_id) where managed_019;
do $$declare t text; begin foreach t in array array['ls_shipments','ls_shipment_events'] loop
 execute format('create policy no_insert_019 on public.%I as restrictive for insert to public with check(false)',t);
 execute format('create policy no_update_019 on public.%I as restrictive for update to public using(false)',t);
 execute format('create policy no_delete_019 on public.%I as restrictive for delete to public using(false)',t);
end loop; end$$;
create policy read_019 on public.ls_shipments as restrictive for select to public using(exists(select from public.ls_orders o where o.id=order_id and (o.customer_id=auth.uid() or public.ls_is_admin() or (public.ls_is_vendor_member(o.vendor_id) and exists(select from public.ls_profiles where id=auth.uid() and role in ('vendor_owner','vendor_staff'))))));
create policy read_019 on public.ls_shipment_events as restrictive for select to public using(exists(select from public.ls_shipments s where s.id=shipment_id));
create function public.ls_dispatch_019(p_order uuid,p_city text,p_address text,p_recipient text,p_contact text,p_method text,p_cost numeric,p_carrier text,p_tracking text) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$declare o public.ls_orders%rowtype; begin
 select * into o from public.ls_orders where id=p_order for update;
 if auth.uid() is null or not found or not(coalesce(public.ls_is_admin(),false) or (coalesce(public.ls_is_vendor_member(o.vendor_id),false) and exists(select from public.ls_profiles where id=auth.uid() and role in ('vendor_owner','vendor_staff')))) then raise exception 'Dispatch not permitted'; end if;
 if o.status<>'loading' or exists(select from public.ls_shipments where order_id=o.id) then raise exception 'Already dispatched or not ready'; end if;
 if nullif(trim(o.delivery_city),'') is not null and trim(o.delivery_city)<>trim(p_city) then raise exception 'Order destination differs'; end if;
 insert into public.ls_shipments(order_id,status,eta,managed_019,destination_city,destination_address,recipient,contact,method,freight,freight_currency,carrier,tracking_code) values(o.id,'shipped',o.eta,true,trim(p_city),trim(p_address),trim(p_recipient),trim(p_contact),trim(p_method),p_cost,o.currency,nullif(trim(p_carrier),''),nullif(trim(p_tracking),''));
 perform public.ls_update_order_status(o.id,'shipped',null);
end$$;
create function public.ls_shipping_transition_019() returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$declare sid uuid; begin
 if new.status in ('shipped','delivered') and new.status is distinct from old.status then
 select id into strict sid from public.ls_shipments where order_id=new.id and managed_019 and status='shipped' for update;
 if new.status='delivered' then update public.ls_shipments set status='delivered' where id=sid; end if;
 insert into public.ls_shipment_events(shipment_id,event_type) values(sid,new.status::text);
 end if;return new; end$$;
create trigger shipping_transition_019 after update of status on public.ls_orders for each row execute function public.ls_shipping_transition_019();
revoke all on function public.ls_shipping_transition_019(), public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text) from public,anon,authenticated;
grant execute on function public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text) to authenticated;
commit;
