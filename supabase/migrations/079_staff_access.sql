-- 079: staff access (role + staff_code) and per-user capability map.
-- Additive only: one admin RPC to assign a role/staff code, and one RPC that
-- exposes the effective view permission of the caller so menus can follow the
-- RBAC matrix. No table, row or existing function is modified.
-- Rollback: 079_staff_access_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create or replace function public.ls_admin_staff_save_079(
  p_user uuid,
  p_role text,
  p_staff_code text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor_role text;
  v_target public.ls_profiles%rowtype;
  v_code text := nullif(btrim(coalesce(p_staff_code, '')), '');
  v_team constant text[] := array[
    'marketer','sales_agent','sales_manager','finance_agent',
    'warehouse_agent','office_agent','tech_manager','tech_support'
  ];
  v_roles constant text[] := array[
    'customer','vendor_owner','vendor_staff','operations','support','qc',
    'admin','super_admin','marketer','sales_agent','sales_manager',
    'finance_agent','warehouse_agent','office_agent','tech_manager','tech_support'
  ];
begin
  if auth.uid() is null then
    raise exception 'برای این عملیات باید وارد حساب شوید.' using errcode = '42501';
  end if;
  select role::text into v_actor_role from public.ls_profiles where id = auth.uid();
  if v_actor_role is null or v_actor_role not in ('admin', 'super_admin') then
    raise exception 'دسترسی مدیریت کاربران برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  select * into v_target from public.ls_profiles where id = p_user for update;
  if not found then
    raise exception 'حساب کاربری یافت نشد.';
  end if;
  if p_role is null or not (p_role = any(v_roles)) then
    raise exception 'نقش انتخاب‌شده معتبر نیست.';
  end if;
  if v_target.id = auth.uid() and p_role <> v_target.role::text then
    raise exception 'تغییر نقش حساب خودتان مجاز نیست.';
  end if;
  if v_actor_role <> 'super_admin' then
    if p_role in ('admin', 'super_admin') or v_target.role::text in ('admin', 'super_admin') then
      raise exception 'تعیین یا تغییر نقش مدیریتی فقط با مدیر ارشد ممکن است.';
    end if;
  end if;
  if v_code is not null and v_code !~ '^[0-9]{4}$' then
    raise exception 'کد کارشناس باید دقیقاً چهار رقم باشد.';
  end if;
  if p_role = any(v_team) and v_code is null then
    raise exception 'برای نقش‌های تیمی ثبت کد کارشناس چهاررقمی الزامی است.';
  end if;
  begin
    update public.ls_profiles
       set role = p_role::public.ls_role,
           staff_code = v_code
     where id = p_user;
  exception when unique_violation then
    raise exception 'این کد کارشناس قبلاً برای حساب دیگری ثبت شده است.';
  end;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(), 'admin.staff_save', 'profile', p_user,
    jsonb_build_object(
      'role_before', v_target.role::text,
      'role_after', p_role,
      'staff_code_before', v_target.staff_code,
      'staff_code_after', v_code
    )
  );
  return jsonb_build_object(
    'id', p_user,
    'role', p_role,
    'staff_code', v_code,
    'role_before', v_target.role::text,
    'staff_code_before', v_target.staff_code
  );
end;
$$;
revoke all on function public.ls_admin_staff_save_079(uuid, text, text) from public, anon;
grant execute on function public.ls_admin_staff_save_079(uuid, text, text) to authenticated, service_role;

-- Effective 'view' permission for every registry module for the caller role.
-- A super admin sees everything, matching ls_has_permission_053.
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
begin
  if auth.uid() is null then
    return jsonb_build_object('role', null, 'modules', '{}'::jsonb);
  end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null then
    return jsonb_build_object('role', null, 'modules', '{}'::jsonb);
  end if;
  if v_role = 'super_admin' then
    select coalesce(jsonb_object_agg(m.key, true), '{}'::jsonb) into v_modules
      from public.ls_module_registry_050 m;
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
  end if;
  return jsonb_build_object('role', v_role, 'modules', v_modules);
end;
$$;
revoke all on function public.ls_my_permissions_079() from public, anon;
grant execute on function public.ls_my_permissions_079() to authenticated, service_role;

commit;
