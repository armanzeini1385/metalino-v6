-- 085: پنهان‌سازی ماژول حمل و باربری (تا فاز بعدی) از طریق پرچم سمت سرور.
-- پرچم پیش‌فرض خاموش است؛ با ls_set_module_flag_050 از پنل کنترل قابل روشن‌شدن است.
-- تابع بررسی پرچم فقط خواندنی است و برای مهمان هم قابل فراخوانی می‌شود
-- تا لینک‌های عمومی (سربرگ سایت) هم وضعیت پرچم را رعایت کنند.

insert into public.ls_feature_flags (key, enabled, scope, module_key, note, description)
values ('logistics_freight', false, 'global', 'logistics.carriers',
        'حمل و باربری — فعلاً مخفی', 'Hide freight & carriers until the logistics phase reopens')
on conflict (key) do update
  set enabled = false,
      scope = 'global',
      module_key = excluded.module_key,
      note = excluded.note,
      description = excluded.description,
      updated_at = now();

update public.ls_module_registry_050
   set flag_key = 'logistics_freight'
 where key in ('logistics.carriers', 'logistics.map');

grant execute on function public.ls_module_enabled_050(text) to anon;
