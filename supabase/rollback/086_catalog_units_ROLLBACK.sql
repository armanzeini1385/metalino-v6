-- بازگردانی 086: حذف ایندکس؛ واحدها به پیش‌فرض کاتالوگ (kg) برمی‌گردند.
drop index if exists public.ls_products_status_category_idx;

update public.ls_products
   set unit = 'kg'
 where sku like 'AH-%'
   and (attributes->>'group') like any (array['سیم و کابل%', 'اتصالات%']);
