begin;
set local search_path = pg_catalog, public;

do $$
begin
  if to_regclass('public.ls_products') is null
    or to_regclass('public.ls_product_images') is null
    or to_regclass('public.ls_inventory') is null then
    raise exception 'Catalog rollback prerequisites are missing';
  end if;
  if not exists (select 1 from pg_policy where polname = 'ls_images_visible' and polrelid = 'public.ls_product_images'::regclass)
    or not exists (select 1 from pg_policy where polname = 'ls vendor images read own product' and polrelid = 'public.ls_product_images'::regclass)
    or not exists (select 1 from pg_policy where polname = 'ls_inventory_visible' and polrelid = 'public.ls_inventory'::regclass)
    or not exists (select 1 from pg_policy where polname = 'ls vendor products read own' and polrelid = 'public.ls_products'::regclass) then
    raise exception 'Catalog visibility hardening policies are missing';
  end if;
end
$$;

drop policy if exists ls_images_visible on public.ls_product_images;
drop policy if exists "ls vendor images read own product" on public.ls_product_images;
drop policy if exists ls_inventory_visible on public.ls_inventory;
drop policy if exists "ls vendor products read own" on public.ls_products;

drop policy if exists "ls images public read" on public.ls_product_images;
create policy "ls images public read" on public.ls_product_images
  for select to authenticated using (true);

drop policy if exists ls_guest_visible on public.ls_product_images;
create policy ls_guest_visible on public.ls_product_images
  for select to anon using (
    exists (
      select 1
      from public.ls_products p
      where p.id = product_id
        and p.status = 'active'
    )
  );

drop policy if exists "ls inventory public active products read" on public.ls_inventory;
create policy "ls inventory public active products read" on public.ls_inventory
  for select to anon, authenticated using (
    exists (
      select 1
      from public.ls_products p
      where p.id = product_id
        and p.status = 'active'
    )
  );

commit;
