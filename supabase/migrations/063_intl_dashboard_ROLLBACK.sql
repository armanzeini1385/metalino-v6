-- Rollback for 063_intl_dashboard.sql
-- Drops the three 063 RPCs and the bi.global registry row. No table or data is
-- touched: leads, orders and quote offers remain exactly as they were.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_intl_overview_063(date, date);
drop function if exists public.ls_intl_actor_063();
drop function if exists public.ls_intl_country_norm_063(text);

delete from public.ls_module_registry_050 where key = 'bi.global';

commit;
