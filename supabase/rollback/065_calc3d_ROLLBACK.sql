-- Rollback for 065_calc3d.sql
-- Removes everything this migration added. Saved estimates live in the pre-existing
-- public.ls_project_estimates table and are intentionally NOT deleted here.
begin;
set local search_path = pg_catalog, public, pg_temp;

do $policy$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists ls_calc_plans_select on storage.objects';
  end if;
end $policy$;

drop function if exists public.ls_calc3d_set_coeffs_065(jsonb, text);
drop function if exists public.ls_calc3d_coeffs_view_065();
drop function if exists public.ls_calc3d_inquiry_065(uuid, jsonb);
drop function if exists public.ls_calc3d_mine_065();
drop function if exists public.ls_calc3d_save_065(jsonb, text, text);
drop function if exists public.ls_calc3d_estimate_065(jsonb);
drop function if exists public.ls_calc3d_valid_coeffs_065(jsonb);
drop function if exists public.ls_calc3d_active_065();
drop function if exists public.ls_calc3d_digits_065(text);
drop function if exists public.ls_calc3d_plan_readable_065(text);

drop table if exists public.ls_calc3d_coeffs_065;

update public.ls_module_registry_050 set
  title = 'ماشین‌حساب سه‌بعدی',
  route = null,
  permission = array['customer', 'admin', 'super_admin'],
  flag_key = null,
  phase = 7,
  status = 'planned',
  sort_order = 150,
  icon = null,
  parent = null,
  description = 'مدل سه‌بعدی و برآورد',
  updated_at = now()
where key = 'tools.calculator3d';

commit;
