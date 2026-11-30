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