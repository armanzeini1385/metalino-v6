-- Rollback for 059_logistics_carriers.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_freight_estimate_059(text, text, numeric, text);
drop function if exists public.ls_public_carriers_059(text, text, numeric, text);
drop function if exists public.ls_carrier_doc_review_059(uuid, text, text);
drop function if exists public.ls_carrier_doc_save_059(uuid, uuid, text, text, text);
drop function if exists public.ls_carrier_review_save_059(uuid, uuid, integer, boolean, text);
drop function if exists public.ls_carrier_route_delete_059(uuid);
drop function if exists public.ls_carrier_route_save_059(uuid, uuid, jsonb);
drop function if exists public.ls_carrier_routes_list_059(uuid);
drop function if exists public.ls_carrier_docs_list_059(uuid);
drop function if exists public.ls_carrier_set_status_059(uuid, text, text);
drop function if exists public.ls_carrier_save_059(uuid, jsonb);
drop function if exists public.ls_carriers_list_059(text);
drop function if exists public.ls_carrier_actor_059();

drop table if exists public.ls_carrier_docs_059;
drop table if exists public.ls_carrier_reviews_059;
drop table if exists public.ls_carrier_routes_059;
drop table if exists public.ls_carriers_059;

update public.ls_module_registry_050
set status = 'planned'
where key in ('logistics.carriers','logistics.rates') and status = 'live';

commit;
