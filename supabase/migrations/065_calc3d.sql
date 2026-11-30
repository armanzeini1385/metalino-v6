-- 065: interactive 3D building calculator (master section 21)
-- Impact report (summary):
--   * New table ls_calc3d_coeffs_065: tunable engineering coefficients, one active version.
--     RLS enabled, no direct grants -> reachable only through the reviewed RPCs below.
--   * Reuses the existing public.ls_project_estimates table for saved estimates (NO DDL on it).
--   * One additive storage read policy on storage.objects (ls_calc_plans_select) for plan files
--     uploaded by the owner into the private sazeyar-docs bucket; upload uses the existing
--     ls_docs_storage_insert path rule (<uid>/<file>).
--   * 9 functions: pure estimate (anon ok, no writes), save/mine/inquiry (authenticated),
--     coefficient view/save (admin/super_admin), plus internal helpers.
--   * Registry row tools.calculator3d -> live, route calc3d.
--   * No existing table, column, policy, function or data is modified or removed.
-- Rollback: 065_calc3d_ROLLBACK.sql (drops the new table, functions and storage policy and
--   restores the registry row; saved estimates inside the pre-existing ls_project_estimates are
--   deliberately left in place because that table predates this migration).
begin;
set local search_path = pg_catalog, public, pg_temp;

-- ------------------------------------------------------------ coefficients

create table if not exists public.ls_calc3d_coeffs_065 (
  version integer primary key,
  coefficients jsonb not null,
  active boolean not null default true,
  note text,
  updated_by uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists ls_calc3d_coeffs_065_active_uidx
  on public.ls_calc3d_coeffs_065 (active) where active;
alter table public.ls_calc3d_coeffs_065 enable row level security;
revoke all on public.ls_calc3d_coeffs_065 from public, anon, authenticated;

insert into public.ls_calc3d_coeffs_065 (version, coefficients, active, note)
select 1,
  '{
    "steel":    {"structural_steel_kg_m2": 45, "rebar_kg_m2": 12, "concrete_m3_m2": 0.22, "wall_m2_m2": 0.90, "deck_kg_m2": 12, "connectors_percent": 4},
    "concrete": {"structural_steel_kg_m2":  8, "rebar_kg_m2": 40, "concrete_m3_m2": 0.32, "wall_m2_m2": 1.00, "deck_kg_m2":  0, "connectors_percent": 3},
    "mixed":    {"structural_steel_kg_m2": 26, "rebar_kg_m2": 24, "concrete_m3_m2": 0.27, "wall_m2_m2": 0.95, "deck_kg_m2":  6, "connectors_percent": 4},
    "project_factors": {"residential": 1.00, "commercial": 1.05, "industrial": 1.15, "infrastructure": 1.25},
    "waste_percent": 5
  }'::jsonb,
  true,
  'نسخهٔ پایهٔ ضرایب برآورد؛ قابل تنظیم توسط مدیر'
where not exists (select 1 from public.ls_calc3d_coeffs_065);

-- ------------------------------------------------------------ internal helpers

create or replace function public.ls_calc3d_digits_065(p_text text)
returns text language sql immutable
set search_path = pg_catalog, public, pg_temp
as $$
  select trim(translate(coalesce(p_text, ''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'))
$$;
revoke all on function public.ls_calc3d_digits_065(text) from public, anon, authenticated;

create or replace function public.ls_calc3d_active_065()
returns jsonb language sql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select coalesce(
    (select c.coefficients from public.ls_calc3d_coeffs_065 c where c.active order by c.version desc limit 1),
    '{
      "steel":    {"structural_steel_kg_m2": 45, "rebar_kg_m2": 12, "concrete_m3_m2": 0.22, "wall_m2_m2": 0.90, "deck_kg_m2": 12, "connectors_percent": 4},
      "concrete": {"structural_steel_kg_m2":  8, "rebar_kg_m2": 40, "concrete_m3_m2": 0.32, "wall_m2_m2": 1.00, "deck_kg_m2":  0, "connectors_percent": 3},
      "mixed":    {"structural_steel_kg_m2": 26, "rebar_kg_m2": 24, "concrete_m3_m2": 0.27, "wall_m2_m2": 0.95, "deck_kg_m2":  6, "connectors_percent": 4},
      "project_factors": {"residential": 1.00, "commercial": 1.05, "industrial": 1.15, "infrastructure": 1.25},
      "waste_percent": 5
    }'::jsonb
  )
$$;
revoke all on function public.ls_calc3d_active_065() from public, anon, authenticated;

create or replace function public.ls_calc3d_valid_coeffs_065(p jsonb)
returns boolean language plpgsql immutable
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_s text;
  v_k text;
  v_max numeric;
  v_num numeric;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return false; end if;
  foreach v_s in array array['steel','concrete','mixed'] loop
    if jsonb_typeof(p -> v_s) <> 'object' then return false; end if;
    foreach v_k in array array['structural_steel_kg_m2','rebar_kg_m2','concrete_m3_m2','wall_m2_m2','deck_kg_m2','connectors_percent'] loop
      if jsonb_typeof(p -> v_s -> v_k) <> 'number' then return false; end if;
      v_max := case v_k
        when 'concrete_m3_m2' then 2
        when 'wall_m2_m2' then 5
        when 'deck_kg_m2' then 60
        when 'connectors_percent' then 15
        else 200 end;
      v_num := (p -> v_s ->> v_k)::numeric;
      if v_num < 0 or v_num > v_max then return false; end if;
    end loop;
  end loop;
  if jsonb_typeof(p -> 'project_factors') <> 'object' then return false; end if;
  foreach v_k in array array['residential','commercial','industrial','infrastructure'] loop
    if jsonb_typeof(p -> 'project_factors' -> v_k) <> 'number' then return false; end if;
    v_num := (p -> 'project_factors' ->> v_k)::numeric;
    if v_num < 0.5 or v_num > 2 then return false; end if;
  end loop;
  if jsonb_typeof(p -> 'waste_percent') <> 'number' then return false; end if;
  v_num := (p ->> 'waste_percent')::numeric;
  return v_num >= 0 and v_num <= 20;
end $$;
revoke all on function public.ls_calc3d_valid_coeffs_065(jsonb) from public, anon, authenticated;

-- ------------------------------------------------------------ pure estimate

create or replace function public.ls_calc3d_estimate_065(p_input jsonb)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_coeffs jsonb;
  v_floors int;
  v_structure text;
  v_project text;
  v_mode text;
  v_len numeric;
  v_wid numeric;
  v_area numeric;
  v_total numeric;
  v_factor numeric;
  v_waste numeric;
  v_struct jsonb;
  v_beam numeric;
  v_rebar numeric;
  v_sheet numeric;
  v_conn numeric;
  v_tonnage numeric;
  v_concrete numeric;
  v_wall numeric;
  v_mat record;
  v_n int;
  v_avg numeric;
  v_at timestamptz;
  v_lines jsonb := '[]'::jsonb;
  v_total_cost numeric := 0;
  v_cost_available boolean := false;
  v_cost_complete boolean := true;
  v_products jsonb;
  v_version int;
begin
  if jsonb_typeof(p_input) <> 'object' then
    raise exception 'ورودی محاسبه نامعتبر است.' using errcode = '22023';
  end if;
  if not public.ls_module_enabled_050('tools.calculator3d') then
    raise exception 'ماشین‌حساب سه‌بعدی در حال حاضر غیرفعال است.' using errcode = '42501';
  end if;

  if public.ls_calc3d_digits_065(p_input ->> 'floors') !~ '^[0-9]{1,2}$' then
    raise exception 'تعداد طبقات باید عددی بین ۱ تا ۴۰ باشد.' using errcode = '22023';
  end if;
  v_floors := (public.ls_calc3d_digits_065(p_input ->> 'floors'))::int;
  if v_floors < 1 or v_floors > 40 then
    raise exception 'تعداد طبقات باید عددی بین ۱ تا ۴۰ باشد.' using errcode = '22023';
  end if;

  v_structure := coalesce(nullif(trim(p_input ->> 'structure'), ''), 'steel');
  if v_structure not in ('steel', 'concrete', 'mixed') then
    raise exception 'نوع سازه نامعتبر است.' using errcode = '22023';
  end if;
  v_project := coalesce(nullif(trim(p_input ->> 'project'), ''), 'residential');
  if v_project not in ('residential', 'commercial', 'industrial', 'infrastructure') then
    raise exception 'نوع پروژه نامعتبر است.' using errcode = '22023';
  end if;

  v_mode := coalesce(nullif(trim(p_input ->> 'mode'), ''), 'dims');
  if v_mode = 'dims' then
    if public.ls_calc3d_digits_065(p_input ->> 'length') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$'
       or public.ls_calc3d_digits_065(p_input ->> 'width') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' then
      raise exception 'طول و عرض باید عددی بین ۳ تا ۳۰۰ متر باشند.' using errcode = '22023';
    end if;
    v_len := (public.ls_calc3d_digits_065(p_input ->> 'length'))::numeric;
    v_wid := (public.ls_calc3d_digits_065(p_input ->> 'width'))::numeric;
    if v_len < 3 or v_len > 300 or v_wid < 3 or v_wid > 300 then
      raise exception 'طول و عرض باید عددی بین ۳ تا ۳۰۰ متر باشند.' using errcode = '22023';
    end if;
    v_area := round(v_len * v_wid, 2);
  elsif v_mode = 'area' then
    if public.ls_calc3d_digits_065(p_input ->> 'area') !~ '^[0-9]{1,5}(\.[0-9]{1,2})?$' then
      raise exception 'مساحت هر طبقه باید عددی بین ۲۰ تا ۵۰۰۰۰ مترمربع باشد.' using errcode = '22023';
    end if;
    v_area := (public.ls_calc3d_digits_065(p_input ->> 'area'))::numeric;
    if v_area < 20 or v_area > 50000 then
      raise exception 'مساحت هر طبقه باید عددی بین ۲۰ تا ۵۰۰۰۰ مترمربع باشد.' using errcode = '22023';
    end if;
  else
    raise exception 'روش ورود ابعاد نامعتبر است.' using errcode = '22023';
  end if;

  v_total := round(v_area * v_floors, 2);
  if v_total > 500000 then
    raise exception 'زیربنای کل بیش از حد مجاز این ابزار است.' using errcode = '22023';
  end if;

  v_coeffs := public.ls_calc3d_active_065();
  v_struct := v_coeffs -> v_structure;
  v_factor := (v_coeffs -> 'project_factors' ->> v_project)::numeric;
  v_waste := 1 + (v_coeffs ->> 'waste_percent')::numeric / 100;

  v_beam  := round(v_total * (v_struct ->> 'structural_steel_kg_m2')::numeric * v_factor * v_waste / 1000, 2);
  v_rebar := round(v_total * (v_struct ->> 'rebar_kg_m2')::numeric * v_factor * v_waste / 1000, 2);
  v_sheet := round(v_total * (v_struct ->> 'deck_kg_m2')::numeric * v_factor * v_waste / 1000, 2);
  v_conn  := round((v_beam + v_rebar + v_sheet) * (v_struct ->> 'connectors_percent')::numeric / 100, 2);
  v_tonnage := round(v_beam + v_rebar + v_sheet + v_conn, 2);
  v_concrete := round(v_total * (v_struct ->> 'concrete_m3_m2')::numeric, 1);
  v_wall := round(v_total * (v_struct ->> 'wall_m2_m2')::numeric, 0);

  -- cost lines come only from the real market price table (IRR per ton); missing groups stay unpriced
  for v_mat in
    select * from (values
      ('beam',  'تیرآهن و مقاطع فولادی', v_beam,  '(تیرآهن|نبشی|ناودانی|پروفیل|قوطی)'),
      ('rebar', 'میلگرد و آرماتور',      v_rebar, '(میلگرد|آرماتور)'),
      ('sheet', 'ورق و پوشش فلزی',        v_sheet, '(ورق)')
    ) as t(mat_key, mat_name, qty_ton, kw)
  loop
    if v_mat.qty_ton is null or v_mat.qty_ton <= 0 then continue; end if;
    select count(*), round(avg(s.per_kg), 0), max(s.price_at)
      into v_n, v_avg, v_at
      from (
        select distinct on (p.id)
          p.id,
          case when lower(p.unit) in ('ton', 't', 'تن') then pr.price / 1000
               when lower(p.unit) in ('kg', 'کیلوگرم') then pr.price
               else null end as per_kg,
          coalesce(pr.valid_from, pr.created_at) as price_at
        from public.ls_products p
        join public.ls_product_prices pr on pr.product_id = p.id
        where p.status = 'active'
          and pr.currency = 'IRR'
          and pr.price > 0
          and p.name ~ v_mat.kw
        order by p.id, coalesce(pr.valid_from, pr.created_at) desc, pr.created_at desc
      ) s
      where s.per_kg is not null and s.per_kg > 0;
    if v_n > 0 and v_avg > 0 then
      v_cost_available := true;
      v_total_cost := v_total_cost + round(v_mat.qty_ton * v_avg * 1000, 0);
      v_lines := v_lines || jsonb_build_array(jsonb_build_object(
        'key', v_mat.mat_key,
        'name', v_mat.mat_name,
        'qty_ton', v_mat.qty_ton,
        'price_per_ton', v_avg * 1000,
        'amount', round(v_mat.qty_ton * v_avg * 1000, 0),
        'products', v_n,
        'last_price_at', v_at,
        'currency', 'IRR'
      ));
    else
      v_cost_complete := false;
    end if;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'name', q.name, 'unit', q.unit, 'price', q.price,
      'currency', q.currency, 'city', q.city, 'vendor', q.vendor, 'price_at', q.price_at
    ) order by q.rank, q.price_at desc nulls last), '[]'::jsonb)
    into v_products
    from (
      select p.id, p.name, p.unit, p.city, v.name as vendor, l.price, l.currency, l.price_at,
             case when p.name ~ '(میلگرد|آرماتور|تیرآهن|نبشی|ناودانی|پروفیل|قوطی|ورق)' then 1 else 2 end as rank
      from public.ls_products p
      join (
        select distinct on (x.product_id) x.product_id, x.price, x.currency,
               coalesce(x.valid_from, x.created_at) as price_at
        from public.ls_product_prices x
        where x.price > 0
        order by x.product_id, coalesce(x.valid_from, x.created_at) desc, x.created_at desc
      ) l on l.product_id = p.id
      left join public.ls_vendors v on v.id = p.vendor_id
      where p.status = 'active'
      order by rank, l.price_at desc nulls last
      limit 6
    ) q;

  select c.version into v_version from public.ls_calc3d_coeffs_065 c where c.active order by c.version desc limit 1;

  return jsonb_build_object(
    'ok', true,
    'kind', 'estimate',
    'inputs', jsonb_build_object(
      'floors', v_floors, 'structure', v_structure, 'project', v_project,
      'mode', v_mode, 'length', v_len, 'width', v_wid, 'area', v_area
    ),
    'area', jsonb_build_object('per_floor', v_area, 'total', v_total, 'floors', v_floors),
    'structure', v_structure,
    'project', v_project,
    'tonnage', v_tonnage,
    'materials', jsonb_build_array(
      jsonb_build_object('key', 'beam', 'name', 'تیرآهن و مقاطع فولادی', 'qty', v_beam, 'unit', 'ton'),
      jsonb_build_object('key', 'rebar', 'name', 'میلگرد و آرماتور', 'qty', v_rebar, 'unit', 'ton'),
      jsonb_build_object('key', 'sheet', 'name', 'ورق و پوشش فلزی', 'qty', v_sheet, 'unit', 'ton'),
      jsonb_build_object('key', 'connectors', 'name', 'اتصالات و پیچ و مهره', 'qty', v_conn, 'unit', 'ton'),
      jsonb_build_object('key', 'concrete', 'name', 'بتن', 'qty', v_concrete, 'unit', 'm3'),
      jsonb_build_object('key', 'walls', 'name', 'بلوک و دیوار', 'qty', v_wall, 'unit', 'm2')
    ),
    'cost', jsonb_build_object(
      'available', v_cost_available,
      'complete', v_cost_complete,
      'currency', 'IRR',
      'lines', v_lines,
      'total', v_total_cost,
      'basis', 'آخرین قیمت ثبت‌شده برای محصولات فعال فولادی با واحد تن/کیلوگرم و ارز ریال؛ اقلام بدون قیمت بازار جداگانه اعلام می‌شوند.'
    ),
    'products', v_products,
    'review_items', jsonb_build_array(
      'ابعاد، دهانه‌ها و موقعیت ستون‌ها باید از پلان سازهٔ تأییدشده استخراج و تأیید شود.',
      'بارگذاری ثقلی و لرزه‌ای و کنترل‌های سازه‌ای نیازمند بررسی مهندس سازه است.',
      'ظرفیت باربری خاک و طرح فونداسیون باید با گزارش ژئوتکنیک تأیید شود.',
      'مشخصات دقیق مقاطع، گرید فولاد و ضخامت ورق باید در نقشهٔ کارگاهی تعیین شود.',
      'مقدار نهایی مصالح و وزن سفارش فقط پس از تأیید طراح یا کارشناس متالینو قابل استناد است.'
    ),
    'disclaimer', 'این خروجی برآورد اولیه بر پایهٔ ورودی‌های شما و ضرایب قابل تنظیم است و محاسبهٔ مهندسی قطعی یا تعهد فروش نیست.',
    'coefficients_version', v_version,
    'plan_analysis', jsonb_build_object(
      'available', false,
      'extracted', '[]'::jsonb,
      'reason', 'تحلیل خودکار تصویر پلان در این نسخه فعال نیست؛ اطلاعات استخراج‌شدهٔ خودکار وجود ندارد.'
    )
  );
end $$;
revoke all on function public.ls_calc3d_estimate_065(jsonb) from public, anon, authenticated;
grant execute on function public.ls_calc3d_estimate_065(jsonb) to anon, authenticated, service_role;

-- ------------------------------------------------------------ save / my estimates

create or replace function public.ls_calc3d_save_065(p_input jsonb, p_project_name text default null, p_plan_path text default null)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_uid uuid := auth.uid();
  v_est jsonb;
  v_name text;
  v_plan text := nullif(trim(coalesce(p_plan_path, '')), '');
  v_id uuid;
  v_created timestamptz;
begin
  if v_uid is null then
    raise exception 'برای ذخیرهٔ برآورد ابتدا وارد حساب شوید.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.ls_profiles p where p.id = v_uid) then
    raise exception 'پروفایل کاربری یافت نشد؛ ابتدا پروفایل را تکمیل کنید.' using errcode = '42501';
  end if;

  v_est := public.ls_calc3d_estimate_065(p_input);

  v_name := trim(coalesce(p_project_name, ''));
  if char_length(v_name) < 2 then
    v_name := 'برآورد ماشین‌حساب سه‌بعدی';
  end if;
  if char_length(v_name) > 120 then
    raise exception 'نام پروژه حداکثر ۱۲۰ نویسه است.' using errcode = '22023';
  end if;

  if v_plan is not null then
    if v_plan !~ ('^' || v_uid::text || '/calc-plan-[A-Za-z0-9-]{8,64}\.(pdf|jpe?g|png|webp)$') then
      raise exception 'مسیر فایل پلان نامعتبر است.' using errcode = '22023';
    end if;
    if to_regclass('storage.objects') is not null then
      if not exists (select 1 from storage.objects o where o.bucket_id = 'sazeyar-docs' and o.name = v_plan) then
        raise exception 'فایل پلان در فضای ذخیره‌سازی یافت نشد.' using errcode = 'P0002';
      end if;
    end if;
  end if;

  insert into public.ls_project_estimates
    (customer_id, project_name, file_url, input_data, status, total_estimated_weight, confidence, ai_summary)
  values
    (v_uid, left(v_name, 120), v_plan,
     jsonb_build_object('schema', 'calc3d/1', 'inputs', p_input, 'result', v_est),
     'ready', (v_est ->> 'tonnage')::numeric, null, null)
  returning id, created_at into v_id, v_created;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'calc.saved', 'project_estimate', v_id,
    jsonb_build_object('structure', v_est ->> 'structure', 'floors', v_est -> 'inputs' ->> 'floors',
                       'tonnage', v_est ->> 'tonnage', 'has_plan', v_plan is not null));

  return jsonb_build_object('id', v_id, 'created_at', v_created, 'project_name', v_name,
                            'has_plan', v_plan is not null, 'estimate', v_est);
end $$;
revoke all on function public.ls_calc3d_save_065(jsonb, text, text) from public, anon, authenticated;
grant execute on function public.ls_calc3d_save_065(jsonb, text, text) to authenticated, service_role;

create or replace function public.ls_calc3d_mine_065()
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'برای مشاهدهٔ برآوردها ابتدا وارد حساب شوید.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id,
      'project_name', e.project_name,
      'status', e.status::text,
      'tonnage', e.total_estimated_weight,
      'created_at', e.created_at,
      'has_plan', e.file_url is not null,
      'structure', e.input_data -> 'result' ->> 'structure',
      'floors', e.input_data -> 'result' -> 'inputs' ->> 'floors',
      'total_area', e.input_data -> 'result' -> 'area' ->> 'total',
      'inquiry', e.input_data -> 'inquiry'
    ) order by e.created_at desc)
    from (
      select * from public.ls_project_estimates
      where customer_id = v_uid
      order by created_at desc
      limit 20
    ) e
  ), '[]'::jsonb);
end $$;
revoke all on function public.ls_calc3d_mine_065() from public, anon, authenticated;
grant execute on function public.ls_calc3d_mine_065() to authenticated, service_role;

-- ------------------------------------------------------------ inquiry into CRM

create or replace function public.ls_calc3d_inquiry_065(p_id uuid, p_contact jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_uid uuid := auth.uid();
  e public.ls_project_estimates%rowtype;
  v_res jsonb;
  v_name text;
  v_phone text;
  v_city text;
  v_note text;
  v_lead uuid;
  v_updated boolean := false;
  v_products text[];
  v_budget numeric;
  v_tonnage numeric;
  v_payload jsonb;
  v_score smallint;
  v_notes text;
begin
  if v_uid is null then
    raise exception 'برای ارسال استعلام ابتدا وارد حساب شوید.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_contact) <> 'object' then
    raise exception 'اطلاعات تماس نامعتبر است.' using errcode = '22023';
  end if;

  select * into e from public.ls_project_estimates where id = p_id;
  if not found then
    raise exception 'برآورد یافت نشد.' using errcode = 'P0002';
  end if;
  if e.customer_id is distinct from v_uid then
    raise exception 'این برآورد متعلق به شما نیست.' using errcode = '42501';
  end if;
  if e.status = 'converted' then
    raise exception 'برای این برآورد قبلاً استعلام ثبت شده است.' using errcode = '22023';
  end if;
  v_res := e.input_data -> 'result';
  if v_res is null then
    raise exception 'نتیجهٔ برآورد در دسترس نیست؛ دوباره محاسبه کنید.' using errcode = '22023';
  end if;

  v_name := trim(coalesce(p_contact ->> 'full_name', ''));
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'نام و نام خانوادگی الزامی است.' using errcode = '22023';
  end if;
  v_phone := regexp_replace(public.ls_calc3d_digits_065(p_contact ->> 'phone'), '[^0-9+]', '', 'g');
  if v_phone !~ '^\+?[0-9]{7,15}$' then
    raise exception 'شماره تماس نامعتبر است.' using errcode = '22023';
  end if;
  v_city := nullif(trim(coalesce(p_contact ->> 'city', '')), '');
  if v_city is not null and char_length(v_city) > 80 then
    raise exception 'نام شهر حداکثر ۸۰ نویسه است.' using errcode = '22023';
  end if;
  v_note := left(nullif(trim(coalesce(p_contact ->> 'note', '')), ''), 500);

  select array_agg(m ->> 'name' order by m ->> 'key')
    into v_products
    from jsonb_array_elements(v_res -> 'materials') m
    where m ->> 'unit' = 'ton' and m ->> 'key' <> 'connectors';
  v_tonnage := (v_res ->> 'tonnage')::numeric;
  v_budget := case when (v_res -> 'cost' ->> 'available')::boolean
                   and (v_res -> 'cost' ->> 'total') ~ '^[0-9]{1,15}$'
              then (v_res -> 'cost' ->> 'total')::numeric else null end;

  v_payload := jsonb_build_object(
    'tonnage', to_char(v_tonnage, 'FM999999999990.00'),
    'budget', case when v_budget is not null then v_budget::text else null end,
    'needed_products', to_jsonb(coalesce(v_products, '{}'::text[])),
    'purchase_timing', 'unknown'
  );
  v_score := public.ls_crm_score_060(v_payload);

  v_notes := left(
    'برآورد ماشین‌حساب سه‌بعدی (برآورد ' || p_id || '): ' ||
    (v_res ->> 'tonnage') || ' تن، ' ||
    (v_res -> 'area' ->> 'total') || ' مترمربع در ' || (v_res -> 'inputs' ->> 'floors') || ' طبقه. ' ||
    coalesce('یادداشت مشتری: ' || v_note, ''),
    4000);

  select id into v_lead from public.ls_crm_leads_060
   where customer_id = v_uid and stage in ('new', 'contacted', 'qualified')
   order by created_at desc limit 1;

  if v_lead is null then
    insert into public.ls_crm_leads_060
      (customer_id, full_name, phone, country, city, project_type, purchase_volume,
       needed_products, tonnage, purchase_timing, budget, source, score, notes, created_by)
    values
      (v_uid, v_name, v_phone, 'ایران', v_city,
       case v_res ->> 'project' when 'residential' then 'مسکونی' when 'commercial' then 'تجاری'
            when 'industrial' then 'صنعتی' else 'زیرساختی' end,
       (v_res ->> 'tonnage') || ' تن (برآورد)', coalesce(v_products, '{}'::text[]),
       v_tonnage, 'unknown', v_budget, 'calculator3d', v_score, v_notes, v_uid)
    returning id into v_lead;
  else
    v_updated := true;
    update public.ls_crm_leads_060 set
      full_name = v_name, phone = v_phone,
      city = coalesce(v_city, city),
      project_type = case v_res ->> 'project' when 'residential' then 'مسکونی' when 'commercial' then 'تجاری'
            when 'industrial' then 'صنعتی' else 'زیرساختی' end,
      purchase_volume = (v_res ->> 'tonnage') || ' تن (برآورد)',
      needed_products = coalesce(v_products, '{}'::text[]),
      tonnage = v_tonnage,
      budget = coalesce(v_budget, budget),
      source = 'calculator3d',
      score = v_score,
      notes = v_notes,
      updated_at = now()
    where id = v_lead;
  end if;

  update public.ls_project_estimates
    set status = 'converted',
        input_data = input_data || jsonb_build_object('inquiry', jsonb_build_object('lead_id', v_lead, 'at', now(), 'updated', v_updated)),
        updated_at = now()
    where id = p_id;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'calc.inquiry', 'project_estimate', p_id,
    jsonb_build_object('lead_id', v_lead, 'updated', v_updated, 'tonnage', v_tonnage,
                       'budget', v_budget, 'source', 'calculator3d'));
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'crm.lead.submitted', 'crm_lead', v_lead,
    jsonb_build_object('source', 'calculator3d', 'estimate_id', p_id, 'updated', v_updated, 'score', v_score));

  return jsonb_build_object('estimate_id', p_id, 'lead_id', v_lead, 'updated', v_updated,
                            'score', v_score, 'estimate_status', 'converted');
end $$;
revoke all on function public.ls_calc3d_inquiry_065(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.ls_calc3d_inquiry_065(uuid, jsonb) to authenticated, service_role;

-- ------------------------------------------------------------ coefficients admin

create or replace function public.ls_calc3d_coeffs_view_065()
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.ls_calc3d_coeffs_065%rowtype;
  v_name text;
begin
  if v_uid is null or not public.ls_is_admin() then
    raise exception 'دسترسی مدیریت ضرایب محاسبه لازم است.' using errcode = '42501';
  end if;
  select * into v_row from public.ls_calc3d_coeffs_065 where active order by version desc limit 1;
  if not found then
    return jsonb_build_object('version', null, 'coefficients', public.ls_calc3d_active_065());
  end if;
  select full_name into v_name from public.ls_profiles where id = v_row.updated_by;
  return jsonb_build_object(
    'version', v_row.version,
    'coefficients', v_row.coefficients,
    'note', v_row.note,
    'updated_at', v_row.created_at,
    'updated_by', v_name
  );
end $$;
revoke all on function public.ls_calc3d_coeffs_view_065() from public, anon, authenticated;
grant execute on function public.ls_calc3d_coeffs_view_065() to authenticated, service_role;

create or replace function public.ls_calc3d_set_coeffs_065(p_coeffs jsonb, p_note text default null)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_uid uuid := auth.uid();
  v_version int;
begin
  if v_uid is null or not public.ls_is_admin() then
    raise exception 'دسترسی مدیریت ضرایب محاسبه لازم است.' using errcode = '42501';
  end if;
  if not public.ls_calc3d_valid_coeffs_065(p_coeffs) then
    raise exception 'ضرایب نامعتبر است؛ همهٔ مقادیر باید عددی و در بازهٔ مجاز باشند.' using errcode = '22023';
  end if;
  update public.ls_calc3d_coeffs_065 set active = false where active;
  select coalesce(max(version), 0) + 1 into v_version from public.ls_calc3d_coeffs_065;
  insert into public.ls_calc3d_coeffs_065 (version, coefficients, active, note, updated_by)
  values (v_version, p_coeffs, true, left(nullif(trim(coalesce(p_note, '')), ''), 300), v_uid);
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'calc.coeffs_saved', 'calc_coeffs', null,
    jsonb_build_object('version', v_version, 'waste_percent', (p_coeffs ->> 'waste_percent')::numeric));
  return jsonb_build_object('version', v_version, 'coefficients', p_coeffs);
end $$;
revoke all on function public.ls_calc3d_set_coeffs_065(jsonb, text) from public, anon, authenticated;
grant execute on function public.ls_calc3d_set_coeffs_065(jsonb, text) to authenticated, service_role;

-- ------------------------------------------------------------ private plan storage

create or replace function public.ls_calc3d_plan_readable_065(p_name text)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and (
    public.ls_is_admin()
    or exists (
      select 1 from public.ls_project_estimates e
      where e.file_url = p_name and e.customer_id = auth.uid()
    )
  )
$$;
revoke all on function public.ls_calc3d_plan_readable_065(text) from public, anon, authenticated;
grant execute on function public.ls_calc3d_plan_readable_065(text) to authenticated;

do $policy$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists ls_calc_plans_select on storage.objects';
    execute 'create policy ls_calc_plans_select on storage.objects for select to authenticated using (bucket_id = ''sazeyar-docs'' and public.ls_calc3d_plan_readable_065(name))';
  end if;
end $policy$;

-- ------------------------------------------------------------ registry

insert into public.ls_module_registry_050 (key, title, route, permission, flag_key, phase, status, sort_order, icon, parent, description)
values ('tools.calculator3d', 'ماشین‌حساب سه‌بعدی', 'calc3d',
  array['customer', 'vendor_owner', 'vendor_staff', 'operations', 'support', 'admin', 'super_admin'],
  null, 7, 'live', 150, 'box', null,
  'ماشین‌حساب تعاملی سه‌بعدی ساختمان با تخمین مصالح، تناژ و هزینهٔ فولاد از قیمت واقعی بازار، محصولات پیشنهادی زنده، بارگذاری پلان و ارسال استعلام به CRM')
on conflict (key) do update set
  title = excluded.title,
  route = excluded.route,
  permission = excluded.permission,
  phase = excluded.phase,
  status = excluded.status,
  sort_order = excluded.sort_order,
  icon = excluded.icon,
  parent = excluded.parent,
  description = excluded.description,
  updated_at = now();

commit;
