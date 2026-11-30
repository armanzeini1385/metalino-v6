# گزارش قابلیت، پیشرفت و نقشهٔ فاز بعدی

- تاریخ: ۲۰۲۶-۱۱-۲۹
- مبنای ارزیابی: قابلیت پیاده‌شده و سناریوی موفق، نه تعداد صفحه، خط کد یا فایل.
- محیط ارزیابی: آزمون محلی و ایزوله به‌همراه audit و postcheck پنج گروه اصلاح افزایشی live؛ هیچ تراکنش واقعی یا انتشار عمومی انجام نشده است.

## معیار وضعیت

- **سالم**: پیاده‌سازی و آزمون محلی قابلیت وجود دارد.
- **ناقص**: بخشی پیاده شده اما کل قابلیت کامل یا بازبینی‌شده نیست.
- **خراب**: مسیر اصلی با خطای بازتولیدشده شکست می‌خورد.
- **وجود ندارد**: عمداً خارج از این نسخه است یا هنوز ساخته نشده.
- **قابل‌آزمون نیست**: کد/سازه وجود دارد، اما بدون سرویس واقعی، credential، داده یا محیط live قابل تأیید نیست.

## پیشرفت سنجیده‌شده

دامنهٔ تحویل محلی در این گزارش **۱۲ گروه قابلیت اصلی** است که همه با unit/SQL/browser/build آزمون شده‌اند:

`۱۲ ÷ ۱۲ × ۱۰۰ = ۱۰۰٪ پوشش آزمون دامنهٔ محلی`

این درصد **آمادگی production یا تکمیل کل محصول نیست**. پنج گروه اصلاح زندهٔ مالی، عملیات/ارسال، امنیت، کاتالوگ و مدارک با postcheck کاتالوگ تأیید شدند:

`۵ ÷ ۵ = ۱۰۰٪ گروه‌های اصلاح زندهٔ ثبت‌شده، از نظر ساختار`

سفرهای کامل کاربر با Auth/PostgREST/Storage واقعی، تراکنش مالی و انتشار production هنوز تأیید نشده‌اند؛ بنابراین درصد آمادگی production محاسبه نمی‌شود.

قابلیت‌های آینده و ترجمهٔ کامل در مخرج ۱۲ گروه محلی حساب نشده‌اند تا درصد مصنوعی بالاتر ایجاد نشود.

## ماتریس قابلیت‌های محلی

| قابلیت | وضعیت محلی | لایه‌های اثر | شاهد |
|---|---|---|---|
| طراحی UXV2، صفحهٔ اصلی ارجاعی، منوها، دکمه‌ها، فیلتر/مقایسه و موبایل RTL | سالم | Frontend | ۸۰ سناریوی مرورگر؛ صفحهٔ اصلی ۱۲بخشی، تم فعلی و داده‌های زندهٔ mock بررسی شدند |
| کاتالوگ، برند/شهر/مشخصات، جزئیات و تاریخچهٔ واقعی قیمت | سالم | Frontend, API, Database | browser + SQL price history |
| استعلام ساختاریافته، پیشنهاد خط‌دار، سبد پایدار و reorder دقیق | سالم | Frontend, API, Database | unit + SQL + browser |
| خرید تک/چندفروشنده‌ای، شش روش پرداخت و سبد/صفحه‌بندی | سالم | Frontend, API, Database | unit + SQL + browser |
| پرداخت idempotent، بررسی مدیر، تاریخچه و شرایط ذخیره‌شده | سالم | API, Database, Security | SQL guards و browser finance + ۱۳ آزمون remediation مالی با drift زنده |
| عملیات/QC/خریدار و جداسازی کامل فروشنده از fulfillment | سالم | Frontend, API, Security | SQL role separation + browser نقش‌ها + ۸ سناریوی remediation |
| refund، تسویه و لغو پرداخت‌شده با تطبیق مالی | سالم | API, Database, Security | SQL refund/settlement/cancellation + Rollback/reapply محلی و postcheck ساختاری live |
| مدارک خصوصی، ثبت نهایی idempotent، signed URL و Audit وضعیت | سالم (محلی و ساختار live) | Database, API, Security | ۶ آزمون SQL و ۵ سناریوی مرورگر مدارک؛ ۲۰ بررسی ساختاری live موفق؛ سفر Storage واقعی تأیید نشده |
| هشت Workspace تخصصی، سه سطح دسترسی، expiry/revoke و Audit | سالم | Frontend, API, Security | SQL + browser staff/admin |
| درگاه AI با ۱۱ کارشناس، tool ACL، RAG، budget و approval | سالم (محلی) | AI, API, Security, Database | unit + SQL + browser AI |
| وب‌هوک امضاشده، inbox، retry، lease و dead-letter | سالم (محلی) | Integration, API, Security | unit + SQL webhook |
| n8n قابل Import و foundation زبان/جهت پاسخ | سالم (محلی) | Integration, AI, Frontend | ۹ آزمون متمرکز + سناریوی زبان مرورگر |
| دسترسی عمومی کاتالوگ و دید فروشنده به محصول و تصویر خودش | سالم | Database, Security, Frontend | ۵ آزمون ماتریس نقش و rollback؛ ۱۳ بررسی ساختاری live موفق؛ درخواست موجودی فقط برای کاربر واردشده ارسال می‌شود |

بازبینی نهایی `2026-11-28`: **۸۶/۸۶ تست واحد و قرارداد**، **۶۲/۶۲ سناریوی SQL canonical**، **۸۰/۸۰ سناریوی مرورگر با ۳۶۹ assertion**، readiness با ۵۰ migration، build و `npm audit --omit=dev` بدون آسیب‌پذیری موفق شدند. postcheck پنج گروه remediation زنده نیز موفق بود؛ این اعداد دامنه‌های متفاوت‌اند و نباید با هم جمع شوند.

## موارد ناقص، غایب یا قابل‌آزمون‌نبودن

| قابلیت | وضعیت | لایه | دلیل / اقدام لازم |
|---|---|---|---|
| سفر کامل Auth/RLS/PostgREST/Storage واقعی Supabase | قابل‌آزمون نیست | Database, API, Security | پنج گروه remediation روی live اجرا و postcheck شدند؛ سفر کامل کاربر هنوز نیازمند staging و حساب‌های آزمایشی مجاز است |
| مدل واقعی AI، تعرفه و embedding ۱۵۳۶بعدی | قابل‌آزمون نیست | AI, Integration | adapter وجود دارد؛ provider و key واقعی تنظیم/آزموده نشده |
| درگاه پرداخت و شرکت حمل واقعی | قابل‌آزمون نیست | Integration | قرارداد و adapter محلی است؛ transaction واقعی انجام نشده |
| import و اجرای واقعی workflowهای n8n | قابل‌آزمون نیست | Integration, Automation | JSON و credential reference آزمون شده؛ instance واقعی موجود نیست |
| چند replica، load/failover و backup production | قابل‌آزمون نیست | API, Security, Automation | rate limit حافظه‌ای و PGlite تک‌اتصالی، شواهد production ندارند |
| انتشار `dist/` و smoke test روی هاست نهایی | قابل‌آزمون نیست | Frontend, Deployment | build موفق است؛ host و مجوز انتشار ارائه نشده |
| رابط و ترجمهٔ کامل عربی/ترکی | ناقص | Frontend, AI | foundation و جهت پیام آماده؛ محتوای تخصصی نیازمند بازبینی انسان |
| خواندن عمومی زندهٔ کاتالوگ و به‌ویژه `ls_inventory` | سالم در ساختار live | Database, Security | migration 048 و postcheck ساختاری اجرا شد؛ کاربر خریدار واردشده موجودی را می‌بیند، اما `anon` عمداً ACL خواندن `ls_inventory` را ندارد |
| حساب‌داری کامل، اعتبار عمومی، وفاداری، BI پیشرفته | وجود ندارد | Backend, Database, AI | خارج از دامنهٔ نسخهٔ فعلی و نیازمند طراحی/مجوز جدا |
| PWA و دسته‌های جدید مصالح | وجود ندارد | Frontend, Backend | خارج از دامنهٔ نسخهٔ فعلی |

هیچ قابلیت محلی با وضعیت «خراب» باقی نمانده است. خرابی‌های قبلی white screen، composer غیرفعال AI، ناوبری hash و اجرای approval در سناریوهای رگرسیون پوشش داده شده‌اند.

## یافته‌های audit و اصلاح محیط زنده

جدول زیر وضعیت **پیش از اصلاح** و نتیجهٔ postcheck پس از آن را جدا می‌کند. postcheck کاتالوگ، صحت ساختار شیء‌های تغییرکرده را تأیید می‌کند، اما جایگزین سفر کامل کاربر با Auth/PostgREST/Storage واقعی نیست.

| مسیر live | وضعیت pre-state | نتیجهٔ postcheck زنده | مرز تأیید باقی‌مانده |
|---|---|---|---|
| تأیید و ثبت پرداخت مدیر | خراب | اصلاح‌شده؛ enum، ستون‌ها، constraint، RLS، ACL و توابع مالی تأیید شد | تراکنش واقعی و concurrency چنداتصالی انجام نشد |
| refund | خراب | اصلاح‌شده؛ validation، ledger، reversal کارمزد و immutability در ساختار live تأیید شد | جریان واقعی مشتری/مدیر با PostgREST آزموده نشد |
| تسویهٔ فروشنده و پنل آن | ناقص / خراب | اصلاح‌شده؛ تعهدات باز، idempotency، ستون‌های canonical و view گزارش postcheck شد | صفحه و RPC روی Auth/PostgREST واقعی آزموده نشد |
| عملیات/QC و ارسال سفارش | خراب | اصلاح‌شده؛ هفت تابع با نسخهٔ محلی یکسان‌اند، مسیر QC و جداسازی فروشنده تأیید شد | transition واقعی با حساب‌های عملیات/QC آزموده نشد |
| تحویل نهایی خریدار | خراب | اصلاح‌شده؛ تابع تحویل با نسخهٔ محلی یکسان و مالکیت خریدار در تعریف تابع کنترل می‌شود | تأیید تحویل واقعی در staging انجام نشد |
| مدارک خصوصی و Storage | ناقص / ناسازگار با schema مرجع | اصلاح‌شده؛ ثبت نهایی idempotent، Audit وضعیت، RLS/ACL و حذف UPDATE کلاینت Storage تأیید شد؛ ۱ مدرک، ۱ رویداد و ۱ فایل حفظ شد | سفر واقعی Auth/PostgREST/Storage با فایل آزمایشی مجاز انجام نشد |
| کاتالوگ عمومی، تصاویر و موجودی | ناقص؛ تصاویر برای authenticated بیش از حد باز بودند | اصلاح‌شده؛ محدودیت محصول فعال/فروشنده تأییدشده، دید فروشنده به دادهٔ خودش و ماتریس نقش‌ها تأیید شد؛ ۱ محصول و ۱ ردیف موجودی حفظ شد | جریان کامل Auth/PostgREST با حساب‌های واقعی انجام نشد |
| view `ls_reservation_issues_017` | ناقص از نظر امنیت | اصلاح‌شده؛ `security_invoker=true`، حذف grantهای API و پاک‌شدن خطای Advisor تأیید شد | دسترسی سروری و رفتار API کامل در staging آزموده نشد |

پنج گروه remediation افزایشی روی پروژهٔ زنده اجرا شدند:

- مالی: `supabase/migrations/20261128121528_finance_live_remediation.sql`؛ نسخه‌های زندهٔ `20261128130124` و `20261128132135`؛ نتیجهٔ محلی ۱۳/۱۳.
- عملیات/ارسال: `supabase/migrations/20261128123840_fulfillment_live_remediation.sql`؛ نسخه‌های زندهٔ `20261128130226`، `20261128131953` و `20261128132029`؛ نتیجهٔ محلی ۸/۸.
- امنیت: `supabase/migrations/20261128132442_security_live_remediation.sql`؛ نسخهٔ زندهٔ `20261128133329`؛ نتیجهٔ محلی ۳/۳.
- کاتالوگ: `supabase/migrations/048_catalog_visibility_hardening.sql`؛ نسخهٔ زندهٔ `20261128200338`؛ نتیجهٔ محلی ۵/۵ و ۱۳ بررسی ساختاری live.
- مدارک: `supabase/migrations/20261128140000_documents_live_remediation.sql`؛ نسخهٔ زندهٔ `20261128200448`؛ نتیجهٔ محلی ۶/۶ و ۲۰ بررسی ساختاری live.

snapshotهای دقیق pre-state برای هر پنج گروه ثبت شده‌اند. Rollbackهای مالی، عملیات/ارسال، امنیت و مدارک در `artifacts/live-*-rollback-2026-11-28.sql` و Rollback کاتالوگ در `supabase/rollback/048_catalog_visibility_hardening_ROLLBACK.sql` قرار دارند. هیچ ردیف تجاری برای این اصلاحات ساخته، حذف یا بازنویسی نشد. جزئیات در `FINANCE_LIVE_REMEDIATION.fa.md`، `FULFILLMENT_LIVE_REMEDIATION.fa.md`، `SECURITY_LIVE_REMEDIATION.fa.md`، `CATALOG_ACCESS_REMEDIATION.fa.md` و `DOCUMENT_LIVE_REMEDIATION.fa.md` است.

## مرز طراحی UXV2 و Backend

- `src/theme.css`، `src/ux.css` و `src/ux.js` از snapshot ارسالی کپی شده‌اند.
- ترتیب CSS (`tw.css`، `inner.css`، `ux.css`، `theme.css`) و theme unlayered حفظ شده است.
- منوی گروه‌بندی‌شده، هدر/فوتر، صفحهٔ محصولات، کارت، فیلتر، sort، مقایسه و جزئیات محصول با UXV2 هماهنگ شده‌اند.
- صفحهٔ اصلی با markup ارجاعی `sazeyar-uiux` و هر ۱۲ بخش آن جایگزین شده؛ تب‌ها، chip‌ها، جست‌وجو، دسته‌ها، FAQ، حمل، CTA فروشنده و میانبرهای دانش به مسیرهای فعلی متصل‌اند.
- قیمت، محصول، فروشنده و شمارش دسته‌های صفحهٔ اصلی از state فعلی تغذیه می‌شوند؛ قیمت/روند/فروشندهٔ نمونه حذف شده‌اند و نبود داده با empty state صریح نمایش داده می‌شود.
- هیچ migration، RPC، Auth، RLS یا ابزار مالی/عملیات به نسخهٔ قدیمی UXV2 تنزل نکرده است.
- ماژول‌های جدید سبد، صفحه‌بندی، RFQ ساختاریافته، Workspace و دستیار حفظ شده‌اند.
- بنابراین «کپی طراحی» با «کپی کل Backend قدیمی» یکی نیست؛ Backend جدید حفظ و ظاهر UXV2 روی همان اتصال‌ها ادغام شده است.

## نقشهٔ فاز بعدی

### فاز ۱ — staging، آزمون سفر کامل و انتشار

1. یک پروژهٔ Supabase staging مستقل و backup تازه با restore drill ایجاد شود.
2. پنج گروه remediation مالی، عملیات/ارسال، امنیت، کاتالوگ و مدارک **قبلاً روی پروژهٔ فعلی اجرا و postcheck شده‌اند** و نباید دوباره روی همان live تکرار شوند. برای دیتابیس خالی، migrationهای ۰۰۱ تا ۰۴۸ طبق `DEPLOYMENT.md` اجرا شوند؛ برای clone دیتابیس live، فایل‌های timestamp فقط پس از مقایسهٔ snapshot تازه و آزمون staging مجاز است. مجموع فایل‌های مستند ۵۰ است.
3. Auth، RLS، PostgREST، Storage، نقش‌ها و سناریوهای پرداخت/refund/تسویه/عملیات/ارسال/تحویل/مدارک/کاتالوگ با حساب‌های آزمایشی مجاز در staging آزموده شوند.
4. driftهای باقی‌ماندهٔ Storage و هر تغییر بعدی سیاست دسترسی ابتدا در impact report، Rollback و staging بررسی و سپس تأیید شوند؛ اصلاح خواندن کاتالوگ و مدارک اکنون ثبت و postcheck شده است.
5. concurrency پرداخت و payout و idempotency چنداتصالی در staging سنجیده شود؛ تغییر live بعدی فقط پس از موفقیت این مراحل انجام شود.

### فاز ۲ — AI واقعی

1. provider سمت سرور با HTTPS و Secret Manager تنظیم شود.
2. مدل واقعی با شناسه، tarif و budget در registry ثبت و agentها به آن متصل شوند.
3. grounding، citation، tool scope، هزینه، latency و کیفیت پاسخ با سند واقعیِ مجاز سنجیده شود.
4. در صورت استفاده از embedding، ابعاد ۱۵۳۶ و بازیابی معنایی staging تأیید شود.
5. CORS، rate limit مشترک چند replica، health check و alert اضافه شود.

### فاز ۳ — Integration واقعی

1. workflowهای n8n در staging import و دو Header Auth credential ساخته شود.
2. placeholder میزبان با endpoint HTTPS واقعی جایگزین و retry/duplicate/conflict آزموده شود.
3. provider واقعی فقط از ingress امضاشده عمومی استفاده کند؛ n8n از enqueue داخلی مورد اعتماد.
4. پرداخت/refund و shipment تنها شاهد ثبت کنند تا تصمیم انسانی موجود تغییر نکند.
5. هیچ تراکنش مالی واقعی بدون مجوز صریح و backup انجام نشود.

### فاز ۴ — تکمیل تجربه و انتشار

1. طراحی UXV2 روی هاست staging با دادهٔ واقعیِ آزمایشی و موبایل/دسکتاپ بررسی شود.
2. در صورت نیاز، ترجمهٔ کامل رابط عربی/ترکی توسط متخصص بازبینی و انتشار محتوا تأیید شود.
3. `npm test`، `test:readiness`، `test:sql`، `test:browser`، `build` و audit دوباره اجرا شوند.
4. فقط `dist/` منتشر و smoke test نهایی انجام شود.
5. قابلیت‌های آینده‌نگر در پروژه‌های مستقل با معیار پذیرش و بودجهٔ خود طراحی شوند.

## فایل‌های تحویل و وضعیت

- `dist/`: build محلی معتبر؛ آمادهٔ staging، نه انتشار تأییدشده.
- `AI_GATEWAY.fa.md`: قرارداد API و استقرار امن AI.
- `INTEGRATIONS.fa.md` و `n8n/README.fa.md`: مرز webhook و راهنمای import n8n.
- `TEST_REPORT.fa.md`: نتایج و محدودیت‌های آزمون.
- `FINANCE_LIVE_REMEDIATION.fa.md`، `FULFILLMENT_LIVE_REMEDIATION.fa.md`، `SECURITY_LIVE_REMEDIATION.fa.md`، `CATALOG_ACCESS_REMEDIATION.fa.md` و `DOCUMENT_LIVE_REMEDIATION.fa.md`: اثر، اجرای زنده، postcheck و محدودیت هر پنج اصلاح.
- `artifacts/live-{finance,fulfillment,security,documents}-prestate-2026-11-28.json`، `artifacts/live-catalog-prestate-2026-11-28.json` و Rollbackهای متناظر: snapshot پیش از تغییر؛ Rollback مدارک در `artifacts/live-documents-rollback-2026-11-28.sql` و Rollback کاتالوگ در `supabase/rollback/048_catalog_visibility_hardening_ROLLBACK.sql` است. اجرای Rollback فقط با مجوز صریح.
- `tests/finance-live-remediation.test.mjs`، `tests/fulfillment-live-remediation.test.mjs`، `tests/security-live-remediation.test.mjs`، `tests/catalog-visibility.test.mjs` و `tests/documents-live-remediation.test.mjs`: شواهد قابل تکرار ۱۳، ۸، ۳، ۵ و ۶ سناریوی موفق.
- `DEPLOYMENT.md`: اجرای کلیک‌به‌کلیک Supabase و انتشار.
- `.uxv2-reference/` و `.uxv2-backup/`: فقط local؛ نباید منتشر شوند.
