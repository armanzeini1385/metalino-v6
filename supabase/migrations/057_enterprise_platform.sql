-- 057: platform-level enterprise settings (dual UI, landing builder, order pipeline)
-- plus per-feature controls for the super_admin control center.
-- Impact: additive only. Creates two tables, one version-capture trigger that
-- reuses ls_settings_versions_051, five RPCs, and registers eight new module keys.
-- No existing table, policy, or function is altered. Public clients can read only
-- the three non-sensitive configuration keys; writes are super_admin-only and audited.
-- Rollback: 057_enterprise_platform_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_platform_settings_057 (
  key text primary key check (key ~ '^[a-z0-9_]+(\.[a-z0-9_]+)*$'),
  value jsonb not null check (jsonb_typeof(value) in ('object', 'array')),
  updated_by uuid references public.ls_profiles(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp()
);

comment on table public.ls_platform_settings_057 is
  'Versioned platform configuration: UI mode, landing builder config, order pipeline steps. Writes only through super_admin RPCs.';

insert into public.ls_platform_settings_057(key, value) values
  ('ui.mode', '{"mode":"original"}'::jsonb),
  ('pipeline.steps', jsonb_build_object('steps', jsonb_build_array(
    jsonb_build_object('key','placed','label','ثبت سفارش','maps_to','pending','enabled',true,'internal',false),
    jsonb_build_object('key','credit','label','بررسی اعتبار خریدار','maps_to','pending','enabled',true,'internal',true),
    jsonb_build_object('key','confirmed','label','تأیید سفارش','maps_to','confirmed','enabled',true,'internal',false),
    jsonb_build_object('key','assigned','label','تخصیص فروشنده','maps_to','confirmed','enabled',true,'internal',true),
    jsonb_build_object('key','qc_start','label','شروع کنترل کیفی','maps_to','quality_check','enabled',true,'internal',false),
    jsonb_build_object('key','qc_done','label','تأیید کیفیت','maps_to','quality_check','enabled',true,'internal',false),
    jsonb_build_object('key','staging','label','آماده‌سازی بارگیری','maps_to','loading','enabled',true,'internal',false),
    jsonb_build_object('key','loading','label','بارگیری محموله','maps_to','loading','enabled',true,'internal',false),
    jsonb_build_object('key','waybill','label','صدور بارنامه','maps_to','loading','enabled',true,'internal',true),
    jsonb_build_object('key','left_warehouse','label','خروج از انبار','maps_to','shipped','enabled',true,'internal',true),
    jsonb_build_object('key','on_road','label','حمل جاده‌ای','maps_to','shipped','enabled',true,'internal',false),
    jsonb_build_object('key','arrived','label','رسیدن به مقصد','maps_to','shipped','enabled',true,'internal',true),
    jsonb_build_object('key','delivered','label','تحویل محموله','maps_to','delivered','enabled',true,'internal',false),
    jsonb_build_object('key','receipt','label','تأیید دریافت','maps_to','delivered','enabled',true,'internal',false),
    jsonb_build_object('key','settlement','label','تسویه مالی','maps_to','delivered','enabled',true,'internal',true),
    jsonb_build_object('key','archive','label','بایگانی پرونده','maps_to','delivered','enabled',true,'internal',true)
  ))),
  ('landing.config', jsonb_build_object(
    'template','industrial',
    'hero','split',
    'sections', jsonb_build_array(
      jsonb_build_object('id','intro','enabled',true,'order',1,'title','بازار فولاد، شفاف و قابل پیگیری','body','قیمت، موجودی و استعلام را در یک محیط یکپارچه ببینید.'),
      jsonb_build_object('id','categories','enabled',true,'order',2,'title','دسته‌بندی محصولات','body','میلگرد، تیرآهن، ورق، لوله و پروفیل از فروشندگان تأییدشده.'),
      jsonb_build_object('id','trust','enabled',true,'order',3,'title','کنترل کیفیت و مدارک','body','هر سفارش مسیر کیفیت، بارگیری و تحویل را با سابقه وضعیت طی می‌کند.'),
      jsonb_build_object('id','estimate','enabled',true,'order',4,'title','برآورد و استعلام پروژه','body','فهرست اقلام موردنیاز پروژه را بسازید و برای فروشندگان بفرستید.'),
      jsonb_build_object('id','vendors','enabled',false,'order',5,'title','شبکه فروشندگان','body','فروشندگان تأییدشده با موجودی و قیمت به‌روز.'),
      jsonb_build_object('id','cta','enabled',true,'order',6,'title','همین حالا استعلام بگیرید','body','ثبت درخواست قیمت رایگان است و شما را به خرید متعهد نمی‌کند.')
    )
  ))
on conflict (key) do nothing;

create or replace function public.ls_validate_platform_value_057(p_key text, p_value jsonb)
returns void
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_item jsonb;
  v_item_key text;
  v_seen text[] := '{}';
begin
  if p_key = 'ui.mode' then
    if coalesce(p_value->>'mode','') not in ('original','alternative') then
      raise exception 'Invalid UI mode';
    end if;
    return;
  end if;

  if p_key = 'pipeline.steps' then
    if coalesce(jsonb_typeof(p_value->'steps'),'null') <> 'array' then
      raise exception 'Pipeline steps must be an array';
    end if;
    if jsonb_array_length(p_value->'steps') not between 4 and 16 then
      raise exception 'Pipeline requires between 4 and 16 steps';
    end if;
    for v_item in select value from jsonb_array_elements(p_value->'steps') loop
      v_item_key := v_item->>'key';
      if v_item_key !~ '^[a-z0-9_]{2,32}$' then
        raise exception 'Invalid pipeline step key: %', coalesce(v_item_key,'null');
      end if;
      if v_item_key = any(v_seen) then
        raise exception 'Duplicate pipeline step key: %', v_item_key;
      end if;
      v_seen := v_seen || v_item_key;
      if coalesce(length(btrim(v_item->>'label')),0) not between 2 and 60 then
        raise exception 'Invalid pipeline step label for %', v_item_key;
      end if;
      if coalesce(v_item->>'maps_to','') not in ('pending','confirmed','quality_check','loading','shipped','delivered','cancelled') then
        raise exception 'Invalid pipeline target status for %', v_item_key;
      end if;
      if coalesce(jsonb_typeof(v_item->'enabled'),'boolean') not in ('boolean','null') then
        raise exception 'Pipeline enabled must be boolean for %', v_item_key;
      end if;
    end loop;
    return;
  end if;

  if p_key = 'landing.config' then
    if coalesce(p_value->>'template','') not in ('industrial','marketplace','premium','interactive','minimal','product') then
      raise exception 'Invalid landing template';
    end if;
    if coalesce(p_value->>'hero','split') not in ('split','image','slider','minimal','product','video') then
      raise exception 'Invalid landing hero variant';
    end if;
    if coalesce(jsonb_typeof(p_value->'sections'),'null') <> 'array' then
      raise exception 'Landing sections must be an array';
    end if;
    if jsonb_array_length(p_value->'sections') not between 1 and 20 then
      raise exception 'Landing requires between 1 and 20 sections';
    end if;
    for v_item in select value from jsonb_array_elements(p_value->'sections') loop
      v_item_key := v_item->>'id';
      if v_item_key !~ '^[a-z0-9_]{2,32}$' then
        raise exception 'Invalid landing section id: %', coalesce(v_item_key,'null');
      end if;
      if v_item_key = any(v_seen) then
        raise exception 'Duplicate landing section id: %', v_item_key;
      end if;
      v_seen := v_seen || v_item_key;
      if coalesce(length(btrim(v_item->>'title')),0) not between 2 and 160 then
        raise exception 'Invalid landing section title for %', v_item_key;
      end if;
      if length(coalesce(v_item->>'body','')) > 600 then
        raise exception 'Landing section body too long for %', v_item_key;
      end if;
      if coalesce(jsonb_typeof(v_item->'enabled'),'null') <> 'boolean' then
        raise exception 'Landing section enabled must be boolean for %', v_item_key;
      end if;
      if coalesce(jsonb_typeof(v_item->'order'),'null') <> 'number' then
        raise exception 'Landing section order must be numeric for %', v_item_key;
      end if;
    end loop;
    return;
  end if;

  raise exception 'Unknown platform setting key: %', p_key;
end;
$$;
revoke all on function public.ls_validate_platform_value_057(text, jsonb) from public, anon, authenticated, service_role;

create or replace function public.ls_capture_platform_version_057()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_version int;
  v_action text;
begin
  if to_regclass('public.ls_settings_versions_051') is null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('ls_settings_versions_051'));
  select coalesce(max(version), 0) + 1 into v_version
  from public.ls_settings_versions_051
  where setting_key = new.key;
  v_action := case
    when tg_op = 'INSERT' then 'seed'
    when current_setting('ls057.restore', true) = '1' then 'restore'
    else 'save'
  end;
  insert into public.ls_settings_versions_051
    (setting_key, version, snapshot, action, actor_id)
  values (new.key, v_version, jsonb_build_object('value', new.value), v_action, new.updated_by);
  return new;
end;
$$;
revoke all on function public.ls_capture_platform_version_057() from public, anon, authenticated, service_role;

drop trigger if exists ls_capture_platform_version_057 on public.ls_platform_settings_057;
create trigger ls_capture_platform_version_057
after insert or update on public.ls_platform_settings_057
for each row execute function public.ls_capture_platform_version_057();

-- record the initial state of settings seeded before the trigger existed
do $$
begin
  if to_regclass('public.ls_settings_versions_051') is not null then
    insert into public.ls_settings_versions_051(setting_key, version, snapshot, action)
    select s.key, 1, jsonb_build_object('value', s.value), 'seed'
    from public.ls_platform_settings_057 s
    where not exists (
      select 1 from public.ls_settings_versions_051 v where v.setting_key = s.key
    );
  end if;
end $$;

create or replace function public.ls_save_platform_setting_057(
  p_key text,
  p_value jsonb,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_previous jsonb;
  v_current timestamptz;
  v_value jsonb;
  v_updated timestamptz;
begin
  if v_actor is null or not exists (
    select 1 from public.ls_profiles where id = v_actor and role::text = 'super_admin'
  ) then
    raise exception 'Super administrator access required';
  end if;
  if p_key is null or p_key !~ '^[a-z0-9_]+(\.[a-z0-9_]+)*$' then
    raise exception 'Invalid platform setting key';
  end if;
  perform public.ls_validate_platform_value_057(p_key, p_value);

  select value, updated_at into v_previous, v_current
  from public.ls_platform_settings_057 where key = p_key;

  if p_expected_updated_at is not null
    and (v_current is null or v_current <> p_expected_updated_at) then
    raise exception 'Platform setting changed concurrently';
  end if;

  insert into public.ls_platform_settings_057 as s (key, value, updated_by, updated_at)
  values (p_key, p_value, v_actor, clock_timestamp())
  on conflict (key) do update set
    value = excluded.value,
    updated_by = excluded.updated_by,
    updated_at = excluded.updated_at
  returning s.value, s.updated_at into v_value, v_updated;

  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'platform.setting.saved', 'platform_setting', null,
    jsonb_build_object('key', p_key, 'previous', v_previous));

  return jsonb_build_object('key', p_key, 'value', v_value, 'updated_at', v_updated);
end;
$$;
revoke all on function public.ls_save_platform_setting_057(text, jsonb, timestamptz) from public, anon;
grant execute on function public.ls_save_platform_setting_057(text, jsonb, timestamptz) to authenticated;

create or replace function public.ls_restore_platform_setting_057(p_version_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_version public.ls_settings_versions_051%rowtype;
  v_value jsonb;
  v_previous jsonb;
begin
  if v_actor is null or not exists (
    select 1 from public.ls_profiles where id = v_actor and role::text = 'super_admin'
  ) then
    raise exception 'Super administrator access required';
  end if;
  select * into v_version from public.ls_settings_versions_051 where id = p_version_id;
  if not found then
    raise exception 'Settings version not found';
  end if;
  if not exists (select 1 from public.ls_platform_settings_057 where key = v_version.setting_key) then
    raise exception 'Settings version does not belong to a platform setting';
  end if;
  v_value := v_version.snapshot->'value';
  perform public.ls_validate_platform_value_057(v_version.setting_key, v_value);

  select value into v_previous from public.ls_platform_settings_057 where key = v_version.setting_key;
  perform set_config('ls057.restore', '1', true);
  update public.ls_platform_settings_057
  set value = v_value, updated_by = v_actor, updated_at = clock_timestamp()
  where key = v_version.setting_key;

  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'platform.setting.restored', 'platform_setting', null,
    jsonb_build_object('key', v_version.setting_key, 'previous', v_previous,
      'restored_from_version', v_version.version, 'restored_version_id', v_version.id));

  return jsonb_build_object('key', v_version.setting_key,
    'restored_from_version', v_version.version, 'value', v_value);
end;
$$;
revoke all on function public.ls_restore_platform_setting_057(bigint) from public, anon;
grant execute on function public.ls_restore_platform_setting_057(bigint) to authenticated;

create or replace function public.ls_list_platform_settings_057()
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
    'key', key, 'value', value, 'updated_by', updated_by, 'updated_at', updated_at
  ) order by key), '[]'::jsonb)
  into v_result
  from public.ls_platform_settings_057;
  return v_result;
end;
$$;
revoke all on function public.ls_list_platform_settings_057() from public, anon;
grant execute on function public.ls_list_platform_settings_057() to authenticated;

create or replace function public.ls_public_platform_057()
returns jsonb
language sql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  from public.ls_platform_settings_057
  where key in ('ui.mode', 'pipeline.steps', 'landing.config');
$$;
revoke all on function public.ls_public_platform_057() from public;
grant execute on function public.ls_public_platform_057() to anon, authenticated, service_role;

create table if not exists public.ls_feature_controls_057 (
  feature_key text primary key check (feature_key ~ '^[a-z0-9_]{3,40}$'),
  enabled boolean not null default true,
  access_level text not null default 'roles' check (access_level in ('public','authenticated','roles')),
  allowed_roles text[] not null default array['admin','super_admin']::text[],
  responsible_unit text check (responsible_unit is null or length(btrim(responsible_unit)) between 2 and 120),
  mobile_enabled boolean not null default true,
  desktop_enabled boolean not null default true,
  updated_by uuid references public.ls_profiles(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp()
);

comment on table public.ls_feature_controls_057 is
  'Per-feature switches for section 37: enable/disable, access level, allowed roles, responsible unit, mobile/desktop.';

insert into public.ls_feature_controls_057
  (feature_key, enabled, access_level, allowed_roles, responsible_unit)
values
  ('dual_ui', true, 'roles', array['admin','super_admin'], 'دفتر فنی و تجربه کاربر'),
  ('landing_builder', true, 'roles', array['admin','super_admin'], 'بازاریابی'),
  ('org_structure', true, 'roles', array['admin','super_admin'], 'منابع انسانی'),
  ('workforce_planning', true, 'roles', array['admin','super_admin'], 'منابع انسانی'),
  ('kpi', true, 'roles', array['admin','super_admin'], 'برنامه‌ریزی و عملکرد'),
  ('legal', true, 'roles', array['admin','super_admin'], 'حقوقی و انطباق'),
  ('promotions', true, 'roles', array['admin','super_admin'], 'فروش و بازاریابی'),
  ('pipeline', true, 'authenticated', array[]::text[], 'عملیات سفارش')
on conflict (feature_key) do nothing;

create or replace function public.ls_list_features_057()
returns jsonb
language sql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'feature_key', feature_key,
    'enabled', enabled,
    'access_level', access_level,
    'allowed_roles', allowed_roles,
    'responsible_unit', responsible_unit,
    'mobile_enabled', mobile_enabled,
    'desktop_enabled', desktop_enabled,
    'updated_at', updated_at
  ) order by feature_key), '[]'::jsonb)
  from public.ls_feature_controls_057;
$$;
revoke all on function public.ls_list_features_057() from public, anon;
grant execute on function public.ls_list_features_057() to authenticated, service_role;

create or replace function public.ls_set_feature_control_057(
  p_feature_key text,
  p_enabled boolean,
  p_access_level text,
  p_allowed_roles text[],
  p_responsible_unit text,
  p_mobile_enabled boolean,
  p_desktop_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_previous jsonb;
  v_roles text[] := p_allowed_roles;
  v_row public.ls_feature_controls_057%rowtype;
  v_invalid text;
begin
  if v_actor is null or not exists (
    select 1 from public.ls_profiles where id = v_actor and role::text = 'super_admin'
  ) then
    raise exception 'Super administrator access required';
  end if;
  if not exists (select 1 from public.ls_feature_controls_057 where feature_key = p_feature_key) then
    raise exception 'Unknown feature: %', p_feature_key;
  end if;
  if p_access_level not in ('public','authenticated','roles') then
    raise exception 'Invalid access level';
  end if;
  if p_access_level = 'roles' then
    v_roles := coalesce(v_roles, array[]::text[]);
    if cardinality(v_roles) = 0 then
      raise exception 'Role-based access requires at least one role';
    end if;
    select r into v_invalid from unnest(v_roles) r
    where r not in ('customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin')
    limit 1;
    if v_invalid is not null then
      raise exception 'Invalid role: %', v_invalid;
    end if;
  else
    v_roles := array[]::text[];
  end if;

  select to_jsonb(f) into v_previous from public.ls_feature_controls_057 f where feature_key = p_feature_key;

  update public.ls_feature_controls_057
  set enabled = p_enabled,
      access_level = p_access_level,
      allowed_roles = v_roles,
      responsible_unit = nullif(btrim(coalesce(p_responsible_unit,'')),''),
      mobile_enabled = p_mobile_enabled,
      desktop_enabled = p_desktop_enabled,
      updated_by = v_actor,
      updated_at = clock_timestamp()
  where feature_key = p_feature_key
  returning * into v_row;

  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'feature.control.updated', 'feature_control', null,
    jsonb_build_object('feature_key', p_feature_key, 'previous', v_previous,
      'enabled', v_row.enabled, 'access_level', v_row.access_level));

  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_set_feature_control_057(text, boolean, text, text[], text, boolean, boolean) from public, anon;
grant execute on function public.ls_set_feature_control_057(text, boolean, text, text[], text, boolean, boolean) to authenticated;

alter table public.ls_platform_settings_057 enable row level security;
revoke all on public.ls_platform_settings_057 from public, anon, authenticated;
grant select on public.ls_platform_settings_057 to anon, authenticated;

drop policy if exists ls_platform_public_read_057 on public.ls_platform_settings_057;
create policy ls_platform_public_read_057 on public.ls_platform_settings_057
  for select to anon, authenticated
  using (key in ('ui.mode','pipeline.steps','landing.config'));

drop policy if exists ls_platform_admin_read_057 on public.ls_platform_settings_057;
create policy ls_platform_admin_read_057 on public.ls_platform_settings_057
  for select to authenticated
  using (public.ls_is_admin());

alter table public.ls_feature_controls_057 enable row level security;
revoke all on public.ls_feature_controls_057 from public, anon, authenticated;
grant select on public.ls_feature_controls_057 to authenticated;

drop policy if exists ls_feature_controls_read_057 on public.ls_feature_controls_057;
create policy ls_feature_controls_read_057 on public.ls_feature_controls_057
  for select to authenticated using (true);

insert into public.ls_module_registry_050
  (key,title,route,permission,flag_key,phase,status,sort_order,icon,parent,description)
values
  ('control.dual_ui','رابط دوگانه','control',array['admin','super_admin'],null,2,'live',210,'palette','control.center','انتخاب رابط اصلی یا جایگزین با تنظیمات مستقل و پیش‌نمایش'),
  ('control.landing','سازنده صفحه فرود','landing',array['admin','super_admin'],null,6,'live',211,'layout-template','control.center','قالب، بخش‌ها و تنظیمات صفحه فرود'),
  ('hr.org','ساختار سازمانی',null,array['admin','super_admin'],null,3,'live',212,'network',null,'چارت تعاملی واحدها، سمت‌ها و سرپرست'),
  ('hr.workforce','برنامه‌ریزی نیروی انسانی',null,array['admin','super_admin'],null,3,'live',213,'user-plus',null,'برنامه جذب و برآورد ظرفیت با کنترل حجم و بودجه'),
  ('bi.kpi','مدیریت شاخص و عملکرد',null,array['admin','super_admin'],null,6,'live',214,'target',null,'شاخص واحدها، وزن، هدف و گزارش دوره‌ای از داده واقعی'),
  ('legal.repository','مخزن حقوقی و انطباق',null,array['admin','super_admin'],null,2,'live',215,'scale',null,'اسناد حقوقی نسخه‌دار با تأیید انسانی'),
  ('marketing.promotions','تخفیف و کمپین فروش',null,array['admin','super_admin'],null,6,'live',216,'tag',null,'کد تخفیف، محدودیت‌ها و کنترل حاشیه سود'),
  ('core.order_pipeline','خط لوله متحرک سفارش','orders',array['customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin'],null,1,'live',217,'git-branch',null,'۱۶ مرحله قابل تنظیم متصل به وضعیت واقعی سفارش')
on conflict (key) do nothing;

commit;
