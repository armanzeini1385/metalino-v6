begin;
-- App clients must use the transaction below, not three independent INSERTs.
create policy ls_atomic_product on public.ls_products as restrictive for insert to authenticated with check(false);
create policy ls_initial_stock on public.ls_inventory as restrictive for insert to authenticated with check(false);
create function public.ls_create_stocked_product(p_vendor uuid,p_name text,p_spec text,p_unit text,p_price numeric,p_stock numeric) returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare pid uuid:=gen_random_uuid(); v public.ls_vendors%rowtype; admin_ok boolean:=coalesce(public.ls_is_admin(),false);
begin
 if auth.uid() is null or not(admin_ok or coalesce(public.ls_is_vendor_member(p_vendor),false)) then raise exception 'Store access denied'; end if;
 select * into strict v from public.ls_vendors where id=p_vendor for update;
 p_name:=trim(p_name); p_spec:=trim(p_spec);
 if nullif(p_name,'') is null or nullif(p_spec,'') is null or p_unit is null or p_unit not in ('kg','ton','piece','meter') or p_price is null or not(p_price>0 and p_price<1e16 and p_price=round(p_price,2)) or p_stock is null or not(p_stock>=0 and p_stock<1e11 and p_stock=round(p_stock,3)) then raise exception 'Invalid product, price or quantity'; end if;
 -- Store lock serializes concurrent registrations, without imposing uniqueness on legacy rows.
 if exists(select from public.ls_products where vendor_id=p_vendor and lower(trim(name))=lower(p_name) and lower(trim(specification))=lower(p_spec) and unit=p_unit) then raise exception 'این محصول با همین مشخصات و واحد در فروشگاه ثبت شده است'; end if;
 insert into public.ls_products(id,vendor_id,sku,slug,name,specification,unit,city,status) values(pid,p_vendor,'SY-'||pid,'sy-'||pid,p_name,p_spec,p_unit,v.city,case when admin_ok then 'active'::public.ls_product_status else 'draft'::public.ls_product_status end);
 insert into public.ls_product_prices(product_id,price,currency,price_type,source) values(pid,p_price,'IRR','spot','seller-panel');
 insert into public.ls_inventory(product_id,available_qty,reserved_qty) values(pid,p_stock,0);
 return pid;
end $$;
revoke all on function public.ls_create_stocked_product(uuid,text,text,text,numeric,numeric) from public,anon;
grant execute on function public.ls_create_stocked_product(uuid,text,text,text,numeric,numeric) to authenticated;
commit;
