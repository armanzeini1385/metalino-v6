-- 082: daily price desk — batch price import with preview and all-or-nothing
-- validation, batch history with source, and a paged catalog with latest price.
-- Additive only: two new tables, indexes, and new RPCs. Nothing is deleted.
-- Rollback: 082_price_batches_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_price_batches_082 (
  id uuid primary key default gen_random_uuid(),
  source text,
  note text,
  valid_from timestamptz not null default now(),
  row_count int not null default 0,
  created_count int not null default 0,
  updated_products int not null default 0,
  created_by uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.ls_price_batch_rows_082 (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.ls_price_batches_082(id) on delete cascade,
  line int not null,
  sku text,
  product_id uuid references public.ls_products(id) on delete set null,
  product_name text,
  price numeric(18,2),
  currency text not null default 'IRR',
  price_id uuid references public.ls_product_prices(id) on delete set null,
  status text not null default 'ok' check (status in ('ok','error')),
  problem text,
  created_at timestamptz not null default now()
);

create index if not exists ls_price_batch_rows_082_batch_idx
  on public.ls_price_batch_rows_082(batch_id, line);
create index if not exists ls_product_prices_product_spot_idx
  on public.ls_product_prices(product_id, price_type, valid_from desc);
create index if not exists ls_products_status_idx
  on public.ls_products(status);

alter table public.ls_price_batches_082 enable row level security;
alter table public.ls_price_batch_rows_082 enable row level security;

create or replace function public.ls_price_actor_082(p_action text)
returns text language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    raise exception 'برای این بخش باید وارد حساب شوید.' using errcode = '42501';
  end if;
  select p.role::text into v_role from public.ls_profiles p where p.id = v_uid;
  if v_role is null or v_role not in (
    'admin','super_admin','vendor_owner','vendor_staff','office_agent'
  ) then
    raise exception 'دسترسی قیمت روز برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  if not public.ls_has_permission_053('sales.prices', p_action) then
    raise exception 'دسترسی «%» برای قیمت روز فعال نیست.', p_action using errcode = '42501';
  end if;
  return v_role;
end $$;
revoke all on function public.ls_price_actor_082(text) from public, anon, authenticated;

create or replace function public.ls_price_validate_082(
  p_rows jsonb, p_all boolean, p_vendor_ids uuid[]
)
returns table(
  line int, sku text, product_id uuid, product_name text,
  price numeric, currency text, status text, problem text
)
language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_line integer := 0;
  v_el jsonb;
  v_sku text;
  v_ptxt text;
  v_price numeric;
  v_cur text;
  v_err text;
  v_prod public.ls_products;
  v_seen text[] := array[]::text[];
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'فهرست قیمت نامعتبر است.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) = 0 then
    raise exception 'فهرست قیمت خالی است.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) > 5000 then
    raise exception 'حداکثر ۵۰۰۰ ردیف در هر بار ثبت مجاز است.' using errcode = '22023';
  end if;

  for v_el in select value from jsonb_array_elements(p_rows) loop
    v_line := v_line + 1;
    v_err := null;
    v_prod := null;
    v_price := null;
    v_cur := 'IRR';
    v_sku := null;

    if jsonb_typeof(v_el) = 'object' then
      v_sku := upper(btrim(coalesce(v_el->>'sku', '')));
      v_ptxt := translate(coalesce(v_el->>'price', ''),
        '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789');
      v_ptxt := regexp_replace(v_ptxt, '[,\s٬]', '', 'g');
    else
      v_ptxt := '';
    end if;

    if jsonb_typeof(v_el) <> 'object' then
      v_err := 'ردیف نامعتبر است.';
    elsif v_sku = '' then
      v_err := 'کد کالا (SKU) خالی است.';
    elsif v_sku = any(v_seen) then
      v_err := 'این کد کالا در همین فهرست تکرار شده است.';
    else
      v_seen := v_seen || v_sku;
      select * into v_prod from public.ls_products p where upper(p.sku) = v_sku;
      if not found then
        v_err := 'کد کالا در کاتالوگ پیدا نشد.';
      elsif not p_all and (
        v_prod.vendor_id is null
        or p_vendor_ids is null
        or not (v_prod.vendor_id = any(p_vendor_ids))
      ) then
        v_err := 'این کالا به فروشگاه شما تعلق ندارد.';
      end if;
    end if;

    if v_err is null then
      if v_ptxt !~ '^[0-9]+(\.[0-9]{1,2})?$' then
        v_err := 'قیمت باید عدد مثبت باشد.';
      else
        v_price := v_ptxt::numeric;
        if v_price <= 0 then
          v_err := 'قیمت باید بزرگ‌تر از صفر باشد.';
        elsif v_price > 1000000000000 then
          v_err := 'قیمت بیش از سقف مجاز است.';
        end if;
      end if;
    end if;

    if v_err is null then
      v_cur := upper(btrim(coalesce(nullif(v_el->>'currency', ''), 'IRR')));
      if v_cur !~ '^[A-Z]{3}$' then
        v_err := 'واحد پول باید سه حرف لاتین باشد.';
      end if;
    end if;

    line := v_line;
    sku := v_sku;
    product_id := v_prod.id;
    product_name := v_prod.name;
    price := v_price;
    currency := v_cur;
    status := case when v_err is null then 'ok' else 'error' end;
    problem := v_err;
    return next;
  end loop;
end $$;
revoke all on function public.ls_price_validate_082(jsonb, boolean, uuid[]) from public, anon, authenticated;

create or replace function public.ls_price_preview_082(p_rows jsonb)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_price_actor_082('view');
  v_all boolean := v_role in ('office_agent','admin','super_admin');
  v_ids uuid[] := case when v_all then null else
    array(select vu.vendor_id from public.ls_vendor_users vu where vu.user_id = auth.uid()) end;
  v_rows jsonb;
  v_ok integer;
begin
  select coalesce(jsonb_agg(to_jsonb(v) order by v.line), '[]'::jsonb),
         coalesce(count(*) filter (where v.status = 'ok'), 0)
    into v_rows, v_ok
    from public.ls_price_validate_082(p_rows, v_all, v_ids) v;
  return jsonb_build_object(
    'ok', v_ok = jsonb_array_length(p_rows),
    'total', jsonb_array_length(p_rows),
    'ok_count', v_ok,
    'rows', v_rows
  );
end $$;
revoke all on function public.ls_price_preview_082(jsonb) from public, anon;
grant execute on function public.ls_price_preview_082(jsonb) to authenticated;

create or replace function public.ls_price_apply_082(
  p_rows jsonb,
  p_source text default null,
  p_note text default null,
  p_valid_from timestamptz default null
)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_price_actor_082('edit');
  v_all boolean := v_role in ('office_agent','admin','super_admin');
  v_ids uuid[] := case when v_all then null else
    array(select vu.vendor_id from public.ls_vendor_users vu where vu.user_id = auth.uid()) end;
  v_valid timestamptz := coalesce(p_valid_from, now());
  v_bad record;
  v_r record;
  v_batch uuid;
  v_pid uuid;
  v_ok integer := 0;
  v_source text := left(nullif(btrim(coalesce(p_source, '')), ''), 160);
begin
  if v_valid > now() + interval '31 days' or v_valid < now() - interval '31 days' then
    raise exception 'تاریخ اعتبار قیمت باید نزدیک به امروز باشد.' using errcode = '22023';
  end if;

  select * into v_bad
    from public.ls_price_validate_082(p_rows, v_all, v_ids)
   where status = 'error'
   order by line
   limit 1;
  if found then
    raise exception 'ردیف % نامعتبر است: %', v_bad.line, v_bad.problem using errcode = '22023';
  end if;

  insert into public.ls_price_batches_082(source, note, valid_from, row_count, created_by)
  values (
    coalesce(v_source, 'ورود دستی'),
    left(nullif(btrim(coalesce(p_note, '')), ''), 500),
    v_valid,
    jsonb_array_length(p_rows),
    auth.uid()
  )
  returning id into v_batch;

  for v_r in
    select * from public.ls_price_validate_082(p_rows, v_all, v_ids) order by line
  loop
    update public.ls_product_prices
       set valid_to = v_valid
     where product_id = v_r.product_id
       and price_type = 'spot'
       and valid_to is null
       and valid_from < v_valid;
    insert into public.ls_product_prices(product_id, price, currency, price_type, valid_from, source)
    values (v_r.product_id, v_r.price, v_r.currency, 'spot', v_valid, v_source)
    returning id into v_pid;
    insert into public.ls_price_batch_rows_082(
      batch_id, line, sku, product_id, product_name, price, currency, price_id, status
    )
    values (
      v_batch, v_r.line, v_r.sku, v_r.product_id, v_r.product_name,
      v_r.price, v_r.currency, v_pid, 'ok'
    );
    v_ok := v_ok + 1;
  end loop;

  update public.ls_price_batches_082
     set created_count = v_ok, updated_products = v_ok
   where id = v_batch;

  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'price.batch.created', 'price_batch', v_batch, jsonb_build_object(
    'rows', v_ok, 'valid_from', v_valid, 'source', v_source));

  return jsonb_build_object('id', v_batch, 'applied', v_ok, 'valid_from', v_valid);
end $$;
revoke all on function public.ls_price_apply_082(jsonb, text, text, timestamptz) from public, anon;
grant execute on function public.ls_price_apply_082(jsonb, text, text, timestamptz) to authenticated;

create or replace function public.ls_price_batches_082(p_limit int default 50)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_price_actor_082('view');
  v_all boolean := v_role in ('office_agent','admin','super_admin');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'source', b.source, 'note', b.note,
      'valid_from', b.valid_from, 'row_count', b.row_count,
      'created_count', b.created_count, 'created_at', b.created_at,
      'creator_name', pr.full_name
    ) order by b.created_at desc), '[]'::jsonb)
    from (
      select * from public.ls_price_batches_082 b0
       where v_all or b0.created_by = auth.uid()
       order by b0.created_at desc
       limit v_limit
    ) b
    left join public.ls_profiles pr on pr.id = b.created_by
  );
end $$;
revoke all on function public.ls_price_batches_082(int) from public, anon;
grant execute on function public.ls_price_batches_082(int) to authenticated;

create or replace function public.ls_price_batch_get_082(p_id uuid)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_price_actor_082('view');
  v_all boolean := v_role in ('office_agent','admin','super_admin');
  v_batch public.ls_price_batches_082;
begin
  select * into v_batch from public.ls_price_batches_082 where id = p_id;
  if not found then
    raise exception 'دستهٔ قیمت یافت نشد.' using errcode = 'P0002';
  end if;
  if not v_all and v_batch.created_by is distinct from auth.uid() then
    raise exception 'این دستهٔ قیمت به حساب شما تعلق ندارد.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'batch', jsonb_build_object(
      'id', v_batch.id, 'source', v_batch.source, 'note', v_batch.note,
      'valid_from', v_batch.valid_from, 'row_count', v_batch.row_count,
      'created_count', v_batch.created_count, 'created_at', v_batch.created_at,
      'creator_name', (select pr.full_name from public.ls_profiles pr where pr.id = v_batch.created_by)
    ),
    'rows', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'line', r.line, 'sku', r.sku, 'product_name', r.product_name,
        'price', r.price, 'currency', r.currency, 'status', r.status, 'problem', r.problem
      ) order by r.line), '[]'::jsonb)
      from public.ls_price_batch_rows_082 r
      where r.batch_id = v_batch.id
    )
  );
end $$;
revoke all on function public.ls_price_batch_get_082(uuid) from public, anon;
grant execute on function public.ls_price_batch_get_082(uuid) to authenticated;

create or replace function public.ls_price_catalog_082(p_filters jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_price_actor_082('view');
  v_all boolean := v_role in ('office_agent','admin','super_admin');
  v_ids uuid[] := case when v_all then null else
    array(select vu.vendor_id from public.ls_vendor_users vu where vu.user_id = auth.uid()) end;
  v_q text := nullif(btrim(coalesce(p_filters->>'q', '')), '');
  v_cat uuid := case when coalesce(p_filters->>'category', '') ~* '^[0-9a-f-]{36}$'
                     then (p_filters->>'category')::uuid else null end;
  v_size integer := greatest(1, least(coalesce(nullif(p_filters->>'page_size', '')::integer, 25), 100));
  v_page integer := greatest(1, coalesce(nullif(p_filters->>'page', '')::integer, 1));
  v_total integer;
  v_rows jsonb;
begin
  select count(*) into v_total
    from public.ls_products p
   where p.status = 'active'
     and (v_all or (p.vendor_id is not null and p.vendor_id = any(v_ids)))
     and (v_cat is null or p.category_id = v_cat
          or exists (select 1 from public.ls_categories c
                      where c.id = p.category_id and c.parent_id = v_cat))
     and (v_q is null
          or p.name ilike '%' || v_q || '%'
          or p.sku ilike '%' || v_q || '%'
          or coalesce(p.brand, '') ilike '%' || v_q || '%'
          or coalesce(p.specification, '') ilike '%' || v_q || '%');

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'sku', t.sku, 'name', t.name, 'brand', t.brand,
    'specification', t.specification, 'unit', t.unit,
    'category', t.category_name, 'category_id', t.category_id,
    'price', t.price, 'currency', t.currency, 'price_from', t.price_from,
    'vendor', t.vendor_name
  ) order by t.name), '[]'::jsonb)
    into v_rows
    from (
      select p.id, p.sku, p.name, p.brand, p.specification, p.unit,
             p.category_id, c.name as category_name, v.name as vendor_name,
             pr.price, pr.currency, pr.valid_from as price_from
        from public.ls_products p
        left join public.ls_categories c on c.id = p.category_id
        left join public.ls_vendors v on v.id = p.vendor_id
        left join lateral (
          select pp.price, pp.currency, pp.valid_from
            from public.ls_product_prices pp
           where pp.product_id = p.id
             and pp.price_type = 'spot'
             and pp.valid_from <= now()
             and (pp.valid_to is null or pp.valid_to > now())
           order by pp.valid_from desc
           limit 1
        ) pr on true
       where p.status = 'active'
         and (v_all or (p.vendor_id is not null and p.vendor_id = any(v_ids)))
         and (v_cat is null or p.category_id = v_cat
              or exists (select 1 from public.ls_categories c2
                          where c2.id = p.category_id and c2.parent_id = v_cat))
         and (v_q is null
              or p.name ilike '%' || v_q || '%'
              or p.sku ilike '%' || v_q || '%'
              or coalesce(p.brand, '') ilike '%' || v_q || '%'
              or coalesce(p.specification, '') ilike '%' || v_q || '%')
       order by p.name
       limit v_size offset (v_page - 1) * v_size
    ) t;

  return jsonb_build_object(
    'total', v_total, 'page', v_page, 'page_size', v_size, 'rows', v_rows
  );
end $$;
revoke all on function public.ls_price_catalog_082(jsonb) from public, anon;
grant execute on function public.ls_price_catalog_082(jsonb) to authenticated;

create or replace function public.ls_price_categories_082()
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_price_actor_082('view');
begin
  return (
    select jsonb_build_object(
      'tops', coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name)
        order by c.name) filter (where c.parent_id is null), '[]'::jsonb),
      'subs', coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'parent_id', c.parent_id)
        order by c.name) filter (where c.parent_id is not null), '[]'::jsonb)
    )
    from public.ls_categories c
    where c.is_active
  );
end $$;
revoke all on function public.ls_price_categories_082() from public, anon;
grant execute on function public.ls_price_categories_082() to authenticated;

insert into public.ls_module_registry_050
  (key, title, route, permission, flag_key, phase, status, sort_order, icon, parent, description)
values
  ('sales.prices', 'قیمت روز', 'prices',
   array['vendor_owner','vendor_staff','office_agent','admin','super_admin'],
   null, 3, 'beta', 105, 'tag', 'sales.preinvoice',
   'ورود گروهی قیمت روز با پیش‌نمایش و اعتبارسنجی، تاریخچهٔ دسته‌ها و کاتالوگ با آخرین قیمت')
on conflict (key) do update set
  title = excluded.title, route = excluded.route, permission = excluded.permission,
  status = excluded.status, icon = excluded.icon, parent = excluded.parent,
  description = excluded.description, updated_at = clock_timestamp();

insert into public.ls_role_permissions_053 (role, module_key, action, allowed)
values
  ('vendor_owner','sales.prices','view',true),
  ('vendor_owner','sales.prices','edit',true),
  ('vendor_staff','sales.prices','view',true),
  ('vendor_staff','sales.prices','edit',true),
  ('office_agent','sales.prices','view',true),
  ('office_agent','sales.prices','edit',true)
on conflict (role, module_key, action) do nothing;

commit;
