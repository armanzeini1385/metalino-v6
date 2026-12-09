-- Rollback for 052: audit search RPC and its indexes.
-- Registry status for control.audit returns to the 050 value.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_search_audit_052(text, text, uuid, timestamptz, timestamptz, int, int);
drop index if exists public.ls_audit_action_052;
drop index if exists public.ls_audit_created_052;

update public.ls_module_registry_050
set status = 'planned',
    route = null,
    updated_at = clock_timestamp()
where key = 'control.audit';

commit;