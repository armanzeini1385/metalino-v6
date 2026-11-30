begin;
set local search_path=pg_catalog,public;
CREATE OR REPLACE FUNCTION public.ls_is_vendor_member(target_vendor uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO pg_catalog,pg_temp AS $$ select exists(select 1 from public.ls_vendor_users m join public.ls_profiles p on p.id=m.user_id join public.ls_vendors v on v.id=m.vendor_id where m.user_id=auth.uid() and m.vendor_id=target_vendor and p.role in ('vendor_owner','vendor_staff') and v.status='active' and v.verified); $$;
alter policy "admin all ls_categories" on public.ls_categories to authenticated;
alter policy "admin all ls_vendors" on public.ls_vendors to authenticated;
alter policy "ls vendors public read" on public.ls_vendors to authenticated;
drop policy if exists ls_guest_visible on public.ls_vendors;
create policy ls_guest_visible on public.ls_vendors for select to anon using (status='active' and verified);
drop policy if exists ls_visible on public.ls_vendors;
create policy ls_visible on public.ls_vendors as restrictive for select to authenticated using (public.ls_is_admin() or public.ls_is_vendor_member(id) or (status='active' and verified));
alter policy "admin all ls_products" on public.ls_products to authenticated;
alter policy "ls products public read" on public.ls_products to authenticated;
drop policy if exists ls_guest_visible on public.ls_products;
create policy ls_guest_visible on public.ls_products for select to anon using (status='active' and exists(select 1 from public.ls_vendors v where v.id=vendor_id and v.status='active' and v.verified));
drop policy if exists ls_visible on public.ls_products;
create policy ls_visible on public.ls_products as restrictive for select to authenticated using (public.ls_is_admin() or public.ls_is_vendor_member(vendor_id) or (status='active' and exists(select 1 from public.ls_vendors v where v.id=vendor_id and v.status='active' and v.verified)));
alter policy "admin all ls_product_images" on public.ls_product_images to authenticated;
alter policy "ls images public read" on public.ls_product_images to authenticated;
drop policy if exists ls_guest_visible on public.ls_product_images;
create policy ls_guest_visible on public.ls_product_images for select to anon using (exists(select 1 from public.ls_products p where p.id=product_id and p.status='active'));
alter policy "admin all ls_product_prices" on public.ls_product_prices to authenticated;
alter policy "ls prices public read" on public.ls_product_prices to authenticated;
drop policy if exists ls_guest_visible on public.ls_product_prices;
create policy ls_guest_visible on public.ls_product_prices for select to anon using (valid_from<=now() and (valid_to is null or valid_to>now()) and exists(select 1 from public.ls_products p where p.id=product_id and p.status='active' and exists(select 1 from public.ls_vendors v where v.id=p.vendor_id and v.verified and v.status='active')));
drop policy if exists ls_visible on public.ls_product_prices;
create policy ls_visible on public.ls_product_prices as restrictive for select to authenticated using (public.ls_is_admin() or exists(select 1 from public.ls_products p where p.id=product_id and public.ls_is_vendor_member(p.vendor_id)) or (valid_from<=now() and (valid_to is null or valid_to>now()) and exists(select 1 from public.ls_products p where p.id=product_id and p.status='active' and exists(select 1 from public.ls_vendors v where v.id=p.vendor_id and v.verified and v.status='active'))));
alter policy "admin all ls_knowledge_sources" on public.ls_knowledge_sources to authenticated;
alter policy "ls knowledge published" on public.ls_knowledge_sources to authenticated;
drop policy if exists ls_guest_visible on public.ls_knowledge_sources;
create policy ls_guest_visible on public.ls_knowledge_sources for select to anon using (metadata->>'published'='true');
alter policy "admin all ls_knowledge_chunks" on public.ls_knowledge_chunks to authenticated;
alter policy "ls chunks published" on public.ls_knowledge_chunks to authenticated;
drop policy if exists ls_guest_visible on public.ls_knowledge_chunks;
create policy ls_guest_visible on public.ls_knowledge_chunks for select to anon using (exists(select 1 from public.ls_knowledge_sources s where s.id=source_id and s.metadata->>'published'='true'));
drop policy if exists "ls products vendor manage own" on public.ls_products;
drop policy if exists ls_hide_draft on public.ls_quote_offers;
create policy ls_hide_draft on public.ls_quote_offers as restrictive for select to authenticated using(status<>'draft' or public.ls_is_admin() or public.ls_is_vendor_member(vendor_id));
commit;
