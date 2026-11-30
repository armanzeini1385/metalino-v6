-- Rollback is intentionally fail-closed: do not automatically weaken administrator authorization.
-- No table, row, financial rule or Operations/QC rule needs rollback.
-- If rollback is explicitly approved, restore the nine function definitions and the
-- support-note read policy from the pre-change snapshot. Keep the super_admin enum
-- value; PostgreSQL cannot safely remove an enum value after use.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 20261129120000 FAILED CLOSED: preserve administrator access and Operations/QC separation. After a verified backup and explicit approval, restore the nine function definitions and support-note read policy from the pre-change snapshot; retain the super_admin enum value.';
end $$;
commit;
