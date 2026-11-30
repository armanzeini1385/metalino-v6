begin;
-- Refuse a rollout that would silently leave an existing live price without durable coverage.
lock table public.ls_product_prices in share row exclusive mode;
do $$begin
 if exists(select from public.ls_product_prices p where p.valid_from<=now() and (p.valid_to is null or p.valid_to>now()) and p.price>0 and not exists(select from public.ls_product_prices q where q.product_id=p.product_id and q.valid_from<=now() and q.valid_to is null and q.price>0 and q.price<'Infinity'::numeric)) then raise exception 'Reconcile expiring-only legacy prices before rollout'; end if;
end$$;
create function public.ls_price_close_only() returns trigger language plpgsql set search_path=pg_catalog as $$begin
 if (to_jsonb(new)-'valid_to') is distinct from (to_jsonb(old)-'valid_to') or new.valid_to is null or new.valid_to<=old.valid_from or (old.valid_to is not null and new.valid_to>=old.valid_to) or old.valid_to<=statement_timestamp() then raise exception 'Price history is immutable'; end if; return new;
end$$;
create trigger ls_price_close_only before update on public.ls_product_prices for each row execute function public.ls_price_close_only();
create policy ls_price_rpc_i on public.ls_product_prices as restrictive for insert to public with check(false);
create policy ls_price_rpc_u on public.ls_product_prices as restrictive for update to public using(false);
create policy ls_price_rpc_d on public.ls_product_prices as restrictive for delete to public using(false);
-- Also cover FK cascades and TRUNCATE (neither is protected by ordinary row policies).
create function public.ls_commerce_deny() returns trigger language plpgsql set search_path=pg_catalog as $$begin raise exception 'Commerce history is protected'; end$$;
create trigger ls_price_keep before delete on public.ls_product_prices for each row execute function public.ls_commerce_deny();
create trigger ls_price_trunc before truncate on public.ls_product_prices execute function public.ls_commerce_deny();
create trigger ls_inventory_trunc before truncate on public.ls_inventory execute function public.ls_commerce_deny();
create trigger ls_hold_trunc before truncate on public.ls_order_holds execute function public.ls_commerce_deny();
-- Existing prices and stock are denominated in the original unit, even after orders close.
create trigger ls_keep_product_unit before update on public.ls_products for each row when(old.unit is distinct from new.unit) execute function public.ls_commerce_deny();
create function public.ls_manage_product_value(p_product uuid,p_action text,p_value numeric) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v uuid; t timestamptz;
begin
 select vendor_id into v from public.ls_products where id=p_product for update;
 if auth.uid() is null or v is null or not(coalesce(public.ls_is_admin(),false) or (coalesce(public.ls_is_vendor_member(v),false) and exists(select from public.ls_profiles where id=auth.uid() and role in ('vendor_owner','vendor_staff')))) then raise exception 'Store access denied'; end if;
 if p_action='price' then
  if p_value is null or not(p_value>0 and p_value<1e16 and round(p_value,2)=p_value) then raise exception 'Invalid price'; end if;
  t:=clock_timestamp();
  if exists(select from public.ls_product_prices where product_id=p_product and (valid_from>=t or ((valid_to is null or valid_to>t) and (price_type<>'spot' or currency<>'IRR')))) then raise exception 'Scheduled or nonstandard prices require reconciliation'; end if;
  update public.ls_product_prices set valid_to=t where product_id=p_product and valid_from<t and (valid_to is null or valid_to>t);
  insert into public.ls_product_prices(product_id,price,currency,price_type,valid_from,source) values(p_product,p_value,'IRR','spot',t,'panel-revision');
 elsif p_action='stock' then
  if p_value is null or not(abs(p_value)>0 and abs(p_value)<1e11 and round(p_value,3)=p_value) then raise exception 'Invalid stock adjustment'; end if;
  update public.ls_inventory set available_qty=available_qty+p_value,updated_at=clock_timestamp() where product_id=p_product and available_qty>=0 and available_qty+p_value>=0 and available_qty+p_value<1e11;
  if not found then raise exception 'Missing stock row or adjustment outside available balance'; end if;
 else raise exception 'Unknown operation'; end if;
end$$;
revoke all on function public.ls_manage_product_value(uuid,text,numeric) from public,anon;
grant execute on function public.ls_manage_product_value(uuid,text,numeric) to authenticated;
commit;
