-- 072: public, read-only manifest of demo records for labelling.
-- 070 already tracks every seeded row in ls_demo_objects_070 and marks the
-- active run in ls_demo_runs_070. This migration exposes only the ids of demo
-- products and vendors that still exist, so the UI can label them precisely
-- instead of guessing from names, prices or other presentation details.
-- It changes no rows, adds no table and is safe to re-run.
-- Rollback: 072_demo_public_manifest_ROLLBACK.sql

create or replace function public.ls_demo_public_072()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $fn$
  select jsonb_build_object(
    'active', exists (select 1 from public.ls_demo_runs_070 where purged_at is null),
    'product_ids', coalesce((
      select jsonb_agg(o.row_id order by o.row_id)
      from public.ls_demo_objects_070 o
      join public.ls_products p on p.id = o.row_id
      where o.table_name = 'ls_products'
        and exists (select 1 from public.ls_demo_runs_070 where purged_at is null)
    ), '[]'::jsonb),
    'vendor_ids', coalesce((
      select jsonb_agg(o.row_id order by o.row_id)
      from public.ls_demo_objects_070 o
      join public.ls_vendors v on v.id = o.row_id
      where o.table_name = 'ls_vendors'
        and exists (select 1 from public.ls_demo_runs_070 where purged_at is null)
    ), '[]'::jsonb)
  );
$fn$;

comment on function public.ls_demo_public_072() is
  'Read-only ids of the current demo products and vendors; empty when no demo run is active.';

revoke all on function public.ls_demo_public_072() from public;
grant execute on function public.ls_demo_public_072() to anon, authenticated;
