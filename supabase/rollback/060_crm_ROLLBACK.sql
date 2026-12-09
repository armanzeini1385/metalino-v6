-- 060_crm_ROLLBACK.sql — بازگردانی کامل بخش ۹ (CRM)
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_crm_stats_060();
drop function if exists public.ls_crm_staff_list_060();
drop function if exists public.ls_crm_segment_delete_060(uuid);
drop function if exists public.ls_crm_segments_list_060();
drop function if exists public.ls_crm_segment_save_060(uuid, jsonb);
drop function if exists public.ls_crm_lead_values_save_060(uuid, jsonb);
drop function if exists public.ls_crm_custom_fields_list_060();
drop function if exists public.ls_crm_custom_field_save_060(uuid, jsonb);
drop function if exists public.ls_crm_lead_activity_add_060(uuid, text, text, text, timestamptz, timestamptz);
drop function if exists public.ls_crm_lead_save_060(uuid, jsonb);
drop function if exists public.ls_crm_lead_detail_060(uuid);
drop function if exists public.ls_crm_leads_list_060(jsonb);
drop function if exists public.ls_crm_my_lead_060();
drop function if exists public.ls_crm_lead_submit_060(jsonb);
drop function if exists public.ls_crm_rule_matches_060(jsonb, text, numeric, numeric, text, text, integer, text);
drop function if exists public.ls_crm_score_060(jsonb);
drop function if exists public.ls_crm_actor_060();

drop table if exists public.ls_crm_lead_values_060;
drop table if exists public.ls_crm_activities_060;
drop table if exists public.ls_crm_segments_060;
drop table if exists public.ls_crm_custom_fields_060;
drop table if exists public.ls_crm_leads_060;

update public.ls_module_registry_050 set status = 'planned'
 where key = 'sales.crm' and status = 'live';

commit;
