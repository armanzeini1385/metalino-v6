-- Rollback is intentionally fail-closed to prevent restoring the forgeable transition context.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 038 FAILED CLOSED: reverting workflow authorization would restore client-settable transition context and unauthorized status changes. Keep this migration and deploy a forward corrective migration.';
end $$;
commit;
