begin;
set local search_path = pg_catalog, public;

do $$
begin
  if to_regclass('public.ls_products') is null
    or to_regclass('public.ls_product_images') is null
    or to_regclass('public.ls_inventory') is null
    or to_regclass('public.ls_vendors') is null
    or to_regprocedure('public.ls_is_admin()') is null
    or to_regprocedure('public.ls_is_vendor_member(uuid)') is null then
    raise exception 'Catalog visibility prerequisites are missing';
  end if;
end
$$;

drop policy if exists "ls vendor products read own" on public.ls_products;
create policy "ls vendor products read own" on public.ls_products
  for select to authenticated using (
    vendor_id is not null
    and public.ls_is_vendor_member(vendor_id)
  );

drop policy if exists "ls inventory public active products read" on public.ls_inventory;
create policy "ls inventory public active products read" on public.ls_inventory
  for select to anon, authenticated using (
    exists (
      select 1
      from public.ls_products p
      join public.ls_vendors v on v.id = p.vendor_id
      where p.id = product_id
        and p.status = 'active'
        and v.status = 'active'
        and v.verified
    )
  );

drop policy if exists ls_inventory_visible on public.ls_inventory;
create policy ls_inventory_visible on public.ls_inventory
  as restrictive for select to authenticated using (
    public.ls_is_admin()
    or exists (
      select 1
      from public.ls_products p
      where p.id = product_id
        and (
          public.ls_is_vendor_member(p.vendor_id)
          or (
            p.status = 'active'
            and exists (
              select 1
              from public.ls_vendors v
              where v.id = p.vendor_id
                and v.status = 'active'
                and v.verified
            )
          )
        )
    )
  );

drop policy if exists "ls images public read" on public.ls_product_images;
create policy "ls images public read" on public.ls_product_images
  for select to anon, authenticated using (
    exists (
      select 1
      from public.ls_products p
      join public.ls_vendors v on v.id = p.vendor_id
      where p.id = product_id
        and p.status = 'active'
        and v.status = 'active'
        and v.verified
    )
  );

drop policy if exists "ls vendor images read own product" on public.ls_product_images;
create policy "ls vendor images read own product" on public.ls_product_images
  for select to authenticated using (
    exists (
      select 1
      from public.ls_products p
      where p.id = product_id
        and public.ls_is_vendor_member(p.vendor_id)
    )
  );

drop policy if exists ls_guest_visible on public.ls_product_images;
create policy ls_guest_visible on public.ls_product_images
  for select to anon using (
    exists (
      select 1
      from public.ls_products p
      join public.ls_vendors v on v.id = p.vendor_id
      where p.id = product_id
        and p.status = 'active'
        and v.status = 'active'
        and v.verified
    )
  );

drop policy if exists ls_images_visible on public.ls_product_images;
create policy ls_images_visible on public.ls_product_images
  as restrictive for select to authenticated using (
    public.ls_is_admin()
    or exists (
      select 1
      from public.ls_products p
      where p.id = product_id
        and (
          public.ls_is_vendor_member(p.vendor_id)
          or (
            p.status = 'active'
            and exists (
              select 1
              from public.ls_vendors v
              where v.id = p.vendor_id
                and v.status = 'active'
                and v.verified
            )
          )
        )
    )
  );

commit;
