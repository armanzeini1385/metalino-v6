-- Rollback for 054: notification inbox.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_mark_all_notifications_054();
drop function if exists public.ls_mark_notification_054(uuid, boolean);
drop function if exists public.ls_list_notifications_054(integer, boolean);
drop function if exists public.ls_emit_notification_054(uuid, text, text, text, text, jsonb);
drop table if exists public.ls_notifications_054;

update public.ls_module_registry_050
set status = 'planned',
    route = null,
    updated_at = clock_timestamp()
where key = 'control.notifications';

commit;