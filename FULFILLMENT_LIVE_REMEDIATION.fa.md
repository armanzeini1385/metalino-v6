# گزارش اثرات اصلاح عملیات و ارسال سفارش و روش Rollback

- تاریخ گزارش: ۲۰۲۶-۱۱-۲۸
- پروژهٔ بررسی‌شده: `rdbutldpcxrdjhderowv`
- محیط: PostgreSQL 17.11 روی Supabase؛ audit تازه فقط‌خواندنی در `2026-11-28T12:38:30.135216Z` و اصلاح افزایشی مجاز
- وضعیت اجرا: Migration اصلی و دو اصلاح تکمیلی روی live ثبت شدند؛ هیچ DML تجاری یا تراکنش واقعی انجام نشد.

## ۱. نتیجهٔ اجرایی

در snapshot اولیه، مسیر اصلی ارسال سفارش در دیتابیس زنده خراب بود. تابع‌های داخلی `ls_update_order_status_internal_038` و `ls_dispatch_internal_038` وجود نداشتند، اما wrapperهای عمومی زنده هنوز آن‌ها را فراخوانی می‌کردند. فروشندهٔ مجاز در wrapper قدیمی به خطای تابع ناموجود می‌رسید؛ عملیات و QC نیز در wrapper عمومی مجوز عملیات را نداشتند و پیش از رسیدن به تابع داخلی رد می‌شدند. ارسال و تأیید تحویل خریدار هم در همین زنجیره شکست می‌خورد. این وضعیت‌ها وضعیت **pre-state** هستند؛ نتیجهٔ اصلاح و postcheck در بخش‌های ۴ و ۱۰ ثبت شده است.

هم‌زمان wrapper قدیمی `ls_update_order_status` و `ls_dispatch_019` هنوز به `vendor_owner/vendor_staff` اجازهٔ تغییر وضعیت یا ارسال می‌دهند؛ این رفتار با سیاست تأییدشدهٔ «جداسازی کامل عملیات» مغایرت دارد. اصلاح باید مجوزها را سمت دیتابیس اصلاح کند، نه فقط با مخفی‌کردن دکمه در Frontend.

در snapshot تازه، `ls_orders`، `ls_shipments` و `ls_delivery_confirmations_037` هر سه **صفر ردیف** داشتند. Migration این اصلاح هیچ جدول یا ردیف داده را تغییر نداد و فقط تعریف و ACL توابع را جایگزین کرد.

## ۲. شواهد audit زنده

- `ls_update_order_status_internal_038` و `ls_dispatch_internal_038` در `pg_proc` وجود ندارند.
- `ls_operations_transition_037` و `ls_operations_dispatch_037` موجودند و context قدیمی را تنظیم می‌کنند، اما `ls_update_order_status` زنده این context را نمی‌پذیرد؛ بنابراین عملیات/QC در wrapper عمومی رد می‌شوند.
- `ls_customer_confirm_delivery_037` پیش از تغییر وضعیت، `sazeyar.order_transition_037` را تنظیم می‌کند و سپس wrapper عمومی را صدا می‌زند.
- `ls_update_order_status` تحویل نهایی را مسدود کرده، اما برای سایر وضعیت‌ها همچنان مجوز فروشنده را می‌پذیرد.
- `ls_dispatch_019` برای مدیر، عضو فروشنده یا context قدیمی مجوز ارسال می‌دهد.
- توابع wrapper زنده `SECURITY DEFINER`، `search_path=pg_catalog, pg_temp` و `row_security=off` دارند؛ این بخش مناسب حفظ می‌شود.
- جدول‌های سفارش، اقلام، holds، موجودی، تاریخچه، ارسال، مدارک و تأیید تحویل موجود و RLS-enabled هستند.
- view `ls_reservation_issues_017` موجود است؛ اصلاح امنیتی این view خارج از Migration عملیات بود و در Migration امنیتی جداگانه انجام و postcheck شد.

## ۳. ماتریس وضعیت pre-state

| قابلیت | وضعیت live | لایهٔ اثر | شاهد |
|---|---|---|---|
| تأیید سفارش توسط عملیات | خراب | API, Database, Security | wrapper موجود است؛ تابع داخلی ناموجود است |
| انتقال به QC و loading | خراب | API, Database, Security | مسیر QC نیز به تابع داخلی ناموجود می‌رسد |
| ثبت ارسال و کاهش reserved | خراب | API, Database, Security | shipment ابتدا insert می‌شود؛ خطای status کل transaction را rollback می‌کند |
| منع فروشنده از تغییر وضعیت/ارسال | خراب | Database, Security | wrapper زنده هنوز مجوز فروشنده دارد |
| تأیید تحویل نهایی خریدار | خراب | API, Database, Security | customer wrapper به تابع داخلی ناموجود وابسته است |
| لغو سفارش پرداخت‌شده پس از refund | ناقص | Database, API, Security | بررسی مالی وجود دارد، اما اجرای transition شکست می‌خورد |
| تاریخچه و موجودی | ناقص | Database, API | فقط در مسیر RPC اتمی قابل تکمیل است |

این جدول وضعیت **پیش از Migration** را نشان می‌دهد و نتیجهٔ اجرای live نیست.

## ۴. اصلاح پیشنهادی

Migration در `supabase/migrations/20261128123840_fulfillment_live_remediation.sql` قرار دارد و روی live با نسخه‌های `20261128130226 fulfillment_live_remediation`، `20261128131953 fulfillment_live_qc_loading_fix` و `20261128132029 fulfillment_live_delivery_definition_format_fix` ثبت شد. این نسخه‌ها موارد زیر را انجام می‌دهند:

۱. preflight برای وجود جداول، `auth.uid()` و هفت وضعیت سفارش.
۲. بازسازی دو تابع داخلی با `SECURITY DEFINER`، `search_path` ثابت، `row_security=off` و بدون EXECUTE برای نقش‌های API.
۳. حفظ transition قانونی سفارش و رفتار atomic برای shipment، تاریخچه و holds.
۴. محدودکردن `ls_update_order_status` به لغو توسط مدیر؛ هیچ نقش دیگری نمی‌تواند status را مستقیماً تغییر دهد.
۵. محدودکردن `ls_dispatch_019` و `ls_operations_dispatch_037` به عملیات یا مدیر.
۶. حفظ عملیات برای `pending → confirmed` و QC برای `confirmed → quality_check → loading`.
۷. حذف وابستگی wrapperهای عملیات و تحویل خریدار از transaction-setting context و فراخوانی مستقیم تابع داخلی.
۸. حفظ تأیید تحویل فقط برای خریدار صاحب سفارش، یادداشت معتبر، مدرک متعلق به خریدار و idempotency.
۹. حفظ کنترل تطبیق مالی پیش از لغو سفارش پرداخت‌شده.
۱۰. fail-closed بودن نقش‌ها؛ کاربر بدون پروفایل نیز نباید از شرط `null` در بررسی نقش عبور کند.

برای سازگاری با snapshot اولیه، مقایسهٔ وضعیت پرداخت در کنترل لغو به‌صورت `p.status::text in ('confirmed','refunded')` انجام می‌شود تا نبودن آن‌موقع label `refunded` در enum زنده، خودِ تابع لغو را در زمان parse خراب نکند. Migration مالی پس از آن روی live اعمال شد و label لازم را اضافه کرد؛ cast متن همچنان برای سازگاری حفظ شده است.

## ۵. اثر روی Frontend و API

- امضا و نام RPCهای موجود تغییر نمی‌کند؛ Frontend فعلی پس از اصلاح دوباره به همان توابع متصل می‌شود.
- دکمه‌ها و workspaceهای عملیات/QC بدون تغییر کد استفاده می‌شوند.
- فروشنده فقط خواندن/مدیریت اطلاعات مجاز خود را دارد و دیگر از RPC برای transition یا dispatch استفاده نمی‌کند.
- تأیید تحویل نهایی همچنان فقط از مسیر خریدار انجام می‌شود.
- هیچ درگاه حمل، پرداخت، تراکنش بانکی یا دادهٔ نمایشی جدید ساخته نمی‌شود.

## ۶. ریسک‌ها و کنترل‌ها

| ریسک | کنترل |
|---|---|
| shipment ثبت شود اما status تغییر نکند | shipment و transition در یک transaction؛ خطا هر دو را rollback می‌کند |
| reserved دو بار آزاد شود | قفل ردیف سفارش/hold، حذف hold پس از update و بررسی reservation issues |
| فروشنده مراحل عملیات را انجام دهد | بررسی نقش داخل تابع و revoke/grant محدود EXECUTE |
| مدیر یا QC نقش عملیات را داشته باشد | ماشین وضعیت و نقش‌های مجاز در wrapper اختصاصی |
| کاربر بدون پروفایل از `null` در بررسی نقش عبور کند | بررسی صریح `v_role is null` در transition و dispatch |
| خریدار یا outsider تحویل را تأیید کند | بررسی نقش customer، مالکیت سفارش و idempotency |
| لغو پرداخت‌شده بدون refund کامل | مقایسه مبلغ پرداخت با مجموع refundهای approved/paid |
| اجرای دوباره | تمام تعریف‌ها `CREATE OR REPLACE`؛ preflight و transaction واحد |

## ۷. Rollback

Rollback اجرایی از snapshot دقیق live در `artifacts/live-fulfillment-rollback-2026-11-28.sql` و generator آن در `scripts/generate-fulfillment-rollback.mjs` تولید شد. SHA-256 نهایی Rollback: `a1082f75dd24b2aea5cb57a0e144d53a51e970d8dd1f9fb3ca0be87af2650de6`.

Rollback منطقی:

۱. تعریف و ACL دقیق wrapperهای pre-state را بازمی‌گرداند.
۲. دو تابع داخلی افزوده‌شده توسط Migration را حذف می‌کند.
۳. هیچ ردیف سفارش، shipment، hold، تاریخچه یا تحویل را حذف یا بازنویسی نمی‌کند.
۴. جدول، policy، trigger، enum و دادهٔ live-only را تغییر نمی‌دهد.
۵. عمداً wrapperهای خراب و مجوز فروشندهٔ pre-state را بازمی‌گرداند؛ پس از Rollback مسیر live باید اصلاح مجدد شود.

چون snapshot صفر ردیف داشت و Migration نیز داده‌ای تغییر نمی‌دهد، برای این اصلاح نیازی به clone داده یا backup حجمی نیست. snapshot و Rollback برای بازگردانی تعریف توابع کافی‌اند. اجرای Rollback روی live همچنان نیازمند مجوز صریح است.

## ۸. آزمون محلی اجباری

آزمون متمرکز `tests/fulfillment-live-remediation.test.mjs` روی PGlite و fixture drift زنده با **۸ سناریوی موفق و صفر شکست** موارد زیر را پوشش داد:

- بازتولید خطای تابع ناموجود پیش از Migration.
- اجرای دوبارهٔ Migration و حفظ پیش‌شرط‌ها.
- نبود EXECUTE مستقیم برای توابع داخلی و ثابت‌بودن search_path.
- transition قانونی عملیات و QC.
- رد فروشنده، outsider، مدیر، نقش نامعتبر و کاربر بدون پروفایل.
- ارسال اتمی، کاهش reserved، حذف hold و رد ارسال تکراری.
- تحویل معتبر خریدار، replay، payload mismatch و رد outsider.
- انتظار لغو پرداخت‌شده برای refund کامل و آزادسازی holds پس از لغو.
- لغو سفارش unpaid و Rollback/reapply بدون حذف ردیف.

PGlite رفتار PostgreSQL را در محیط disposable بررسی می‌کند؛ PostgREST، Auth و مرورگر Supabase واقعی باید در staging جداگانه آزموده شوند.

## ۹. پیش‌شرط‌های اجرای live

- [x] audit فقط‌خواندنی و snapshot دقیق pre-state.
- [x] Migration افزایشی و گزارش اثرات.
- [x] Rollback اجرایی snapshot‌محور.
- [x] آزمون محلی همهٔ سناریوها و Rollback/reapply.
- [x] تطبیق snapshot تازه با فایل ذخیره‌شده.
- [ ] smoke test روی staging با Auth/PostgREST واقعی.
- [x] مجوز صریح مالک پروژه برای اجرای live.
- [x] ثبت Migration و postcheck ساختار توابع روی live.

اجرای live انجام شد و تعریف هفت تابع اصلاح‌شده با نسخهٔ محلی byte-for-byte مطابقت دارد. این نتیجه جایگزین آزمون سفر کامل کاربر با Auth/PostgREST واقعی نیست.

## ۱۰. وضعیت تحویل

- Migration: ساخته‌شده، محلی‌آزموده و روی live ثبت‌شده؛ سه نسخه در تاریخچه ثبت است.
- Snapshot و Rollback: تولید و محلی‌آزموده؛ hash نهایی Rollback ثبت شد.
- آزمون fixture: **۸ سناریوی موفق، صفر شکست**.
- postcheck زنده: هفت تابع با MD5 دقیق نسخهٔ محلی مطابقت دارند و مسیر QC شامل `quality_check → loading` است.
- تغییر live: انجام و postcheck شد.
- تراکنش واقعی: انجام نشده.
