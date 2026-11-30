-- Rollback is intentionally fail-closed: dropping approval evidence, budgets,
-- citations or ownership records could replay actions or erase AI audit history.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 047 FAILED CLOSED: preserve AI conversations, runs, approvals, RAG citations, budgets and audit evidence. After a verified backup, deploy a forward corrective migration that disables agents and drains retained approvals without weakening ACLs.';
end $$;
commit;
