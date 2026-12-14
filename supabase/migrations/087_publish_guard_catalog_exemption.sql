-- 087: استثنای انتشار برای کاتالوگ مرجع متالینو.
-- محصولات فروشندهٔ catalog-metalino کالای استعلامی‌اند؛ قیمت و موجودی قطعی برایشان ثبت
-- نشده و نباید عدد ساختگی بنویسیم. بنابراین الزام «قیمت معتبر + رکورد موجودی» تریگر 016
-- فقط برای این فروشنده برداشته می‌شود؛ بقیهٔ فروشندگان بدون تغییر می‌مانند.
-- Rollback: 087_publish_guard_catalog_exemption_ROLLBACK.sql

begin;

create or replace function public.ls_publish_ready() returns trigger
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare t timestamptz:=clock_timestamp();
begin
 if exists(
   select 1 from public.ls_products p
    where p.id=new.id and p.status='active'
      and coalesce((select v.slug from public.ls_vendors v where v.id=p.vendor_id),'') <> 'catalog-metalino'
 ) and
 (not exists(select from public.ls_inventory where product_id=new.id) or not exists(select from public.ls_product_prices where product_id=new.id and price>0 and price<'Infinity'::numeric and valid_from<=t and (valid_to is null or valid_to>t))) then
  raise exception 'انتشار نیازمند قیمت معتبر و رکورد موجودی است';
 end if;
 return null;
end$$;

revoke all on function public.ls_publish_ready() from public, anon, authenticated;

commit;
