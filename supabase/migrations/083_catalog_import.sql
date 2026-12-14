-- 083: catalog import for the price desk — chunked upsert of external catalog
-- rows into categories, products and the reference catalog vendor. Idempotent
-- by SKU (AH-xxxx); only rows carrying the AH- SKU are ever updated.
-- Rollback: 083_catalog_import_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create or replace function public.ls_catalog_import_083(p_rows jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_el jsonb;
  v_line integer := 0;
  v_main text;
  v_sub text;
  v_name text;
  v_sku text;
  v_spec text;
  v_brand text;
  v_specs text;
  v_city text;
  v_unit text;
  v_top uuid;
  v_sub_id uuid;
  v_vendor uuid;
  v_cats integer := 0;
  v_products integer := 0;
begin
  if v_uid is null then
    raise exception 'برای این بخش باید وارد حساب شوید.' using errcode = '42501';
  end if;
  select p.role::text into v_role from public.ls_profiles p where p.id = v_uid;
  if v_role is null or v_role not in ('office_agent','admin','super_admin') then
    raise exception 'ورود کاتالوگ فقط برای میز قیمت مرکزی مجاز است.' using errcode = '42501';
  end if;
  if not public.ls_has_permission_053('sales.prices', 'edit') then
    raise exception 'دسترسی «ویرایش» برای قیمت روز فعال نیست.' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'فهرست کاتالوگ نامعتبر است.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) = 0 then
    raise exception 'فهرست کاتالوگ خالی است.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) > 500 then
    raise exception 'هر بستهٔ ورود کاتالوگ حداکثر ۵۰۰ ردیف است.' using errcode = '22023';
  end if;

  select id into v_vendor from public.ls_vendors where slug = 'catalog-metalino';
  if v_vendor is null then
    insert into public.ls_vendors(name, slug, city, status, verified)
    values ('کاتالوگ مرجع متالینو', 'catalog-metalino', 'تهران', 'active', true)
    returning id into v_vendor;
  end if;

  for v_el in select value from jsonb_array_elements(p_rows) loop
    v_line := v_line + 1;
    v_main := nullif(btrim(coalesce(v_el->>'main_cat', '')), '');
    v_sub := nullif(btrim(coalesce(v_el->>'sub_cat', '')), '');
    v_name := nullif(btrim(coalesce(v_el->>'name', '')), '');
    v_sku := upper(btrim(coalesce(v_el->>'sku', '')));
    v_spec := nullif(btrim(coalesce(v_el->>'size', '')), '');
    v_brand := nullif(btrim(coalesce(v_el->>'brand', '')), '');
    v_specs := nullif(btrim(coalesce(v_el->>'specs', '')), '');
    v_city := nullif(btrim(coalesce(v_el->>'city', '')), '');

    if v_main is null or v_sub is null or v_name is null then
      raise exception 'ردیف % کاتالوگ ناقص است.', v_line using errcode = '22023';
    end if;
    if v_sku !~ '^AH-[0-9]{4,5}$' then
      raise exception 'ردیف %: کد کالا باید با AH- و شماره باشد.', v_line using errcode = '22023';
    end if;
    if char_length(v_name) > 200 or char_length(coalesce(v_brand, '')) > 80 then
      raise exception 'ردیف %: نام یا برند بیش از حد بلند است.', v_line using errcode = '22023';
    end if;

    select c.id into v_top
      from public.ls_categories c
     where c.parent_id is null and c.name = v_main
     limit 1;
    if v_top is null then
      insert into public.ls_categories(name, slug, is_active)
      values (v_main, 'ahan-top-' || substr(md5(v_main), 1, 10), true)
      on conflict (slug) do nothing;
      select c.id into v_top from public.ls_categories c
       where c.slug = 'ahan-top-' || substr(md5(v_main), 1, 10);
      v_cats := v_cats + 1;
    end if;

    select c.id into v_sub_id
      from public.ls_categories c
     where c.parent_id = v_top and c.name = v_sub
     limit 1;
    if v_sub_id is null then
      insert into public.ls_categories(name, slug, parent_id, is_active)
      values (v_sub, 'ahan-sub-' || substr(md5(v_main || '|' || v_sub), 1, 10), v_top, true)
      on conflict (slug) do nothing;
      select c.id into v_sub_id from public.ls_categories c
       where c.slug = 'ahan-sub-' || substr(md5(v_main || '|' || v_sub), 1, 10);
      v_cats := v_cats + 1;
    end if;

    v_unit := case
      when v_main = 'کابل' then 'm'
      when v_main in ('اتصالات','کوپلر میلگرد') then 'pcs'
      else 'kg' end;

    insert into public.ls_products(
      vendor_id, category_id, sku, name, slug, specification, unit,
      status, brand, city, attributes
    )
    values (
      v_vendor, v_sub_id, v_sku, v_name, 'ahan-' || lower(v_sku), v_spec, v_unit,
      'active', v_brand, v_city,
      jsonb_build_object(
        'import', 'ahan-2026-12',
        'group', v_main || ' / ' || v_sub,
        'specs_text', v_specs,
        'catalog_row', nullif(regexp_replace(v_sku, '^AH-', ''), '')::int
      )
    )
    on conflict (sku) do update set
      name = excluded.name,
      category_id = excluded.category_id,
      specification = excluded.specification,
      unit = excluded.unit,
      brand = excluded.brand,
      city = excluded.city,
      attributes = excluded.attributes,
      updated_at = now()
    where public.ls_products.sku like 'AH-%';
    v_products := v_products + 1;
  end loop;

  return jsonb_build_object(
    'rows', v_line, 'products', v_products, 'categories_created', v_cats,
    'vendor_id', v_vendor
  );
end $$;
revoke all on function public.ls_catalog_import_083(jsonb) from public, anon;
grant execute on function public.ls_catalog_import_083(jsonb) to authenticated;

commit;
