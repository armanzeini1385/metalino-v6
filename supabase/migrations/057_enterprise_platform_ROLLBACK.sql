-- Rollback for 057: removes enterprise platform settings, feature controls,
-- their RPCs, version history rows, and the eight registry entries.
-- No user, order, payment, or document row is touched.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_set_feature_control_057(text, boolean, text, text[], text, boolean, boolean);
drop function if exists public.ls_list_features_057();
drop table if exists public.ls_feature_controls_057;

drop function if exists public.ls_public_platform_057();
drop function if exists public.ls_list_platform_settings_057();
drop function if exists public.ls_restore_platform_setting_057(bigint);
drop function if exists public.ls_save_platform_setting_057(text, jsonb, timestamptz);
drop table if exists public.ls_platform_settings_057;
drop function if exists public.ls_capture_platform_version_057();
drop function if exists public.ls_validate_platform_value_057(text, jsonb);

delete from public.ls_settings_versions_051
where setting_key in ('ui.mode','pipeline.steps','landing.config');

delete from public.ls_module_registry_050
where key in (
  'control.dual_ui','control.landing','hr.org','hr.workforce',
  'bi.kpi','legal.repository','marketing.promotions','core.order_pipeline'
);

commit;
