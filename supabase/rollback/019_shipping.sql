begin;
lock table public.ls_orders,public.ls_shipments in share row exclusive mode;
do $$begin if exists(select from public.ls_shipments where managed_019) then raise exception 'Rollback refused: managed shipping records exist; preserve and reconcile first'; end if; end$$;
drop trigger shipping_transition_019 on public.ls_orders;
drop function public.ls_shipping_transition_019(),public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text);
do $$declare t text;p text;begin foreach t in array array['ls_shipments','ls_shipment_events'] loop foreach p in array array['no_insert_019','no_update_019','no_delete_019','read_019'] loop execute format('drop policy %I on public.%I',p,t);end loop;end loop;end$$;
drop index public.shipment_order_019;
alter table public.ls_shipments drop constraint shipment_fields_019,drop column managed_019,drop column destination_city,drop column destination_address,drop column recipient,drop column contact,drop column method,drop column freight,drop column freight_currency;
commit;
