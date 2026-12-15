-- Rollback for 092: removes the guest sync RPCs and the two guest tables.
begin;
set local search_path = pg_catalog, public, pg_temp;
drop function if exists public.ls_guest_requests_list_092(integer);
drop function if exists public.ls_guest_carts_list_092(integer);
drop function if exists public.ls_guest_sync_phase1_092(text, text, jsonb, timestamptz);
drop table if exists public.ls_guest_requests_092;
drop table if exists public.ls_guest_carts_092;
commit;
