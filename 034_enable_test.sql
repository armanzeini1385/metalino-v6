-- روشن کردن ماژول ۹ فقط با مجوز مدیر سامانه (پس از اجرای 034)
begin;
set local search_path = pg_catalog, public, pg_temp;
do $enable$
begin
  if auth.uid() is null or not public.ls_is_admin() then
    raise exception 'فقط مدیر سامانه می‌تواند قابلیت چندشرکتی را فعال کند';
  end if;
  if not exists (select 1 from public.ls_feature_flags where key = 'multi_company') then
    raise exception 'تنظیم قابلیت چندشرکتی پیدا نشد؛ مایگریشن 034 را اجرا کنید';
  end if;
end
$enable$;
update public.ls_feature_flags
set enabled = true, updated_at = now()
where key = 'multi_company' and public.ls_is_admin();
commit;
