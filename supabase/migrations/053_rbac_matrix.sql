-- 053: RBAC matrix overrides with super_admin editing and audit.
-- Impact: additive only. One override table, one permission resolver and two
-- RPCs. Baseline access still comes from ls_module_registry_050.permission
-- (mapped to the 'view' action); override rows only record deviations.
-- Enforcement inside each business RPC is wired per module in later phases.
-- Rollback: 053_rbac_matrix_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_role_permissions_053 (
  role text not null check (role in ('customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin')),
  module_key text not null references public.ls_module_registry_050(key) on delete cascade,
  action text not null check (action in ('view','create','edit','delete','approve','export','publish')),
  allowed boolean not null,
  updated_by uuid references public.ls_profiles(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (role, module_key, action)
);

comment on table public.ls_role_permissions_053 is
  'RBAC overrides: a row exists only when a role deviates from the registry baseline. Baseline view access = role in registry.permission; other actions default false.';

alter table public.ls_role_permissions_053 enable row level security;
revoke all on public.ls_role_permissions_053 from public, anon, authenticated;
grant select on public.ls_role_permissions_053 to authenticated;

drop policy if exists ls_role_permissions_select_053 on public.ls_role_permissions_053;
create policy ls_role_permissions_select_053 on public.ls_role_permissions_053
  for select to authenticated using (public.ls_is_admin());

create or replace function public.ls_has_permission_053(p_module_key text, p_action text)
returns boolean
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text;
  v_allowed boolean;
  v_permission text[];
begin
  if auth.uid() is null then return false; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null then return false; end if;
  if v_role = 'super_admin' then return true; end if;
  if p_action not in ('view','create','edit','delete','approve','export','publish') then
    raise exception 'Unknown permission action';
  end if;
  select allowed into v_allowed
  from public.ls_role_permissions_053
  where role = v_role and module_key = p_module_key and action = p_action;
  if found then return v_allowed; end if;
  if p_action <> 'view' then return false; end if;
  select permission into v_permission from public.ls_module_registry_050 where key = p_module_key;
  if not found then return false; end if;
  return v_role = any(v_permission);
end;
$$;
revoke all on function public.ls_has_permission_053(text, text) from public, anon;
grant execute on function public.ls_has_permission_053(text, text) to authenticated, service_role;

create or replace function public.ls_list_permissions_053()
returns jsonb
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'key', m.key,
    'title', m.title,
    'permission', to_jsonb(m.permission),
    'overrides', coalesce((
      select jsonb_object_agg(
        o.role || ':' || o.action,
        jsonb_build_object('allowed', o.allowed, 'updated_at', o.updated_at)
      )
      from public.ls_role_permissions_053 o
      where o.module_key = m.key
    ), '{}'::jsonb)
  ) order by m.sort_order, m.key), '[]'::jsonb)
  into v_result
  from public.ls_module_registry_050 m;
  return jsonb_build_object(
    'actions', jsonb_build_array('view','create','edit','delete','approve','export','publish'),
    'roles', jsonb_build_array('customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin'),
    'modules', v_result,
    'can_manage', exists (
      select 1 from public.ls_profiles where id = auth.uid() and role::text = 'super_admin'
    )
  );
end;
$$;
revoke all on function public.ls_list_permissions_053() from public, anon;
grant execute on function public.ls_list_permissions_053() to authenticated, service_role;

create or replace function public.ls_set_permission_053(
  p_role text,
  p_module_key text,
  p_action text,
  p_allowed boolean
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_previous boolean;
  v_baseline boolean;
  v_module public.ls_module_registry_050%rowtype;
begin
  if auth.uid() is null or not exists (
    select 1 from public.ls_profiles where id = auth.uid() and role::text = 'super_admin'
  ) then
    raise exception 'Super administrator access required';
  end if;
  if p_role = 'super_admin' then
    raise exception 'super_admin access cannot be restricted';
  end if;
  if p_role not in ('customer','vendor_owner','vendor_staff','operations','support','qc','admin') then
    raise exception 'Unknown role';
  end if;
  if p_action not in ('view','create','edit','delete','approve','export','publish') then
    raise exception 'Unknown permission action';
  end if;
  select * into v_module from public.ls_module_registry_050 where key = p_module_key;
  if not found then raise exception 'Module not found'; end if;
  select allowed into v_previous
  from public.ls_role_permissions_053
  where role = p_role and module_key = p_module_key and action = p_action;
  v_baseline := case
    when p_action = 'view' then p_role = any(v_module.permission)
    else false
  end;
  insert into public.ls_role_permissions_053(role, module_key, action, allowed, updated_by, updated_at)
  values (p_role, p_module_key, p_action, coalesce(p_allowed, v_baseline), auth.uid(), clock_timestamp())
  on conflict (role, module_key, action) do update set
    allowed = excluded.allowed,
    updated_by = excluded.updated_by,
    updated_at = clock_timestamp();
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'rbac.permission.set', 'ls_role_permissions_053', null, jsonb_build_object(
    'role', p_role,
    'module', p_module_key,
    'action', p_action,
    'previous_allowed', v_previous,
    'baseline_allowed', v_baseline,
    'allowed', coalesce(p_allowed, v_baseline)
  ));
  return jsonb_build_object(
    'role', p_role,
    'module', p_module_key,
    'action', p_action,
    'allowed', coalesce(p_allowed, v_baseline),
    'baseline', v_baseline,
    'updated_at', clock_timestamp()
  );
end;
$$;
revoke all on function public.ls_set_permission_053(text, text, text, boolean) from public, anon;
grant execute on function public.ls_set_permission_053(text, text, text, boolean) to authenticated, service_role;

update public.ls_module_registry_050
set status = 'beta',
    route = 'control',
    updated_at = clock_timestamp()
where key = 'control.rbac' and status = 'planned';

commit;