-- Rollback for 053: RBAC overrides and RPCs.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_set_permission_053(text, text, text, boolean);
drop function if exists public.ls_list_permissions_053();
drop function if exists public.ls_has_permission_053(text, text);
drop table if exists public.ls_role_permissions_053;

update public.ls_module_registry_050
set status = 'planned',
    route = null,
    updated_at = clock_timestamp()
where key = 'control.rbac';

commit;