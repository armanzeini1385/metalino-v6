# گزارش اثرات اصلاح امنیتی زنده و روش بازگشت

- تاریخ گزارش: ۲۰۲۶-۱۱-۲۸
- پروژه: `rdbutldpcxrdjhderowv`
- محیط: PostgreSQL 17.11 روی Supabase
- snapshot دقیق وضعیت قبلی: `2026-11-28T13:26:39.472381Z`
- فایل snapshot: `artifacts/live-security-prestate-2026-11-28.json`
- SHA-256 snapshot: `69136fe95067a28de9dcf1c34111babf3370ab4f13d0db295a4478e2d64df971`
- Migration: `supabase/migrations/20261128132442_security_live_remediation.sql`
- SHA-256 Migration: `827cd3fb07345930ec66092bb306cfa1da2826362ac26d5360c515aa1f523b76`
- Rollback نهایی: `artifacts/live-security-rollback-2026-11-28.sql`
- SHA-256 Rollback نهایی: `a0820f415c609584cad34a21cb2726406eecedca2d37a958e15a9a466997c3f2`
- وضعیت این نسخه: اعتبارسنجی محلی کامل؛ اجرای زنده و postcheck کاتالوگ موفق.
- Migration ثبت‌شدهٔ زنده: `20261128133329 security_live_remediation`

## ۱. نتیجهٔ بررسی

بررسی تازهٔ Advisorها یک خطر جدی و چند هشدار قابل‌تفکیک نشان داد:

| یافته | ارزیابی | تصمیم |
|---|---|---|
| view `public.ls_reservation_issues_017` با امتیاز مالک اجرا می‌شود | خطر جدی افشای داده و دور زدن RLS | تبدیل به `security_invoker=true` و حذف کامل دسترسی نقش‌های API |
| نقش `authenticated` روی `public.ls_order_holds` دارای SELECT/INSERT/UPDATE/DELETE است | خطر Policy Drift؛ RLS فعلی مانع خواندن شده اما grantها نامناسب‌اند | حذف grantهای API و افزودن policy انکار صریح |
| RLS فعال بدون policy روی `ls_acl_009.previous` | جدول خصوصی است و grant API ندارد؛ هشدار دفاعی | افزودن policy انکار صریح بدون بازکردن دسترسی |
| EXECUTE شش تابع trigger و یک event trigger برای نقش‌های API | توابع داخلی نباید endpoint باشند | revoke از PUBLIC/anon/authenticated؛ حفظ دسترسی مالک و service_role |
| `ls_doc_log_insert()` برای anon قابل EXECUTE است | دسترسی مستقیم نامناسب به تابع ثبت سند | revoke کامل EXECUTE API |
| `search_path` متغیر در `ls_touch_updated_at()` و `ls_doc_log_insert()` | ریسک جست‌وجوی شیء ناامن | ثابت‌کردن `pg_catalog, pg_temp` |
| extension `vector` در schema عمومی | هشدار سازگاری؛ نه علت قطعی نفوذ | عمداً به تعویق افتاد |
| محافظت از رمز عبور leaked-password غیرفعال است | تنظیم Auth؛ با SQL این Migration قابل اصلاح نیست | نیازمند تنظیم مجاز Dashboard/Management API در گام بعد |
| ده‌ها Security Definer قابل EXECUTE برای authenticated | عمدتاً RPCهای تجاری با کنترل نقش داخل تابع‌اند | revoke کورکورانه انجام نشد |

هیچ ردیف تجاری، سند، سفارش، پرداخت یا موجودی برای این بررسی ساخته یا تغییر داده نشده است.

## ۲. اشیاء تحت تأثیر

### View

`public.ls_reservation_issues_017` تعریف و ترتیب ستون‌های فعلی خود را حفظ می‌کند. فقط گزینهٔ اجرا با `security_invoker=true` تغییر می‌کند و تمام grantهای `public`، `anon` و `authenticated` حذف می‌شوند. دسترسی `service_role` برای مسیرهای سروری مجاز حفظ می‌شود.

نتیجه: کاربر API حتی با grant ناخواسته نیز نمی‌تواند این view را مستقیماً بخواند و توابع مالک همچنان می‌توانند در مسیر کنترل‌شده از آن استفاده کنند.

### جداول

- روی `public.ls_order_holds` تمام grantهای API حذف و policy انکار `ls_order_holds_deny_client_049` ساخته می‌شود.
- روی `ls_acl_009.previous` policy انکار `ls_acl_previous_deny_client_049` ساخته می‌شود؛ schema خصوصی و ACL جدول دست‌نخورده می‌مانند.
- هیچ policy مجوزدهندهٔ جدیدی ساخته نمی‌شود؛ بنابراین دسترسی پیش‌فرض همچنان انکار است.
- هیچ جدول، ستون، ردیف، trigger، enum یا index تغییر نمی‌کند.

### توابع داخلی

EXECUTE برای نقش‌های `public`، `anon` و `authenticated` از توابع زیر حذف می‌شود:

- `guard_017_ls_inventory()`
- `guard_017_ls_order_holds()`
- `guard_017_ls_order_items()`
- `guard_017_ls_orders()`
- `ls_doc_log_insert()`
- `ls_publish_ready()`
- `ls_record_stock()`
- `ls_shipping_transition_019()`
- `rls_auto_enable()`

`search_path` دو تابع `ls_touch_updated_at()` و `ls_doc_log_insert()` به `pg_catalog, pg_temp` تغییر می‌کند. بدنهٔ توابع، triggerهای متصل و event trigger فعال باقی می‌مانند.

## ۳. اثر عملیاتی و امنیتی

- دسترسی مستقیم API به view حساس و جدول holds مسدود می‌شود.
- نقش‌های API دیگر نمی‌توانند توابع trigger/event trigger را مستقیماً فراخوانی کنند.
- اجرای trigger توسط مالک جدول همچنان کار می‌کند؛ revoke EXECUTE اجرای خودکار trigger را متوقف نمی‌کند.
- RPCهای تجاری مجاز و کنترل‌های نقش داخل آن‌ها تغییر نمی‌کنند.
- Frontend و Backend نیازی به تغییر کد ندارند، زیرا هیچ نام RPC تجاری یا ستون پاسخ تغییر نمی‌کند.
- عملکرد ثبت Audit سند پس از اصلاح آزموده شده است.

## ۴. محدوده و موارد خارج از محدوده

این Migration فقط view، grant، policy و تنظیم امنیتی توابع داخلی را تغییر می‌دهد. موارد زیر انجام نمی‌شود:

- ایجاد، حذف یا بازنویسی هرگونه تراکنش واقعی.
- تغییر سیاست مالی، نقش کاربران یا مراحل عملیات.
- حذف داده، جدول، ستون، تابع یا trigger.
- جابه‌جایی extension `vector`.
- تغییر تنظیمات Auth یا فعال‌سازی محافظت از رمز عبور.
- مستقرسازی workflow خارجی یا انتشار سایت.
- اعطای دسترسی نامحدود به `service_role`.

## ۵. Rollback

فایل `artifacts/live-security-rollback-2026-11-28.sql` از snapshot دقیق ساخته شده و generator قابل بازتولید آن `scripts/generate-security-rollback.mjs` است.

Rollback:

۱. view را بدون `security_invoker` و با ACL قبلی بازمی‌گرداند.
۲. policyهای انکار افزوده‌شده را حذف و ACL قبلی `ls_order_holds` را بازمی‌گرداند.
۳. تعریف دقیق ده تابع و ACL/EXECUTE قبلی را بازمی‌گرداند.
۴. هیچ ردیف تجاری را حذف یا اصلاح نمی‌کند.
۵. عمداً خطرهای امنیتی وضعیت قبلی را بازمی‌گرداند؛ پس از Rollback نباید آن خطرها نادیده گرفته شوند.

Rollback یک بازگشت کامل تاریخی یا جایگزین backup نیست. اگر پس از اجرا دادهٔ واقعی جدیدی ایجاد شده باشد، ابتدا باید نوشتن متوقف و داده تطبیق داده شود؛ حذف دستی ردیف برای Rollback مجاز نیست.

## ۶. آزمون‌های انجام‌شده

تست `tests/security-live-remediation.test.mjs` در یک دیتابیس موقت با PGlite اجرا شد:

| سناریو | نتیجه |
|---|---|
| تبدیل view، حذف grant API،policy انکار و revoke EXECUTE | موفق |
| حفظ ردیف موجود در جدول holds | موفق |
| ادامهٔ کار trigger ثبت سند برای مالک جدول | موفق |
| Rollback و بازیابی وضعیت قبلی | موفق |
| اجرای مجدد Migration پس از Rollback | موفق |

نتیجهٔ نهایی: **۳ تست موفق، صفر شکست**.

هنگام اعتبارسنجی، دو ناسازگاری محیط تست و generator نیز برطرف شد: نگارش پشتیبانی‌شدهٔ `event_trigger` در PGlite و استفاده از کلیدهای صحیح `privilege/grantable` snapshot هنگام تولید grant. Rollback نهایی پس از این اصلاح دوباره تولید و آزموده شد.

## ۷. اجرای زنده و Postcheck

Migration در `2026-11-28T13:33:29Z` با نام `security_live_remediation` روی پروژهٔ زنده ثبت و در یک تراکنش اجرا شد. precheck در `13:32:53Z` و postcheck در `13:34:22Z` انجام شد.

| بررسی | نتیجهٔ زنده |
|---|---|
| `security_invoker=true` روی view | تأیید شد |
| حفظ تعریف view | MD5 قبل و بعد هر دو `da473f34fa3aef57d07c251462facd97` |
| نبود هرگونه grant API روی view | تأیید شد |
| RLS جدول holds و نبود grant API | تأیید شد |
| policy انکار holds | restrictive، برای PUBLIC، `USING=false` و `WITH CHECK=false` |
| policy انکار جدول خصوصی ACL | restrictive، برای PUBLIC، `USING=false` و `WITH CHECK=false` |
| نبود EXECUTE برای anon/authenticated روی نه تابع داخلی | تأیید شد |
| حفظ EXECUTE نقش `service_role` | تأیید شد |
| `search_path=pg_catalog, pg_temp` برای دو تابع هدف | تأیید شد |
| فعال‌بودن trigger ثبت سند و event trigger خودکار RLS | تأیید شد |
| ثبت Migration در تاریخچهٔ زنده | `20261128133329 security_live_remediation` |

تعداد ردیف‌ها پیش و پس از اجرا یکسان ماند: ۶ پروفایل، ۱ سند، ۱ رویداد سند، ۱ رکورد موجودی و ۶ تنظیم مالی؛ سفارش‌ها، holds، پرداخت‌ها، refundها، تسویه‌ها و رویدادهای مالی همگی صفر بودند.

Advisorهای امنیتی در `13:33:53Z` دوباره اجرا شدند. خطای view دارای دسترسی مالک، هشدار مسیر جست‌وجوی متغیر، EXECUTE نامناسب anon و هشدار RLS بدون policy دیگر ظاهر نشدند. هشدارهای باقی‌مانده فقط extension عمومی `vector`، ۵۰ RPC تجاری قابل EXECUTE برای authenticated و تنظیم محافظت رمز عبور هستند؛ این موارد در بخش بعد تفکیک شده‌اند.

## ۸. هشدارهای باقی‌مانده و گام بعد

- extension `vector`: بررسی سازگاری وابستگی‌ها، سپس انتقال کنترل‌شده در Migration جداگانه.
- محافظت leaked-password: فعال‌سازی از تنظیمات Auth فقط با ابزار مدیریتی مجاز.
- هشدارهای عمومی Security Definer: بررسی تک‌تک RPCها بر اساس endpoint، کنترل نقش و search_path؛ حذف انبوه انجام نمی‌شود.
- آزمون واقعی Auth/PostgREST: نیازمند smoke test با کاربران مجاز در staging یا حساب آزمایشی مجاز؛ بدون ساختن تراکنش واقعی.

## ۹. وضعیت تحویل

- گزارش اثرات و Rollback: تکمیل‌شده.
- snapshot و Rollback نهایی: ذخیره‌شده و hash ثبت‌شده.
- اعتبارسنجی محلی: **۳/۳ موفق**.
- تغییر live: انجام و با postcheck کاتالوگ تأیید شد؛ Migration `20261128133329` در تاریخچه ثبت است.
- تراکنش واقعی، حذف داده، استقرار خارجی و انتشار production: انجام نشده.

## ۱۰. مراجع

- [Supabase — Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase — Securing your API](https://supabase.com/docs/guides/api/securing-your-api)
- [Supabase — Database Advisors](https://supabase.com/docs/guides/observability/advisors)
- [PostgreSQL 17 — CREATE VIEW](https://www.postgresql.org/docs/17/sql-createview.html)
- [PostgreSQL 17 — GRANT](https://www.postgresql.org/docs/17/sql-grant.html)
