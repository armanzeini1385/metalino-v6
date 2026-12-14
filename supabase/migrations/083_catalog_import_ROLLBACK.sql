-- Rollback for 083: removes the catalog import RPC and every row it created.
-- Deletes only products tagged import = ahan-2026-12 (AH- SKUs), the AH-
-- categories, and the reference vendor when nothing else references it.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_catalog_import_083(jsonb);

delete from public.ls_products where attributes->>'import' = 'ahan-2026-12';

delete from public.ls_categories c
 where c.slug like 'ahan-sub-%'
   and not exists (select 1 from public.ls_products p where p.category_id = c.id);

delete from public.ls_categories c
 where c.slug like 'ahan-top-%'
   and not exists (select 1 from public.ls_categories s where s.parent_id = c.id)
   and not exists (select 1 from public.ls_products p where p.category_id = c.id);

delete from public.ls_vendors v
 where v.slug = 'catalog-metalino'
   and not exists (select 1 from public.ls_products p where p.vendor_id = v.id);

commit;
