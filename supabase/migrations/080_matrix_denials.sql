-- 080: expose explicit RBAC denials to the client so navigation follows the
-- owner's matrix choices. 079 returned only the effective view map, where
-- 'false' also covers roles that were never granted a module baseline; hiding
-- those would lock customer pages. 'denied' lists only modules where the
-- owner explicitly set view = false for the caller role.
-- Additive: replaces the 079 function body, no table or row is changed.
-- Rollback: 080_matrix_denials_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create or replace function public.ls_my_permissions_079()
returns jsonb
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text;
  v_modules jsonb;
  v_denied text[];
begin
  if auth.uid() is null then
    return jsonb_build_object('role', null, 'modules', '{}'::jsonb, 'denied', '[]'::jsonb);
  end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null then
    return jsonb_build_object('role', null, 'modules', '{}'::jsonb, 'denied', '[]'::jsonb);
  end if;
  if v_role = 'super_admin' then
    select coalesce(jsonb_object_agg(m.key, true), '{}'::jsonb) into v_modules
      from public.ls_module_registry_050 m;
    v_denied := array[]::text[];
  else
    select coalesce(jsonb_object_agg(m.key, e.allowed), '{}'::jsonb) into v_modules
      from public.ls_module_registry_050 m
      cross join lateral (
        select coalesce(
          (select o.allowed
             from public.ls_role_permissions_053 o
            where o.role = v_role
              and o.module_key = m.key
              and o.action = 'view'),
          v_role = any(m.permission)
        ) as allowed
      ) e;
    select coalesce(array_agg(o.module_key order by o.module_key), array[]::text[]) into v_denied
      from public.ls_role_permissions_053 o
     where o.role = v_role
       and o.action = 'view'
       and o.allowed = false;
  end if;
  return jsonb_build_object('role', v_role, 'modules', v_modules, 'denied', to_jsonb(v_denied));
end;
$$;
revoke all on function public.ls_my_permissions_079() from public, anon;
grant execute on function public.ls_my_permissions_079() to authenticated, service_role;

commit;
