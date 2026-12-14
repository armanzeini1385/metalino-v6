-- بازگردانی 085: حذف پرچم حمل، برگرداندن فهرست ماژول به حالت بی‌پرچم و لغو دسترسی مهمان.
update public.ls_module_registry_050
   set flag_key = null
 where key in ('logistics.carriers', 'logistics.map');

delete from public.ls_feature_flags where key = 'logistics_freight';

revoke execute on function public.ls_module_enabled_050(text) from anon;
