-- Rollback for 058: removes organization, workforce, KPI, legal, and promotion
-- objects. No user, order, payment, or document row is touched.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_redeem_discount_058(text, uuid, uuid, numeric);
drop function if exists public.ls_validate_discount_058(text, numeric, uuid);
drop function if exists public.ls_set_discount_status_058(uuid, text, numeric, numeric);
drop function if exists public.ls_save_discount_058(uuid, text, text, text, numeric, numeric, numeric, timestamptz, timestamptz, int, int, numeric, text);
drop function if exists public.ls_list_discounts_058();
drop table if exists public.ls_discount_redemptions_058;
drop table if exists public.ls_discounts_058;

drop function if exists public.ls_legal_conflicts_058();
drop function if exists public.ls_legal_compare_058(uuid, uuid);
drop function if exists public.ls_legal_review_058(uuid, boolean, text);
drop function if exists public.ls_legal_new_version_058(uuid);
drop function if exists public.ls_legal_save_058(uuid, text, text, text, date, date, text, text);
drop function if exists public.ls_legal_list_058();
drop table if exists public.ls_legal_docs_058;

drop function if exists public.ls_kpi_report_058(date, date);
drop function if exists public.ls_save_kpi_def_058(uuid, text, text, numeric, int, text, boolean);
drop table if exists public.ls_kpi_defs_058;

drop function if exists public.ls_plan_workforce_058(numeric, numeric, numeric);
drop function if exists public.ls_advance_recruiting_058(uuid, text);
drop function if exists public.ls_save_recruiting_058(uuid, uuid, text, int, text, numeric, numeric, date, text);
drop table if exists public.ls_recruiting_058;
drop function if exists public.ls_deactivate_position_058(uuid);
drop function if exists public.ls_save_position_058(uuid, uuid, text, text, text, int, text, text);
drop table if exists public.ls_positions_058;
drop function if exists public.ls_deactivate_org_unit_058(uuid);
drop function if exists public.ls_save_org_unit_058(uuid, text, uuid, text, int, int, text, int);
drop function if exists public.ls_org_tree_058();
drop table if exists public.ls_org_units_058;

commit;
