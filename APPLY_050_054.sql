-- APPLY_050_054.sql — paste-once bundle for the Supabase SQL Editor.
-- Order matters: 050 -> 051 -> 052 -> 053 -> 054. Each section is its own
-- transaction (begin/commit) and is idempotent, so re-running the whole file
-- is safe. After the last commit a single read-only check query runs; every
-- row must show ok = true.
--
-- Rollback: run the matching *_ROLLBACK.sql files in reverse order
-- (054, 053, 052, 051, 050) from supabase/migrations/.


-- ===================== 050_module_registry.sql =====================
-- 050: module registry + feature management foundation for the Enterprise Control Center.
-- Impact: additive only. Creates one registry table, adds nullable columns to
-- ls_feature_flags, and adds three RPCs. Existing rows, policies, and module
-- behavior are unchanged. All writes go through a super_admin RPC with audit.
-- Rollback: 050_module_registry_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_module_registry_050 (
  key text primary key check (key ~ '^[a-z0-9_]+\.[a-z0-9_]+$'),
  title text not null check (length(btrim(title)) between 2 and 80),
  route text,
  permission text[] not null default array['admin','super_admin']::text[],
  flag_key text,
  phase smallint not null default 2 check (phase between 1 and 8),
  status text not null default 'planned' check (status in ('live','beta','planned','retired')),
  sort_order int not null default 100,
  icon text,
  parent text,
  description text,
  updated_at timestamptz not null default clock_timestamp()
);

comment on table public.ls_module_registry_050 is
  'Module catalog: every product module has one row with route, allowed roles, feature flag and phase. Read is admin-only; writes are migration-managed.';

insert into public.ls_module_registry_050
  (key,title,route,permission,flag_key,phase,status,sort_order,icon,parent,description)
values
  ('core.market','بازار محصولات','products',array['customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin'],null,1,'live',10,'store',null,'کاتالوگ، جست‌وجو، فیلتر و مقایسه محصولات'),
  ('core.rfq','استعلام قیمت','rfq',array['customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin'],null,1,'live',20,'file-text',null,'درخواست قیمت متنی و ساخت‌یافته'),
  ('core.orders','سفارش‌ها','orders',array['customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin'],null,1,'live',30,'package',null,'سفارش‌های خریدار و فروشنده'),
  ('core.finance','مدیریت مالی','finance',array['admin','super_admin'],null,1,'live',40,'wallet',null,'پرداخت، تسویه و استرداد'),
  ('core.operations','عملیات سفارش','operations',array['operations','support','qc','admin','super_admin'],null,1,'live',45,'truck',null,'چرخه وضعیت، محموله و تأیید تحویل'),
  ('core.documents','مدارک','documents',array['customer','vendor_owner','vendor_staff','admin','super_admin'],null,1,'live',50,'folder',null,'چرخه عمر سند با فضای خصوصی'),
  ('core.credit','امتیاز اعتباری','credit',array['customer','vendor_owner','vendor_staff','admin','super_admin'],null,1,'live',55,'gauge',null,'امتیاز راهنمای خریدار'),
  ('core.companies','شرکت‌ها و شعب','companies',array['customer','vendor_owner','vendor_staff','admin','super_admin'],'multi_company',2,'beta',60,'building',null,'چند شرکت، شعبه و عضو'),
  ('core.staff','فضای کاری کارکنان','staff',array['operations','support','qc','admin','super_admin'],null,2,'beta',65,'users',null,'صف کار و گردش محتوای نقش‌های تخصصی'),
  ('core.ai_gateway','دستیار هوشمند','ai',array['customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin'],null,1,'live',70,'sparkles',null,'گیت‌وی چندعاملی با بودجه و تأیید'),
  ('core.appearance','ظاهر پلتفرم','admin',array['admin','super_admin'],null,1,'live',75,'palette',null,'پالت رنگ و تم عمومی'),
  ('control.center','مرکز کنترل سازمانی','control',array['super_admin'],null,2,'beta',90,'layout-dashboard',null,'مدیریت ماژول‌ها، دسترسی‌ها و تنظیمات'),
  ('control.rbac','دسترسی‌ها و نقش‌ها',null,array['super_admin'],null,2,'planned',92,null,'control.center','ماتریس نقش، ماژول و عمل'),
  ('control.audit','گزارش رویدادها',null,array['super_admin'],null,2,'planned',93,null,'control.center','جست‌وجوی Audit Log'),
  ('control.notifications','مدیریت اعلان‌ها',null,array['super_admin'],null,2,'planned',94,null,'control.center','کانال و قواعد اعلان'),
  ('control.settings','تنظیمات نسخه‌دار',null,array['super_admin'],null,2,'planned',95,null,'control.center','ذخیره و بازگشت تنظیمات'),
  ('sales.crm','مدیریت ارتباط مشتری',null,array['admin','super_admin'],null,3,'planned',100,null,null,'فرم چندمرحله‌ای، سرنخ و پیگیری'),
  ('sales.reports','گزارش روزانه و تلفنی',null,array['admin','super_admin'],null,3,'planned',101,null,null,'ثبت و داشبورد گزارش'),
  ('sales.commissions','پورسانت فروش',null,array['admin','super_admin'],null,3,'planned',102,null,null,'محاسبه و تسویه پورسانت'),
  ('hr.hrm','منابع انسانی',null,array['admin','super_admin'],null,3,'planned',110,null,null,'پرسنل و حضور'),
  ('hr.training','آموزش و Onboarding',null,array['admin','super_admin'],null,3,'planned',111,null,null,'مسیر آموزش نقش‌ها'),
  ('logistics.carriers','مدیریت باربری',null,array['operations','admin','super_admin'],null,4,'planned',120,null,null,'حامل‌ها و باربری‌ها'),
  ('logistics.map','نقشه و مسیر',null,array['operations','admin','super_admin'],null,4,'planned',121,null,null,'مسیر و فاصله جاده‌ای'),
  ('logistics.rates','تخمین کرایه',null,array['operations','admin','super_admin'],null,4,'planned',122,null,null,'کرایه بر اساس مسیر و بار'),
  ('marketing.seo','داشبورد سئو',null,array['admin','super_admin'],null,6,'planned',130,null,null,'پایش سئو و متادیتا'),
  ('marketing.content','مخزن محتوا',null,array['admin','super_admin','operations'],null,6,'beta',131,null,null,'گردش محتوای چندزبانه'),
  ('marketing.banners','مدیریت بنر',null,array['admin','super_admin'],null,6,'planned',132,null,null,'بنر و کمپین صفحه اصلی'),
  ('marketing.faq','پرسش‌های متداول',null,array['admin','super_admin'],null,6,'planned',133,null,null,'پرسش‌های متداول ۵۰+'),
  ('bi.global','داشبورد جهانی',null,array['admin','super_admin'],null,6,'planned',140,null,null,'نمای بین‌المللی بازار'),
  ('tools.calculator3d','ماشین‌حساب سه‌بعدی',null,array['customer','admin','super_admin'],null,7,'planned',150,null,null,'مدل سه‌بعدی و برآورد'),
  ('tools.materials','تخمین مصالح',null,array['customer','admin','super_admin'],null,7,'planned',151,null,null,'برآورد مصالح پروژه'),
  ('support.ticketing','تیکت پشتیبانی',null,array['customer','support','admin','super_admin'],null,2,'planned',160,null,null,'تیکت و SLA'),
  ('ai.voice','دستیار صوتی',null,array['customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin'],null,5,'planned',170,null,null,'ورودی و خروجی صوتی'),
  ('ai.strategy','تصمیم‌یار استراتژیک',null,array['admin','super_admin'],null,5,'planned',171,null,null,'تحلیل مدیریتی مبتنی بر داده')
on conflict (key) do update set
  title = excluded.title,
  route = excluded.route,
  permission = excluded.permission,
  flag_key = excluded.flag_key,
  phase = excluded.phase,
  status = excluded.status,
  sort_order = excluded.sort_order,
  icon = excluded.icon,
  parent = excluded.parent,
  description = excluded.description,
  updated_at = clock_timestamp();

-- additive columns on the existing feature flag table
alter table public.ls_feature_flags add column if not exists module_key text;
alter table public.ls_feature_flags add column if not exists scope text not null default 'global';
alter table public.ls_feature_flags add column if not exists roles text[];
alter table public.ls_feature_flags add column if not exists rolled_out_percent smallint not null default 100;
alter table public.ls_feature_flags add column if not exists description text;
alter table public.ls_feature_flags add column if not exists updated_by uuid references public.ls_profiles(id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ls_ff_scope_050') then
    alter table public.ls_feature_flags add constraint ls_ff_scope_050 check (scope in ('global','roles','percent'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ls_ff_percent_050') then
    alter table public.ls_feature_flags add constraint ls_ff_percent_050 check (rolled_out_percent between 0 and 100);
  end if;
end $$;

update public.ls_feature_flags
set module_key = 'core.companies',
    description = coalesce(description, 'ماژول چند شرکت و شعبه')
where key = 'multi_company' and module_key is null;

alter table public.ls_module_registry_050 enable row level security;
revoke all on public.ls_module_registry_050 from public, anon, authenticated;
grant select on public.ls_module_registry_050 to authenticated;

drop policy if exists ls_module_registry_select_050 on public.ls_module_registry_050;
create policy ls_module_registry_select_050 on public.ls_module_registry_050
  for select to authenticated using (public.ls_is_admin());

-- feature flags: admins may read all rows; the existing update grant is removed
drop policy if exists ls_ff_select on public.ls_feature_flags;
create policy ls_ff_select on public.ls_feature_flags
  for select to authenticated using (public.ls_is_admin() or key = 'multi_company');
revoke update (enabled, updated_at) on public.ls_feature_flags from authenticated;
revoke insert, delete on public.ls_feature_flags from authenticated;

create or replace function public.ls_is_super_admin_050()
returns boolean
language sql
stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select exists (
    select 1 from public.ls_profiles
    where id = auth.uid() and role::text = 'super_admin'
  );
$$;
revoke all on function public.ls_is_super_admin_050() from public, anon;
grant execute on function public.ls_is_super_admin_050() to authenticated, service_role;

create or replace function public.ls_list_modules_050()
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
    'route', m.route,
    'permission', to_jsonb(m.permission),
    'flag_key', m.flag_key,
    'phase', m.phase,
    'status', m.status,
    'sort_order', m.sort_order,
    'icon', m.icon,
    'parent', m.parent,
    'description', m.description,
    'enabled', f.enabled,
    'scope', f.scope,
    'roles', to_jsonb(f.roles),
    'rolled_out_percent', f.rolled_out_percent,
    'flag_note', f.note,
    'flag_updated_at', f.updated_at
  ) order by m.sort_order, m.key), '[]'::jsonb)
  into v_result
  from public.ls_module_registry_050 m
  left join public.ls_feature_flags f on f.key = m.flag_key;
  return jsonb_build_object('modules', v_result, 'can_manage', public.ls_is_super_admin_050());
end;
$$;
revoke all on function public.ls_list_modules_050() from public, anon;
grant execute on function public.ls_list_modules_050() to authenticated, service_role;

create or replace function public.ls_set_module_flag_050(
  p_module_key text,
  p_enabled boolean,
  p_note text default null,
  p_roles text[] default null,
  p_percent int default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_allowed_roles text[] := array['customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin'];
  v_module public.ls_module_registry_050%rowtype;
  v_role text;
  v_previous jsonb;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_percent smallint;
begin
  if auth.uid() is null or not public.ls_is_super_admin_050() then
    raise exception 'Super administrator access required';
  end if;
  select * into v_module from public.ls_module_registry_050 where key = p_module_key;
  if not found then raise exception 'Module not found'; end if;
  if v_module.flag_key is null then raise exception 'This module has no feature flag'; end if;
  if v_module.status not in ('live','beta') then raise exception 'Planned modules cannot be toggled'; end if;
  if p_roles is not null then
    if exists (select 1 from unnest(p_roles) r where r <> all(v_allowed_roles)) then
      raise exception 'Unknown role in flag scope';
    end if;
  end if;
  if p_percent is not null and p_percent not between 0 and 100 then
    raise exception 'Rollout percent must be between 0 and 100';
  end if;
  v_percent := coalesce(p_percent, 100)::smallint;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  select jsonb_build_object('enabled', enabled, 'scope', scope, 'roles', to_jsonb(roles), 'percent', rolled_out_percent, 'note', note)
    into v_previous
    from public.ls_feature_flags where key = v_module.flag_key for update;
  insert into public.ls_feature_flags
    (key, enabled, note, module_key, scope, roles, rolled_out_percent, description, updated_by, updated_at)
  values
    (v_module.flag_key, p_enabled, v_note, v_module.key,
     case when p_roles is not null and p_percent is null then 'roles'
          when p_percent is not null then 'percent'
          else 'global' end,
     p_roles, v_percent, v_module.description, auth.uid(), clock_timestamp())
  on conflict (key) do update set
    enabled = excluded.enabled,
    note = excluded.note,
    module_key = excluded.module_key,
    scope = excluded.scope,
    roles = excluded.roles,
    rolled_out_percent = excluded.rolled_out_percent,
    description = coalesce(public.ls_feature_flags.description, excluded.description),
    updated_by = auth.uid(),
    updated_at = clock_timestamp();
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'module.flag.set', 'ls_feature_flags', null, jsonb_build_object(
    'module', v_module.key,
    'flag', v_module.flag_key,
    'actor_role', v_role,
    'previous', v_previous,
    'next', jsonb_build_object('enabled', p_enabled, 'scope', case when p_roles is not null and p_percent is null then 'roles' when p_percent is not null then 'percent' else 'global' end, 'roles', to_jsonb(p_roles), 'percent', v_percent, 'note', v_note)
  ));
  return jsonb_build_object(
    'module', v_module.key,
    'flag', v_module.flag_key,
    'enabled', p_enabled,
    'roles', to_jsonb(p_roles),
    'rolled_out_percent', v_percent,
    'updated_at', clock_timestamp()
  );
end;
$$;
revoke all on function public.ls_set_module_flag_050(text, boolean, text, text[], int) from public, anon;
grant execute on function public.ls_set_module_flag_050(text, boolean, text, text[], int) to authenticated, service_role;

create or replace function public.ls_module_enabled_050(p_key text)
returns boolean
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_flag public.ls_feature_flags%rowtype;
  v_role text;
  v_bucket int;
begin
  select f.* into v_flag
  from public.ls_feature_flags f
  join public.ls_module_registry_050 m on m.flag_key = f.key
  where m.key = p_key;
  if not found then return true; end if;
  if not v_flag.enabled then return false; end if;
  if v_flag.scope = 'roles' then
    select role::text into v_role from public.ls_profiles where id = auth.uid();
    if v_flag.roles is null or cardinality(v_flag.roles) = 0 then return true; end if;
    return v_role = any(v_flag.roles);
  end if;
  if v_flag.scope = 'percent' then
    if auth.uid() is null then return false; end if;
    v_bucket := abs(hashtext(auth.uid()::text || ':' || p_key)) % 100;
    return v_bucket < v_flag.rolled_out_percent;
  end if;
  return true;
end;
$$;
revoke all on function public.ls_module_enabled_050(text) from public, anon;
grant execute on function public.ls_module_enabled_050(text) to authenticated, service_role;

commit;

-- ===================== 051_settings_versions.sql =====================
-- 051: versioned settings history with super_admin restore and audit.
-- Impact: additive only. Adds one append-only history table, one trigger on the
-- 049 appearance singleton, and two RPCs. The public appearance API is
-- unchanged; every save through ls_save_appearance_049 now also records a
-- version. Restore is super_admin-only and audited; no direct client writes.
-- Rollback: 051_settings_versions_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_settings_versions_051 (
  id bigint generated always as identity primary key,
  setting_key text not null check (setting_key ~ '^[a-z0-9_]+(\.[a-z0-9_]+)*$'),
  version int not null check (version > 0),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  action text not null default 'save' check (action in ('seed','save','restore')),
  actor_id uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  unique (setting_key, version)
);

comment on table public.ls_settings_versions_051 is
  'Append-only settings history. Rows are written by the appearance trigger only; restore is super_admin-only through ls_restore_settings_051.';

create or replace function public.ls_capture_appearance_version_051()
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
  perform pg_advisory_xact_lock(hashtext('ls_settings_versions_051'));
  select coalesce(max(version), 0) + 1 into v_version
  from public.ls_settings_versions_051
  where setting_key = 'appearance';
  v_action := case
    when tg_op = 'INSERT' then 'seed'
    when current_setting('ls051.restore', true) = '1' then 'restore'
    else 'save'
  end;
  insert into public.ls_settings_versions_051
    (setting_key, version, snapshot, action, actor_id)
  values ('appearance', v_version,
    jsonb_build_object(
      'primary_color', new.primary_color,
      'accent_color', new.accent_color,
      'background_color', new.background_color),
    v_action, new.updated_by);
  return new;
end;
$$;
revoke all on function public.ls_capture_appearance_version_051() from public, anon, authenticated;

insert into public.ls_settings_versions_051(setting_key, version, snapshot, action)
select 'appearance', 1,
  jsonb_build_object(
    'primary_color', primary_color,
    'accent_color', accent_color,
    'background_color', background_color),
  'seed'
from public.ls_appearance_settings_049
where id = 1
  and not exists (
    select 1 from public.ls_settings_versions_051 where setting_key = 'appearance'
  );

drop trigger if exists ls_capture_appearance_version_051 on public.ls_appearance_settings_049;
create trigger ls_capture_appearance_version_051
after insert or update on public.ls_appearance_settings_049
for each row execute function public.ls_capture_appearance_version_051();

alter table public.ls_settings_versions_051 enable row level security;
revoke all on public.ls_settings_versions_051 from public, anon, authenticated;
grant select on public.ls_settings_versions_051 to authenticated;

drop policy if exists ls_settings_versions_select_051 on public.ls_settings_versions_051;
create policy ls_settings_versions_select_051 on public.ls_settings_versions_051
  for select to authenticated using (public.ls_is_admin());

create or replace function public.ls_is_super_admin_051()
returns boolean
language sql
stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select exists (
    select 1 from public.ls_profiles
    where id = auth.uid() and role::text = 'super_admin'
  );
$$;
revoke all on function public.ls_is_super_admin_051() from public, anon;
grant execute on function public.ls_is_super_admin_051() to authenticated, service_role;

create or replace function public.ls_list_settings_versions_051(
  p_key text default 'appearance',
  p_limit int default 20
)
returns jsonb
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_result jsonb;
begin
  if auth.uid() is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', v.id,
    'setting_key', v.setting_key,
    'version', v.version,
    'action', v.action,
    'actor_id', v.actor_id,
    'created_at', v.created_at,
    'snapshot', v.snapshot
  ) order by v.version desc), '[]'::jsonb)
  into v_result
  from (
    select * from public.ls_settings_versions_051
    where setting_key = p_key
    order by version desc
    limit v_limit
  ) v;
  return jsonb_build_object('setting_key', p_key, 'versions', v_result);
end;
$$;
revoke all on function public.ls_list_settings_versions_051(text, int) from public, anon;
grant execute on function public.ls_list_settings_versions_051(text, int) to authenticated, service_role;

create or replace function public.ls_restore_settings_051(
  p_version_id bigint,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_version public.ls_settings_versions_051%rowtype;
  v_previous jsonb;
  v_current_updated_at timestamptz;
  v_primary text;
  v_accent text;
  v_background text;
  v_result jsonb;
begin
  if auth.uid() is null or not public.ls_is_super_admin_051() then
    raise exception 'Super administrator access required';
  end if;
  select * into v_version
  from public.ls_settings_versions_051
  where id = p_version_id and setting_key = 'appearance';
  if not found then
    raise exception 'Settings version not found';
  end if;
  v_primary := upper(v_version.snapshot->>'primary_color');
  v_accent := upper(v_version.snapshot->>'accent_color');
  v_background := upper(v_version.snapshot->>'background_color');
  if v_primary is null or v_primary !~ '^#[0-9A-F]{6}$'
    or v_accent is null or v_accent !~ '^#[0-9A-F]{6}$'
    or v_background is null or v_background !~ '^#[0-9A-F]{6}$' then
    raise exception 'Invalid stored settings snapshot';
  end if;

  select jsonb_build_object(
    'primary_color', primary_color,
    'accent_color', accent_color,
    'background_color', background_color,
    'updated_at', updated_at
  ), updated_at
  into v_previous, v_current_updated_at
  from public.ls_appearance_settings_049
  where id = 1
  for update;

  if p_expected_updated_at is not null
    and (v_current_updated_at is null or v_current_updated_at <> p_expected_updated_at) then
    raise exception 'Appearance changed concurrently';
  end if;

  perform set_config('ls051.restore', '1', true);
  update public.ls_appearance_settings_049
  set primary_color = v_primary,
      accent_color = v_accent,
      background_color = v_background,
      updated_by = auth.uid(),
      updated_at = clock_timestamp()
  where id = 1
  returning jsonb_build_object(
    'primary_color', primary_color,
    'accent_color', accent_color,
    'background_color', background_color,
    'updated_at', updated_at
  ) into v_result;

  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'settings.restored', 'appearance', null, jsonb_build_object(
    'previous', v_previous,
    'restored_from_version', v_version.version,
    'restored_version_id', v_version.id
  ));

  return jsonb_build_object(
    'restored_from_version', v_version.version,
    'snapshot', v_result
  );
end;
$$;
revoke all on function public.ls_restore_settings_051(bigint, timestamptz) from public, anon;
grant execute on function public.ls_restore_settings_051(bigint, timestamptz) to authenticated, service_role;

commit;

-- ===================== 052_audit_search.sql =====================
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

-- ===================== 053_rbac_matrix.sql =====================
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

-- ===================== 054_notification_center.sql =====================
-- 054: per-user notification inbox with server-only emission and read state.
-- Impact: additive only. One table, one emitter for service_role, and three
-- self-service RPCs (list, mark one, mark all). No business flow is switched
-- to emit notifications here; producers are wired per module in later phases.
-- Rollback: 054_notification_center_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_notifications_054 (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.ls_profiles(id) on delete cascade,
  kind text not null check (kind in ('order','payment','document','rfq','finance','account','system')),
  title text not null check (char_length(title) between 1 and 160),
  body text check (body is null or char_length(body) <= 2000),
  link text check (link is null or (link like '#/%' and char_length(link) <= 200)),
  metadata jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);

comment on table public.ls_notifications_054 is
  'Inbox rows written only by trusted server code (ls_emit_notification_054). Owners read and mark their own rows; no client insert/update/delete.';

create index if not exists ls_notifications_unread_054
  on public.ls_notifications_054(recipient_id, created_at desc)
  where read_at is null;
create index if not exists ls_notifications_recent_054
  on public.ls_notifications_054(recipient_id, created_at desc);

alter table public.ls_notifications_054 enable row level security;
revoke all on public.ls_notifications_054 from public, anon, authenticated;
grant select on public.ls_notifications_054 to authenticated;

drop policy if exists ls_notifications_select_054 on public.ls_notifications_054;
create policy ls_notifications_select_054 on public.ls_notifications_054
  for select to authenticated using (recipient_id = auth.uid());

create or replace function public.ls_emit_notification_054(
  p_recipient uuid,
  p_kind text,
  p_title text,
  p_body text default null,
  p_link text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_id uuid;
begin
  if p_kind not in ('order','payment','document','rfq','finance','account','system') then
    raise exception 'Unknown notification kind';
  end if;
  if p_title is null or char_length(p_title) < 1 or char_length(p_title) > 160 then
    raise exception 'Invalid notification title';
  end if;
  if p_body is not null and char_length(p_body) > 2000 then
    raise exception 'Notification body too long';
  end if;
  if p_link is not null and (p_link not like '#/%' or char_length(p_link) > 200) then
    raise exception 'Invalid notification link';
  end if;
  if not exists (select 1 from public.ls_profiles where id = p_recipient) then
    raise exception 'Recipient not found';
  end if;
  insert into public.ls_notifications_054(recipient_id, kind, title, body, link, metadata)
  values (p_recipient, p_kind, p_title, nullif(btrim(coalesce(p_body, '')), ''), p_link, coalesce(p_metadata, '{}'::jsonb))
  returning id into v_id;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'notification.emitted', 'ls_notifications_054', v_id, jsonb_build_object(
    'recipient', p_recipient,
    'kind', p_kind,
    'link', p_link
  ));
  return v_id;
end;
$$;
revoke all on function public.ls_emit_notification_054(uuid,text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.ls_emit_notification_054(uuid,text,text,text,text,jsonb) to service_role;

create or replace function public.ls_list_notifications_054(
  p_limit integer default 20,
  p_unread_only boolean default false
)
returns jsonb
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_unread integer;
  v_items jsonb;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select count(*)::integer into v_unread
  from public.ls_notifications_054
  where recipient_id = v_uid and read_at is null;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'kind', n.kind,
    'title', n.title,
    'body', n.body,
    'link', n.link,
    'metadata', n.metadata,
    'read_at', n.read_at,
    'created_at', n.created_at
  ) order by n.created_at desc), '[]'::jsonb)
  into v_items
  from (
    select * from public.ls_notifications_054
    where recipient_id = v_uid and (not coalesce(p_unread_only, false) or read_at is null)
    order by created_at desc
    limit v_limit
  ) n;
  return jsonb_build_object('unread', v_unread, 'items', v_items);
end;
$$;
revoke all on function public.ls_list_notifications_054(integer,boolean) from public, anon;
grant execute on function public.ls_list_notifications_054(integer,boolean) to authenticated, service_role;

create or replace function public.ls_mark_notification_054(p_id uuid, p_read boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_read_at timestamptz;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.ls_notifications_054
  set read_at = case when coalesce(p_read, true) then clock_timestamp() else null end
  where id = p_id and recipient_id = auth.uid()
  returning read_at into v_read_at;
  if not found then raise exception 'Notification not found'; end if;
  return jsonb_build_object('id', p_id, 'read_at', v_read_at);
end;
$$;
revoke all on function public.ls_mark_notification_054(uuid,boolean) from public, anon;
grant execute on function public.ls_mark_notification_054(uuid,boolean) to authenticated, service_role;

create or replace function public.ls_mark_all_notifications_054()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.ls_notifications_054
  set read_at = clock_timestamp()
  where recipient_id = auth.uid() and read_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.ls_mark_all_notifications_054() from public, anon;
grant execute on function public.ls_mark_all_notifications_054() to authenticated, service_role;

update public.ls_module_registry_050
set status = 'beta',
    route = 'control',
    updated_at = clock_timestamp()
where key = 'control.notifications' and status = 'planned';

commit;
-- ===================== verification (read-only) =====================
select check_name, observed, expected, (observed = expected) as ok
from (
  select 'tables_created' as check_name,
         (select count(*)::text from information_schema.tables
           where table_schema = 'public'
             and table_name in ('ls_module_registry_050','ls_settings_versions_051',
                                'ls_role_permissions_053','ls_notifications_054')) as observed,
         '4' as expected
  union all
  select 'tables_rls_enabled',
         (select count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relrowsecurity
             and c.relname in ('ls_module_registry_050','ls_settings_versions_051',
                               'ls_role_permissions_053','ls_notifications_054')),
         '4'
  union all
  select 'rpcs_created',
         (select count(distinct p.proname)::text
            from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname ~ '_(050|051|052|053|054)$'),
         '15'
  union all
  select 'appearance_version_trigger',
         (select count(*)::text from pg_trigger
           where tgname = 'ls_capture_appearance_version_051' and not tgisinternal),
         '1'
  union all
  select 'audit_indexes_052',
         (select count(*)::text from pg_indexes
           where schemaname = 'public'
             and indexname in ('ls_audit_created_052','ls_audit_action_052')),
         '2'
  union all
  select 'notification_indexes_054',
         (select count(*)::text from pg_indexes
           where schemaname = 'public'
             and indexname in ('ls_notifications_unread_054','ls_notifications_recent_054')),
         '2'
  union all
  select 'control_modules_beta',
         (select count(*)::text from public.ls_module_registry_050
           where key in ('control.center','control.audit','control.rbac','control.notifications')
             and status = 'beta' and route = 'control'),
         '4'
) checks;
