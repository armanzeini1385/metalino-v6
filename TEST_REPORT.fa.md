# گزارش آزمون و تحویل متالینو

- تاریخ گزارش: ۲۰۲۶-۱۱-۲۹
- آخرین اجرای کامل مرورگر: `2026-11-28T23:03:36.838Z` تا `2026-11-28T23:04:34.140Z`
- محیط: Windows، Node.js v24.22.0، Microsoft Edge 158.0.4370.45
- دامنه: آزمون‌های محلی منوی موبایل، ده ورک‌فلوی AI، ساخت ده Draft غیرفعال در n8n واقعی و postcheck پنج گروه اصلاح افزایشی Supabase؛ هیچ مدل واقعی، اجرای Webhook، درگاه پرداخت، شرکت حمل، تراکنش واقعی یا انتشار عمومی انجام نشد.

## خلاصه نتایج

| بررسی | نتیجه | جزئیات |
|---|---|---|
| آزمون‌های واحد و قرارداد | PASS | ۹۳ از ۹۳؛ شامل ۶ آزمون قرارداد ده ورک‌فلوی AI و ۸ آزمون gateway؛ بدون شکست یا رد |
| بررسی آمادگی استقرار | PASS | ۵۱ migration با ترتیب مستند سازگار؛ فایل‌های محیط فقط متغیر عمومی دارند |
| postcheck زندهٔ مالی/عملیات/امنیت/کاتالوگ/مدارک | PASS | ساختار، ACL، RLS، constraint، trigger، view، تعریف توابع و تعداد ردیف‌ها تأیید شد |
| سناریوهای PostgreSQL/PGlite | PASS | ۶۳ از ۶۳؛ بدون شکست |
| آزمون مرورگر با mock محلی | PASS | ۸۳ از ۸۳ سناریو و ۴۷۷ assertion؛ بدون سناریوی انجام‌نشده |
| استثنای runtime در مرورگر | PASS | ۰ مورد |
| درخواست غیرمحلی مرورگر | PASS | ۰ مورد در ۵۰۰۵ درخواست؛ assertion ممنوعیت host غیرمحلی پاس شد |
| ساخت تولیدی | PASS | ۹۷ ماژول؛ بدون خطای build |
| audit وابستگی‌های تولیدی | PASS | `found 0 vulnerabilities` |
| سناریوی جهت زبان پاسخ AI | PASS | ترکی LTR، عربی RTL و پوستهٔ فارسی RTL بررسی شد |
| Advisor پس از DDL | PASS با هشدار باقی‌مانده | خطای بحرانی جدیدی گزارش نشد؛ هشدارهای عمومی امنیت و عملکرد در محدودیت‌ها ثبت شده‌اند |

## دستورهای اجراشده

```bash
npm test
npm run test:readiness
npm run test:sql
npm run build
npm audit --omit=dev
npm run test:browser
node --test tests/documents-live-remediation.test.mjs tests/catalog-visibility.test.mjs
```

هر دستور بالا در اجرای نهایی موفق بود. پس از اعمال live مدارک، برای هماهنگی نسخهٔ محلی و live، harness canonical و ۱۱ آزمون متمرکز دیتابیس دوباره اجرا شدند و موفق بودند. در اجرای ۲۰۲۶-۱۱-۲۹ نیز همهٔ دستورهای بالا پس از تکمیل منوی موبایل و ده ورک‌فلوی AI تکرار شدند: ۹۳ آزمون واحد، ۶۳ سناریوی SQL، ۸۳ سناریوی مرورگر و build تولیدی، همگی صفر شکست.

## پوشش آزمون‌های واحد

۹۳ آزمون شامل موارد زیر است:

- نمایش تاریخ و ساعت محلی شمسی، تبدیل ارقام فارسی/عربی/لاتین، پذیرش روز سی‌ام در سال کبیسه و رد تاریخ یا ماه یا ساعت نامعتبر.
- پنج حالت تحویل سفارش، تلاش مجدد با همان cursor، نادیده‌گرفتن کلیک تکراری و نمایش متن literal بدون XSS.
- سبد استعلام پایدار با مقدار مثبت، حداکثر ۱۰۰ قلم، ارقام و اعشار فارسی/عربی، حذف تکراری و fail-closed بودن JSON خراب.
- فیلتر برند محصولات، نرمال‌سازی متن فارسی و ترکیب آن با جست‌وجو؛ صفحه‌بندی محدود.
- استعلام ساختاریافته، خطوط پیشنهاد با lineage یکتا، reorder با تطبیق واحد فعال و بازگشت امن به مسیر متنی قدیمی.
- وب‌هوک امضاشده: تأیید HMAC روی bytes خام، رد دستکاری/کهنگی/JSON خراب/بدنهٔ بزرگ، hash پایدار، idempotency و conflict شناسهٔ رویداد.
- enqueue داخلی n8n: bearer قوی، provider مجاز، حذف فیلد routing از hash و رد provider نامعتبر.
- قرارداد ۱۱ کارشناس AI، فیلدهای مجاز، tool call فقط‌خواندنی، citation واقعی و محدودیت اقدامات تأییدشده.
- CORS با allowlist دقیق و preflight محدود؛ Auth، grounding، persistence، انقضا و اجرای جداگانهٔ approval؛ حفظ کل پیام طولانی با محدودکردن query بازیابی به ۱٬۲۰۰ نویسه.
- رجیستری ابزارهای خواندن، ثبت اقدام با approval، سقف payload و نبود ابزارهای مالی/fulfillment.
- ده ورک‌فلوی AI: غیرفعال‌بودن پیش‌فرض، اتصال معتبر nodeها، Header Auth با ارجاع Credential، HTTPS placeholder، retry محدود، پوشش همهٔ endpointها، اعتبارسنجی ورودی، جدایی تصمیم/اجرای approval و نبود Secret ثابت.
- foundation زبان `fa/ar/tr`، direction، interpolation، قالب عدد و مسدودبودن انتشار ترجمهٔ بازبینی‌نشده.
- ساختار دو workflow n8n: غیرفعال‌بودن پیش‌فرض، اتصال معتبر nodeها، credential reference، HTTPS placeholder و retry محدود بدون Secret ثابت.
- remediation مالی live: حفظ schema/settings و اشیای live-only، حذف DML/EXECUTE مستقیم، پرداخت pending و تأیید اتمی مدیر، replay و payload mismatch، refund جزئی/کامل و reversal کارمزد، تسویه و payout، تعهدات باز، RLS و موجودی مجاز، تغییرناپذیری ledger حتی برای `service_role`، `search_path` ثابت، تکرار Migration، Rollback/reapply و ساخت view canonical در نبود view.
- remediation عملیات: بازیابی توابع داخلی، مسیر قانونی عملیات/QC، رد فروشنده و outsider، ارسال اتمی، تحویل انحصاری خریدار، لغو با تطبیق مالی و Rollback/reapply.
- remediation امنیتی: `security_invoker` و حذف دسترسی API از view، حذف grant holds، policyهای انکار، revoke EXECUTE توابع داخلی، ثابت‌کردن search_path، حفظ trigger Audit و Rollback/reapply.
- پنج آزمون ماتریس کاتالوگ: anon/خریدار، دو فروشنده، مدیر، ممنوعیت DML مستقیم موجودی، محدودیت ویرایش تصویر و Rollback/reapply.
- شش آزمون مدارک: ثبت idempotent متصل به Storage، رد فایل ناموجود/ناهمخوان/آرشیوشده/غیرمجاز، انتقال وضعیت و Audit، دسترسی مشترک سفارش، هماهنگی schema متنی و Rollback/reapply.

## پوشش آزمون‌های دیتابیس

۶۳ سناریوی canonical با PGlite و شبیه‌سازی محلی Auth/Storage اجرا شد. آزمون‌های مستقل مالی، عملیات، امنیت، کاتالوگ و مدارک دامنه‌های متفاوت‌اند و نباید با ۶۳ جمع شوند:

- اجرای ترتیبی همهٔ ۵۱ migration، تکرار موفق migrationهای 007 تا 012، اصلاح جدول قدیمی 009، مدیریت ستون از قبل موجود در 011 و تکرار موفق migrationهای ۰۳۶ تا ۰۴۶.
- فعال بودن RLS روی همهٔ جدول‌های عمومی و `search_path` ثابت در توابع `SECURITY DEFINER`.
- نداشتن مجوز اجرای توابع عمومی برای `PUBLIC` و fail-closed بودن rollbackهای امنیتی ۰۳۶ تا ۰۴۶.
- شش روش خرید، درصد پیش‌پرداخت، قفل/idempotency پرداخت، guardهای پرداخت مستقیم، پیش‌فاکتور، تأیید کارشناسی، اعتبار و تسویه پس از تحویل.
- جلوگیری از تغییر مستقیم موجودی حتی با context جعلی و آزادسازی رزرو در لغو مجاز.
- خرید چندفروشنده‌ای با سفارش‌های مستقل و idempotent؛ scoping خریدار، فروشنده و عملیات.
- تطبیق دقیق qty/product/unit در استعلام و پیشنهاد ساختاریافته، تک‌فروشنده‌بودن، حفظ مسیر متنی و اعتبارسنجی مجدد هنگام checkout.
- جداسازی فروشنده و مدیر از transition/dispatch؛ مسیر عملیات/QC و تأیید نهایی خریدار.
- لغو سفارش پرداخت‌شده فقط پس از تطبیق کامل refund مالی؛ ثبت شاهد callback بدون تأیید مالی یا تحویل خودکار.
- inbox فقط‌سرور، deduplication، payload conflict، lease، backoff و dead-letter پس از هشت تلاش.
- هشت Workspace با دسترسی مستقل، انقضا/ابطال، Audit و کارهای scoped؛ عدم ارتقای نقش جهانی.
- الزام بازبینی انسانی ترجمه پیش از انتشار محتوای عربی/ترکی.
- AI: جدول/RPC فقط‌سرور، agent access، ownership گفتگو، idempotency، lease، budget run/token/cost، RAG با visibility، قرارداد خروجی و approval غیرقابل‌اجرا پس از انقضا/ابطال.
- ابزارهای خواندن AI و metrics در مرزهای موجود کاتالوگ، سفارش، فروشنده و admin.
- تنظیمات ظاهر: خواندن عمومی پالت، تغییر فقط مدیر، اعتبارسنجی رنگ و ثبت Audit.
- کاتالوگ: فقط محصول فعال با فروشندهٔ فعال و تأییدشده برای عموم؛ فروشنده فقط موارد خودش و مدیر همه را می‌بیند.
- مدارک: فقط RPC نهایی می‌تواند متادیتای مدرک را بسازد؛ فایل، مالک، MIME، حجم، مسیر و سفارش پیش از درج کنترل می‌شوند.

## پوشش آزمون مرورگر

آزمون با سرور محلی Vite و mock قطعی Supabase اجرا شد؛ نه با Auth، Storage یا PostgREST واقعی.

- مسیرهای عمومی در دسکتاپ ۱۴۴۰×۹۰۰ و موبایل ۳۹۰×۸۴۴: اصلی، محصولات، بازار، فروشندگان، استعلام، خدمات، برآورد، درباره، تماس، راهنما، ورود، ثبت‌نام و مسیر ناموجود.
- صفحهٔ اصلی ارجاعی: هر ۱۲ بخش و عنوان، تم paper/safety-orange، قیمت/محصول/فروشندهٔ زندهٔ mock، شمارش دسته‌ها، تب و chip و جست‌وجوی hero، فیلتر دسته، FAQ، بازخورد حمل و گیت ورود پنل فروشنده.
- حذف قیمت‌ها، درصدهای روند، فروشنده‌ها و ادعاهای زمان‌دار نمونه از صفحهٔ اصلی؛ حفظ جداسازی عملیات با عنوان «پیگیری سفارش/پیگیری ارسال» برای فروشنده.
- منوی موبایل: RTL، سرتیتر قابل‌مشاهده، نام دکمه‌ها و نبود overflow افقی؛ semantics دیالوگ، `aria-expanded/controls/hidden`، inert پس‌زمینه، ورود و بازگشت فوکوس، چرخش Tab/Shift+Tab، Escape، بستن با backdrop/مسیر/تغییر اندازه و قفل اسکرول.
- منوی تبلت کاربر واردشده با عرض ۸۰۰ پیکسل: نمایش حساب و دستیار AI، خروج از حساب، بازشدن مسیر AI و بسته‌شدن منو.
- UXV2: تم، سرچ، sort، فیلتر برند/شهر/مشخصات، active filter، مقایسهٔ حداکثر ۳ محصول و tray/modal در دسکتاپ و موبایل.
- ورود mock برای خریدار، فروشنده، عملیات، QC، پشتیبانی، مدیر و کارشناس دارای Workspace.
- تاریخچهٔ واقعی قیمت برای کاربر واردشده و رد دسترسی مهمان.
- موجودی: مهمان پیام «موجودی نیازمند ورود» می‌بیند و کاربر واردشده موجودی زندهٔ mock را دریافت می‌کند.
- سبد پایدار، RFQ ساختاریافته، پذیرش پیشنهاد دقیق، page range/count سفارش و reorder با lineage و واحد صحیح.
- خرید چندفروشنده‌ای، dialog دسترس‌پذیر، شش روش خرید، پیش‌پرداخت، خطا و تلاش مجدد.
- تاریخچهٔ خرید، روش پرداخت، مبلغ کل، شرایط ذخیره‌شده، شمارهٔ بانکی و تاریخ شمسی RPC.
- اعتبارسنجی و تأیید تحویل خریدار؛ مرزهای نقش عملیات، QC، پشتیبانی، مدیر و فروشنده.
- حالت پر، خالی و خطای صریح در مالی فروشنده؛ تأیید/رد مدیر مالی و جلوگیری از اقدام تکراری.
- نمایش فقط Workspaceهای اعطاشده، رد مسیر بدون اعطا، نبود mutation در سطح مشاهده، ساخت/ویرایش کار، گردش محتوا و اعطا/ابطال دسترسی.
- AI: حفاظت مهمان، فهرست agentهای مجاز، خلاصهٔ grounded با citation، تاریخچهٔ پایدار، رد اقدام و اجرای جداگانهٔ approval.
- زبان پاسخ AI: ترکی LTR، عربی RTL و حفظ RTL فارسی برای پوسته.
- مدارک: جست‌وجو و صفحه‌بندی سفارش‌های مشترک، retry بدون بارگذاری مجدد، reconcile پاسخ گم‌شده، عدم حذف فایل ثبت‌نشده، visibility نقش‌ها و انتقال/بازبینی مدیر با Audit.
- شبکهٔ کاملاً محلی و نبود درخواست به Supabase یا provider واقعی.

### پیش‌نمایش واقعی کاتالوگ

در اجرای `production preview` محلی، درخواست اولیهٔ مهمان به‌دلیل نبودن مجوز `SELECT` روی `ls_inventory` با خطای `42501/401` شکست می‌خورد. فرانت اکنون موجودی را فقط برای کاربر واردشده درخواست می‌کند؛ صفحهٔ اصلی و products با دادهٔ واقعی Supabase، یک کارت محصول و پیام «موجودی نیازمند ورود» برای مهمان، بدون خطای console نمایش داده شدند. این بررسی، staging کامل Auth/PostgREST/Storage را جایگزین نمی‌کند.

### خطاهای عمدی mock

در این اجرا ۱۷ پاسخ خطای عمدی ثبت شد: ۱۵ پاسخ `503`، یک `400` برای رد محتوای عربی بدون بازبینی ترجمه و یک `403` برای خطای دسترسی مالی. ۱۶ خطای console مرتبط با همین سناریوهای عمدی بود و هر دو سناریوی retry مدارک با مجوز خطای مورد انتظار اجرا شدند. استثنای runtime صفر ماند و هیچ سناریوی نهایی شکست نخورد.

## ساخت تولیدی

```text
vite v7.3.8
✓ 97 modules transformed.
dist/assets/index-3R6fJm5A.css       127.77 kB │ gzip: 23.55 kB
dist/assets/index-DXzNlTMA.js        282.43 kB │ gzip: 57.93 kB
dist/assets/supabase-NXRyLVor.js     223.38 kB │ gzip: 58.43 kB
dist/assets/app-features-C6ONv2AH.js 384.89 kB │ gzip: 106.08 kB
✓ built in 1.17s
```

تقسیم `manualChunks` حفظ شده و هیچ chunk جاوااسکریپتی از حد ۵۰۰ kB عبور نکرده است. فونت‌ها و تصاویر UXV2 در `dist/assets/` قرار گرفتند.

اسکن `dist/` شامل ۳۷ فایل بود. URL عمومی پروژهٔ Supabase و کلید `sb_publishable_` برای اتصال فرانت مجاز هستند؛ رشتهٔ `sb_secret_` فقط به‌صورت placeholder بدون مقدار در کتابخانهٔ Supabase وجود دارد. کلید خصوصی، JWT و مقدار Secret واقعی در خروجی پیدا نشد. [`dist/config.js`](dist/config.js) نیز فقط مقدار عمومی خالی gateway دارد.

SHA-256 فایل‌های جاوااسکریپت نهایی:

- `index-DXzNlTMA.js`: `79ace51cde0dcc10776001a874c07815ce79f332a9714bd38c8617557fd84dd6`
- `supabase-NXRyLVor.js`: `ce4bc640c269cbdccf0b0a4c90d64b7197e9c2679fd6fd391fc46176612656c0`
- `app-features-C6ONv2AH.js`: `adac354ac6fdc2f6b6e8d5beb3c2200a480651126ff042ac4d011c0b820e4f14`

فقط محتوای `dist/` باید منتشر شود. `.uxv2-reference/` حاوی فایل‌های محیط قدیمی است و `.uxv2-backup/` صرفاً پشتیبان محلی است؛ هیچ‌کدام نباید روی هاست عمومی قرار گیرند.

## شواهد قابل تکرار

- [`tests/artifacts/browser/summary.json`](tests/artifacts/browser/summary.json) — نتایج ۸۳ سناریو، ۴۷۷ assertion، RPC، شبکه و استثناها.
- [`tests/artifacts/browser/test-log.md`](tests/artifacts/browser/test-log.md) — فهرست سناریوها و نتیجهٔ assertionها.
- [`tests/artifacts/browser/screenshots/mobile-menu.png`](tests/artifacts/browser/screenshots/mobile-menu.png) و [`mobile-menu-authenticated-tablet.png`](tests/artifacts/browser/screenshots/mobile-menu-authenticated-tablet.png) — تصاویر نهایی منوی موبایل و تبلت؛ گزارش `visualOnly` صفر است.
- [`n8n/README.fa.md`](n8n/README.fa.md) — راهنمای فارسی ورود، Credential و فعال‌سازی ده ورک‌فلوی AI.
- [`tests/n8n-ai-workflows.test.mjs`](tests/n8n-ai-workflows.test.mjs) — شش آزمون قراردادی ورک‌فلوی AI.
- [`tests/sql-workflows.mjs`](tests/sql-workflows.mjs) — harness محلی PostgreSQL canonical.
- [`tests/catalog-visibility.test.mjs`](tests/catalog-visibility.test.mjs) — پنج آزمون ماتریس دسترسی کاتالوگ و Rollback/reapply.
- [`tests/documents-live-remediation.test.mjs`](tests/documents-live-remediation.test.mjs) — شش آزمون مدارک و Rollback/reapply.
- [`tests/finance-live-remediation.test.mjs`](tests/finance-live-remediation.test.mjs) — ۱۳ تست remediation مالی و Rollback/reapply.
- [`artifacts/live-finance-prestate-2026-11-28.json`](artifacts/live-finance-prestate-2026-11-28.json) و [`artifacts/live-finance-rollback-2026-11-28.sql`](artifacts/live-finance-rollback-2026-11-28.sql) — snapshot و Rollback مالی.
- [`tests/fulfillment-live-remediation.test.mjs`](tests/fulfillment-live-remediation.test.mjs) — ۸ سناریوی عملیات و Rollback/reapply.
- [`tests/security-live-remediation.test.mjs`](tests/security-live-remediation.test.mjs) — ۳ آزمون امنیتی و Rollback/reapply.
- [`artifacts/live-catalog-prestate-2026-11-28.json`](artifacts/live-catalog-prestate-2026-11-28.json) و [`supabase/rollback/048_catalog_visibility_hardening_ROLLBACK.sql`](supabase/rollback/048_catalog_visibility_hardening_ROLLBACK.sql) — snapshot و Rollback کاتالوگ.
- [`artifacts/live-documents-prestate-2026-11-28.json`](artifacts/live-documents-prestate-2026-11-28.json) و [`artifacts/live-documents-rollback-2026-11-28.sql`](artifacts/live-documents-rollback-2026-11-28.sql) — snapshot و Rollback مدارک.
- [`tests/browser/verify.mjs`](tests/browser/verify.mjs) — harness محلی مرورگر.

## محدودیت‌ها و موارد آزمون‌نشده

- PGlite یک PostgreSQL موقت و تک‌اتصالی است؛ pool، latency و مقیاس production را تأیید نمی‌کند.
- Auth و Storage واقعی Supabase در تست‌های محلی شبیه‌سازی شده‌اند. پنج گروه اصلاح افزایشی با هشت نسخهٔ ثبت‌شده روی پروژهٔ واقعی اجرا و با postcheck کاتالوگ تأیید شدند، اما سفر کامل کاربر با PostgREST/Auth/Storage واقعی در staging آزموده نشده است.
- انتشار `dist/` جدید روی هاست انجام نشده است؛ این انتشار باید پس از اعمال قرارداد مدارک انجام شود تا کلاینت قدیمی به INSERT مستقیم تکیه نکند.
- هیچ حساب واقعی، دادهٔ واقعی، درگاه پرداخت، انتقال بانکی یا شرکت حمل آزمایش نشد است.
- `AI_PROVIDER=local` مدل زبانی واقعی نیست؛ inference، tarif، embedding ۱۵۳۶بعدی و کیفیت RAG provider واقعی آزموده نشده‌اند.
- ده workflow جدید Metalino AI در instance واقعی n8n ساخته و با خواندن تأیید شدند که همه غیرفعال هستند؛ چهار workflow قبلی ROMA/Omraniyan تغییر نکرده‌اند. اجرای واقعی Webhook انجام نشده است، زیرا Credential و نشانی gateway واقعی تنظیم نشده‌اند و ارجاع Credential ناموجود در Draft ذخیره نشده است. تمدید خودکار توکن کاربر و کاربرد چندکاربرهٔ امن نیز پیاده‌سازی یا آزموده نشده است.
- backup تازه و restore drill انجام نشد؛ مالک پروژه با توجه به صفر بودن سفارش‌ها و تراکنش‌های مالی، اصلاح افزایشی همین پروژه را بدون backup حجمی مجاز کرد. برای پروژه‌های تازه این استثنا معتبر نیست.
- آزمون هم‌زمانی و بار سنگین production انجام نشد؛ rate limit gateway در حافظهٔ یک فرایند است و برای چند replica نیاز به store مشترک دارد.
- رابط کامل عربی/ترکی ترجمه نشده؛ foundation و جهت پاسخ دستیار پیاده شده، اما محتوای تجاری/تخصصی نیازمند بازبینی انسانی است.
- خرید اعتباری عمومی آینده، حساب‌داری کامل، وفاداری، تحلیل پیشرفته، اتصال API فروشنده، PWA و دسته‌های جدید مصالح فعال نیستند.
- Advisor امنیتی همچنان `vector` در schema عمومی، leaked-password protection غیرفعال و ۵۵ تابع `SECURITY DEFINER` قابل‌اجرای authenticated را هشدار می‌دهد. بخش عمدهٔ این توابع RPCهای عمدی و guardدار هستند؛ این هشدارها به‌معنی دسترسی بدون مجوز نیستند، اما بازبینی مستقل و سخت‌سازی Auth باقی مانده است.
- Advisor عملکردی هشدارهای عمومی multiple permissive policies، `auth.uid()` در سیاست‌ها، ۷۰ FK بدون index و indexهای استفاده‌نشده دارد. این موارد نیازمند سنجش بار و برنامهٔ جداگانه‌اند و در این اصلاح امنیتی/دسترسی تغییر نکرده‌اند.

## اصلاحات زندهٔ ثبت‌شده

| Migration زنده | نتیجهٔ postcheck |
|---|---|
| `20261128130124 finance_live_remediation` و `20261128132135 finance_live_settlement_sync_fix` | enum، ستون‌ها، constraint، RLS، ACL، trigger، view و توابع مالی تأیید شد؛ ردیف‌های مالی صفر ماندند |
| `20261128130226 fulfillment_live_remediation`، `20261128131953 fulfillment_live_qc_loading_fix` و `20261128132029 fulfillment_live_delivery_definition_format_fix` | هفت تابع عملیات با نسخهٔ محلی یکسان‌اند؛ مسیر QC و جداسازی فروشنده تأیید شد |
| `20261128133329 security_live_remediation` | view با `security_invoker`، نبود دسترسی API، policyهای انکار، revoke EXECUTE و search_path ثابت تأیید شد |
| `20261128200338 catalog_visibility_hardening` | ۱۳ بررسی سیاست/ACL/حفظ داده موفق؛ ۱ محصول، ۰ تصویر و ۱ موجودی حفظ شد |
| `20261128200448 documents_live_remediation` | ۲۰ بررسی تابع/policy/ACL/trigger/Storage موفق؛ ۱ مدرک، ۱ رویداد و ۱ فایل حفظ شد |

هیچ ردیف تجاری برای این postcheckها ساخته، حذف یا بازنویسی نشد.

## نتیجه‌گیری

دامنهٔ محلی این تحویل از همهٔ آزمون‌های ثبت‌شده عبور کرده، منوی موبایل و تبلت از نظر رفتار و دسترس‌پذیری تأیید شده و `dist/` آمادهٔ staging و انتشار سازگار با دیتابیس اصلاح‌شده است. ده ورک‌فلوی AI برای ورود به n8n آماده و قراردادی آزمون شده‌اند، اما فعال‌سازی واقعی آن‌ها انجام نشده است. پنج گروه اصلاح افزایشی نیز روی Supabase ثبت و از نظر ساختار تأیید شدند؛ این نتیجه به معنی آمادگی production یا آزمون تراکنش واقعی نیست. اتصال کامل Auth/PostgREST/Storage، concurrency، import و اجرای n8n واقعی، provider واقعی و انتشار عمومی همچنان نیازمند محیط staging و مجوز جداگانه‌اند.
