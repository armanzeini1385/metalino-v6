-- 070: demo activity data for Metalino, removable with one call.
--
-- Impact (additive only):
--   * creates two bookkeeping tables (ls_demo_objects_070, ls_demo_runs_070);
--   * creates five functions (track, seed, purge, status, public mode);
--   * no existing table, policy, function or row is altered or deleted.
--   * the seed function writes only rows whose ids are recorded in
--     ls_demo_objects_070, so purge can remove exactly those rows and never
--     touch real data. Order/quote/payment identifiers are prefixed "DEMO-".
--   * execution is limited to super_admin; purge also requires the exact
--     confirmation phrase and removes the demo auth accounts afterwards.
--   * the only public exposure is a boolean "demo mode active" flag.
--
-- Rollback: 070_demo_seed_ROLLBACK.sql (drops the two tables and five
-- functions; demo rows are removed first by ls_demo_purge_070 if present).
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_demo_objects_070 (
  table_name text not null,
  row_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (table_name, row_id)
);
comment on table public.ls_demo_objects_070 is
  'Registry of every row created by demo seeding. Purge deletes exactly these rows.';

create table if not exists public.ls_demo_runs_070 (
  id bigserial primary key,
  seeded_at timestamptz not null default clock_timestamp(),
  seeded_by uuid references public.ls_profiles(id) on delete set null,
  summary jsonb not null default '{}'::jsonb,
  purged_at timestamptz,
  purged_by uuid references public.ls_profiles(id) on delete set null
);
comment on table public.ls_demo_runs_070 is 'Audit of demo seed and purge runs.';

alter table public.ls_demo_objects_070 enable row level security;
alter table public.ls_demo_runs_070 enable row level security;

drop policy if exists ls_demo_objects_admin_070 on public.ls_demo_objects_070;
create policy ls_demo_objects_admin_070 on public.ls_demo_objects_070
  for select to authenticated using (public.ls_is_admin());
drop policy if exists ls_demo_runs_admin_070 on public.ls_demo_runs_070;
create policy ls_demo_runs_admin_070 on public.ls_demo_runs_070
  for select to authenticated using (public.ls_is_admin());

revoke all on public.ls_demo_objects_070 from anon, authenticated;
revoke all on public.ls_demo_runs_070 from anon, authenticated;
grant select on public.ls_demo_objects_070 to authenticated;
grant select on public.ls_demo_runs_070 to authenticated;

create or replace function public.ls_demo_track_070(p_table text, p_id uuid)
returns void
language sql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  insert into public.ls_demo_objects_070(table_name, row_id)
  values (p_table, p_id)
  on conflict do nothing;
$$;
revoke all on function public.ls_demo_track_070(text, uuid) from public, anon, authenticated;

-- Public flag used by the app banner. Reveals only that demo data is loaded.
create or replace function public.ls_demo_mode_070()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select jsonb_build_object(
    'active', exists (select 1 from public.ls_demo_runs_070 where purged_at is null),
    'seeded_at', (select max(seeded_at) from public.ls_demo_runs_070 where purged_at is null)
  );
$$;
revoke all on function public.ls_demo_mode_070() from public;
grant execute on function public.ls_demo_mode_070() to anon, authenticated;

create or replace function public.ls_demo_status_070()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  if not coalesce(public.ls_is_admin(), false) then
    raise exception 'Administrator access required';
  end if;
  return jsonb_build_object(
    'active', exists (select 1 from public.ls_demo_runs_070 where purged_at is null),
    'last_run', (select to_jsonb(r) - 'seeded_by' - 'purged_by'
                 from public.ls_demo_runs_070 r order by id desc limit 1),
    'counts', (select coalesce(jsonb_object_agg(table_name, n), '{}'::jsonb)
               from (select table_name, count(*) n
                     from public.ls_demo_objects_070 group by table_name) c)
  );
end;
$$;
revoke all on function public.ls_demo_status_070() from public;
grant execute on function public.ls_demo_status_070() to authenticated;

create or replace function public.ls_demo_seed_070()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $fn$
declare
  v_actor uuid := auth.uid();
  v_super uuid; v_admin uuid; v_ops uuid; v_support uuid; v_qc uuid;
  v_v1 uuid; v_v2 uuid; v_v3 uuid; v_staff uuid;
  v_c1 uuid; v_c2 uuid; v_c3 uuid; v_c4 uuid;
  v_vendors uuid[]; v_customers uuid[]; v_orders uuid[];
  v_products uuid[] := '{}'; v_price numeric[] := '{}';
  v_g1 uuid[] := '{}'; v_g2 uuid[] := '{}'; v_g3 uuid[] := '{}';
  v_p1 numeric[] := '{}'; v_p2 numeric[] := '{}'; v_p3 numeric[] := '{}';
  v_names text[]; v_cities text[] := array['تهران','کرج','اصفهان','مشهد','شیراز','تبریز'];
  v_id uuid; v_oid uuid; v_i int; v_j int; v_k int; v_n int; v_n2 int;
  v_qty numeric; v_price_ton numeric; v_total numeric; v_ts timestamptz;
  v_qitem_ids uuid[]; v_qitem_pid uuid[]; v_qitem_qty numeric[]; v_qitem_price numeric[];
  v_offer uuid; v_off_status text;
  r record; q record;
begin
  if v_actor is null or not exists (
    select 1 from public.ls_profiles where id = v_actor and role::text = 'super_admin'
  ) then
    raise exception 'Super administrator access required';
  end if;
  if exists (select 1 from public.ls_demo_runs_070 where purged_at is null) then
    raise exception 'Demo data is already loaded; purge it first';
  end if;

  select p.id into v_super from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.superadmin@metalino.test';
  select p.id into v_admin from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.admin@metalino.test';
  select p.id into v_ops from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.operations@metalino.test';
  select p.id into v_support from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.support@metalino.test';
  select p.id into v_qc from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.qc@metalino.test';
  select p.id into v_v1 from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.vendor1@metalino.test';
  select p.id into v_v2 from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.vendor2@metalino.test';
  select p.id into v_v3 from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.vendor3@metalino.test';
  select p.id into v_staff from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.vendorstaff@metalino.test';
  select p.id into v_c1 from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.customer1@metalino.test';
  select p.id into v_c2 from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.customer2@metalino.test';
  select p.id into v_c3 from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.customer3@metalino.test';
  select p.id into v_c4 from auth.users u join public.ls_profiles p on p.id = u.id
    where lower(u.email) = 'demo.customer4@metalino.test';

  if v_super is null or v_admin is null or v_ops is null or v_support is null or v_qc is null
     or v_v1 is null or v_v2 is null or v_v3 is null or v_staff is null
     or v_c1 is null or v_c2 is null or v_c3 is null or v_c4 is null then
    raise exception 'Demo accounts are missing; create the demo.* accounts before seeding';
  end if;

  -- Roles and identity of the demo staff accounts.
  update public.ls_profiles set role = 'super_admin', full_name = 'مدیر ارشد نمایشی', phone = '09120000001', updated_at = clock_timestamp() where id = v_super;
  update public.ls_profiles set role = 'admin', full_name = 'مدیر پلتفرم نمایشی', phone = '09120000002', updated_at = clock_timestamp() where id = v_admin;
  update public.ls_profiles set role = 'operations', full_name = 'کارشناس عملیات نمایشی', phone = '09120000003', updated_at = clock_timestamp() where id = v_ops;
  update public.ls_profiles set role = 'support', full_name = 'کارشناس پشتیبانی نمایشی', phone = '09120000004', updated_at = clock_timestamp() where id = v_support;
  update public.ls_profiles set role = 'qc', full_name = 'کارشناس کیفیت نمایشی', phone = '09120000005', updated_at = clock_timestamp() where id = v_qc;
  update public.ls_profiles set role = 'vendor_owner', full_name = 'مالک فولاد آریا تهران', phone = '09121000001', updated_at = clock_timestamp() where id = v_v1;
  update public.ls_profiles set role = 'vendor_owner', full_name = 'مالک آهن‌گستر البرز', phone = '09121000002', updated_at = clock_timestamp() where id = v_v2;
  update public.ls_profiles set role = 'vendor_owner', full_name = 'مالک مقاطع پارس اصفهان', phone = '09121000003', updated_at = clock_timestamp() where id = v_v3;
  update public.ls_profiles set role = 'vendor_staff', full_name = 'کارشناس فروش آریا', phone = '09121000004', updated_at = clock_timestamp() where id = v_staff;
  update public.ls_profiles set role = 'customer', full_name = 'شرکت ساختمانی آرین‌سازه', phone = '09122000001', updated_at = clock_timestamp() where id = v_c1;
  update public.ls_profiles set role = 'customer', full_name = 'پیمانکاری عمرانی نوین', phone = '09122000002', updated_at = clock_timestamp() where id = v_c2;
  update public.ls_profiles set role = 'customer', full_name = 'صنایع فلزی مهرگان', phone = '09122000003', updated_at = clock_timestamp() where id = v_c3;
  update public.ls_profiles set role = 'customer', full_name = 'رضا محمدی', phone = '09122000004', updated_at = clock_timestamp() where id = v_c4;

  -- Demo accounts become part of the purge manifest (auth users are removed on purge).
  perform public.ls_demo_track_070('auth.users', v_super);
  perform public.ls_demo_track_070('auth.users', v_admin);
  perform public.ls_demo_track_070('auth.users', v_ops);
  perform public.ls_demo_track_070('auth.users', v_support);
  perform public.ls_demo_track_070('auth.users', v_qc);
  perform public.ls_demo_track_070('auth.users', v_v1);
  perform public.ls_demo_track_070('auth.users', v_v2);
  perform public.ls_demo_track_070('auth.users', v_v3);
  perform public.ls_demo_track_070('auth.users', v_staff);
  perform public.ls_demo_track_070('auth.users', v_c1);
  perform public.ls_demo_track_070('auth.users', v_c2);
  perform public.ls_demo_track_070('auth.users', v_c3);
  perform public.ls_demo_track_070('auth.users', v_c4);

  v_vendors := array[v_v1, v_v2, v_v3];
  v_customers := array[v_c1, v_c2, v_c3, v_c4];

  -- Vendors -----------------------------------------------------------------
  insert into public.ls_vendors(owner_id, name, slug, city, description, status, verified, local_seo_score)
  values (v_v1, 'فولاد آریا تهران', 'demo-foolad-aria', 'تهران',
    'پخش میلگرد، تیرآهن و ورق با موجودی انبار تهران (فروشندهٔ نمایشی).', 'active', true, 86)
  returning id into v_id;
  perform public.ls_demo_track_070('ls_vendors', v_id);
  insert into public.ls_vendor_users(vendor_id, user_id, is_manager) values (v_id, v_v1, true), (v_id, v_staff, false);

  insert into public.ls_vendors(owner_id, name, slug, city, description, status, verified, local_seo_score)
  values (v_v2, 'آهن‌گستر البرز', 'demo-ahan-gostar', 'کرج',
    'تأمین مقاطع سنگین و لولهٔ صنعتی برای پروژه‌های عمرانی (فروشندهٔ نمایشی).', 'active', true, 78)
  returning id into v_id;
  perform public.ls_demo_track_070('ls_vendors', v_id);
  insert into public.ls_vendor_users(vendor_id, user_id, is_manager) values (v_id, v_v2, true);

  insert into public.ls_vendors(owner_id, name, slug, city, description, status, verified, local_seo_score)
  values (v_v3, 'مقاطع پارس اصفهان', 'demo-maghate-pars', 'اصفهان',
    'نبشی، ناودانی و پروفیل کارخانه‌ای با ارسال به سراسر کشور (فروشندهٔ نمایشی).', 'active', true, 82)
  returning id into v_id;
  perform public.ls_demo_track_070('ls_vendors', v_id);
  insert into public.ls_vendor_users(vendor_id, user_id, is_manager) values (v_id, v_v3, true);

  -- Customer profiles -------------------------------------------------------
  insert into public.ls_customer_profiles(user_id, company_name, customer_type, project_type) values
    (v_c1, 'شرکت ساختمانی آرین‌سازه', 'company', 'ساختمان مسکونی'),
    (v_c2, 'پیمانکاری عمرانی نوین', 'company', 'پروژهٔ راه و پل'),
    (v_c3, 'صنایع فلزی مهرگان', 'company', 'سازهٔ فلزی صنعتی'),
    (v_c4, 'رضا محمدی', 'individual', 'بازسازی')
  on conflict (user_id) do nothing;
  insert into public.ls_addresses(user_id, title, recipient_name, phone, province, city, address_line, postal_code, is_default) values
    (v_c1, 'دفتر مرکزی', 'شرکت آرین‌سازه', '02188000001', 'تهران', 'تهران', 'خیابان ولیعصر، برج آرین، طبقه ۷', '1968711111', true),
    (v_c2, 'کارگاه پروژه', 'مهندس کاظمی', '02188000002', 'البرز', 'کرج', 'جاده مهرشهر، کارگاه پروژه ۲', '3149911111', true),
    (v_c3, 'انبار مرکزی', 'واحد خرید مهرگان', '03133000003', 'اصفهان', 'اصفهان', 'شهرک صنعتی جی، خیابان ۱۲', '8149911111', true),
    (v_c4, 'آدرس تحویل', 'رضا محمدی', '09122000004', 'تهران', 'تهران', 'خیابان آیت‌الله کاشانی، پلاک ۴۵', '1345911111', true);

  -- Products ----------------------------------------------------------------
  for r in select p from jsonb_array_elements($products$[
    {"name":"میلگرد آجدار A3 سایز ۱۶","spec":"استاندارد A3، شاخه ۱۲ متری","slug":"demo-rebar-16","cat":"rebar","vendor":1,"price":418000,"stock":45000,"photo":"category-rebar"},
    {"name":"میلگرد آجدار A3 سایز ۲۰","spec":"استاندارد A3، شاخه ۱۲ متری","slug":"demo-rebar-20","cat":"rebar","vendor":2,"price":421500,"stock":38000,"photo":"category-rebar"},
    {"name":"میلگرد آجدار A3 سایز ۱۲","spec":"استاندارد A3، کلاف و شاخه","slug":"demo-rebar-12","cat":"rebar","vendor":3,"price":425000,"stock":52000,"photo":"category-rebar"},
    {"name":"تیرآهن ۱۴ IPE","spec":"Ipe ۱۴، شاخه ۱۲ متری","slug":"demo-beam-14","cat":"beam","vendor":1,"price":396000,"stock":22000,"photo":"category-beam"},
    {"name":"تیرآهن ۱۸ IPE","spec":"Ipe ۱۸، شاخه ۱۲ متری","slug":"demo-beam-18","cat":"beam","vendor":2,"price":393500,"stock":18500,"photo":"category-beam"},
    {"name":"تیرآهن ۲۰ IPE","spec":"Ipe ۲۰، شاخه ۱۲ متری","slug":"demo-beam-20","cat":"beam","vendor":3,"price":391000,"stock":16000,"photo":"category-beam"},
    {"name":"نبشی ۶۰×۶","spec":"ضخامت ۶ میلی‌متر، شاخه ۶ متری","slug":"demo-angle-60","cat":"angle-channel","vendor":1,"price":402000,"stock":26000,"photo":"category-angle"},
    {"name":"نبشی ۸۰×۸","spec":"ضخامت ۸ میلی‌متر، شاخه ۶ متری","slug":"demo-angle-80","cat":"angle-channel","vendor":2,"price":398500,"stock":21000,"photo":"category-angle"},
    {"name":"ناودانی ۱۴","spec":"ناودانی UPN ۱۴، شاخه ۶ متری","slug":"demo-channel-14","cat":"angle-channel","vendor":3,"price":401500,"stock":17500,"photo":"category-sections"},
    {"name":"ورق گالوانیزه کرکره‌ای ۰٫۵","spec":"عرض ۱۰۰ سانتی‌متر، گالوانیزه","slug":"demo-sheet-corrugated","cat":"sheet","vendor":1,"price":514000,"stock":9000,"photo":"product-corrugated"},
    {"name":"ورق سیاه ۶ میل","spec":"ST37، ابعاد ۱۵۰۰×۶۰۰۰","slug":"demo-sheet-black-6","cat":"sheet","vendor":2,"price":386000,"stock":34000,"photo":"category-sections"},
    {"name":"ورق آجدار ۳ میل","spec":"A283، ابعاد ۱۵۰۰×۶۰۰۰","slug":"demo-sheet-checkered","cat":"sheet","vendor":3,"price":392000,"stock":28000,"photo":"category-sections"},
    {"name":"کویل فولادی ۲ میل","spec":"گرید ST12، عرض ۱۲۰۰","slug":"demo-coil-2","cat":"sheet","vendor":1,"price":388500,"stock":12000,"photo":"category-coil"},
    {"name":"لوله مانیسمان ۲ اینچ","spec":"بدون درز، شید ۸۰","slug":"demo-pipe-seamless-2","cat":"pipe","vendor":2,"price":618000,"stock":4200,"photo":"category-pipe"},
    {"name":"لوله اسپیرال ۲۴ اینچ","spec":"ضخامت ۸ میلی‌متر، آب‌بندی","slug":"demo-pipe-spiral-24","cat":"pipe","vendor":3,"price":472000,"stock":2600,"photo":"category-pipe"},
    {"name":"قوطی پروفیل ۴۰×۴۰","spec":"ضخامت ۲ میلی‌متر، ۶ متری","slug":"demo-profile-40","cat":"profile","vendor":1,"price":429000,"stock":31000,"photo":"category-profile"},
    {"name":"پروفیل زد ۲ میل","spec":"گالوانیزه، شاخه ۶ متری","slug":"demo-profile-z","cat":"profile","vendor":2,"price":433000,"stock":24000,"photo":"category-profile"},
    {"name":"سیم مفتول گالوانیزه ۲٫۵","spec":"کلاف ۱۰۰ کیلوگرمی","slug":"demo-wire-2-5","cat":"wire-cable","vendor":3,"price":356000,"stock":19000,"photo":""},
    {"name":"میلگرد استیل ۳۰۴","spec":"قطر ۱۶، استاندارد ۳۰۴","slug":"demo-steel-304","cat":"steel","vendor":1,"price":742000,"stock":3800,"photo":""}
  ]$products$::jsonb) as x(p)
  loop
    v_i := coalesce(v_i, 0) + 1;
    insert into public.ls_products(vendor_id, category_id, sku, name, slug, specification, unit, status, brand, city, attributes)
    values (
      v_vendors[(r.p->>'vendor')::int],
      (select id from public.ls_categories where slug = r.p->>'cat'),
      'DEMO-' || lpad(v_i::text, 4, '0'),
      r.p->>'name',
      r.p->>'slug',
      r.p->>'spec',
      'kg',
      'active',
      'تولید داخل',
      (select city from public.ls_vendors where id = v_vendors[(r.p->>'vendor')::int]),
      jsonb_build_object('photo', coalesce(r.p->>'photo', ''), 'standard', 'demo')
    )
    returning id into v_id;
    perform public.ls_demo_track_070('ls_products', v_id);
    v_products := v_products || v_id;
    v_price := v_price || (r.p->>'price')::numeric;
    if (r.p->>'vendor')::int = 1 then v_g1 := v_g1 || v_id; v_p1 := v_p1 || (r.p->>'price')::numeric;
    elsif (r.p->>'vendor')::int = 2 then v_g2 := v_g2 || v_id; v_p2 := v_p2 || (r.p->>'price')::numeric;
    else v_g3 := v_g3 || v_id; v_p3 := v_p3 || (r.p->>'price')::numeric; end if;
    -- Reserved quantity is derived later from ls_order_holds (017 integrity view).
    insert into public.ls_inventory(product_id, available_qty, reserved_qty)
    values (v_id, (r.p->>'stock')::numeric, 0);
    for v_j in 0..3 loop
      insert into public.ls_product_prices(product_id, price, currency, price_type, valid_from, valid_to, source)
      values (
        v_id,
        round((r.p->>'price')::numeric * (1 - 0.018 * v_j)),
        'IRR', 'spot',
        clock_timestamp() - make_interval(days => v_j * 21),
        case when v_j = 0 then null else clock_timestamp() - make_interval(days => (v_j - 1) * 21) end,
        'demo'
      );
    end loop;
  end loop;

  -- Quotes and offers -------------------------------------------------------
  -- Demo offers are written with historical statuses, so the vendor-side write
  -- guard (which expects a live authenticated vendor) is suspended inside this
  -- transaction only; it is re-enabled before the function returns and any
  -- failure rolls the DDL back automatically.
  execute 'alter table public.ls_quote_offers disable trigger trg_ls_quote_offer_write_002b';
  execute 'alter table public.ls_quote_offer_items disable trigger trg_ls_quote_offer_item_002b';
  v_names := array['استعلام میلگرد پروژهٔ برج ۱۲','خرید تیرآهن برای سقف کارگاه','تأمین نبشی و ناودانی سوله','استعلام ورق گالوانیزه','خرید لولهٔ مانیسمان','مقاطع موردنیاز فاز دوم','استعلام قوطی پروفیل','تأمین میلگرد و تیرآهن','خرید ورق سیاه کارخانه','استعلام پروفیل و لوله','خرید مفتول گالوانیزه','تأمین استیل ۳۰۴'];
  for v_i in 1..12 loop
    v_ts := clock_timestamp() - make_interval(days => (v_i * 3 + 1));
    insert into public.ls_quotes(customer_id, vendor_id, status, notes, requested_at, expires_at, request_mode)
    values (
      v_customers[((v_i - 1) % 4) + 1],
      v_vendors[((v_i - 1) % 3) + 1],
      (array['submitted','priced','priced','accepted','submitted','draft','expired','priced','rejected','accepted','submitted','expired'])[v_i]::ls_quote_status,
      'درخواست نمایشی — ' || v_names[v_i] || '؛ تحویل ' || v_cities[((v_i * 2) % 6) + 1] || '.',
      v_ts, v_ts + interval '14 days', 'structured'
    )
    returning id into v_oid;
    perform public.ls_demo_track_070('ls_quotes', v_oid);

    v_qitem_ids := '{}'; v_qitem_pid := '{}'; v_qitem_qty := '{}'; v_qitem_price := '{}';
    for v_j in 1..(1 + v_i % 2) loop
      v_k := ((v_i * 3 + v_j) % array_length(v_products, 1)) + 1;
      v_qty := 5 + ((v_i * 4 + v_j * 3) % 26);
      v_price_ton := round(v_price[v_k] * 1000);
      insert into public.ls_quote_items(quote_id, product_id, requested_quantity, quoted_unit_price, notes, requested_unit)
      values (v_oid, v_products[v_k], v_qty, null, 'نمونهٔ نمایشی', 'ton')
      returning id into v_id;
      v_qitem_ids := v_qitem_ids || v_id;
      v_qitem_pid := v_qitem_pid || v_products[v_k];
      v_qitem_qty := v_qitem_qty || v_qty;
      v_qitem_price := v_qitem_price || v_price_ton;
    end loop;

    if (array['submitted','priced','priced','accepted','submitted','draft','expired','priced','rejected','accepted','submitted','expired'])[v_i] in ('priced','accepted','expired','rejected') then
      for v_k in 1..2 loop
        v_total := 0;
        for v_j in 1..array_length(v_qitem_qty, 1) loop
          v_total := v_total + v_qitem_qty[v_j] * round(v_qitem_price[v_j] * (1 + (v_k * 0.012) - 0.006));
        end loop;
        v_off_status := case
          when (array['submitted','priced','priced','accepted','submitted','draft','expired','priced','rejected','accepted','submitted','expired'])[v_i] = 'accepted' and v_k = 1 then 'accepted'
          when (array['submitted','priced','priced','accepted','submitted','draft','expired','priced','rejected','accepted','submitted','expired'])[v_i] = 'accepted' then 'rejected'
          else 'submitted' end;
        insert into public.ls_quote_offers(quote_id, vendor_id, status, total_amount, currency, delivery_days, valid_until, notes, created_at, updated_at)
        values (v_oid, v_vendors[((v_i + v_k - 2) % 3) + 1], v_off_status, v_total, 'IRR', 3 + v_k,
          case when (array['submitted','priced','priced','accepted','submitted','draft','expired','priced','rejected','accepted','submitted','expired'])[v_i] = 'expired'
               then v_ts + interval '10 days' else clock_timestamp() + interval '10 days' end,
          'پیشنهاد نمایشی فروشنده', v_ts + interval '6 hours', v_ts + interval '6 hours')
        returning id into v_offer;
        perform public.ls_demo_track_070('ls_quote_offers', v_offer);
        for v_j in 1..array_length(v_qitem_ids, 1) loop
          insert into public.ls_quote_offer_items(offer_id, quote_item_id, product_id, quantity, unit, unit_price, created_at)
          values (v_offer, v_qitem_ids[v_j], v_qitem_pid[v_j], v_qitem_qty[v_j], 'ton',
                  round(v_qitem_price[v_j] * (1 + (v_k * 0.012) - 0.006)), v_ts + interval '6 hours');
        end loop;
      end loop;
    end if;
  end loop;
  execute 'alter table public.ls_quote_offers enable trigger trg_ls_quote_offer_write_002b';
  execute 'alter table public.ls_quote_offer_items enable trigger trg_ls_quote_offer_item_002b';

  -- Orders ------------------------------------------------------------------
  for v_i in 1..36 loop
    v_ts := clock_timestamp() - make_interval(hours => v_i * 40);
    v_total := 0;
    v_n2 := ((v_i - 1) % 3) + 1;
    v_n := case
      when v_i <= 5 then 1 when v_i <= 12 then 2 when v_i <= 18 then 3
      when v_i <= 23 then 4 when v_i <= 29 then 5 when v_i <= 35 then 6 else 7 end;
    insert into public.ls_orders(order_number, customer_id, vendor_id, status, total_amount, currency, delivery_city, eta, created_at, updated_at)
    values ('DEMO-1404-' || lpad((1000 + v_i)::text, 4, '0'),
      v_customers[((v_i - 1) % 4) + 1], v_vendors[((v_i - 1) % 3) + 1],
      (array['pending','confirmed','quality_check','loading','shipped','delivered','cancelled'])[v_n]::ls_order_status,
      0, 'IRR', v_cities[((v_i * 2) % 6) + 1],
      v_ts + make_interval(days => 4 + v_i % 6), v_ts, v_ts)
    returning id into v_oid;
    perform public.ls_demo_track_070('ls_orders', v_oid);

    for v_j in 1..(1 + v_i % 2) loop
      v_k := ((v_i * 3 + v_j) % array_length((case v_n2 when 1 then v_g1 when 2 then v_g2 else v_g3 end), 1)) + 1;
      v_qty := 6 + ((v_i * 7 + v_j * 2) % 25);
      v_price_ton := round((case v_n2 when 1 then v_p1[v_k] when 2 then v_p2[v_k] else v_p3[v_k] end) * 1000 * (1 + ((v_i % 5) - 2) * 0.004));
      insert into public.ls_order_items(order_id, product_id, quantity, unit_price, unit)
      values (v_oid, (case v_n2 when 1 then v_g1[v_k] when 2 then v_g2[v_k] else v_g3[v_k] end), v_qty, v_price_ton, 'ton');
      v_total := v_total + v_qty * v_price_ton;
    end loop;
    update public.ls_orders set total_amount = v_total where id = v_oid;

    insert into public.ls_order_status_history(order_id, status, note, created_by, created_at)
    values (v_oid, 'pending', 'سفارش نمایشی ثبت شد', v_customers[((v_i - 1) % 4) + 1], v_ts);
    if v_n >= 2 and v_n <= 6 then
      insert into public.ls_order_status_history(order_id, status, note, created_by, created_at)
      values (v_oid, 'confirmed', 'تأیید سفارش و تخصیص فروشنده', v_ops, v_ts + interval '6 hours');
    end if;
    if v_n >= 3 and v_n <= 6 then
      insert into public.ls_order_status_history(order_id, status, note, created_by, created_at)
      values (v_oid, 'quality_check', 'کنترل کیفی محصول آغاز شد', v_qc, v_ts + interval '1 day');
    end if;
    if v_n >= 4 and v_n <= 6 then
      insert into public.ls_order_status_history(order_id, status, note, created_by, created_at)
      values (v_oid, 'loading', 'بارگیری محموله در انبار فروشنده', v_ops, v_ts + interval '2 days');
    end if;
    if v_n >= 5 and v_n <= 6 then
      insert into public.ls_order_status_history(order_id, status, note, created_by, created_at)
      values (v_oid, 'shipped', 'محموله از انبار خارج شد', v_ops, v_ts + interval '3 days');
    end if;
    if v_n = 6 then
      insert into public.ls_order_status_history(order_id, status, note, created_by, created_at)
      values (v_oid, 'delivered', 'تحویل در محل پروژه', v_ops, v_ts + interval '5 days');
    end if;
    if v_n = 7 then
      insert into public.ls_order_status_history(order_id, status, note, created_by, created_at)
      values (v_oid, 'cancelled', 'لغو به درخواست خریدار', v_ops, v_ts + interval '8 hours');
    end if;

    if v_n between 2 and 6 then
      insert into public.ls_payments(order_id, customer_id, amount, currency, method, bank_reference, tracking_code, paid_at, status, confirmed_by, confirmed_at, idempotency_key, created_by, created_at, updated_at)
      values (v_oid, v_customers[((v_i - 1) % 4) + 1], v_total, 'IRR', 'bank_transfer',
        'DEMO-BANK-' || lpad(v_i::text, 5, '0'), 'DEMO-TRK-' || lpad(v_i::text, 5, '0'),
        v_ts + interval '20 hours', 'confirmed', v_admin, v_ts + interval '22 hours',
        'demo-pay-' || lpad(v_i::text, 5, '0'), v_customers[((v_i - 1) % 4) + 1], v_ts + interval '20 hours', v_ts + interval '22 hours');
    end if;

    if v_n between 5 and 6 then
      insert into public.ls_shipments(order_id, carrier, tracking_code, status, eta, created_at, managed_019,
        destination_city, destination_address, recipient, contact, method, freight, freight_currency)
      values (v_oid, (array['آریا ترابر','پارس بار','راه‌آهن سراسری'])[((v_i - 1) % 3) + 1],
        'DEMO-SHP-' || lpad(v_i::text, 5, '0'),
        case when v_n = 6 then 'delivered' else 'shipped' end,
        v_ts + make_interval(days => 4), v_ts + interval '2 days', true,
        v_cities[((v_i * 2) % 6) + 1], 'محل پروژهٔ نمایشی، ' || v_cities[((v_i * 2) % 6) + 1],
        'تحویل‌گیرندهٔ نمایشی', '0912000' || lpad(v_i::text, 4, '0'), 'road',
        round(v_total * 0.025), 'IRR')
      returning id into v_id;
      insert into public.ls_shipment_events(shipment_id, event_type, description, event_at) values
        (v_id, 'picked_up', 'بارگیری و خروج از انبار', v_ts + interval '2 days'),
        (v_id, 'in_transit', 'در مسیر مقصد', v_ts + interval '3 days');
      if v_n = 6 then
        insert into public.ls_shipment_events(shipment_id, event_type, description, event_at)
        values (v_id, 'delivered', 'تحویل به خریدار', v_ts + interval '5 days');
      end if;
    end if;
  end loop;

  -- Order holds drive ls_inventory.reserved_qty (017 reservation integrity).
  insert into public.ls_order_holds(order_id, product_id, qty)
  select oi.order_id, oi.product_id, sum(oi.quantity)
  from public.ls_order_items oi
  join public.ls_orders o on o.id = oi.order_id
  where o.order_number like 'DEMO-1404-%'
    and o.status in ('pending','confirmed','quality_check','loading')
  group by oi.order_id, oi.product_id;

  for r in
    select product_id, sum(qty) as qty from public.ls_order_holds
    where product_id = any(v_products) group by product_id
  loop
    perform set_config('sazeyar.stock_context',
      jsonb_build_object('kind','reservation','reason','رزرو نمایشی سفارش','product',r.product_id)::text, true);
    update public.ls_inventory set reserved_qty = r.qty where product_id = r.product_id;
  end loop;
  perform set_config('sazeyar.stock_context', '', true);

  select array_agg(id order by order_number) into v_orders from public.ls_orders where order_number like 'DEMO-1404-%';

  -- Support tickets ---------------------------------------------------------
  for v_i in 1..10 loop
    v_ts := clock_timestamp() - make_interval(hours => v_i * 26);
    insert into public.ls_tickets(ticket_number, customer_id, order_id, assigned_to, subject, category, priority, status, first_response_at, resolved_at, created_at, updated_at)
    values ('DEMO-TK-' || lpad(v_i::text, 4, '0'),
      v_customers[((v_i - 1) % 4) + 1],
      case when v_i % 3 = 0 then v_orders[((v_i * 3) % array_length(v_orders, 1)) + 1] else null end,
      case when v_i % 4 = 0 then null else v_support end,
      (array['تأخیر در بارگیری سفارش','مغایرت مقدار در فاکتور','درخواست بارنامه','کیفیت سطح ورق','پیگیری پرداخت','تغییر آدرس تحویل','درخواست فاکتور رسمی','تأخیر حمل جاده‌ای','خطای ثبت سفارش','استعلام زمان تحویل'])[v_i],
      (array['order','payment','shipping','quality','payment','shipping','account','shipping','order','general'])[v_i],
      ((v_i - 1) % 3 + 1)::smallint,
      (array['open','in_progress','waiting_customer','resolved','closed','in_progress','open','resolved','closed','open'])[v_i],
      case when v_i % 2 = 0 then null else v_ts + interval '3 hours' end,
      case when (array['open','in_progress','waiting_customer','resolved','closed','in_progress','open','resolved','closed','open'])[v_i] in ('resolved','closed') then v_ts + interval '2 days' else null end,
      v_ts, v_ts)
    returning id into v_id;
    perform public.ls_demo_track_070('ls_tickets', v_id);
    insert into public.ls_ticket_messages(ticket_id, author_id, body, is_internal, created_at) values
      (v_id, v_customers[((v_i - 1) % 4) + 1],
       'سلام، دربارهٔ ' || (array['تأخیر در بارگیری سفارش','مغایرت مقدار در فاکتور','درخواست بارنامه','کیفیت سطح ورق','پیگیری پرداخت','تغییر آدرس تحویل','درخواست فاکتور رسمی','تأخیر حمل جاده‌ای','خطای ثبت سفارش','استعلام زمان تحویل'])[v_i] || ' پیگیری دارم. لطفاً بررسی کنید.',
       false, v_ts + interval '10 minutes');
    if v_i % 2 = 0 then
      insert into public.ls_ticket_messages(ticket_id, author_id, body, is_internal, created_at) values
        (v_id, v_support, 'درخواست شما ثبت شد؛ با هماهنگی انبار بررسی و نتیجه اعلام می‌شود.', false, v_ts + interval '3 hours'),
        (v_id, v_support, 'یادداشت داخلی: پیگیری با مسئول انبار انجام شد.', true, v_ts + interval '4 hours');
    end if;
  end loop;

  -- CRM leads, activities, tasks -------------------------------------------
  for r in select l from jsonb_array_elements($leads$[
    {"name":"مهندس صادقی","phone":"09121234001","city":"تهران","stage":"qualified","source":"website","biz":"پیمانکاری","budget":4200000000,"tons":45,"note":"پروژهٔ برج ۱۴ طبقه؛ نیاز به میلگرد A3."},
    {"name":"شرکت آباد راه","phone":"09121234002","city":"کرج","stage":"proposal","source":"signup_form","biz":"راه‌سازی","budget":7600000000,"tons":80,"note":"نیاز به تیرآهن و ورق برای پل."},
    {"name":"کارگاه سولهٔ پارس","phone":"09121234003","city":"اصفهان","stage":"contacted","source":"call","biz":"سازهٔ فلزی","budget":2100000000,"tons":22,"note":"استعلام نبشی و ناودانی."},
    {"name":"مهندس رستمی","phone":"09121234004","city":"مشهد","stage":"new","source":"campaign","biz":"ساختمان","budget":1500000000,"tons":15,"note":"درخواست قیمت ورق گالوانیزه."},
    {"name":"پیمانکاری آفتاب","phone":"09121234005","city":"شیراز","stage":"negotiation","source":"referral","biz":"عمرانی","budget":9800000000,"tons":110,"note":"مذاکره روی شرایط پرداخت."},
    {"name":"صنایع فلزی سپهر","phone":"09121234006","city":"تبریز","stage":"won","source":"website","biz":"تولیدی","budget":5300000000,"tons":60,"note":"قرارداد فاز اول بسته شد."},
    {"name":"مهندس کیانی","phone":"09121234007","city":"تهران","stage":"lost","source":"call","biz":"ساختمان","budget":900000000,"tons":8,"note":"بودجهٔ پروژه لغو شد."},
    {"name":"شرکت بتن‌آوران","phone":"09121234008","city":"اصفهان","stage":"qualified","source":"calculator3d","budget":3300000000,"tons":38,"note":"برآورد پروژه از ماشین‌حساب."},
    {"name":"مهندس نظری","phone":"09121234009","city":"کرج","stage":"contacted","source":"manual","biz":"بازسازی","budget":650000000,"tons":6,"note":"نیاز به پروفیل."},
    {"name":"مجتمع فولاد شرق","phone":"09121234010","city":"مشهد","stage":"proposal","source":"website","biz":"تولیدی","budget":11500000000,"tons":130,"note":"تأمین ماهانهٔ میلگرد."},
    {"name":"مهندس امینی","phone":"09121234011","city":"شیراز","stage":"new","source":"signup_form","biz":"ساختمان","budget":1250000000,"tons":12,"note":"استعلام اولیه."},
    {"name":"شرکت راه‌سازان غرب","phone":"09121234012","city":"کرج","stage":"archived","source":"call","biz":"راه‌سازی","budget":0,"tons":0,"note":"بدون پاسخ در پیگیری‌های مکرر."},
    {"name":"مهندس شریفی","phone":"09121234013","city":"تهران","stage":"qualified","source":"referral","biz":"سازهٔ فلزی","budget":4700000000,"tons":52,"note":"نیاز به لوله و قوطی."},
    {"name":"شرکت ساختمانی نور","phone":"09121234014","city":"تبریز","stage":"won","source":"calculator3d","budget":6200000000,"tons":70,"note":"سفارش نمایشی ثبت شد."}
  ]$leads$::jsonb) as x(l)
  loop
    insert into public.ls_crm_leads_060(full_name, phone, city, business_type, stage, source, budget, tonnage, needed_products, notes, owner_id, created_by, next_followup_at, last_contact_at, created_at, updated_at)
    values (r.l->>'name', r.l->>'phone', r.l->>'city', r.l->>'biz', r.l->>'stage', r.l->>'source',
      (r.l->>'budget')::numeric, (r.l->>'tons')::numeric,
      array['میلگرد','تیرآهن','ورق'], r.l->>'note', v_ops, v_ops,
      clock_timestamp() + interval '2 days', clock_timestamp() - interval '1 day',
      clock_timestamp() - make_interval(days => 5 + (random() * 40)::int), clock_timestamp())
    returning id into v_id;
    perform public.ls_demo_track_070('ls_crm_leads_060', v_id);
    insert into public.ls_crm_activities_060(lead_id, kind, outcome, note, next_action_at, occurred_at, actor_id, created_at)
    values (v_id, 'call_out', 'answered', 'تماس نمایشی برای پیگیری نیاز پروژه', clock_timestamp() + interval '2 days',
      clock_timestamp() - interval '1 day', v_ops, clock_timestamp() - interval '1 day');
  end loop;

  for v_i in 1..6 loop
    insert into public.ls_crm_tasks(customer_id, assigned_to, title, due_at, priority, status, created_by, created_at)
    values (v_customers[((v_i - 1) % 4) + 1], v_ops,
      (array['پیگیری پیش‌فاکتور نمایشی','تماس با خریدار برای تأیید سفارش','ارسال کاتالوگ محصولات','هماهنگی بازدید انبار','پیگیری تسویهٔ نمایشی','ثبت گزارش تماس'])[v_i],
      clock_timestamp() + make_interval(days => v_i), (v_i % 3 + 1)::smallint,
      case when v_i % 2 = 0 then 'done' else 'open' end, v_ops, clock_timestamp() - make_interval(days => v_i))
    returning id into v_id;
    perform public.ls_demo_track_070('ls_crm_tasks', v_id);
  end loop;

  -- Phone and daily reports ------------------------------------------------
  for v_i in 1..10 loop
    insert into public.ls_phone_reports_062(user_id, contact_name, phone, direction, outcome, subject, notes, duration_seconds, follow_up_at, follow_up_done, occurred_at)
    values (case when v_i % 2 = 0 then v_ops else v_support end,
      (array['مهندس صادقی','شرکت آباد راه','کارگاه پارس','مهندس رستمی','پیمانکاری آفتاب'])[((v_i - 1) % 5) + 1],
      '091212340' || lpad(v_i::text, 2, '0'), 'out',
      (array['answered','no_answer','callback','answered','answered'])[((v_i - 1) % 5) + 1],
      (array['پیگیری استعلام','هماهنگی حمل','پیگیری پرداخت','معرفی محصول','بررسی شکایت'])[((v_i - 1) % 5) + 1],
      'گزارش تماس نمایشی', 120 + v_i * 15,
      clock_timestamp() + interval '1 day', false, clock_timestamp() - make_interval(days => v_i))
    returning id into v_id;
    perform public.ls_demo_track_070('ls_phone_reports_062', v_id);
  end loop;

  for v_i in 0..5 loop
    v_id := null;
    insert into public.ls_daily_reports_062(user_id, report_date, role_snapshot, calls_made, calls_answered, leads_touched, orders_touched, rfqs_handled, issues, summary, plan_next, status, submitted_at, reviewed_by, reviewed_at)
    values (v_ops, (clock_timestamp() - make_interval(days => v_i))::date, 'operations',
      8 + v_i, 6 + (v_i % 3), 4 + v_i % 4, 3 + v_i % 5, 2 + v_i % 3,
      case when v_i = 3 then 'تأخیر بارگیری یک محموله' else null end,
      'پیگیری سفارش‌های نمایشی، هماهنگی بارگیری و پاسخ به استعلام‌ها.',
      'پیگیری سفارش‌های در صف بارگیری و تماس با مشتریان جدید.',
      case when v_i = 0 then 'submitted' else 'reviewed' end,
      clock_timestamp() - make_interval(days => v_i) + interval '9 hours',
      case when v_i = 0 then null else v_admin end,
      case when v_i = 0 then null else clock_timestamp() - make_interval(days => v_i) + interval '12 hours' end)
    on conflict (user_id, report_date) do nothing
    returning id into v_id;
    if v_id is not null then perform public.ls_demo_track_070('ls_daily_reports_062', v_id); end if;
    v_id := null;
    insert into public.ls_daily_reports_062(user_id, report_date, role_snapshot, calls_made, calls_answered, leads_touched, orders_touched, rfqs_handled, issues, summary, plan_next, status, submitted_at, reviewed_by, reviewed_at)
    values (v_support, (clock_timestamp() - make_interval(days => v_i))::date, 'support',
      5 + v_i, 4 + (v_i % 2), 2 + v_i % 3, 1 + v_i % 3, 1 + v_i % 2, null,
      'پاسخ به تیکت‌های مشتریان و پیگیری شکایت‌های نمایشی.',
      'بستن تیکت‌های باز و پیگیری بازخورد مشتری.',
      case when v_i = 0 then 'submitted' else 'reviewed' end,
      clock_timestamp() - make_interval(days => v_i) + interval '10 hours',
      case when v_i = 0 then null else v_admin end,
      case when v_i = 0 then null else clock_timestamp() - make_interval(days => v_i) + interval '13 hours' end)
    on conflict (user_id, report_date) do nothing
    returning id into v_id;
    if v_id is not null then perform public.ls_demo_track_070('ls_daily_reports_062', v_id); end if;
    v_id := null;
  end loop;

  -- Vendor daily metrics ----------------------------------------------------
  for v_i in 0..23 loop
    for v_j in 1..3 loop
      v_n := 1 + ((v_i * 3 + v_j * 5) % 9);
      insert into public.ls_vendor_daily_metrics(vendor_id, metric_date, orders_count, sales_amount, page_views, reach, engagement, conversion_rate, local_seo_score)
      values (v_vendors[v_j], (clock_timestamp() - make_interval(days => v_i))::date, v_n,
        round(1800000000::numeric + v_n * 420000000::numeric, 0),
        240 + (v_i * 37 + v_j * 53) % 700,
        900 + (v_i * 61 + v_j * 89) % 2400,
        round((3.2 + ((v_i + v_j) % 6) * 0.6)::numeric, 2),
        round((1.4 + ((v_i * 2 + v_j) % 7) * 0.4)::numeric, 2),
        70 + (v_i + v_j) % 16)
      on conflict (vendor_id, metric_date) do nothing;
    end loop;
  end loop;

  -- Carriers and lanes ------------------------------------------------------
  insert into public.ls_carriers_059(name, contact_name, phone, email, coverage_provinces, vehicle_types, fleet_size, capacity_tons, services, public_contact, docs_verified, status, created_by)
  values ('آریا ترابر', 'حسین رضایی', '09123000001', 'demo.carrier1@metalino.test',
    array['تهران','البرز','اصفهان'], array['truck','trailer'], 18, 450,
    array['حمل فولاد','بارگیری درب انبار'], true, true, 'verified', v_ops)
  returning id into v_id;
  perform public.ls_demo_track_070('ls_carriers_059', v_id);
  v_oid := v_id;
  insert into public.ls_carriers_059(name, contact_name, phone, email, coverage_provinces, vehicle_types, fleet_size, capacity_tons, services, public_contact, docs_verified, status, created_by)
  values ('پارس بار', 'مهدی کاظمی', '09123000002', 'demo.carrier2@metalino.test',
    array['اصفهان','فارس','خراسان رضوی'], array['truck','trailer'], 12, 320,
    array['حمل طولانی','بیمهٔ بار'], true, true, 'verified', v_ops)
  returning id into v_id;
  perform public.ls_demo_track_070('ls_carriers_059', v_id);

  insert into public.ls_carrier_routes_059(carrier_id, origin_city, dest_city, distance_km, vehicle_type, base_price, price_per_ton, min_charge, currency, eta_hours, active) values
    (v_oid, 'تهران', 'اصفهان', 435, 'truck', 180000000, 4200000, 220000000, 'IRR', 10, true),
    (v_oid, 'تهران', 'مشهد', 900, 'truck', 320000000, 4600000, 380000000, 'IRR', 18, true),
    (v_oid, 'کرج', 'تبریز', 640, 'trailer', 260000000, 4300000, 300000000, 'IRR', 14, true),
    (v_id, 'اصفهان', 'تهران', 435, 'truck', 175000000, 4100000, 210000000, 'IRR', 10, true),
    (v_id, 'اصفهان', 'شیراز', 480, 'truck', 195000000, 4250000, 230000000, 'IRR', 11, true),
    (v_id, 'اصفهان', 'کرج', 480, 'trailer', 200000000, 4300000, 240000000, 'IRR', 12, true);

  -- Settlements -------------------------------------------------------------
  for v_i in 1..6 loop
    insert into public.ls_settlements(vendor_id, amount_requested, amount_approved, status, bank_reference, note, requested_by, approved_by, approved_at, paid_at, idempotency_key, currency, decided_by, decided_at, decision_note, created_at, updated_at)
    values (v_vendors[((v_i - 1) % 3) + 1],
      (1200000000::numeric + v_i * 850000000::numeric),
      case when (array['paid','paid','approved','requested','paid','rejected'])[v_i] in ('paid','approved') then (1200000000::numeric + v_i * 850000000::numeric) - 25000000 else null end,
      (array['paid','paid','approved','requested','paid','rejected'])[v_i]::ls_settlement_status,
      case when (array['paid','paid','approved','requested','paid','rejected'])[v_i] = 'paid' then 'DEMO-SET-' || lpad(v_i::text, 4, '0') else null end,
      'تسویهٔ نمایشی فروشنده', v_ops,
      case when (array['paid','paid','approved','requested','paid','rejected'])[v_i] in ('paid','approved','rejected') then v_admin else null end,
      case when (array['paid','paid','approved','requested','paid','rejected'])[v_i] in ('paid','approved','rejected') then clock_timestamp() - make_interval(days => v_i * 2) else null end,
      case when (array['paid','paid','approved','requested','paid','rejected'])[v_i] = 'paid' then clock_timestamp() - make_interval(days => v_i) else null end,
      'demo-settle-' || lpad(v_i::text, 4, '0'), 'IRR',
      case when (array['paid','paid','approved','requested','paid','rejected'])[v_i] in ('paid','approved','rejected') then v_admin else null end,
      case when (array['paid','paid','approved','requested','paid','rejected'])[v_i] in ('paid','approved','rejected') then clock_timestamp() - make_interval(days => v_i * 2) else null end,
      case when (array['paid','paid','approved','requested','paid','rejected'])[v_i] = 'rejected' then 'مغایرت در مبلغ اعلامی' else null end,
      clock_timestamp() - make_interval(days => v_i * 3), clock_timestamp() - make_interval(days => v_i))
    returning id into v_id;
    perform public.ls_demo_track_070('ls_settlements', v_id);
  end loop;

  -- Workspace tasks and content --------------------------------------------
  for v_i in 1..6 loop
    insert into public.ls_workspace_tasks_046(workspace, title, description, status, priority, created_by, assigned_to, due_at, related_type)
    values ((array['logistics','procurement','catalog','support','business','content_seo'])[v_i],
      (array['هماهنگی حمل محمولهٔ نمایشی','تأمین موجودی تیرآهن','بازبینی قیمت محصولات','بستن تیکت‌های باز','پیگیری قرارداد نمایشی','به‌روزرسانی متن صفحهٔ محصول'])[v_i],
      'وظیفهٔ نمایشی برای نمایش گردش کار', case when v_i % 2 = 0 then 'done' else 'open' end,
      (array['high','normal','normal','high','low','normal'])[v_i], v_ops,
      case when v_i % 2 = 0 then v_support else v_ops end,
      clock_timestamp() + make_interval(days => v_i), 'none')
    returning id into v_id;
    perform public.ls_demo_track_070('ls_workspace_tasks_046', v_id);
  end loop;

  for v_i in 1..3 loop
    insert into public.ls_workspace_content_046(workspace, locale, source_locale, content_type, title, slug, body, seo_title, seo_description, status, translation_reviewed, created_by, updated_by, published_by, published_at, reviewed_by, reviewed_at, review_note)
    values ('content_seo', 'fa', 'fa', 'blog',
      (array['راهنمای انتخاب میلگرد برای پروژه','تفاوت تیرآهن IPE و ناودانی','محاسبهٔ وزن ورق فولادی'])[v_i],
      'demo-content-' || v_i,
      'محتوای نمایشی برای آزمون صفحهٔ دانش و سئو. این متن ساختگی است و پیش از انتشار واقعی باید بازنویسی شود.',
      (array['راهنمای انتخاب میلگرد','تفاوت تیرآهن و ناودانی','محاسبهٔ وزن ورق'])[v_i],
      'توضیح کوتاه نمایشی', 'published', true, v_ops, v_ops, v_admin,
      clock_timestamp() - make_interval(days => v_i * 4), v_admin,
      clock_timestamp() - make_interval(days => v_i * 2), 'بازبینی نمایشی')
    returning id into v_id;
    perform public.ls_demo_track_070('ls_workspace_content_046', v_id);
  end loop;

  -- Notifications -----------------------------------------------------------
  for v_i in 1..24 loop
    insert into public.ls_notifications_054(recipient_id, kind, title, body, link, metadata, read_at, created_at)
    values (
      (array[v_ops, v_support, v_admin, v_v1, v_v2, v_c1, v_c2, v_c3, v_c4])[((v_i - 1) % 9) + 1],
      (array['order','payment','rfq','system'])[((v_i - 1) % 4) + 1],
      (array['وضعیت سفارش به‌روزرسانی شد','پرداخت تأیید شد','تیکت جدید ثبت شد','یادآوری پیگیری'])[((v_i - 1) % 4) + 1],
      'اعلان نمایشی برای نمایش فعالیت پلتفرم',
      '#/orders', jsonb_build_object('demo', true),
      case when v_i % 3 = 0 then null else clock_timestamp() - make_interval(hours => v_i) end,
      clock_timestamp() - make_interval(hours => v_i * 5));
  end loop;

  insert into public.ls_demo_runs_070(seeded_by, summary)
  values (v_actor, (select coalesce(jsonb_object_agg(table_name, n), '{}'::jsonb)
                    from (select table_name, count(*) n from public.ls_demo_objects_070 group by table_name) c));

  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'demo.seeded', 'demo', null,
    (select coalesce(jsonb_object_agg(table_name, n), '{}'::jsonb)
     from (select table_name, count(*) n from public.ls_demo_objects_070 group by table_name) c));

  return (select coalesce(jsonb_object_agg(table_name, n), '{}'::jsonb)
          from (select table_name, count(*) n from public.ls_demo_objects_070 group by table_name) c);
end;
$fn$;
revoke all on function public.ls_demo_seed_070() from public, anon;
grant execute on function public.ls_demo_seed_070() to authenticated;

create or replace function public.ls_demo_purge_070(p_confirm text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $fn$
declare
  v_actor uuid := auth.uid();
  v_demo_users uuid[];
  v_before jsonb;
  v_order_ids uuid[]; v_quote_ids uuid[]; v_offer_ids uuid[]; v_ticket_ids uuid[];
  v_product_ids uuid[]; v_vendor_ids uuid[]; v_carrier_ids uuid[];
  v_settlement_ids uuid[]; v_lead_ids uuid[];
begin
  if v_actor is null or not exists (
    select 1 from public.ls_profiles where id = v_actor and role::text = 'super_admin'
  ) then
    raise exception 'Super administrator access required';
  end if;
  if coalesce(p_confirm, '') <> 'پاک کن' then
    raise exception 'Confirmation phrase is incorrect';
  end if;
  if not exists (select 1 from public.ls_demo_runs_070 where purged_at is null) then
    raise exception 'No active demo data to purge';
  end if;

  v_before := (select coalesce(jsonb_object_agg(table_name, n), '{}'::jsonb)
               from (select table_name, count(*) n from public.ls_demo_objects_070 group by table_name) c);

  select array_agg(row_id) into v_demo_users
  from public.ls_demo_objects_070 where table_name = 'auth.users';
  v_order_ids := array(select row_id from public.ls_demo_objects_070 where table_name = 'ls_orders');
  v_quote_ids := array(select row_id from public.ls_demo_objects_070 where table_name = 'ls_quotes');
  v_offer_ids := array(select row_id from public.ls_demo_objects_070 where table_name = 'ls_quote_offers');
  v_ticket_ids := array(select row_id from public.ls_demo_objects_070 where table_name = 'ls_tickets');
  v_product_ids := array(select row_id from public.ls_demo_objects_070 where table_name = 'ls_products');
  v_vendor_ids := array(select row_id from public.ls_demo_objects_070 where table_name = 'ls_vendors');
  v_carrier_ids := array(select row_id from public.ls_demo_objects_070 where table_name = 'ls_carriers_059');
  v_settlement_ids := array(select row_id from public.ls_demo_objects_070 where table_name = 'ls_settlements');
  v_lead_ids := array(select row_id from public.ls_demo_objects_070 where table_name = 'ls_crm_leads_060');

  -- Child rows first, then parents; every FK is either satisfied or cascaded.
  if v_demo_users is not null then
    delete from public.ls_payments
     where customer_id = any(v_demo_users) or created_by = any(v_demo_users) or confirmed_by = any(v_demo_users);
  end if;
  if v_order_ids is not null then
    delete from public.ls_payments where order_id = any(v_order_ids);
    delete from public.ls_shipment_events
     where shipment_id in (select id from public.ls_shipments where order_id = any(v_order_ids));
    delete from public.ls_shipments where order_id = any(v_order_ids);
    delete from public.ls_order_status_history where order_id = any(v_order_ids);
    delete from public.ls_order_holds where order_id = any(v_order_ids);
    delete from public.ls_order_items where order_id = any(v_order_ids);
  end if;
  if v_ticket_ids is not null then
    delete from public.ls_ticket_messages where ticket_id = any(v_ticket_ids);
    delete from public.ls_tickets where id = any(v_ticket_ids);
  end if;
  if v_demo_users is not null then
    delete from public.ls_tickets where customer_id = any(v_demo_users) or assigned_to = any(v_demo_users);
  end if;
  if v_quote_ids is not null then
    delete from public.ls_quote_offer_items
     where offer_id in (select id from public.ls_quote_offers where quote_id = any(v_quote_ids))
        or quote_item_id in (select id from public.ls_quote_items where quote_id = any(v_quote_ids));
    delete from public.ls_quote_offers where quote_id = any(v_quote_ids);
    delete from public.ls_quote_items where quote_id = any(v_quote_ids);
    delete from public.ls_quotes where id = any(v_quote_ids);
  end if;
  if v_offer_ids is not null then
    delete from public.ls_quote_offer_items where offer_id = any(v_offer_ids);
    delete from public.ls_quote_offers where id = any(v_offer_ids);
  end if;
  if v_demo_users is not null then
    delete from public.ls_quotes where customer_id = any(v_demo_users);
    delete from public.ls_orders where customer_id = any(v_demo_users);
  end if;
  if v_order_ids is not null then
    delete from public.ls_orders where id = any(v_order_ids);
  end if;
  if v_settlement_ids is not null then
    delete from public.ls_settlements where id = any(v_settlement_ids);
  end if;
  if v_demo_users is not null then
    delete from public.ls_settlements
     where requested_by = any(v_demo_users) or approved_by = any(v_demo_users) or decided_by = any(v_demo_users);
  end if;
  if v_carrier_ids is not null then
    delete from public.ls_carrier_routes_059 where carrier_id = any(v_carrier_ids);
    delete from public.ls_carriers_059 where id = any(v_carrier_ids);
  end if;
  if v_vendor_ids is not null then
    delete from public.ls_vendor_daily_metrics where vendor_id = any(v_vendor_ids);
  end if;
  if v_lead_ids is not null then
    delete from public.ls_crm_activities_060 where lead_id = any(v_lead_ids);
    delete from public.ls_phone_reports_062 where lead_id = any(v_lead_ids);
    delete from public.ls_crm_leads_060 where id = any(v_lead_ids);
  end if;
  if v_demo_users is not null then
    delete from public.ls_crm_activities_060 where actor_id = any(v_demo_users);
    delete from public.ls_crm_tasks
     where created_by = any(v_demo_users) or assigned_to = any(v_demo_users) or customer_id = any(v_demo_users);
    delete from public.ls_crm_leads_060 where owner_id = any(v_demo_users) or created_by = any(v_demo_users);
    delete from public.ls_crm_notes where author_id = any(v_demo_users);
    delete from public.ls_crm_customer_tags where tagged_by = any(v_demo_users);
    delete from public.ls_phone_reports_062 where user_id = any(v_demo_users);
    delete from public.ls_daily_reports_062 where user_id = any(v_demo_users) or reviewed_by = any(v_demo_users);
    delete from public.ls_workspace_tasks_046 where created_by = any(v_demo_users) or assigned_to = any(v_demo_users);
    delete from public.ls_workspace_content_046
     where created_by = any(v_demo_users) or updated_by = any(v_demo_users)
        or published_by = any(v_demo_users) or reviewed_by = any(v_demo_users);
    delete from public.ls_workspace_grants_046
     where user_id = any(v_demo_users) or granted_by = any(v_demo_users) or revoked_by = any(v_demo_users);
    delete from public.ls_notifications_054 where recipient_id = any(v_demo_users);
    delete from public.ls_notifications where user_id = any(v_demo_users);
    delete from public.ls_audit_logs where actor_id = any(v_demo_users);
  end if;
  if v_product_ids is not null then
    execute 'alter table public.ls_product_prices disable trigger ls_price_keep';
    delete from public.ls_order_holds where product_id = any(v_product_ids);
    delete from public.ls_stock_journal where product_id = any(v_product_ids);
    delete from public.ls_quote_items where product_id = any(v_product_ids);
    delete from public.ls_quote_offer_items where product_id = any(v_product_ids);
    delete from public.ls_inventory where product_id = any(v_product_ids);
    delete from public.ls_product_prices where product_id = any(v_product_ids);
    delete from public.ls_products where id = any(v_product_ids);
    execute 'alter table public.ls_product_prices enable trigger ls_price_keep';
  end if;
  if v_vendor_ids is not null then
    delete from public.ls_vendor_users where vendor_id = any(v_vendor_ids);
    delete from public.ls_crm_tasks where vendor_id = any(v_vendor_ids);
    delete from public.ls_products where vendor_id = any(v_vendor_ids);
    delete from public.ls_vendors where id = any(v_vendor_ids);
  end if;
  if v_demo_users is not null then
    delete from public.ls_addresses where user_id = any(v_demo_users);
    delete from public.ls_customer_profiles where user_id = any(v_demo_users);
    delete from public.ls_favorites where user_id = any(v_demo_users);
    delete from public.ls_carts where user_id = any(v_demo_users);
    delete from public.ls_guide_progress_061 where user_id = any(v_demo_users);
    delete from public.ls_guide_state_061 where user_id = any(v_demo_users);
    delete from public.ls_credit_scores where user_id = any(v_demo_users);
    delete from public.ls_loyalty_ledger where user_id = any(v_demo_users);
    delete from public.ls_discount_redemptions_058 where user_id = any(v_demo_users);
    delete from public.ls_ai_conversations where user_id = any(v_demo_users);
    delete from public.ls_project_estimates where customer_id = any(v_demo_users);
    delete from public.ls_vendor_applications where user_id = any(v_demo_users);
  end if;

  -- Demo auth accounts (explicitly listed in the manifest, demo domain only).
  delete from auth.users
  where id = any(coalesce(v_demo_users, '{}'::uuid[]))
    and lower(email) like 'demo.%@metalino.test';

  update public.ls_demo_runs_070 set purged_at = clock_timestamp(), purged_by = v_actor where purged_at is null;
  delete from public.ls_demo_objects_070;

  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (null, 'demo.purged', 'demo', null,
    jsonb_build_object('purged_by', v_actor, 'removed', v_before));

  return jsonb_build_object('purged', true, 'removed', v_before);
end;
$fn$;
revoke all on function public.ls_demo_purge_070(text) from public, anon;
grant execute on function public.ls_demo_purge_070(text) to authenticated;

commit;
