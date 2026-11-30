-- Rollback is intentionally fail-closed: removing provider evidence, inbox
-- idempotency or worker guards could replay financial/shipping side effects.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 045 FAILED CLOSED: preserve webhook inbox, provider-payment links, evidence and worker ACLs. After a verified backup, deploy a forward corrective migration that drains or archives retained records without weakening idempotency.';
end $$;
commit;
