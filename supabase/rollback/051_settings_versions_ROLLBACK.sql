-- Rollback for 051: versioned settings history.
-- Removes restore/list RPCs, the capture trigger and its function, and the
-- history table. The 049 appearance table and its save RPC are untouched.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop trigger if exists ls_capture_appearance_version_051 on public.ls_appearance_settings_049;

drop function if exists public.ls_restore_settings_051(bigint, timestamptz);
drop function if exists public.ls_list_settings_versions_051(text, int);
drop function if exists public.ls_is_super_admin_051();
drop function if exists public.ls_capture_appearance_version_051();

drop table if exists public.ls_settings_versions_051;

commit;