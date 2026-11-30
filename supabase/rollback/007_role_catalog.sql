begin;
set local search_path=pg_catalog,public;
drop policy ls_hide_draft on public.ls_quote_offers;
create policy "ls products vendor manage own" on public.ls_products for all to authenticated using ((ls_is_admin() OR ls_is_vendor_member(vendor_id))) with check ((ls_is_admin() OR ls_is_vendor_member(vendor_id)));
drop policy ls_guest_visible on public.ls_knowledge_chunks;
alter policy "ls chunks published" on public.ls_knowledge_chunks to public;
alter policy "admin all ls_knowledge_chunks" on public.ls_knowledge_chunks to public;
drop policy ls_guest_visible on public.ls_knowledge_sources;
alter policy "ls knowledge published" on public.ls_knowledge_sources to public;
alter policy "admin all ls_knowledge_sources" on public.ls_knowledge_sources to public;
drop policy ls_visible on public.ls_product_prices;
drop policy ls_guest_visible on public.ls_product_prices;
alter policy "ls prices public read" on public.ls_product_prices to anon,authenticated;
alter policy "admin all ls_product_prices" on public.ls_product_prices to public;
drop policy ls_guest_visible on public.ls_product_images;
alter policy "ls images public read" on public.ls_product_images to anon,authenticated;
alter policy "admin all ls_product_images" on public.ls_product_images to public;
drop policy ls_visible on public.ls_products;
drop policy ls_guest_visible on public.ls_products;
alter policy "ls products public read" on public.ls_products to anon,authenticated;
alter policy "admin all ls_products" on public.ls_products to public;
drop policy ls_visible on public.ls_vendors;
drop policy ls_guest_visible on public.ls_vendors;
alter policy "ls vendors public read" on public.ls_vendors to anon,authenticated;
alter policy "admin all ls_vendors" on public.ls_vendors to public;
alter policy "admin all ls_categories" on public.ls_categories to public;
CREATE OR REPLACE FUNCTION public.ls_is_vendor_member(target_vendor uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists(select 1 from ls_vendor_users where vendor_id=target_vendor and user_id=auth.uid());
$function$;
commit;
