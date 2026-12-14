-- 086: اصلاح واحد فروش کاتالوگ واقعی و ایندکس بارگذاری فهرست.
-- کابل/سیم با متر و اتصالات با عدد فروخته می‌شوند؛ بقیه (میلگرد، ورق، لوله، پروفیل) با کیلوگرم.
-- Rollback: 086_catalog_units_ROLLBACK.sql

update public.ls_products
   set unit = 'm', updated_at = now()
 where sku like 'AH-%'
   and (attributes->>'group') like 'سیم و کابل%';

update public.ls_products
   set unit = 'pcs', updated_at = now()
 where sku like 'AH-%'
   and (attributes->>'group') like 'اتصالات%';

create index if not exists ls_products_status_category_idx
  on public.ls_products (status, category_id);
