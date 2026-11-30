-- Rollback is intentionally fail-closed to preserve real delivery and support records.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 037 FAILED CLOSED: reverting operations/delivery migrations would remove buyer delivery confirmations, internal support notes and role-scoped workflow records. Keep this migration and deploy a forward corrective migration.';
end $$;
commit;
