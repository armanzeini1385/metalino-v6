-- Rollback for 062: removes the daily/phone report module.
-- Deletes only objects created by 062_daily_reports.sql; 060 CRM and 061 guide
-- tables are untouched.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_reports_overview_062(date, date);
drop function if exists public.ls_phone_followup_done_062(uuid);
drop function if exists public.ls_phone_report_add_062(jsonb);
drop function if exists public.ls_daily_report_review_062(uuid, text);
drop function if exists public.ls_daily_report_save_062(jsonb);
drop function if exists public.ls_reports_phone_norm_062(text);
drop function if exists public.ls_reports_actor_062();

drop table if exists public.ls_phone_reports_062;
drop table if exists public.ls_daily_reports_062;

delete from public.ls_module_registry_050 where key = 'operations.reports';

commit;
