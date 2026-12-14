-- Rollback for 082: removes the price-desk RPCs, tables, seeds and indexes.
-- Safe: no product, price or profile row is touched.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_price_categories_082();
drop function if exists public.ls_price_catalog_082(jsonb);
drop function if exists public.ls_price_batch_get_082(uuid);
drop function if exists public.ls_price_batches_082(int);
drop function if exists public.ls_price_apply_082(jsonb, text, text, timestamptz);
drop function if exists public.ls_price_preview_082(jsonb);
drop function if exists public.ls_price_validate_082(jsonb, boolean, uuid[]);
drop function if exists public.ls_price_actor_082(text);

drop table if exists public.ls_price_batch_rows_082;
drop table if exists public.ls_price_batches_082;

drop index if exists public.ls_product_prices_product_spot_idx;
drop index if exists public.ls_products_status_idx;

delete from public.ls_role_permissions_053 where module_key = 'sales.prices';
delete from public.ls_module_registry_050 where key = 'sales.prices';

commit;
