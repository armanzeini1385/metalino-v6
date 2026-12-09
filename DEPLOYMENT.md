# راهنمای اجرا و انتشار سازه‌یار

این راهنما برای اجرای محلی و انتقال نسخه به Supabase و میزبانی استاتیک نوشته شده است. بستهٔ محلی هیچ migration را به‌صورت خودکار اجرا نمی‌کند؛ اصلاحات افزایشی پروژهٔ فعلی فقط با مجوز مالک و پس از اعتبارسنجی، جداگانه روی Supabase ثبت شده‌اند.

فقط migrationهای فهرست‌شده در مرحلهٔ ۲ را اجرا کنید. فایل‌های قدیمی ریشه مانند `LUCKYSTEEL_SUPABASE_SCHEMA.sql` و `LUCKYSTEEL_PRODUCTION_UPGRADE.sql` و فایل `supabase/catalog/marketplace.json` بخشی از مسیر استقرار این نسخه نیستند؛ نسخهٔ upgrade شامل vendor، محصول، قیمت و موجودی ساختگی است و روی پروژهٔ واقعی نباید اجرا شود.

## مرحله ۰ — بررسی محلی آمادگی

1. در پوشهٔ پروژه، پیش از هر migration این بررسی را اجرا کنید:

   ```bash
   npm run test:readiness
   ```

2. این دستور فهرست و ترتیب فایل‌های `supabase/migrations` را با همین راهنما، نبود rollback امنیتی migrationهای جدید را، و فقط‌بودن متغیرهای عمومی در فایل‌های نمونهٔ محیط بررسی می‌کند.
3. نتیجهٔ موفق یک بررسی محلی است و اجرای migration روی Supabase را تأیید نمی‌کند. برای staging، ابتدا backup تازه بگیرید، migrationها را یک‌به‌یک اجرا کنید و Auth/RLS/Storage را با حساب‌های واقعی آزمایشی بررسی کنید.

## مرحله ۱ — اجرای محلی

1. پوشهٔ پروژه را در Qoder یا ویرایشگر کد باز کنید.
2. در پوشهٔ پروژه، فایل `.env.local.example` را کپی کنید و نام کپی را `.env.local` بگذارید.
3. `.env.local` را باز کنید و این متغیرهای عمومی را پرکنید؛ نشانی درگاه هوش مصنوعی فقط پس از استقرار سرور اختصاصی آن لازم است:

   ```env
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
   VITE_AI_GATEWAY_URL=https://YOUR-AI-GATEWAY.example
   ```

4. هرگز کلید `service_role`، کلید خصوصی یا کلید سرویس هوش مصنوعی را در این فایل، `public/config.js` یا کد فرانت‌اند قرار ندهید.
5. در ترمینال پروژه اجرا کنید:

   ```bash
   npm ci
   npm run dev -- --host 127.0.0.1 --port 5180
   ```

6. آدرس `http://127.0.0.1:5180` را باز کنید. تا زمانی که Supabase تنظیم نشود، پیام صریح «بازار هنوز به دیتابیس متصل نیست» نمایش داده می‌شود؛ محصول، قیمت یا فروشندهٔ ساختگی ساخته نمی‌شود.

پس از تغییر `.env.local`، سرور Vite را متوقف و دوباره اجرا کنید.

## مرحله ۲ — آماده‌سازی Supabase

1. در داشبورد Supabase پروژهٔ موردنظر را باز کنید.
2. پیش از اجرای migration روی پروژهٔ واقعی، از داشبورد **Database → Backups** یک backup بگیرید یا نسخهٔ پایدار فعلی را با ابزار پشتیبان‌گیری تیم خود نگه دارید.
3. به **SQL Editor → New query** بروید.
4. برای دیتابیس کاملاً خالی، فایل‌ها را به **ترتیب وابستگی** زیر اجرا کنید (نه فقط ترتیب عددی نام فایل): ابتدا ۰۰۱ تا ۰۴۹ یک‌به‌یک؛ سپس `20261128140000_documents_live_remediation.sql`؛ سپس `20261129120000_superadmin_access.sql`؛ سپس `050`، `050a` و `051` تا `071` (با `063a` در جای خودش پس از `063`). سه فایل `20261128121528`، `20261128123840` و `20261128132442` فقط برای clone دیتابیس زنده‌اند و روی نصب خالی نباید اجرا شوند. فهرست کامل زیر مرجع همهٔ فایل‌ها به ترتیب عددی است و بررسی آمادگی همان را می‌سنجد. برای هر فایل، کل محتوای فایل محلی را کپی کنید، **Run** را بزنید و تا پایان موفق منتظر بمانید. این ترتیب وابستگی روی PostgreSQL موقت با `npm run test:sql` آزمایش شده است.

   ```text
   supabase/migrations/001_luckysteel_core.sql
   supabase/migrations/002_profile_role_security.sql
   supabase/migrations/002b_marketplace_offer_foundation.sql
   supabase/migrations/003_marketplace_workflows.sql
   supabase/migrations/004_itemized_offer.sql
   supabase/migrations/005_accept_offer_lines.sql
   supabase/migrations/006_quote_write_guards.sql
   supabase/migrations/007_role_catalog.sql
   supabase/migrations/008_vendor_fields.sql
   supabase/migrations/009_rpc_acl.sql
   supabase/migrations/010_offer_role.sql
   supabase/migrations/011_product_review.sql
   supabase/migrations/012_campaign_access.sql
   supabase/migrations/013_order_holds.sql
   supabase/migrations/014_atomic_product.sql
   supabase/migrations/015_product_commerce.sql
   supabase/migrations/016_publication_journal.sql
   supabase/migrations/017_reservations.sql
   supabase/migrations/018_finance_core.sql
   supabase/migrations/019_shipping.sql
   supabase/migrations/020_customer_updates.sql
   supabase/migrations/021_purchase.sql
   supabase/migrations/025_views_grants_hardening.sql
   supabase/migrations/026_finance_fixes.sql
   supabase/migrations/027_finance_settings_refund_mode.sql
   supabase/migrations/028_finance_settings_extended.sql
   supabase/migrations/029_settlement_request_limits.sql
   supabase/migrations/030_buyer_favorites.sql
   supabase/migrations/031_product_price_history.sql
   supabase/migrations/032_documents.sql
   supabase/migrations/033_credit.sql
   supabase/migrations/034_multi_company_branch.sql
   supabase/migrations/035_security_finance_branch_hardening.sql
   supabase/migrations/036_checkout_payment_workflows.sql
   supabase/migrations/037_order_operations_delivery.sql
   supabase/migrations/038_order_workflow_authorization.sql
   supabase/migrations/039_access_hardening.sql
   supabase/migrations/040_checkout_acceptance_hardening.sql
   supabase/migrations/041_buyer_delivery_guard.sql
   supabase/migrations/042_function_execute_hardening.sql
   supabase/migrations/043_order_role_separation.sql
   supabase/migrations/044_structured_rfq_lines.sql
   supabase/migrations/045_webhook_inbox.sql
   supabase/migrations/046_staff_workspaces.sql
   supabase/migrations/047_ai_gateway.sql
   supabase/migrations/048_catalog_visibility_hardening.sql
   supabase/migrations/049_appearance_settings.sql
   supabase/migrations/050_module_registry.sql
   supabase/migrations/050a_super_admin_enum_bootstrap.sql
   supabase/migrations/051_settings_versions.sql
   supabase/migrations/052_audit_search.sql
   supabase/migrations/053_rbac_matrix.sql
   supabase/migrations/054_notification_center.sql
   supabase/migrations/055_notification_producers.sql
   supabase/migrations/056_rbac_enforcement.sql
   supabase/migrations/057_enterprise_platform.sql
   supabase/migrations/058_enterprise_hr_legal_promo.sql
   supabase/migrations/059_logistics_carriers.sql
   supabase/migrations/060_crm.sql
   supabase/migrations/061_guide.sql
   supabase/migrations/062_daily_reports.sql
   supabase/migrations/063_intl_dashboard.sql
   supabase/migrations/063a_legacy_support_crm_loyalty_tables.sql
   supabase/migrations/064_support_tickets.sql
   supabase/migrations/065_calc3d.sql
   supabase/migrations/066_calc3d_crm_source.sql
   supabase/migrations/067_calc3d_projects.sql
   supabase/migrations/068_ui_tokens.sql
   supabase/migrations/069_home_sections.sql
   supabase/migrations/070_demo_seed.sql
   supabase/migrations/071_content_publishing.sql
   supabase/migrations/072_demo_public_manifest.sql
   supabase/migrations/20261128121528_finance_live_remediation.sql
   supabase/migrations/20261128123840_fulfillment_live_remediation.sql
   supabase/migrations/20261128132442_security_live_remediation.sql
   supabase/migrations/20261128140000_documents_live_remediation.sql
   supabase/migrations/20261129120000_superadmin_access.sql
   ```

   **فقط برای clone دیتابیس live فعلی:** پیش از اجرای فایل‌های timestamp، گزارش هر فایل را بخوانید، snapshot تازه بگیرید و آن را با snapshot ثبت‌شده مقایسه کنید. `FINANCE_LIVE_REMEDIATION.fa.md` برای اصلاح مالی، `FULFILLMENT_LIVE_REMEDIATION.fa.md` برای اصلاح عملیات/ارسال و `SECURITY_LIVE_REMEDIATION.fa.md` برای اصلاح دسترسی‌ها و view است. Rollbackهای snapshot‌محور در `artifacts/live-finance-rollback-2026-11-28.sql`، `artifacts/live-fulfillment-rollback-2026-11-28.sql` و `artifacts/live-security-rollback-2026-11-28.sql` هستند. این فایل‌ها نیاز به staging و مجوز صریح دارند؛ روی دیتابیس خالی یا پروژه‌ای با snapshot متفاوت اجرا نشوند.

5. اگر اجرای любой فایل خطا داد، ادامه ندهید. متن خطا و نام فایل را نگه دارید و مشکل را در همان پروژه بررسی کنید.
6. وجود از قبلٔ جدول، ستون، تابع، policy یا trigger به معنی نیاز به حذف آن‌ها نیست. برای خطای `already exists` یا `duplicate object`، همان migration باید با ساختار موجود سازگار و دوباره اجرا شود؛ فایل بعدی را اجرا نکنید و داده یا جدول موجود را drop نکنید.
7. فایل‌های `*_ROLLBACK.sql` را برای انتشار اولیه اجرا نکنید. این فایل‌ها فقط برای بازگردانی کنترل‌شده و پس از بررسی و تهیهٔ backup هستند.

### migrationهای ۰۳۶ تا ۰۴۹

- `036` شش روش خرید، شرایط ذخیره‌شدهٔ خرید، بررسی مدیر و ثبت پرداخت idempotent را اضافه می‌کند.
- `037` فضای عملیات، ارسال، یادداشت پشتیبانی و تأیید تحویل خریدار را اضافه می‌کند.
- `038` context قابل‌دستکاری سفارش را حذف و مجوزهای انتقال وضعیت را در RPCهای اختصاصی کنترل می‌کند.
- `039` دسترسی سفارش‌های شعبه، استعلام‌های تاریخی و حساب‌های بدون پروفایل را fail-closed می‌کند.
- `040` پذیرش پیشنهاد قیمت‌دار را با trigger قدیمی هماهنگ می‌کند.
- `041` مانع می‌شود مدیر یا فروشنده سفارش ارسال‌شده را مستقیم «تحویل‌شده» کند؛ تحویل نهایی فقط از مسیر تأیید خریدار ثبت می‌شود.
- `042` دسترسی اجرای دو تابع محافظتی trigger-only را از `PUBLIC`، `anon` و `authenticated` می‌گیرد.
- `043` تغییر وضعیت و ارسال را از فروشنده جدا می‌کند؛ تأیید/بارگیری با عملیات/QC، ارسال با عملیات/مدیر و لغو سفارش تنها برای مدیر پس از بازگشت وجه کامل پرداخت‌های تأییدشده مجاز است.
- `044` درخواست قیمت ساختاریافتهٔ تک‌فروشنده، snapshot واحد، تطبیق دقیق همهٔ اقلام در ثبت پیشنهاد و پذیرش، و ارتباط قلم سفارش با قلم پیشنهاد را اضافه می‌کند. درخواست‌های متنی قدیمی بدون تغییر باقی می‌مانند.
- `045` inbox وب‌هوک فقط‌سرور، تطبیق شناسه رویداد و hash.payload، claim اتمی با lease، retry با backoff و dead-letter، شاهد پرداخت و رویداد حمل را اضافه می‌کند. وب‌هوک پرداخت موفق/refunded تأیید مالی نمی‌کند و رویداد حمل سفارش را تحویل‌شده نمی‌کند.
- `046` هشت Workspace تخصصی کسب‌وکار، حسابداری، اعتبار، خرید، کاتالوگ، لجستیک، پشتیبانی و محتوا/سئو را با سه سطح «مشاهده، عملیات، تأیید»، انقضا، ابطال، Audit، صف کار و گردش انتشار محتوای چندزبانه اضافه می‌کند. نقش عمومی و اختیار مالی یا تغییر وضعیت سفارش تغییر نمی‌کند و تأیید عربی/ترکی بدون بازبینی انسانی ترجمه رد می‌شود.
- `047` رجیستری مدل بدون Credential، یازده کارشناس، گفتگو/اجرای متعلق به کاربر، Approval انسانی، سند و chunk خصوصی RAG، بودجهٔ روزانه، خروجی ساختاریافته، شاهد استناد و Audit را اضافه می‌کند. ابزارهای حساس فقط «پیشنهاد» هستند؛ پرداخت، refund، تسویه، تغییر وضعیت و ارسال در رجیستری ابزار وجود ندارند.
- `048` خواندن کاتالوگ، موجودی و تصاویر محصول را به محصول فعال و فروشندهٔ فعال و تأییدشده محدود می‌کند؛ دسترسی اختصاصی فروشنده و مدیر حفظ می‌شود.
- `049` یک تنظیم عمومی ظاهر با رنگ اصلی، رنگ مکمل و پس‌زمینه اضافه می‌کند. خواندن رنگ برای همه باز است، اما ذخیره فقط با RPC کنترل‌شده و نقش مدیر انجام می‌شود؛ رنگ‌ها باید هگز شش‌رقمی باشند و هر تغییر Audit می‌شود.

**اثر و rollback فایل `20261129120000_superadmin_access.sql`:** نقش موجود `super_admin` را در nine تابع کمکی مدیریت، دسترسی سفارش، لغو/ارسال، Workspace تخصصی و هوش مصنوعی و یک سیاست خواندن یادداشت پشتیبانی شناخته می‌شود. هیچ حساب Auth، رکورد، جدول، قانون مالی یا جداسازی Operations/QC تغییر نمی‌کند؛ مقدار enum فقط در دیتابیس‌هایی اضافه می‌شود که آن را ندارند. این فایل عمداً پس از remediationهای live قرار می‌گیرد تا تعریف قدیمی `ls_is_admin` دوباره برنمی‌گردد. rollback خودکار fail-closed است؛ در صورت تأیید صریح، تعریف nine تابع و یک سیاست یادداشت از snapshot پیش از تغییر بازگردانی می‌شود و مقدار enum برای پایداری داده باقی می‌ماند. پیش از live، ورود مدیر ارشد، دسترسی مدیر، رد عملیات/QC و دسترسی حساب نامرتبط در staging بررسی شود.

**اثر و rollback فایل ۰۴۶:** چهار جدول افزایشی `ls_workspaces_046`، `ls_workspace_grants_046`، `ls_workspace_tasks_046` و `ls_workspace_content_046`، یک تابع کمکی دسترسی و یازده RPC محافظ برای فهرست/dashboard، اعطا/ابطال، کارها و محتوا اضافه می‌شود. فقط مدیر می‌تواند دسترسی تخصصی اعطا/باطل کند؛ هر Workspace مجوز مستقل دارد و عضویت آن نقش مدیر یا نقش جهانی کاربر را ارتقا نمی‌دهد. dashboard فقط رکوردهای محدود همان تیم را برمی‌گرداند و خواندن مستقیم کار/محتوا تابع RLS است؛ نوشتن مستقیم جدول‌ها بسته است. rollback عمداً fail-closed است تا دسترسی‌ها، محتوای بازبینی‌شده و Audit از بین نروند. پیش از live backup تازه بگیرید و در staging انقضا/ابطال، عدم ارتقای نقش، مرز مالی/عملیات و بازبینی ترجمه را آزمایش کنید.

**اثر و rollback فایل ۰۴۵:** سه جدول افزایشی `ls_webhook_inbox_045`، `ls_payment_provider_links_045` و `ls_webhook_payment_evidence_045`، indexهای آماده‌پردازش و چهار RPC محافظ اضافه می‌شود؛ هیچ جدول یا رکورد پرداخت، سفارش، ارسال و مالی موجود بازنویسی یا حذف نمی‌شود. جدول‌های جدید RLS دارند و دسترسی مستقیم `anon`/`authenticated` ندارد. rollback عمداً fail-closed است چون حذف inbox/link/evidence می‌تواند idempotency و شاهد مالی را از بین ببرد. پیش از live backup تازه بگیرید و قرارداد/provider، HMAC، duplicate/conflict، retry و مرزهای تأیید پرداخت/تحویل را در staging آزمایش کنید.

**اثر و rollback فایل ۰۴۴:** دو ستون افزایشی به `ls_quotes` و `ls_quote_items`، یک ستون nullable به `ls_order_items`، چند index و RPC/trigger محافظ اضافه می‌شود؛ هیچ رکورد تاریخی بازنویسی یا حذف نمی‌شود. constraint مقدار قدیمی به‌صورت `NOT VALID` اضافه می‌شود تا رکوردهای تاریخی مهاجرت را متوقف نکنند، اما رکوردهای جدید کنترل می‌شوند. rollback عمداً fail-closed است؛ حذف اعتبارسنجی می‌تواند سفارش ناسازگار ایجاد کند. پیش از اجرای live backup تازه بگیرید و در staging اقلام ساختاریافته، مسیر متنی، RLS و checkout را آزمایش کنید.

**اثر و rollback فایل ۰۴۷:** جدول‌های افزایشی مدل، کارشناس، گفتگو، پیام، اجرا، Approval، سند/chunk، بودجه و Audit اضافه می‌شوند؛ Credential مدل در دیتابیس ذخیره نمی‌شود. RLS مالکیت کاربر، RPCهای server-only، lease/idempotency، سقف روزانه و اعتبارسنجی خروجی/استناد مرز واقعی دسترسی‌اند. rollback عمداً fail-closed است تا Approval، بودجه و شاهد اجرا حذف نشوند. پیش از live backup تازه بگیرید، در staging خروجی نامعتبر، دسترسی کارشناس، بودجه، منقضی‌شدن Approval و ابطال اجرا را آزمایش کنید و مدل واقعی را فقط با Secret سمت سرور ثبت کنید.

**اثر و rollback فایل ۰۴۹:** فقط جدول تک‌رکورد `ls_appearance_settings_049`، policy خواندن عمومی و RPC ذخیرهٔ مدیر اضافه می‌شود. هیچ جدول تجاری، مالی، سفارش، Auth یا Storage تغییر نمی‌کند؛ دسترسی مستقیم نوشتن برای Clients بسته است و رنگ‌های نامعتبر یا ذخیرهٔ غیرمدیر رد می‌شوند. Audit قبلی/بعدی نگه داشته می‌شود. rollback فقط همین جدول و RPC را حذف می‌کند و Audit را حفظ می‌کند. پیش از live، در staging خواندن عمومی، رد حساب غیرمدیر، رد رنگ نامعتبر، ذخیرهٔ مدیر و بازگشت به رنگ‌های پیش‌فرض را آزمایش کنید.

### migrationهای ۰۵۰ تا ۰۷۱ و ۰۶۳a

- `050` رجیستری ماژول‌ها و پرچم قابلیت را با یک جدول، شش ستون افزایشی روی `ls_feature_flags` و سه RPC مدیر ارشد اضافه می‌کند. خواندن رجیستری فقط برای مدیر است و نوشتن مستقیم بسته است.
- `050a` مقدار `super_admin` را در enum نقش‌ها تضمین می‌کند، چون ۰۵۵ در مقایسهٔ enum به آن تکیه دارد. روی دیتابیس زنده این مقدار از قبل وجود دارد و فایل no-op است؛ روی نصب تازه پیش‌نیاز بازسازی را برمی‌گرداند.
- `051` تاریخچه نسخه‌دار تنظیمات ظاهر را با یک جدول فقط-افزودنی، trigger ثبت نسخه و دو RPC اضافه می‌کند؛ بازگردانی فقط برای مدیر ارشد و همراه Audit است.
- `052` برای جست‌وجوی صفحه‌بندی‌شدهٔ Audit Log دو index و یک RPC فقط-خواندنی اضافه می‌کند و به داده یا policy موجود دست نمی‌زند.
- `053` ماتریس override دسترسی‌ها، resolver مجوز و دو RPC مدیر ارشد را اضافه می‌کند؛ دسترسی پایه همچنان از رجیستری ۰۵۰ می‌آید و override فقط انحراف را ثبت می‌کند.
- `054` صندوق اعلان هر کاربر را با یک جدول، emitter فقط-سرویس و سه RPC سلف-سرویس اضافه می‌کند.
- `055` هشت trigger تولید اعلان را روی سفارش، پرداخت، سند و پیشنهاد قیمت وصل می‌کند؛ خطای اعلان فقط هشدار است و تراکنش تجاری را برنمی‌گرداند.
- `056` RPCهای تجاری موجود را با `ls_has_permission_053` محافظت می‌کند: بدنهٔ قبلی با نام `_pre056` نگه داشته می‌شود و فراخوانی مستقیم آن از Clients بسته است.
- `057` تنظیمات پلتفرم (رابط دوگانه، سازندهٔ فرود، خط لولهٔ سفارش) و کنترل قابلیت را با دو جدول، trigger نسخه و پنج RPC اضافه می‌کند؛ فقط سه کلید غیرحساس عمومی خوانده می‌شوند.
- `058` سازمان، نیروی انسانی، KPI، مخزن حقوقی و تخفیف را با هفت جدول فقط-RPC اضافه می‌کند؛ همهٔ نوشتن‌ها نقش‌دار و Audit شده‌اند.
- `059` رجیستری باربری، مسیر و کرایه، بازبینی، سند، مقایسهٔ عمومی و برآورد کرایه را اضافه می‌کند.
- `060` ماژول CRM (سرنخ، فعالیت، فیلد سفارشی، بخش‌بندی) را با جدول‌های فقط-RPC اضافه می‌کند.
- `061` راهنمای شروع و مسیر آموزش نقش‌ها را اضافه می‌کند.
- `062` گزارش روزانه و گزارش تماس تلفنی را با دو جدول فقط-RPC و هفت RPC اضافه می‌کند؛ همهٔ نوشتن‌ها نقش‌دار و Audit شده‌اند.
- `063` داشبورد بین‌المللی فقط-خواندنی را از دادهٔ واقعی CRM، سفارش و پیشنهاد اضافه می‌کند؛ تبدیل ارز یا دادهٔ ساختگی ندارد.
- `063a` ساختار زندهٔ سیزده جدول قدیمی پشتیبانی/CRM/وفاداری (`ls_tickets`، `ls_ticket_messages`، `ls_crm_*`، `ls_commission_rules`، `ls_credit_score_rules`، `ls_loyalty_*`، `ls_product_specs`، `ls_vendor_applications`) را که ۰۶۰/۰۶۴/۰۷۰ به آن‌ها تکیه دارند، برای بازسازی کامل از مخزن ثبت می‌کند. این فایل افزودنی و idempotent است؛ روی دیتابیس زنده فقط وجود آن‌ها را تأیید می‌کند و هیچ ردیف یا شیء موجود را تغییر نمی‌دهد. rollback آن تا زمانی که هیچ ردیفی در این جدول‌ها نباشد اجرا نمی‌شود.
- `064` میز تیکت پشتیبانی با SLA را بدون تغییر در جدول‌های تیکت و پیام اضافه می‌کند: یازده RPC نقش‌دار، اعتبارسنجی سمت سرور و Audit.
- `065` ماشین‌حساب سه‌بعدی را با جدول ضرایب، RPCهای محافظ و یک policy خواندن فایل نقشه در Storage اضافه می‌کند و برآوردها را در جدول موجود ذخیره می‌کند.
- `066` منبع `calculator3d` را به CHECK منبع سرنخ CRM اضافه می‌کند؛ rollback آن تا زمانی که سرنخ با این منبع وجود دارد اجرا نمی‌شود.
- `067` بدنهٔ پنج تابع ماشین‌حساب ۰۶۵ را برای پروژه/تعداد ساختمان/واحد/نما ارتقا می‌دهد؛ هیچ جدول، index، policy یا ردیفی تغییر نمی‌کند.
- `068` توکن‌های طراحی را با یک ستون jsonb، RPC ذخیرهٔ ۰۶۸ و بازگردانی نسخه‌ای اضافه می‌کند؛ سطح خواندن عمومی تغییری نمی‌کند.
- `069` ترتیب و نمایش بخش‌های صفحهٔ اصلی را به‌عنوان تنظیم نسخه‌دار اضافه می‌کند؛ ذخیره از مسیر مدیر ارشد ۰۵۷ و نسخه‌دار ۰۵۱ است.
- `070` زیرساخت دادهٔ نمایشی قابل پاک‌سازی را با دو جدول دفتری و پنج تابع اضافه می‌کند. هیچ ردیف نمایشی هنگام migration ساخته نمی‌شود؛ seed و purge فقط با نقش `super_admin` (و purge با عبارت دقیق) اجرا می‌شوند و هر ردیف ساخته‌شده در manifest ثبت می‌شود.
- `071` استودیوی تولید و انتشار محتوا را با کانال، کار هر کانال، صف انتشار سمت سرور، رسانهٔ خصوصی و باکت `content-media` اضافه می‌کند.

rollbackهای ۰۵۰ تا ۰۷۱ و ۰۶۳a در `supabase/rollback` هستند و مانند بقیه فقط پس از backup و تأیید صریح اجرا می‌شوند. فایل‌های `*_ROLLBACK.sql` نباید در انتشار اولیه اجرا شوند.

**اثر و rollback اصلاح مدارک:** فایل `20261128140000_documents_live_remediation.sql` ثبت مدارک را به فایل واقعی باکت خصوصی، مالک، MIME و حجم گره می‌زند؛ درج مستقیم Clients را می‌بندد، Audit وضعیت قبلی را اضافه می‌کند و خواندن/حذف Storage را محدود می‌کند. هیچ مدرک، رویداد یا فایل موجودی حذف یا بازنویسی نمی‌شود. جزئیات و rollback اختصاصی در `DOCUMENT_LIVE_REMEDIATION.fa.md` و `artifacts/live-documents-rollback-2026-11-28.sql` آمده است. پیش از live، فرانت جدید باید مستقر شده باشد؛ اجرای کامل Auth/PostgREST/Storage در staging همچنان الزامی است.

rollbackهای migrationهای حساس عمداً با خطای کنترل‌شده متوقف می‌شوند تا دادهٔ سفارش و پرداخت یا گارد امنیتی حذف نشود. اصلاح بعدی باید با migration افزایشی جدید انجام شود؛ rollback فایل ۰۴۹ فقط تنظیم ظاهر را حذف می‌کند.

## مرحله ۳ — تنظیم ورود و حساب مدیر

1. در Supabase به **Authentication → Providers → Email** بروید.
2. برای محیط آزمایشی، در صورت نیاز گزینهٔ **Confirm email** را خاموش کنید. در محیط واقعی، سیاست تأیید ایمیل را آگاهانه انتخاب کنید.
3. در **Authentication → URL Configuration**، آدرس Site URL و Redirect URLs میزبانی نهایی را ثبت کنید.
4. پس از تنظیم `.env.local` و اجرای migrationها، یک حساب واقعی از صفحهٔ ثبت‌نام بسازید.
5. UUID همان حساب را از **Authentication → Users** کپی کنید.
6. فقط برای اولین مدیر واقعی، در SQL Editor این دستور را با UUID حساب خودتان اجرا کنید:

   ```sql
   update public.ls_profiles
   set role = 'admin'
   where id = 'YOUR_AUTH_USER_UUID';
   ```

7. از حساب خارج و دوباره وارد شوید تا نقش تازه خوانده شود.
8. فروشنده، محصول، موجودی، قیمت، سند و سفارش را فقط از رکوردهای واقعی بسازید. هیچ seed یا دادهٔ نمایشی ساختگی در این نسخه اضافه نشده است.

## مرحله ۴ — بررسی پیش از انتشار

- صفحهٔ اصلی، محصولات، فروشندگان، درخواست قیمت، ورود و ثبت‌نام باز شود.
- با حساب مدیر، بخش‌های مدیریت، مالی، کاربران، شرکت‌ها، مدارک و اعتبار بررسی شوند.
- با حساب فروشندهٔ تأییدشده، محصول، موجودی، پیشنهاد و سفارشهای مجاز بررسی شوند.
- با حساب خریدار، استعلام، پذیرش پیشنهاد، خرید چندفروشنده‌ای، شعبه، مدارک و پیگیری سفارش بررسی شوند.
- شش روش خرید، ثبت پیگیری پرداخت، خرید چندفروشنده‌ای، شعبه و مدارک خریدار بررسی شوند.
- با حساب عملیات و QC، انتقال وضعیت و ثبت ارسال؛ با حساب پشتیبانی، یادداشت داخلی؛ و با مدیر، بررسی خریدهای در انتظار بررسی شوند.
- با حساب فروشندهٔ تأییدشده، موجودی، پیشنهاد، سفارش، پرداخت مشتری و تسویه بررسی شود.
- مدیر چند Workspace تخصصی به حساب آزمایشی اعطا کند؛ انقضا/ابطال و عدم دسترسی حساب بدون اعطا بررسی شود. دسترسی حسابداری/لجستیک نباید تأیید پرداخت یا تغییر وضعیت سفارش بدهد و انتشار محتوای عربی/ترکی بدون بازبینی انسانی رد شود.
- تحویل نهایی باید فقط پس از تأیید خریدار ثبت شود؛ دکمهٔ مستقیم تحویل برای مدیر یا فروشنده نباید دیده شود.
- خطای Supabase یا نبود داده باید به‌صورت پیام صریح نمایش داده شود، نه موفقیت فرضی.

## مرحله ۵ — ساخت و انتشار

1. پیش از انتشار، آزمون‌های محلی را اجرا کنید:

   ```bash
   npm test
   npm run test:readiness
   npm run test:sql
   npm run test:browser
   npm run build
   npm audit --omit=dev
   ```

   `test:sql` روی PostgreSQL موقت و شبیه‌سازی‌شده اجرا می‌شود و به دیتابیس واقعی وصل نمی‌شود. `test:browser` با Edge یا Chrome، سرور Vite محلی و mock قطعی را خودکار اجرا می‌کند و نتیجه را در `tests/artifacts/browser/` ذخیره می‌کند؛ این نیز تست زندهٔ Supabase نیست. بعد از این مرحله بررسی حساب‌های واقعی روی Supabase الزامی است.

2. پس از پیام `built in ...`، محتوای پوشهٔ `dist` را در ریشهٔ میزبانی استاتیک قرار دهید؛ خود پوشهٔ `dist` را داخل ریشه آپلود نکنید.
3. میزبان باید HTTPS داشته باشد و فایل‌های `assets` و `config.js` را از ریشه سرو کند.
4. اگر میزبان قاعدهٔ fallback برای SPA دارد، مسیرهای ناشناخته را به `index.html` هدایت کنید. مسیرهای اصلی برنامه از hash router استفاده می‌کنند.
5. پس از انتشار، آدرس نهایی را در Supabase Authentication ثبت کنید و یک حساب آزمایشی واقعی برای ورود استفاده کنید.

### پیکربندی runtime بدون build مجدد

در صورت نیاز، میزبان می‌تواند محتوای `public/config.js` را با مقادیر عمومی زیر تنظیم کند:

```js
window.__LUCKYSTEEL_CONFIG__ = {
  VITE_SUPABASE_URL: 'https://YOUR-PROJECT.supabase.co',
  VITE_SUPABASE_ANON_KEY: 'YOUR_PUBLISHABLE_OR_ANON_KEY',
  VITE_AI_GATEWAY_URL: 'https://YOUR-AI-GATEWAY.example'
};
```

این مقادیر در مرورگر قابل مشاهده‌اند و فقط باید کلید publishable/anon باشند. ترجیح این نسخه، استفاده از `.env.local` هنگام build است.

## زبان، RAG و درگاه AI

پوستهٔ اصلی برنامه فارسی و RTL است. دستیار هوش مصنوعی برای پاسخ `fa`، `ar` و `tr` را پشتیبانی می‌کند و جهت هر پیام را بر اساس زبان پاسخ تنظیم می‌کند؛ ترکیه LTR و فارسی/عربی RTL است. این موضوع به معنی کامل‌بودن ترجمهٔ رابط کاربری نیست.

عربی و ترکی در `src/locales/index.js` به‌عنوان ترجمهٔ بازبینی‌نشده ثبت شده‌اند و انتشار خودکار محتوای تجاری/تخصصی آن‌ها مجاز نیست. برای تأیید انتشار، بازبینی انسانی ترجمه لازم است.

پیش از استفاده از AI، `AI_GATEWAY.fa.md` را بخوانید. تنظیمات `AI_PROVIDER`، `AI_API_KEY`، `AI_SERVICE_ROLE_KEY` و `AI_ALLOWED_ORIGINS` فقط سمت سرور هستند. حالت `local` مدل واقعی نیست و باید در رابط به‌عنوان حالت قراردادی محلی معرفی شود. برای مدل واقعی، registry مدل در migration 047 و tarif هزینه باید پس از backup و آزمون staging تنظیم شوند.

## محدودیت‌های اعلام‌شده

- این بستهٔ کاری در زمان تحویل `.env.local` معتبر ندارد؛ تست کامل مرورگر با Supabase زنده انجام نشده است. اصلاحات مالی، عملیات و امنیتی پروژهٔ فعلی با postcheck کاتالوگ زنده تأیید شده‌اند، اما این موضوع جایگزین آزمون حساب‌های واقعی و تراکنش‌های مجاز در staging نیست.
- قابلیت‌های آینده‌نگر مانند حساب‌داری کامل، وفاداری، تحلیل پیشرفته، اتصال سامانه‌های فروشنده و PWA باید جداگانه پیاده‌سازی و آزمون شوند؛ صرف وجود منوی گفتگو آنها را فعال نمی‌کند.
- گزارش دقیق بررسی‌های انجام‌شده و موارد آزمون‌نشده در `TEST_REPORT.fa.md` است.
