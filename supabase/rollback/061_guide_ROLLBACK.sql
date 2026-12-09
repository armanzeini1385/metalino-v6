-- 061_guide_ROLLBACK.sql — بازگردانی کامل بخش ۷ (آموزش و راهنما)
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_guide_faq_save_061(uuid, jsonb);
drop function if exists public.ls_guide_step_save_061(uuid, jsonb);
drop function if exists public.ls_guide_admin_overview_061();
drop function if exists public.ls_guide_bot_ask_061(text);
drop function if exists public.ls_guide_dismiss_061(boolean);
drop function if exists public.ls_guide_reset_061();
drop function if exists public.ls_guide_complete_061(text);
drop function if exists public.ls_guide_overview_061();
drop function if exists public.ls_guide_scopes_061(text);
drop function if exists public.ls_guide_actor_061();

drop table if exists public.ls_guide_progress_061;
drop table if exists public.ls_guide_state_061;
drop table if exists public.ls_guide_faq_061;
drop table if exists public.ls_guide_steps_061;

delete from public.ls_module_registry_050 where key = 'core.guide';

commit;
