-- 052: audited, paginated Audit Log search for the Enterprise Control Center.
-- Impact: additive only. Adds two performance indexes and one read-only RPC.
-- No existing rows, policies, or grants on ls_audit_logs change; direct admin
-- read access via the pre-existing RLS policy remains as-is.
-- Rollback: 052_audit_search_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create index if not exists ls_audit_created_052
  on public.ls_audit_logs(created_at desc);
create index if not exists ls_audit_action_052
  on public.ls_audit_logs(action, created_at desc);

create or replace function public.ls_search_audit_052(
  p_query text default null,
  p_action text default null,
  p_actor_id uuid default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit int default 50,
  p_offset int default 0
)
returns jsonb
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_action text := nullif(btrim(coalesce(p_action, '')), '');
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_total int;
  v_rows jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from public.ls_profiles
    where id = auth.uid() and role::text = 'super_admin'
  ) then
    raise exception 'Super administrator access required';
  end if;

  select count(*)::int into v_total
  from public.ls_audit_logs a
  where (v_action is null or a.action = v_action)
    and (p_actor_id is null or a.actor_id = p_actor_id)
    and (p_from is null or a.created_at >= p_from)
    and (p_to is null or a.created_at <= p_to)
    and (v_query is null
      or strpos(lower(a.action), lower(v_query)) > 0
      or strpos(lower(coalesce(a.entity_type, '')), lower(v_query)) > 0
      or strpos(a.metadata::text, v_query) > 0);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'actor_id', a.actor_id,
    'action', a.action,
    'entity_type', a.entity_type,
    'entity_id', a.entity_id,
    'metadata', a.metadata,
    'created_at', a.created_at
  ) order by a.created_at desc, a.id desc), '[]'::jsonb)
  into v_rows
  from (
    select id, actor_id, action, entity_type, entity_id, metadata, created_at
    from public.ls_audit_logs a
    where (v_action is null or a.action = v_action)
      and (p_actor_id is null or a.actor_id = p_actor_id)
      and (p_from is null or a.created_at >= p_from)
      and (p_to is null or a.created_at <= p_to)
      and (v_query is null
        or strpos(lower(a.action), lower(v_query)) > 0
        or strpos(lower(coalesce(a.entity_type, '')), lower(v_query)) > 0
        or strpos(a.metadata::text, v_query) > 0)
    order by created_at desc, id desc
    limit v_limit offset v_offset
  ) a;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;
revoke all on function public.ls_search_audit_052(text, text, uuid, timestamptz, timestamptz, int, int) from public, anon;
grant execute on function public.ls_search_audit_052(text, text, uuid, timestamptz, timestamptz, int, int) to authenticated, service_role;

update public.ls_module_registry_050
set status = 'beta',
    route = 'control',
    updated_at = clock_timestamp()
where key = 'control.audit' and status = 'planned';

commit;