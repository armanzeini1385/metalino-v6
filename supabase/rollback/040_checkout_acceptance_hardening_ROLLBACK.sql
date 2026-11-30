-- Rollback is intentionally fail-closed to preserve priced-quote checkout consistency.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 040 FAILED CLOSED: reverting this correction would make valid priced quotes fail during customer acceptance. Keep this migration and deploy a forward corrective migration.';
end $$;
commit;
