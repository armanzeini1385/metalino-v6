-- 077: METALINO team roles, RBAC wiring and CRM sales access.
-- Depends on 076 (enum values). Additive: no table or row is deleted, no
-- existing CRM lead is modified. Replaced functions keep their contracts.
-- Rollback: 077_team_roles_ROLLBACK.sql (restores 053 role lists and 060 gates;
-- extra enum values and staff_code remain, which is harmless).
begin;
set local search_path = pg_catalog, public, pg_temp;

-- Salesperson code used in pre-invoice numbers (e.g. 0612).
alter table public.ls_profiles
  add column if not exists staff_code text
  check (staff_code is null or staff_code ~ '^[0-9]{4}$');

create unique index if not exists ls_profiles_staff_code_077_uq
  on public.ls_profiles (staff_code) where staff_code is not null;

-- 053 enumerated roles; widen both the table constraint and the RPC contracts.
alter table public.ls_role_permissions_053
  drop constraint if exists ls_role_permissions_053_role_check;
alter table public.ls_role_permissions_053
  add constraint ls_role_permissions_053_role_check check (role in (
    'customer','vendor_owner','vendor_staff','operations','support','qc',
    'admin','super_admin',
    'marketer','sales_agent','sales_manager','finance_agent','warehouse_agent',
    'office_agent','tech_manager','tech_support'
  ));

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
    'roles', jsonb_build_array(
      'customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin',
      'marketer','sales_agent','sales_manager','finance_agent','warehouse_agent','office_agent',
      'tech_manager','tech_support'
    ),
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
  if p_role not in (
    'customer','vendor_owner','vendor_staff','operations','support','qc','admin',
    'marketer','sales_agent','sales_manager','finance_agent','warehouse_agent',
    'office_agent','tech_manager','tech_support'
  ) then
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

-- Module registry: pre-invoices belong to the sales group.
insert into public.ls_module_registry_050
  (key, title, route, permission, flag_key, phase, status, sort_order, icon, parent, description)
values
  ('sales.preinvoice', 'پیش‌فاکتور فروش', 'preinvoice',
   array['marketer','sales_agent','sales_manager','finance_agent','office_agent','admin','super_admin'],
   null, 3, 'beta', 103, 'file-text', 'sales.crm',
   'ثبت، شماره‌گذاری، ارسال و پیگیری وضعیت پرداخت پیش‌فاکتور')
on conflict (key) do update set
  title = excluded.title,
  route = excluded.route,
  permission = excluded.permission,
  status = excluded.status,
  icon = excluded.icon,
  parent = excluded.parent,
  description = excluded.description,
  updated_at = clock_timestamp();

-- Seed the matrix where team roles deviate from the registry baseline.
-- do nothing preserves any choice the owner already made in the panel.
insert into public.ls_role_permissions_053 (role, module_key, action, allowed)
values
  ('marketer','sales.crm','view',true),
  ('marketer','sales.crm','create',true),
  ('marketer','sales.crm','edit',true),
  ('sales_agent','sales.crm','view',true),
  ('sales_agent','sales.crm','create',true),
  ('sales_agent','sales.crm','edit',true),
  ('sales_manager','sales.crm','view',true),
  ('sales_manager','sales.crm','create',true),
  ('sales_manager','sales.crm','edit',true),
  ('sales_manager','sales.crm','approve',true),
  ('sales_manager','sales.crm','export',true),
  ('operations','sales.crm','view',true),
  ('operations','sales.crm','create',true),
  ('operations','sales.crm','edit',true),
  ('support','sales.crm','view',true),
  ('marketer','sales.preinvoice','view',true),
  ('sales_agent','sales.preinvoice','view',true),
  ('sales_agent','sales.preinvoice','create',true),
  ('sales_agent','sales.preinvoice','edit',true),
  ('sales_manager','sales.preinvoice','view',true),
  ('sales_manager','sales.preinvoice','create',true),
  ('sales_manager','sales.preinvoice','edit',true),
  ('sales_manager','sales.preinvoice','approve',true),
  ('sales_manager','sales.preinvoice','export',true),
  ('finance_agent','sales.preinvoice','view',true),
  ('finance_agent','sales.preinvoice','approve',true),
  ('office_agent','sales.preinvoice','view',true),
  ('marketer','core.market','view',true),
  ('sales_agent','core.market','view',true),
  ('sales_manager','core.market','view',true),
  ('finance_agent','core.market','view',true),
  ('warehouse_agent','core.market','view',true),
  ('office_agent','core.market','view',true),
  ('tech_manager','core.market','view',true),
  ('tech_support','core.market','view',true),
  ('marketer','core.rfq','view',true),
  ('sales_agent','core.rfq','view',true),
  ('sales_manager','core.rfq','view',true),
  ('finance_agent','core.rfq','view',true),
  ('office_agent','core.rfq','view',true),
  ('marketer','core.orders','view',true),
  ('sales_agent','core.orders','view',true),
  ('sales_manager','core.orders','view',true),
  ('finance_agent','core.orders','view',true),
  ('warehouse_agent','core.orders','view',true),
  ('office_agent','core.orders','view',true),
  ('tech_manager','core.orders','view',true),
  ('tech_support','core.orders','view',true),
  ('marketer','core.ai_gateway','view',true),
  ('sales_agent','core.ai_gateway','view',true),
  ('sales_manager','core.ai_gateway','view',true),
  ('finance_agent','core.ai_gateway','view',true),
  ('warehouse_agent','core.ai_gateway','view',true),
  ('office_agent','core.ai_gateway','view',true),
  ('tech_manager','core.ai_gateway','view',true),
  ('tech_support','core.ai_gateway','view',true),
  ('marketer','core.guide','view',true),
  ('sales_agent','core.guide','view',true),
  ('sales_manager','core.guide','view',true),
  ('finance_agent','core.guide','view',true),
  ('warehouse_agent','core.guide','view',true),
  ('office_agent','core.guide','view',true),
  ('tech_manager','core.guide','view',true),
  ('tech_support','core.guide','view',true),
  ('sales_agent','core.documents','view',true),
  ('sales_agent','core.documents','create',true),
  ('sales_manager','core.documents','view',true),
  ('finance_agent','core.documents','view',true),
  ('warehouse_agent','core.documents','view',true),
  ('warehouse_agent','core.documents','create',true),
  ('office_agent','core.documents','view',true),
  ('office_agent','core.documents','create',true),
  ('warehouse_agent','core.operations','view',true),
  ('office_agent','core.operations','view',true),
  ('finance_agent','core.finance','view',true),
  ('office_agent','core.finance','view',true)
on conflict (role, module_key, action) do nothing;

-- CRM actor: sales roles may enter the workspace; support stays read-only.
create or replace function public.ls_crm_actor_060()
returns text language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    raise exception 'برای این عملیات باید وارد حساب شوید.' using errcode = '42501';
  end if;
  select p.role::text into v_role from public.ls_profiles p where p.id = v_uid;
  if v_role is null or v_role not in (
    'admin','super_admin','operations','support',
    'marketer','sales_agent','sales_manager'
  ) then
    raise exception 'دسترسی مدیریت مشتریان برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  return v_role;
end $$;

revoke all on function public.ls_crm_actor_060() from public, anon, authenticated;

-- Owner candidates now include the sales team.
create or replace function public.ls_crm_staff_list_060()
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_rows jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'role', p.role::text) order by p.full_name), '[]'::jsonb)
    into v_rows
    from public.ls_profiles p
   where p.role::text in (
     'admin','super_admin','operations','support',
     'marketer','sales_agent','sales_manager'
   );
  return v_rows;
end $$;

revoke all on function public.ls_crm_staff_list_060() from public, anon;
grant execute on function public.ls_crm_staff_list_060() to authenticated;

-- List: marketers and sales agents only see what they own or created.
create or replace function public.ls_crm_leads_list_060(p_filters jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_uid uuid := auth.uid();
  v_stage text := nullif(trim(coalesce(p_filters->>'stage','')), '');
  v_q text := nullif(trim(coalesce(p_filters->>'q','')), '');
  v_owner boolean := coalesce(p_filters->>'owner','') = 'me';
  v_segment uuid := case when coalesce(p_filters->>'segment_id','') ~* '^[0-9a-f-]{36}$' then (p_filters->>'segment_id')::uuid else null end;
  v_limit integer := greatest(1, least(coalesce(nullif(p_filters->>'limit','')::integer, 100), 200));
  v_rule jsonb;
  v_rows jsonb;
begin
  if v_segment is not null then
    select s.rule into v_rule from public.ls_crm_segments_060 s where s.id = v_segment;
  end if;
  select jsonb_agg(row order by row->>'updated_at' desc) into v_rows from (
    select jsonb_build_object(
      'id', l.id, 'customer_id', l.customer_id, 'full_name', l.full_name, 'phone', l.phone, 'email', l.email,
      'country', l.country, 'city', l.city, 'activity_type', l.activity_type, 'business_type', l.business_type,
      'project_type', l.project_type, 'purchase_volume', l.purchase_volume,
      'needed_products', to_jsonb(l.needed_products), 'tonnage', l.tonnage, 'purchase_timing', l.purchase_timing,
      'delivery_location', l.delivery_location, 'budget', l.budget, 'cooperation_type', l.cooperation_type,
      'preferred_contact', l.preferred_contact, 'source', l.source, 'stage', l.stage, 'score', l.score,
      'owner_id', l.owner_id, 'owner_name', p.full_name, 'next_followup_at', l.next_followup_at,
      'last_contact_at', l.last_contact_at, 'created_at', l.created_at, 'updated_at', l.updated_at,
      'activity_count', (select count(*) from public.ls_crm_activities_060 a where a.lead_id = l.id),
      'last_activity_at', (select max(a.occurred_at) from public.ls_crm_activities_060 a where a.lead_id = l.id)
    ) as row
    from public.ls_crm_leads_060 l
    left join public.ls_profiles p on p.id = l.owner_id
    where (v_stage is null or l.stage = v_stage)
      and (v_q is null or l.full_name ilike '%' || v_q || '%' or l.phone like '%' || v_q || '%' or coalesce(l.city,'') ilike '%' || v_q || '%')
      and (not v_owner or l.owner_id = v_uid)
      and (v_role not in ('marketer','sales_agent') or coalesce(l.owner_id, l.created_by) = v_uid)
      and (v_segment is null or public.ls_crm_rule_matches_060(v_rule, l.stage, l.budget, l.tonnage, l.city, l.activity_type, l.score::integer, l.purchase_timing))
    order by l.updated_at desc
    limit v_limit
  ) t;
  return coalesce(v_rows, '[]'::jsonb);
end $$;

revoke all on function public.ls_crm_leads_list_060(jsonb) from public, anon;
grant execute on function public.ls_crm_leads_list_060(jsonb) to authenticated;

create or replace function public.ls_crm_lead_detail_060(p_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_lead public.ls_crm_leads_060;
begin
  select * into v_lead from public.ls_crm_leads_060 where id = p_id;
  if not found then
    raise exception 'سرنخ یافت نشد.' using errcode = 'P0002';
  end if;
  if v_role in ('marketer','sales_agent') and coalesce(v_lead.owner_id, v_lead.created_by) <> auth.uid() then
    raise exception 'این سرنخ به حساب شما تعلق ندارد.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'lead', to_jsonb(v_lead),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'outcome', a.outcome, 'note', a.note,
             'next_action_at', a.next_action_at, 'occurred_at', a.occurred_at, 'actor_name', pr.full_name) order by a.occurred_at desc)
        from (select * from public.ls_crm_activities_060 where lead_id = p_id order by occurred_at desc limit 50) a
        left join public.ls_profiles pr on pr.id = a.actor_id
    ), '[]'::jsonb),
    'custom_fields', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'key', f.field_key, 'label', f.label, 'type', f.field_type,
             'options', to_jsonb(f.options), 'required', f.required, 'active', f.active, 'sort_order', f.sort_order,
             'value', (select v.value from public.ls_crm_lead_values_060 v where v.lead_id = p_id and v.field_id = f.id))
             order by f.sort_order, f.label)
        from public.ls_crm_custom_fields_060 f
    ), '[]'::jsonb),
    'orders', case when v_lead.customer_id is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'order_number', o.order_number, 'status', o.status::text,
             'total_amount', o.total_amount, 'currency', o.currency, 'created_at', o.created_at) order by o.created_at desc)
        from (select * from public.ls_orders where customer_id = v_lead.customer_id order by created_at desc limit 20) o
    ), '[]'::jsonb) end,
    'customer_stats', case when v_lead.customer_id is null then null else (
      select jsonb_build_object(
        'order_count', (select count(*) from public.ls_orders o where o.customer_id = v_lead.customer_id),
        'lifetime_value', coalesce((select sum(o.total_amount) from public.ls_orders o where o.customer_id = v_lead.customer_id and o.status::text <> 'cancelled'), 0),
        'last_order_at', (select max(o.created_at) from public.ls_orders o where o.customer_id = v_lead.customer_id),
        'open_tickets', (select count(*) from public.ls_tickets t where t.customer_id = v_lead.customer_id and t.status not in ('resolved','closed'))
      )
    ) end
  );
end $$;

revoke all on function public.ls_crm_lead_detail_060(uuid) from public, anon;
grant execute on function public.ls_crm_lead_detail_060(uuid) to authenticated;

-- Save: ownership rules, duplicate phone rejection, sales manager transfer.
create or replace function public.ls_crm_lead_save_060(p_id uuid, p_payload jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_uid uuid := auth.uid();
  v_stage text := nullif(trim(coalesce(p_payload->>'stage','')), '');
  v_owner uuid := case when coalesce(p_payload->>'owner_id','') ~* '^[0-9a-f-]{36}$' then (p_payload->>'owner_id')::uuid else null end;
  v_can_reassign boolean := v_role in ('admin','super_admin','operations','sales_manager');
  v_lead public.ls_crm_leads_060;
  v_after jsonb;
  v_old_stage text;
  v_phone text;
begin
  if jsonb_typeof(p_payload) <> 'object' then
    raise exception 'اطلاعات ویرایش نامعتبر است.' using errcode = '22023';
  end if;
  select * into v_lead from public.ls_crm_leads_060 where id = p_id for update;
  if not found then
    raise exception 'سرنخ یافت نشد.' using errcode = 'P0002';
  end if;
  v_old_stage := v_lead.stage;
  if v_role in ('marketer','sales_agent') and coalesce(v_lead.owner_id, v_lead.created_by) <> v_uid then
    raise exception 'این سرنخ به حساب شما تعلق ندارد.' using errcode = '42501';
  end if;
  if v_stage is not null and v_stage not in ('new','contacted','qualified','proposal','negotiation','won','lost','archived') then
    raise exception 'مرحلهٔ قیف فروش نامعتبر است.' using errcode = '22023';
  end if;
  if v_role = 'support' and (v_stage is not null or v_owner is not null or p_payload ? 'lost_reason') then
    raise exception 'تغییر مرحله و مسئول سرنخ فقط برای مدیر فروش یا عملیات مجاز است.' using errcode = '42501';
  end if;
  if (p_payload ? 'owner_id') and not v_can_reassign then
    raise exception 'تغییر مسئول سرنخ فقط برای مدیر فروش یا عملیات مجاز است.' using errcode = '42501';
  end if;
  if v_owner is not null then
    if not exists (select 1 from public.ls_profiles p where p.id = v_owner and p.role::text in (
      'admin','super_admin','operations','support','marketer','sales_agent','sales_manager'
    )) then
      raise exception 'مسئول انتخابی باید از کارشناسان مجاز باشد.' using errcode = '22023';
    end if;
  end if;
  if v_stage = 'lost' and nullif(trim(coalesce(p_payload->>'lost_reason', v_lead.lost_reason, '')), '') is null then
    raise exception 'برای ثبت سرنخ از دست رفته، دلیل الزامی است.' using errcode = '22023';
  end if;
  v_phone := null;
  if p_payload ? 'phone' then
    v_phone := regexp_replace(translate(coalesce(p_payload->>'phone',''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9+]', '', 'g');
    if v_phone !~ '^\+?[0-9]{7,15}$' then
      raise exception 'شماره تماس نامعتبر است.' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.ls_crm_leads_060 l
       where l.id <> p_id
         and regexp_replace(l.phone, '[^0-9]', '', 'g') = regexp_replace(v_phone, '[^0-9]', '', 'g')
    ) then
      raise exception 'این شمارهٔ تماس قبلاً در سرنخ‌ها ثبت شده است.' using errcode = '23505';
    end if;
  end if;
  if p_payload ? 'email' and nullif(trim(coalesce(p_payload->>'email','')), '') is not null
     and (p_payload->>'email') !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'ایمیل نامعتبر است.' using errcode = '22023';
  end if;

  update public.ls_crm_leads_060 set
    full_name = coalesce(nullif(trim(coalesce(p_payload->>'full_name','')), ''), full_name),
    phone = coalesce(v_phone, phone),
    email = case when p_payload ? 'email' then nullif(lower(trim(coalesce(p_payload->>'email',''))), '') else email end,
    country = coalesce(nullif(trim(coalesce(p_payload->>'country','')), ''), country),
    city = case when p_payload ? 'city' then nullif(trim(coalesce(p_payload->>'city','')), '') else city end,
    activity_type = case when p_payload ? 'activity_type' then nullif(trim(coalesce(p_payload->>'activity_type','')), '') else activity_type end,
    business_type = case when p_payload ? 'business_type' then nullif(trim(coalesce(p_payload->>'business_type','')), '') else business_type end,
    project_type = case when p_payload ? 'project_type' then nullif(trim(coalesce(p_payload->>'project_type','')), '') else project_type end,
    purchase_volume = case when p_payload ? 'purchase_volume' then nullif(trim(coalesce(p_payload->>'purchase_volume','')), '') else purchase_volume end,
    needed_products = case when p_payload ? 'needed_products' then (
      select coalesce(array_agg(x), '{}'::text[])
        from jsonb_array_elements_text(case when jsonb_typeof(p_payload->'needed_products') = 'array' then p_payload->'needed_products' else '[]'::jsonb end) t(x)
       where char_length(trim(x)) between 1 and 80
    ) else needed_products end,
    tonnage = case when p_payload ? 'tonnage' then (
      case when coalesce(p_payload->>'tonnage','') ~ '^[0-9]{1,12}(\.[0-9]{1,3})?$' then (p_payload->>'tonnage')::numeric else null end
    ) else tonnage end,
    purchase_timing = case when p_payload ? 'purchase_timing' and (p_payload->>'purchase_timing') in ('immediate','1_month','3_months','6_months','unknown') then p_payload->>'purchase_timing' else purchase_timing end,
    delivery_location = case when p_payload ? 'delivery_location' then nullif(trim(coalesce(p_payload->>'delivery_location','')), '') else delivery_location end,
    budget = case when p_payload ? 'budget' then (
      case when coalesce(p_payload->>'budget','') ~ '^[0-9]{1,15}$' then (p_payload->>'budget')::numeric else null end
    ) else budget end,
    cooperation_type = case when p_payload ? 'cooperation_type' then nullif(trim(coalesce(p_payload->>'cooperation_type','')), '') else cooperation_type end,
    preferred_contact = case when p_payload ? 'preferred_contact' then (
      case when (p_payload->>'preferred_contact') in ('phone','whatsapp','email','sms','in_person') then p_payload->>'preferred_contact' else null end
    ) else preferred_contact end,
    stage = coalesce(v_stage, stage),
    owner_id = coalesce(v_owner, owner_id),
    lost_reason = case when p_payload ? 'lost_reason' then nullif(trim(coalesce(p_payload->>'lost_reason','')), '') else lost_reason end,
    notes = case when p_payload ? 'notes' then left(nullif(trim(coalesce(p_payload->>'notes','')), ''), 4000) else notes end,
    next_followup_at = case when p_payload ? 'next_followup_at' then (
      case when nullif(trim(coalesce(p_payload->>'next_followup_at','')), '') is null then null else (p_payload->>'next_followup_at')::timestamptz end
    ) else next_followup_at end,
    updated_at = now()
  where id = p_id;

  select to_jsonb(l) into v_after from public.ls_crm_leads_060 l where l.id = p_id;
  update public.ls_crm_leads_060 set score = public.ls_crm_score_060(v_after) where id = p_id;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'crm.lead.updated', 'crm_lead', p_id,
          jsonb_build_object('changed', (select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_object_keys(p_payload) k),
                             'stage_from', v_old_stage,
                             'stage_to', coalesce(v_stage, v_old_stage)));
  select to_jsonb(l) into v_after from public.ls_crm_leads_060 l where l.id = p_id;
  return jsonb_build_object('lead', v_after, 'score', (v_after->>'score')::smallint);
end $$;

revoke all on function public.ls_crm_lead_save_060(uuid,jsonb) from public, anon;
grant execute on function public.ls_crm_lead_save_060(uuid,jsonb) to authenticated;

-- Staff-created lead (marketer / sales agent / manager / operations).
create or replace function public.ls_crm_lead_create_077(p_payload jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_uid uuid := auth.uid();
  v_id uuid;
  v_name text;
  v_phone text;
  v_email text;
  v_owner uuid;
  v_budget numeric;
  v_score smallint;
  v_can_reassign boolean := v_role in ('admin','super_admin','operations','sales_manager');
begin
  if jsonb_typeof(p_payload) <> 'object' then
    raise exception 'اطلاعات سرنخ نامعتبر است.' using errcode = '22023';
  end if;
  v_name := trim(coalesce(p_payload->>'full_name',''));
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'نام مشتری باید بین ۲ تا ۱۲۰ نویسه باشد.' using errcode = '22023';
  end if;
  v_phone := regexp_replace(translate(coalesce(p_payload->>'phone',''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9+]', '', 'g');
  if v_phone !~ '^\+?[0-9]{7,15}$' then
    raise exception 'شمارهٔ تماس نامعتبر است.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.ls_crm_leads_060 l
     where regexp_replace(l.phone, '[^0-9]', '', 'g') = regexp_replace(v_phone, '[^0-9]', '', 'g')
  ) then
    raise exception 'این شمارهٔ تماس قبلاً در سرنخ‌ها ثبت شده است.' using errcode = '23505';
  end if;
  v_email := nullif(lower(trim(coalesce(p_payload->>'email',''))), '');
  if v_email is not null and v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'ایمیل نامعتبر است.' using errcode = '22023';
  end if;
  v_owner := v_uid;
  if p_payload ? 'owner_id' and nullif(trim(coalesce(p_payload->>'owner_id','')), '') is not null then
    if not v_can_reassign then
      raise exception 'تعیین مسئول برای سرنخ جدید فقط از طرف مدیر فروش یا عملیات مجاز است.' using errcode = '42501';
    end if;
    if coalesce(p_payload->>'owner_id','') !~* '^[0-9a-f-]{36}$' then
      raise exception 'شناسهٔ مسئول نامعتبر است.' using errcode = '22023';
    end if;
    v_owner := (p_payload->>'owner_id')::uuid;
    if not exists (select 1 from public.ls_profiles p where p.id = v_owner and p.role::text in (
      'admin','super_admin','operations','support','marketer','sales_agent','sales_manager'
    )) then
      raise exception 'مسئول انتخابی باید از کارشناسان مجاز باشد.' using errcode = '22023';
    end if;
  end if;
  v_budget := case when coalesce(p_payload->>'budget','') ~ '^[0-9]{1,15}$' then (p_payload->>'budget')::numeric else null end;
  v_score := public.ls_crm_score_060(p_payload);

  insert into public.ls_crm_leads_060
    (full_name, phone, email, city, project_type, budget, notes, source, stage, score, owner_id, created_by)
  values
    (v_name, v_phone, v_email, nullif(trim(coalesce(p_payload->>'city','')), ''),
     nullif(trim(coalesce(p_payload->>'project_type','')), ''), v_budget,
     left(nullif(trim(coalesce(p_payload->>'notes','')), ''), 4000),
     'manual', 'new', v_score, v_owner, v_uid)
  returning id into v_id;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'crm.lead.created', 'crm_lead', v_id,
          jsonb_build_object('source', 'manual', 'owner_id', v_owner, 'phone', v_phone));

  return jsonb_build_object(
    'id', v_id,
    'lead', (select to_jsonb(l) from public.ls_crm_leads_060 l where l.id = v_id)
  );
end $$;

revoke all on function public.ls_crm_lead_create_077(jsonb) from public, anon;
grant execute on function public.ls_crm_lead_create_077(jsonb) to authenticated;

-- Stats: own data for marketers and sales agents, full data for managers.
create or replace function public.ls_crm_stats_060()
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_uid uuid := auth.uid();
  v_result jsonb;
begin
  with scoped as (
    select l.* from public.ls_crm_leads_060 l
     where (v_role not in ('marketer','sales_agent') or coalesce(l.owner_id, l.created_by) = v_uid)
  )
  select jsonb_build_object(
    'total', count(*),
    'won', count(*) filter (where stage = 'won'),
    'lost', count(*) filter (where stage = 'lost'),
    'conversion_rate', case when count(*) filter (where stage in ('won','lost')) = 0 then null
       else round(100.0 * count(*) filter (where stage = 'won') / count(*) filter (where stage in ('won','lost')), 1) end,
    'avg_score', coalesce(round(avg(score)::numeric, 1), 0),
    'new_30d', count(*) filter (where created_at > now() - interval '30 days'),
    'followups_due', count(*) filter (where next_followup_at is not null and next_followup_at < now() + interval '1 day' and stage not in ('won','lost','archived')),
    'open_value', coalesce(sum(budget) filter (where stage in ('new','contacted','qualified','proposal','negotiation')), 0),
    'won_value', coalesce(sum(budget) filter (where stage = 'won'), 0),
    'by_stage', coalesce((select jsonb_object_agg(s.stage, s.c) from (select stage, count(*) c from scoped group by stage) s), '{}'::jsonb),
    'orders_linked', (select count(distinct o.id) from public.ls_orders o
                       join scoped l on l.customer_id = o.customer_id),
    'orders_value', coalesce((select sum(o.total_amount) from public.ls_orders o
                       join scoped l on l.customer_id = o.customer_id
                      where o.status::text <> 'cancelled'), 0)
  ) into v_result
  from scoped;
  return v_result;
end $$;

revoke all on function public.ls_crm_stats_060() from public, anon;
grant execute on function public.ls_crm_stats_060() to authenticated;

commit;
