-- بازگردانی 087: بازگشت گارد انتشار 016 بدون استثنا.
begin;

create or replace function public.ls_publish_ready() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare t timestamptz:=clock_timestamp();
begin
 if exists(select from public.ls_products where id=new.id and status='active') and
 (not exists(select from public.ls_inventory where product_id=new.id) or not exists(select from public.ls_product_prices where product_id=new.id and price>0 and price<'Infinity'::numeric and valid_from<=t and (valid_to is null or valid_to>t))) then raise exception 'انتشار نیازمند قیمت معتبر و رکورد موجودی است'; end if;
 return null;
end$$;

revoke all on function public.ls_publish_ready() from public, anon, authenticated;

commit;
