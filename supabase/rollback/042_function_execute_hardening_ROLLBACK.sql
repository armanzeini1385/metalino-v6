-- Rollback is intentionally fail-closed to preserve least-privilege function ACLs.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 042 FAILED CLOSED: restoring PUBLIC execute on trigger guards weakens database least privilege. Keep this migration and deploy a forward corrective migration.';
end $$;
commit;
