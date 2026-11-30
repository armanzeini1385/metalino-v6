-- Rollback is intentionally fail-closed to preserve the hardened access policies.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 039 FAILED CLOSED: reverting access hardening would expose branch-linked orders while multi-company is disabled, hide historical vendor quotes and permit missing-profile workflow bypasses. Keep this migration and deploy a forward corrective migration.';
end $$;
commit;
