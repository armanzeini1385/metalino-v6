-- Rollback for 050_module_registry.sql
-- Impact: removes the module registry, control RPCs and the additive flag columns.
-- Flag values stored only in the new columns (scope/roles/percent) are lost; the
-- original `enabled` value of `multi_company` and all other rows are preserved.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_module_enabled_050(text);
drop function if exists public.ls_set_module_flag_050(text, boolean, text, text[], int);
drop function if exists public.ls_list_modules_050();
drop function if exists public.ls_is_super_admin_050();

drop policy if exists ls_ff_select on public.ls_feature_flags;
create policy ls_ff_select on public.ls_feature_flags
  for select to authenticated using (key = 'multi_company');
grant update (enabled, updated_at) on public.ls_feature_flags to authenticated;

alter table public.ls_feature_flags drop constraint if exists ls_ff_scope_050;
alter table public.ls_feature_flags drop constraint if exists ls_ff_percent_050;
alter table public.ls_feature_flags
  drop column if exists module_key,
  drop column if exists scope,
  drop column if exists roles,
  drop column if exists rolled_out_percent,
  drop column if exists description,
  drop column if exists updated_by;

drop table if exists public.ls_module_registry_050;

commit;
