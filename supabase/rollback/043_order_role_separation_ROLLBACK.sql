-- Rollback is intentionally fail-closed to preserve role-separated fulfillment.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 043 FAILED CLOSED: reverting role separation would restore vendor fulfillment access and allow paid cancellation before finance reconciliation. Keep this migration and deploy a forward corrective migration.';
end $$;
commit;
