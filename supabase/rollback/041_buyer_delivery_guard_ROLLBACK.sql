-- Rollback is intentionally fail-closed to preserve buyer-owned final delivery.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 041 FAILED CLOSED: reverting this guard would let staff mark shipped orders delivered without buyer confirmation. Keep this migration and deploy a forward corrective migration.';
end $$;
commit;
