-- Explicit revert for 046. Only runs while the four new tables hold no rows;
-- otherwise it aborts so real grants, tasks, content or audit history are never lost.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$
begin
  if (select count(*) from public.ls_workspace_grants_046)
     + (select count(*) from public.ls_workspace_tasks_046)
     + (select count(*) from public.ls_workspace_content_046) > 0 then
    raise exception 'REVERT 046 BLOCKED: workspace tables contain data; use the fail-closed forward corrective instead';
  end if;
end $$;

drop function if exists public.ls_workspace_content_publish_046(uuid);
drop function if exists public.ls_workspace_content_review_046(uuid, text, text, boolean);
drop function if exists public.ls_workspace_content_submit_046(uuid);
drop function if exists public.ls_workspace_content_create_046(text, text, text, text, text, text, text, text);
drop function if exists public.ls_workspace_dashboard_046(text, integer, integer);
drop function if exists public.ls_workspace_task_update_046(uuid, text, text, uuid, boolean, timestamptz, boolean, text);
drop function if exists public.ls_workspace_task_create_046(text, text, text, text, uuid, timestamptz, text, uuid);
drop function if exists public.ls_workspace_revoke_046(uuid, text, text);
drop function if exists public.ls_workspace_grant_046(uuid, text, text, timestamptz, text);
drop function if exists public.ls_my_workspaces_046();
drop function if exists public.ls_workspace_can_046(uuid, text, text);

drop table if exists public.ls_workspace_content_046;
drop table if exists public.ls_workspace_tasks_046;
drop table if exists public.ls_workspace_grants_046;
drop table if exists public.ls_workspaces_046;
drop function if exists public.ls_touch_updated_at_046();

commit;
