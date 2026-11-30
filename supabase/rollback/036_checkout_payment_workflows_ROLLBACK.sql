-- Rollback is intentionally fail-closed to preserve payment gates and purchase terms.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 036 FAILED CLOSED: reverting checkout/payment workflows would remove persisted terms, idempotency protections and payment/review gates. Keep this migration and deploy a forward corrective migration.';
end $$;
commit;
