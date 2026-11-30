-- Rollback is intentionally fail-closed to preserve grants, tasks, content and audit history.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 046 FAILED CLOSED: preserve specialist workspace grants, tasks, reviewed content and audit history. After a verified backup, deploy a forward corrective migration that revokes grants and archives records without weakening authorization.';
end $$;
commit;
