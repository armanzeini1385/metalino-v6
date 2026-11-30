-- 058: enterprise operations data — organization structure, recruiting plan,
-- KPI definitions/report from real recorded data, legal repository with human
-- approval, and promotions with a mandatory profit-margin gate.
-- Impact: additive only. Creates seven tables and their admin RPCs. No existing
-- table or policy changes. All tables are RPC-only (no direct client grants);
-- every write is audited. Rollback: 058_enterprise_hr_legal_promo_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

/* ─────────────── organization structure ─────────────── */

create table if not exists public.ls_org_units_058 (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 120),
  parent_id uuid references public.ls_org_units_058(id) on delete set null,
  manager_name text check (manager_name is null or length(btrim(manager_name)) between 2 and 120),
  headcount_planned int not null default 0 check (headcount_planned between 0 and 100000),
  headcount_current int not null default 0 check (headcount_current between 0 and 100000),
  description text check (description is null or length(description) <= 1000),
  sort_order int not null default 100,
  active boolean not null default true,
  created_by uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint ls_org_units_self_parent_058 check (parent_id is null or parent_id <> id)
);
create index if not exists ls_org_units_parent_058 on public.ls_org_units_058(parent_id);

create table if not exists public.ls_positions_058 (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.ls_org_units_058(id) on delete cascade,
  title text not null check (length(btrim(title)) between 2 and 120),
  role text check (role is null or role in ('customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin')),
  level text not null default 'mid' check (level in ('junior','mid','senior','lead','head')),
  headcount int not null default 1 check (headcount between 0 and 1000),
  direct_manager text check (direct_manager is null or length(btrim(direct_manager)) between 2 and 120),
  description text check (description is null or length(description) <= 1000),
  active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists ls_positions_unit_058 on public.ls_positions_058(unit_id);

create table if not exists public.ls_recruiting_058 (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid references public.ls_org_units_058(id) on delete set null,
  position_title text not null check (length(btrim(position_title)) between 2 and 120),
  headcount int not null default 1 check (headcount between 1 and 1000),
  status text not null default 'proposed' check (status in ('proposed','approved','pending','interviewing','completed','paused')),
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  budget_min numeric(20,2) check (budget_min is null or budget_min >= 0),
  budget_max numeric(20,2) check (budget_max is null or budget_max >= 0),
  target_date date,
  notes text check (notes is null or length(notes) <= 1000),
  created_by uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint ls_recruiting_budget_058 check (budget_min is null or budget_max is null or budget_max >= budget_min)
);

create or replace function public.ls_org_tree_058()
returns jsonb
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_units jsonb;
  v_positions jsonb;
  v_recruiting jsonb;
begin
  if auth.uid() is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'name', name, 'parent_id', parent_id, 'manager_name', manager_name,
    'headcount_planned', headcount_planned, 'headcount_current', headcount_current,
    'description', description, 'sort_order', sort_order, 'active', active
  ) order by sort_order, name), '[]'::jsonb) into v_units
  from public.ls_org_units_058;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'unit_id', unit_id, 'title', title, 'role', role, 'level', level,
    'headcount', headcount, 'direct_manager', direct_manager,
    'description', description, 'active', active
  ) order by title), '[]'::jsonb) into v_positions
  from public.ls_positions_058;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'unit_id', unit_id, 'position_title', position_title, 'headcount', headcount,
    'status', status, 'priority', priority, 'budget_min', budget_min, 'budget_max', budget_max,
    'target_date', target_date, 'notes', notes
  ) order by created_at desc), '[]'::jsonb) into v_recruiting
  from public.ls_recruiting_058;

  return jsonb_build_object('units', v_units, 'positions', v_positions, 'recruiting', v_recruiting);
end;
$$;
revoke all on function public.ls_org_tree_058() from public, anon;
grant execute on function public.ls_org_tree_058() to authenticated;

create or replace function public.ls_save_org_unit_058(
  p_id uuid,
  p_name text,
  p_parent_id uuid,
  p_manager_name text,
  p_headcount_planned int,
  p_headcount_current int,
  p_description text,
  p_sort_order int
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.ls_org_units_058%rowtype;
  v_parent public.ls_org_units_058%rowtype;
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_id is not null and p_parent_id = p_id then
    raise exception 'A unit cannot be its own parent';
  end if;
  if p_parent_id is not null then
    select * into v_parent from public.ls_org_units_058 where id = p_parent_id;
    if not found then
      raise exception 'Parent unit not found';
    end if;
    if p_id is not null and exists (
      with recursive descendants as (
        select id from public.ls_org_units_058 where parent_id = p_id
        union all
        select u.id from public.ls_org_units_058 u join descendants d on u.parent_id = d.id
      )
      select 1 from descendants where id = p_parent_id
    ) then
      raise exception 'Moving the unit under its own descendant is not allowed';
    end if;
  end if;

  if p_id is null then
    insert into public.ls_org_units_058
      (name, parent_id, manager_name, headcount_planned, headcount_current, description, sort_order, created_by)
    values (
      btrim(p_name), p_parent_id, nullif(btrim(coalesce(p_manager_name,'')),''),
      coalesce(p_headcount_planned,0), coalesce(p_headcount_current,0),
      nullif(btrim(coalesce(p_description,'')),''), coalesce(p_sort_order,100), v_actor
    )
    returning * into v_row;
  else
    update public.ls_org_units_058 set
      name = btrim(p_name),
      parent_id = p_parent_id,
      manager_name = nullif(btrim(coalesce(p_manager_name,'')),''),
      headcount_planned = coalesce(p_headcount_planned,0),
      headcount_current = coalesce(p_headcount_current,0),
      description = nullif(btrim(coalesce(p_description,'')),''),
      sort_order = coalesce(p_sort_order,100),
      updated_at = clock_timestamp()
    where id = p_id
    returning * into v_row;
    if not found then
      raise exception 'Organization unit not found';
    end if;
  end if;

  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'org.unit.saved', 'org_unit', v_row.id,
    jsonb_build_object('name', v_row.name, 'parent_id', v_row.parent_id,
      'headcount_planned', v_row.headcount_planned));
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_save_org_unit_058(uuid, text, uuid, text, int, int, text, int) from public, anon;
grant execute on function public.ls_save_org_unit_058(uuid, text, uuid, text, int, int, text, int) to authenticated;

create or replace function public.ls_deactivate_org_unit_058(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.ls_org_units_058%rowtype;
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if exists (select 1 from public.ls_org_units_058 where parent_id = p_id and active) then
    raise exception 'Deactivate or move child units first';
  end if;
  update public.ls_org_units_058 set active = false, updated_at = clock_timestamp()
  where id = p_id and active
  returning * into v_row;
  if not found then
    raise exception 'Active organization unit not found';
  end if;
  update public.ls_positions_058 set active = false, updated_at = clock_timestamp()
  where unit_id = p_id and active;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'org.unit.deactivated', 'org_unit', v_row.id, jsonb_build_object('name', v_row.name));
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_deactivate_org_unit_058(uuid) from public, anon;
grant execute on function public.ls_deactivate_org_unit_058(uuid) to authenticated;

create or replace function public.ls_save_position_058(
  p_id uuid,
  p_unit_id uuid,
  p_title text,
  p_role text,
  p_level text,
  p_headcount int,
  p_direct_manager text,
  p_description text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.ls_positions_058%rowtype;
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if not exists (select 1 from public.ls_org_units_058 where id = p_unit_id and active) then
    raise exception 'Active organization unit not found';
  end if;
  if p_id is null then
    insert into public.ls_positions_058
      (unit_id, title, role, level, headcount, direct_manager, description)
    values (
      p_unit_id, btrim(p_title), nullif(p_role,''), coalesce(p_level,'mid'),
      coalesce(p_headcount,1), nullif(btrim(coalesce(p_direct_manager,'')),''),
      nullif(btrim(coalesce(p_description,'')),'')
    )
    returning * into v_row;
  else
    update public.ls_positions_058 set
      unit_id = p_unit_id,
      title = btrim(p_title),
      role = nullif(p_role,''),
      level = coalesce(p_level,'mid'),
      headcount = coalesce(p_headcount,1),
      direct_manager = nullif(btrim(coalesce(p_direct_manager,'')),''),
      description = nullif(btrim(coalesce(p_description,'')),''),
      updated_at = clock_timestamp()
    where id = p_id
    returning * into v_row;
    if not found then
      raise exception 'Position not found';
    end if;
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'org.position.saved', 'position', v_row.id,
    jsonb_build_object('title', v_row.title, 'unit_id', v_row.unit_id));
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_save_position_058(uuid, uuid, text, text, text, int, text, text) from public, anon;
grant execute on function public.ls_save_position_058(uuid, uuid, text, text, text, int, text, text) to authenticated;

create or replace function public.ls_deactivate_position_058(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.ls_positions_058%rowtype;
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  update public.ls_positions_058 set active = false, updated_at = clock_timestamp()
  where id = p_id and active
  returning * into v_row;
  if not found then
    raise exception 'Active position not found';
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'org.position.deactivated', 'position', v_row.id, jsonb_build_object('title', v_row.title));
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_deactivate_position_058(uuid) from public, anon;
grant execute on function public.ls_deactivate_position_058(uuid) to authenticated;

create or replace function public.ls_save_recruiting_058(
  p_id uuid,
  p_unit_id uuid,
  p_position_title text,
  p_headcount int,
  p_priority text,
  p_budget_min numeric,
  p_budget_max numeric,
  p_target_date date,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.ls_recruiting_058%rowtype;
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_id is null then
    insert into public.ls_recruiting_058
      (unit_id, position_title, headcount, priority, budget_min, budget_max, target_date, notes, created_by)
    values (
      p_unit_id, btrim(p_position_title), coalesce(p_headcount,1), coalesce(p_priority,'normal'),
      p_budget_min, p_budget_max, p_target_date, nullif(btrim(coalesce(p_notes,'')),''), v_actor
    )
    returning * into v_row;
  else
    update public.ls_recruiting_058 set
      unit_id = p_unit_id,
      position_title = btrim(p_position_title),
      headcount = coalesce(p_headcount,1),
      priority = coalesce(p_priority,'normal'),
      budget_min = p_budget_min,
      budget_max = p_budget_max,
      target_date = p_target_date,
      notes = nullif(btrim(coalesce(p_notes,'')),''),
      updated_at = clock_timestamp()
    where id = p_id
    returning * into v_row;
    if not found then
      raise exception 'Recruiting plan not found';
    end if;
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'workforce.plan.saved', 'recruiting', v_row.id,
    jsonb_build_object('title', v_row.position_title, 'status', v_row.status));
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_save_recruiting_058(uuid, uuid, text, int, text, numeric, numeric, date, text) from public, anon;
grant execute on function public.ls_save_recruiting_058(uuid, uuid, text, int, text, numeric, numeric, date, text) to authenticated;

create or replace function public.ls_advance_recruiting_058(p_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.ls_recruiting_058%rowtype;
  v_allowed text[];
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  select * into v_row from public.ls_recruiting_058 where id = p_id for update;
  if not found then
    raise exception 'Recruiting plan not found';
  end if;
  if p_status = v_row.status then
    return to_jsonb(v_row);
  end if;
  v_allowed := case v_row.status
    when 'proposed' then array['approved','paused']
    when 'approved' then array['pending','paused']
    when 'pending' then array['interviewing','paused']
    when 'interviewing' then array['completed','paused']
    when 'paused' then array['proposed','approved','pending']
    else array[]::text[]
  end;
  if not (p_status = any(v_allowed)) then
    raise exception 'Invalid recruiting transition from % to %', v_row.status, p_status;
  end if;
  update public.ls_recruiting_058 set status = p_status, updated_at = clock_timestamp()
  where id = p_id returning * into v_row;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'workforce.plan.status', 'recruiting', v_row.id,
    jsonb_build_object('title', v_row.position_title, 'status', v_row.status));
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_advance_recruiting_058(uuid, text) from public, anon;
grant execute on function public.ls_advance_recruiting_058(uuid, text) to authenticated;

create or replace function public.ls_plan_workforce_058(
  p_monthly_orders numeric,
  p_monthly_revenue numeric,
  p_monthly_budget numeric
)
returns jsonb
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_by_orders int;
  v_by_revenue int;
  v_by_budget int;
  v_headcount int;
begin
  if auth.uid() is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if coalesce(p_monthly_orders,0) <= 0 or coalesce(p_monthly_revenue,0) <= 0 or coalesce(p_monthly_budget,0) <= 0 then
    raise exception 'برای پیشنهاد ظرفیت، حجم سفارش ماهانه، درآمد ماهانه و بودجه الزامی و مثبت است';
  end if;
  v_by_orders := ceil(p_monthly_orders / 120.0)::int;
  v_by_revenue := ceil(p_monthly_revenue / 20000000000.0)::int;
  v_by_budget := floor(p_monthly_budget / 300000000.0)::int;
  v_headcount := greatest(1, least(v_by_orders, v_by_revenue, v_by_budget));
  return jsonb_build_object(
    'suggested_headcount', v_headcount,
    'limit_by_orders', v_by_orders,
    'limit_by_revenue', v_by_revenue,
    'limit_by_budget', v_by_budget,
    'assumptions', jsonb_build_array(
      'هر نفر عملیاتی به‌طور متوسط ۱۲۰ سفارش در ماه',
      'هر نفر به‌طور متوسط ۲۰ میلیارد ریال درآمد در ماه',
      'سقف هزینه ماهانه هر استخدام ۳۰۰ میلیون ریال',
      'این خروجی قاعده‌بناد است و جایگزین تصمیم مدیر نیست'
    )
  );
end;
$$;
revoke all on function public.ls_plan_workforce_058(numeric, numeric, numeric) from public, anon;
grant execute on function public.ls_plan_workforce_058(numeric, numeric, numeric) to authenticated;

/* ─────────────── KPI definitions and report ─────────────── */

create table if not exists public.ls_kpi_defs_058 (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]{3,40}$'),
  title text not null check (length(btrim(title)) between 2 and 120),
  unit_label text not null check (length(btrim(unit_label)) between 2 and 80),
  metric text not null check (metric in ('orders_created','orders_delivered','revenue_confirmed','quotes_priced','offers_submitted','documents_approved','cancel_rate')),
  target numeric(20,2) not null check (target > 0),
  weight int not null default 10 check (weight between 1 and 100),
  direction text not null default 'higher' check (direction in ('higher','lower')),
  active boolean not null default true,
  updated_by uuid references public.ls_profiles(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp()
);

comment on table public.ls_kpi_defs_058 is
  'KPI catalogue. Targets are editable defaults, not published company commitments. Actuals are computed from recorded orders, payments, quotes, offers, and documents.';

insert into public.ls_kpi_defs_058(key,title,unit_label,metric,target,weight,direction) values
  ('orders_created','سفارش‌های ثبت‌شده','فروش','orders_created',40,20,'higher'),
  ('orders_delivered','تحویل موفق سفارش','عملیات','orders_delivered',30,20,'higher'),
  ('revenue_confirmed','درآمد تأییدشده','مالی','revenue_confirmed',5000000000,25,'higher'),
  ('quotes_priced','استعلام قیمت‌گذاری‌شده','فروش','quotes_priced',25,15,'higher'),
  ('offers_submitted','پیشنهاد ارسال‌شده','فروش','offers_submitted',40,10,'higher'),
  ('documents_approved','مدرک تأییدشده','مستندات','documents_approved',10,5,'higher'),
  ('cancel_rate','نرخ لغو سفارش','عملیات','cancel_rate',10,5,'lower')
on conflict (key) do nothing;

create or replace function public.ls_save_kpi_def_058(
  p_id uuid,
  p_title text,
  p_unit_label text,
  p_target numeric,
  p_weight int,
  p_direction text,
  p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.ls_kpi_defs_058%rowtype;
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if coalesce(p_target,0) <= 0 or coalesce(p_weight,0) not between 1 and 100 then
    raise exception 'Target must be positive and weight between 1 and 100';
  end if;
  if coalesce(p_direction,'') not in ('higher','lower') then
    raise exception 'Invalid KPI direction';
  end if;
  update public.ls_kpi_defs_058 set
    title = btrim(p_title),
    unit_label = btrim(p_unit_label),
    target = p_target,
    weight = p_weight,
    direction = p_direction,
    active = coalesce(p_active,true),
    updated_by = v_actor,
    updated_at = clock_timestamp()
  where id = p_id
  returning * into v_row;
  if not found then
    raise exception 'KPI definition not found';
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'kpi.definition.saved', 'kpi_definition', v_row.id,
    jsonb_build_object('key', v_row.key, 'target', v_row.target, 'weight', v_row.weight));
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_save_kpi_def_058(uuid, text, text, numeric, int, text, boolean) from public, anon;
grant execute on function public.ls_save_kpi_def_058(uuid, text, text, numeric, int, text, boolean) to authenticated;

create or replace function public.ls_kpi_report_058(
  p_from date default null,
  p_to date default null
)
returns jsonb
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_from date := coalesce(p_from, (current_date - 29));
  v_to date := coalesce(p_to, current_date);
  v_start timestamptz;
  v_end timestamptz;
  v_result jsonb;
begin
  if auth.uid() is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if v_from > v_to then
    raise exception 'Invalid date range';
  end if;
  v_start := v_from::timestamptz;
  v_end := (v_to + 1)::timestamptz;

  with vals as (
    select d.*, case d.metric
      when 'orders_created' then (select count(*)::numeric from public.ls_orders where created_at >= v_start and created_at < v_end)
      when 'orders_delivered' then (select count(*)::numeric from public.ls_orders where status = 'delivered' and updated_at >= v_start and updated_at < v_end)
      when 'revenue_confirmed' then (select coalesce(sum(amount),0) from public.ls_payments where status = 'confirmed' and coalesce(confirmed_at, paid_at) >= v_start and coalesce(confirmed_at, paid_at) < v_end)
      when 'quotes_priced' then (select count(*)::numeric from public.ls_quotes where status in ('priced','accepted') and requested_at >= v_start and requested_at < v_end)
      when 'offers_submitted' then (select count(*)::numeric from public.ls_quote_offers where status in ('submitted','accepted') and created_at >= v_start and created_at < v_end)
      when 'documents_approved' then (select count(*)::numeric from public.ls_documents where status = 'approved' and created_at >= v_start and created_at < v_end)
      when 'cancel_rate' then (
        select coalesce(round(count(*) filter (where status = 'cancelled')::numeric
          / nullif(count(*),0) * 100, 1), 0)
        from public.ls_orders where created_at >= v_start and created_at < v_end
      )
      else 0 end as actual
    from public.ls_kpi_defs_058 d
    where d.active
  ), scored as (
    select v.*, case
      when v.direction = 'higher' then least(100, round(v.actual / nullif(v.target,0) * 100))
      else case when v.actual <= v.target then 100
                else greatest(0, least(100, round(v.target / nullif(v.actual,0) * 100))) end
    end as score
    from vals v
  ), units as (
    select unit_label,
      coalesce(round(sum(score * weight) / nullif(sum(weight),0)),0)::numeric as raw_score,
      count(*)::int as kpi_count
    from scored group by unit_label
  ), ranked as (
    select unit_label, round(raw_score)::int as score, kpi_count,
      rank() over (order by raw_score desc) as rnk
    from units
  )
  select jsonb_build_object(
    'from_date', v_from,
    'to_date', v_to,
    'overall_score', coalesce((select round(sum(score * weight) / nullif(sum(weight),0)) from scored), 0),
    'samples', (select count(*) from public.ls_orders where created_at >= v_start and created_at < v_end),
    'kpis', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'key', key, 'title', title, 'unit_label', unit_label, 'metric', metric,
      'target', target, 'weight', weight, 'direction', direction,
      'actual', actual, 'score', score) order by weight desc, title)
      from scored), '[]'::jsonb),
    'units', coalesce((select jsonb_agg(jsonb_build_object(
      'unit_label', unit_label, 'score', score, 'kpi_count', kpi_count, 'rank', rnk) order by rnk)
      from ranked), '[]'::jsonb),
    'weak_units', coalesce((select jsonb_agg(jsonb_build_object(
      'unit_label', unit_label, 'score', score) order by score)
      from ranked where score < 60), '[]'::jsonb)
  )
  into v_result;
  return v_result;
end;
$$;
revoke all on function public.ls_kpi_report_058(date, date) from public, anon;
grant execute on function public.ls_kpi_report_058(date, date) to authenticated;

/* ─────────────── legal repository ─────────────── */

create table if not exists public.ls_legal_docs_058 (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 2 and 200),
  category text not null default 'regulation' check (category in ('law','regulation','contract','standard','internal')),
  doc_no text check (doc_no is null or length(btrim(doc_no)) between 1 and 80),
  version int not null default 1 check (version > 0),
  effective_from date not null,
  effective_to date check (effective_to is null or effective_to >= effective_from),
  status text not null default 'draft' check (status in ('draft','in_review','approved','archived')),
  content text not null check (length(btrim(content)) between 1 and 20000),
  source_note text check (source_note is null or length(source_note) <= 500),
  created_by uuid references public.ls_profiles(id) on delete set null,
  approved_by uuid references public.ls_profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint ls_legal_approval_058 check (status <> 'approved' or (approved_by is not null and approved_at is not null))
);
create index if not exists ls_legal_status_058 on public.ls_legal_docs_058(status, category);

create or replace function public.ls_legal_list_058()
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
    'id', id, 'title', title, 'category', category, 'doc_no', doc_no,
    'version', version, 'effective_from', effective_from, 'effective_to', effective_to,
    'status', status, 'content_length', length(content), 'source_note', source_note,
    'approved_at', approved_at, 'created_at', created_at
  ) order by created_at desc), '[]'::jsonb) into v_result
  from public.ls_legal_docs_058;
  return v_result;
end;
$$;
revoke all on function public.ls_legal_list_058() from public, anon;
grant execute on function public.ls_legal_list_058() to authenticated;

create or replace function public.ls_legal_save_058(
  p_id uuid,
  p_title text,
  p_category text,
  p_doc_no text,
  p_effective_from date,
  p_effective_to date,
  p_content text,
  p_source_note text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.ls_legal_docs_058%rowtype;
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_id is null then
    insert into public.ls_legal_docs_058
      (title, category, doc_no, effective_from, effective_to, content, source_note, created_by)
    values (
      btrim(p_title), coalesce(p_category,'regulation'), nullif(btrim(coalesce(p_doc_no,'')),''),
      p_effective_from, p_effective_to, btrim(p_content),
      nullif(btrim(coalesce(p_source_note,'')),''), v_actor
    )
    returning * into v_row;
  else
    select * into v_row from public.ls_legal_docs_058 where id = p_id for update;
    if not found then
      raise exception 'Legal document not found';
    end if;
    if v_row.status = 'approved' then
      raise exception 'Approved legal text is immutable; create a new version instead';
    end if;
    update public.ls_legal_docs_058 set
      title = btrim(p_title),
      category = coalesce(p_category,'regulation'),
      doc_no = nullif(btrim(coalesce(p_doc_no,'')),''),
      effective_from = p_effective_from,
      effective_to = p_effective_to,
      content = btrim(p_content),
      source_note = nullif(btrim(coalesce(p_source_note,'')),''),
      updated_at = clock_timestamp()
    where id = p_id
    returning * into v_row;
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'legal.document.saved', 'legal_document', v_row.id,
    jsonb_build_object('title', v_row.title, 'version', v_row.version, 'status', v_row.status));
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_legal_save_058(uuid, text, text, text, date, date, text, text) from public, anon;
grant execute on function public.ls_legal_save_058(uuid, text, text, text, date, date, text, text) to authenticated;

create or replace function public.ls_legal_new_version_058(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_src public.ls_legal_docs_058%rowtype;
  v_row public.ls_legal_docs_058%rowtype;
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  select * into v_src from public.ls_legal_docs_058 where id = p_id;
  if not found then
    raise exception 'Legal document not found';
  end if;
  insert into public.ls_legal_docs_058
    (title, category, doc_no, version, effective_from, effective_to, status, content, source_note, created_by)
  values (
    v_src.title, v_src.category, v_src.doc_no, v_src.version + 1,
    v_src.effective_from, v_src.effective_to, 'draft', v_src.content, v_src.source_note, v_actor
  )
  returning * into v_row;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'legal.document.versioned', 'legal_document', v_row.id,
    jsonb_build_object('source_id', v_src.id, 'version', v_row.version));
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_legal_new_version_058(uuid) from public, anon;
grant execute on function public.ls_legal_new_version_058(uuid) to authenticated;

create or replace function public.ls_legal_review_058(
  p_id uuid,
  p_approve boolean,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.ls_legal_docs_058%rowtype;
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  select * into v_row from public.ls_legal_docs_058 where id = p_id for update;
  if not found then
    raise exception 'Legal document not found';
  end if;
  if v_row.status not in ('draft','in_review') then
    raise exception 'Only draft or in-review text can be reviewed';
  end if;
  if p_approve then
    if length(btrim(v_row.content)) < 1 or v_row.effective_from is null then
      raise exception 'Approval requires content and an effective date';
    end if;
    update public.ls_legal_docs_058
    set status = 'approved', approved_by = v_actor, approved_at = clock_timestamp(),
        updated_at = clock_timestamp()
    where id = p_id returning * into v_row;
  else
    update public.ls_legal_docs_058
    set status = 'draft', approved_by = null, approved_at = null, updated_at = clock_timestamp()
    where id = p_id returning * into v_row;
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, case when p_approve then 'legal.document.approved' else 'legal.document.returned' end,
    'legal_document', v_row.id,
    jsonb_build_object('title', v_row.title, 'version', v_row.version,
      'note', nullif(btrim(coalesce(p_note,'')),'')));
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_legal_review_058(uuid, boolean, text) from public, anon;
grant execute on function public.ls_legal_review_058(uuid, boolean, text) to authenticated;

create or replace function public.ls_legal_compare_058(p_doc_id uuid, p_other_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_a public.ls_legal_docs_058%rowtype;
  v_b public.ls_legal_docs_058%rowtype;
begin
  if auth.uid() is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  select * into v_a from public.ls_legal_docs_058 where id = p_doc_id;
  select * into v_b from public.ls_legal_docs_058 where id = p_other_id;
  if v_a.id is null or v_b.id is null then
    raise exception 'Both legal documents are required';
  end if;
  return jsonb_build_object(
    'same_content', md5(v_a.content) = md5(v_b.content),
    'title_changed', v_a.title is distinct from v_b.title,
    'version_a', v_a.version,
    'version_b', v_b.version,
    'length_a', length(v_a.content),
    'length_b', length(v_b.content),
    'lines_a', array_length(string_to_array(v_a.content, E'\n'), 1),
    'lines_b', array_length(string_to_array(v_b.content, E'\n'), 1),
    'effective_overlap',
      (v_a.effective_to is null or v_a.effective_to >= v_b.effective_from)
      and (v_b.effective_to is null or v_b.effective_to >= v_a.effective_from),
    'status_a', v_a.status,
    'status_b', v_b.status
  );
end;
$$;
revoke all on function public.ls_legal_compare_058(uuid, uuid) from public, anon;
grant execute on function public.ls_legal_compare_058(uuid, uuid) to authenticated;

create or replace function public.ls_legal_conflicts_058()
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
    'doc_no', a.doc_no, 'title_a', a.title, 'title_b', b.title,
    'version_a', a.version, 'version_b', b.version,
    'id_a', a.id, 'id_b', b.id
  )), '[]'::jsonb) into v_result
  from public.ls_legal_docs_058 a
  join public.ls_legal_docs_058 b
    on a.doc_no = b.doc_no and a.id < b.id
   and a.status = 'approved' and b.status = 'approved'
  where a.doc_no is not null
    and (a.effective_to is null or a.effective_to >= b.effective_from)
    and (b.effective_to is null or b.effective_to >= a.effective_from);
  return v_result;
end;
$$;
revoke all on function public.ls_legal_conflicts_058() from public, anon;
grant execute on function public.ls_legal_conflicts_058() to authenticated;

/* ─────────────── promotions and discounts ─────────────── */

create table if not exists public.ls_discounts_058 (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_-]{3,32}$'),
  title text not null check (length(btrim(title)) between 2 and 120),
  kind text not null default 'percent' check (kind in ('percent','fixed')),
  value numeric(20,2) not null check (value > 0),
  min_subtotal numeric(20,2) not null default 0 check (min_subtotal >= 0),
  max_discount numeric(20,2) check (max_discount is null or max_discount > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  total_limit int check (total_limit is null or total_limit > 0),
  per_user_limit int check (per_user_limit is null or per_user_limit > 0),
  min_margin_pct numeric(5,2) not null default 15 check (min_margin_pct between 0 and 100),
  status text not null default 'draft' check (status in ('draft','active','paused','ended')),
  cost_note text check (cost_note is null or length(cost_note) <= 300),
  margin_checked_pct numeric(5,2),
  margin_checked_at timestamptz,
  created_by uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint ls_discount_window_058 check (ends_at > starts_at),
  constraint ls_discount_percent_058 check (kind <> 'percent' or value <= 90)
);
create index if not exists ls_discounts_status_058 on public.ls_discounts_058(status, starts_at, ends_at);

create table if not exists public.ls_discount_redemptions_058 (
  id uuid primary key default gen_random_uuid(),
  discount_id uuid not null references public.ls_discounts_058(id) on delete restrict,
  user_id uuid references public.ls_profiles(id) on delete set null,
  order_id uuid not null references public.ls_orders(id) on delete restrict,
  subtotal numeric(20,2) not null check (subtotal > 0),
  amount numeric(20,2) not null check (amount >= 0),
  created_at timestamptz not null default clock_timestamp(),
  unique (discount_id, order_id)
);

create or replace function public.ls_list_discounts_058()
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
    'id', d.id, 'code', d.code, 'title', d.title, 'kind', d.kind, 'value', d.value,
    'min_subtotal', d.min_subtotal, 'max_discount', d.max_discount,
    'starts_at', d.starts_at, 'ends_at', d.ends_at,
    'total_limit', d.total_limit, 'per_user_limit', d.per_user_limit,
    'min_margin_pct', d.min_margin_pct, 'status', d.status,
    'margin_checked_pct', d.margin_checked_pct, 'margin_checked_at', d.margin_checked_at,
    'redemptions', (select count(*) from public.ls_discount_redemptions_058 r where r.discount_id = d.id)
  ) order by d.created_at desc), '[]'::jsonb) into v_result
  from public.ls_discounts_058 d;
  return v_result;
end;
$$;
revoke all on function public.ls_list_discounts_058() from public, anon;
grant execute on function public.ls_list_discounts_058() to authenticated;

create or replace function public.ls_save_discount_058(
  p_id uuid,
  p_code text,
  p_title text,
  p_kind text,
  p_value numeric,
  p_min_subtotal numeric,
  p_max_discount numeric,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_total_limit int,
  p_per_user_limit int,
  p_min_margin_pct numeric,
  p_cost_note text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.ls_discounts_058%rowtype;
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_id is null then
    insert into public.ls_discounts_058
      (code, title, kind, value, min_subtotal, max_discount, starts_at, ends_at,
       total_limit, per_user_limit, min_margin_pct, cost_note, created_by)
    values (
      upper(btrim(p_code)), btrim(p_title), coalesce(p_kind,'percent'), p_value,
      coalesce(p_min_subtotal,0), p_max_discount, p_starts_at, p_ends_at,
      p_total_limit, p_per_user_limit, coalesce(p_min_margin_pct,15),
      nullif(btrim(coalesce(p_cost_note,'')),''), v_actor
    )
    returning * into v_row;
  else
    select * into v_row from public.ls_discounts_058 where id = p_id for update;
    if not found then
      raise exception 'Discount not found';
    end if;
    if v_row.status = 'active' then
      raise exception 'Pause the discount before editing it';
    end if;
    update public.ls_discounts_058 set
      code = upper(btrim(p_code)),
      title = btrim(p_title),
      kind = coalesce(p_kind,'percent'),
      value = p_value,
      min_subtotal = coalesce(p_min_subtotal,0),
      max_discount = p_max_discount,
      starts_at = p_starts_at,
      ends_at = p_ends_at,
      total_limit = p_total_limit,
      per_user_limit = p_per_user_limit,
      min_margin_pct = coalesce(p_min_margin_pct,15),
      cost_note = nullif(btrim(coalesce(p_cost_note,'')),''),
      margin_checked_pct = null,
      margin_checked_at = null,
      updated_at = clock_timestamp()
    where id = p_id
    returning * into v_row;
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'promotion.saved', 'discount', v_row.id,
    jsonb_build_object('code', v_row.code, 'kind', v_row.kind, 'value', v_row.value));
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_save_discount_058(uuid, text, text, text, numeric, numeric, numeric, timestamptz, timestamptz, int, int, numeric, text) from public, anon;
grant execute on function public.ls_save_discount_058(uuid, text, text, text, numeric, numeric, numeric, timestamptz, timestamptz, int, int, numeric, text) to authenticated;

create or replace function public.ls_set_discount_status_058(
  p_id uuid,
  p_status text,
  p_sales_price numeric default null,
  p_unit_cost numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.ls_discounts_058%rowtype;
  v_margin numeric(5,2);
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_status not in ('draft','active','paused','ended') then
    raise exception 'Invalid discount status';
  end if;
  select * into v_row from public.ls_discounts_058 where id = p_id for update;
  if not found then
    raise exception 'Discount not found';
  end if;
  if p_status = 'active' then
    if coalesce(p_sales_price,0) <= 0 or p_unit_cost is null or p_unit_cost < 0 or p_unit_cost >= p_sales_price then
      raise exception 'برای فعال‌سازی، قیمت فروش و بهای تمام‌شده معتبر الزامی است';
    end if;
    v_margin := round((p_sales_price - p_unit_cost) / p_sales_price * 100, 2);
    if v_margin < v_row.min_margin_pct then
      raise exception 'حاشیه سود % درصد کمتر از حداقل % درصد است', v_margin, v_row.min_margin_pct;
    end if;
    update public.ls_discounts_058 set
      status = 'active', margin_checked_pct = v_margin,
      margin_checked_at = clock_timestamp(), updated_at = clock_timestamp()
    where id = p_id returning * into v_row;
  else
    update public.ls_discounts_058 set status = p_status, updated_at = clock_timestamp()
    where id = p_id returning * into v_row;
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'promotion.status', 'discount', v_row.id,
    jsonb_build_object('code', v_row.code, 'status', v_row.status,
      'margin_checked_pct', v_row.margin_checked_pct));
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.ls_set_discount_status_058(uuid, text, numeric, numeric) from public, anon;
grant execute on function public.ls_set_discount_status_058(uuid, text, numeric, numeric) to authenticated;

create or replace function public.ls_validate_discount_058(
  p_code text,
  p_subtotal numeric,
  p_user_id uuid default null
)
returns jsonb
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_row public.ls_discounts_058%rowtype;
  v_amount numeric(20,2);
  v_used int;
  v_user_used int;
begin
  if auth.uid() is null then
    return jsonb_build_object('valid', false, 'amount', 0, 'reason', 'ورود به حساب لازم است');
  end if;
  if coalesce(p_subtotal,0) <= 0 then
    return jsonb_build_object('valid', false, 'amount', 0, 'reason', 'مبلغ سفارش معتبر نیست');
  end if;
  select * into v_row from public.ls_discounts_058 where code = upper(btrim(coalesce(p_code,'')));
  if not found then
    return jsonb_build_object('valid', false, 'amount', 0, 'reason', 'کد تخفیف یافت نشد');
  end if;
  if v_row.status <> 'active' then
    return jsonb_build_object('valid', false, 'amount', 0, 'reason', 'این کد در حال حاضر فعال نیست');
  end if;
  if clock_timestamp() < v_row.starts_at or clock_timestamp() > v_row.ends_at then
    return jsonb_build_object('valid', false, 'amount', 0, 'reason', 'زمان اعتبار کد به پایان رسیده یا آغاز نشده است');
  end if;
  if p_subtotal < v_row.min_subtotal then
    return jsonb_build_object('valid', false, 'amount', 0, 'reason',
      format('حداقل مبلغ سفارش %s ریال است', v_row.min_subtotal));
  end if;
  if v_row.total_limit is not null then
    select count(*) into v_used from public.ls_discount_redemptions_058 where discount_id = v_row.id;
    if v_used >= v_row.total_limit then
      return jsonb_build_object('valid', false, 'amount', 0, 'reason', 'سقف استفاده از این کد تکمیل شده است');
    end if;
  end if;
  if v_row.per_user_limit is not null and p_user_id is not null then
    select count(*) into v_user_used from public.ls_discount_redemptions_058
    where discount_id = v_row.id and user_id = p_user_id;
    if v_user_used >= v_row.per_user_limit then
      return jsonb_build_object('valid', false, 'amount', 0, 'reason', 'سقف استفاده این حساب از کد تکمیل شده است');
    end if;
  end if;
  v_amount := case
    when v_row.kind = 'percent' then round(p_subtotal * v_row.value / 100, 2)
    else v_row.value
  end;
  if v_row.kind = 'percent' and v_row.max_discount is not null then
    v_amount := least(v_amount, v_row.max_discount);
  end if;
  v_amount := least(v_amount, p_subtotal);
  return jsonb_build_object('valid', true, 'amount', v_amount,
    'discount_id', v_row.id, 'kind', v_row.kind, 'reason', 'کد معتبر است');
end;
$$;
revoke all on function public.ls_validate_discount_058(text, numeric, uuid) from public, anon;
grant execute on function public.ls_validate_discount_058(text, numeric, uuid) to authenticated;

create or replace function public.ls_redeem_discount_058(
  p_code text,
  p_user_id uuid,
  p_order_id uuid,
  p_subtotal numeric
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_check jsonb;
  v_row public.ls_discounts_058%rowtype;
  v_redemption public.ls_discount_redemptions_058%rowtype;
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_order_id is null then
    raise exception 'Order is required to redeem a discount';
  end if;
  v_check := public.ls_validate_discount_058(p_code, p_subtotal, p_user_id);
  if not coalesce((v_check->>'valid')::boolean, false) then
    raise exception 'Discount rejected: %', coalesce(v_check->>'reason','نامعتبر');
  end if;
  select * into v_row from public.ls_discounts_058 where code = upper(btrim(p_code));
  insert into public.ls_discount_redemptions_058
    (discount_id, user_id, order_id, subtotal, amount)
  values (v_row.id, p_user_id, p_order_id, p_subtotal, (v_check->>'amount')::numeric)
  returning * into v_redemption;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'promotion.redeemed', 'discount', v_row.id,
    jsonb_build_object('order_id', p_order_id, 'user_id', p_user_id,
      'amount', v_redemption.amount, 'subtotal', p_subtotal));
  return to_jsonb(v_redemption);
end;
$$;
revoke all on function public.ls_redeem_discount_058(text, uuid, uuid, numeric) from public, anon;
grant execute on function public.ls_redeem_discount_058(text, uuid, uuid, numeric) to authenticated;

alter table public.ls_org_units_058 enable row level security;
alter table public.ls_positions_058 enable row level security;
alter table public.ls_recruiting_058 enable row level security;
alter table public.ls_kpi_defs_058 enable row level security;
alter table public.ls_legal_docs_058 enable row level security;
alter table public.ls_discounts_058 enable row level security;
alter table public.ls_discount_redemptions_058 enable row level security;

revoke all on public.ls_org_units_058, public.ls_positions_058, public.ls_recruiting_058,
  public.ls_kpi_defs_058, public.ls_legal_docs_058, public.ls_discounts_058,
  public.ls_discount_redemptions_058 from public, anon, authenticated;

commit;
