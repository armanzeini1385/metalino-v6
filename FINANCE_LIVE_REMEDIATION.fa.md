# گزارش اثرات اصلاح مالی Supabase و روش Rollback

- تاریخ گزارش: ۲۰۲۶-۱۱-۲۸
- پروژهٔ بررسی‌شده: `rdbutldpcxrdjhderowv`
- محیط: PostgreSQL 17.11 روی Supabase؛ audit فقط‌خواندنی و اصلاح افزایشیِ مجاز
- مبنای مقایسه: سورس محلی تا migration 047 و تعریف رسمی finance در migrationهای 018، 026، 035 و 036
- snapshot دقیق pre-state: `2026-11-28T12:19:47.334012Z`
- فایل snapshot: `artifacts/live-finance-prestate-2026-11-28.json`؛ SHA-256: `ca9f50a8c11f477548516873a7b81dfaaba918703cc9c24bdaf477966512028f`
- وضعیت اجرا: Migration اصلاحی و اصلاح تکمیلی mirror تسویه روی live ثبت شدند؛ هیچ تراکنش واقعی یا DML تجاری انجام نشد.

## ۱. نتیجهٔ اجرایی

در snapshot اولیه، محیط مالی زنده با سورس محلی هم‌راستا نبود. سه مسیر اصلی یعنی تأیید پرداخت، ثبت پرداخت توسط مدیر و ثبت refund با خطای قطعی شکست می‌خوردند. درخواست و تصمیم تسویه نیز کنترل‌های لازم برای idempotency و تعهدات باز را نداشتند و صفحهٔ مالی فروشنده به‌علت انتخاب دو ستون ناموجود، کل پرس‌وجوی تسویه را از دست می‌داد. این وضعیت‌ها وضعیت **pre-state** هستند؛ نتیجهٔ اصلاح و postcheck در بخش‌های ۷ و ۱۶ ثبت شده است.

در زمان snapshot، جدول‌های `ls_payments`، `ls_refunds`، `ls_settlements` و `ls_finance_events` هر چهار **صفر ردیف** داشتند؛ `ls_orders` نیز صفر ردیف داشت و شش تنظیم مالی موجود بود. بنابراین ریسک تبدیل دادهٔ فعلی کم است، اما این موضوع جای backup تازه، آزمون staging و Rollback را نمی‌گیرد.

این گزارش ابتدا طرح اثرات بود و پس از مجوز گستردهٔ مالک پروژه برای اصلاحات لازم و قابل‌بازگشت، Migration روی live اجرا شد. نسخهٔ اصلی `20261128130124 finance_live_remediation` و اصلاح تکمیلی `20261128132135 finance_live_settlement_sync_fix` در تاریخچهٔ Supabase ثبت هستند. postcheck زنده در `2026-11-28T13:21:48.986249Z` ساختار، enum، RLS، policy، constraint، trigger، ACL، view و تعداد ردیف‌ها را تأیید کرد؛ هیچ ردیف مالی یا سفارشی تغییر نکرد. آزمون کامل تراکنش واقعی، concurrency چنداتصالی و Auth/PostgREST در staging هنوز انجام نشده است.

## ۲. روش و شواهد بررسی

- ساختار جدول‌ها، enumها، constraintها، indexها، triggerها، policyها و ACL از کاتالوگ PostgreSQL خوانده شد.
- تعریف توابع زنده با نسخهٔ canonical سورس مقایسه شد.
- پرس‌وجوهای Frontend با ستون‌های واقعی Data API مقایسه شدند.
- تاریخچهٔ migration در ابتدای audit خالی بود؛ پس از اصلاحات مجاز، نسخه‌های مالی/عملیات/امنیتی به‌صورت افزایشی در تاریخچهٔ MCP ثبت شدند. replay کورکورانهٔ فایل‌های ۰۰۱ تا ۰۴۷ همچنان مجاز نیست.
- لاگ زندهٔ قبلی، نبود تابع داخلی fulfillment را تأیید کرده است؛ این مورد وابسته به لغو سفارش مالی بود و در اصلاح fulfillment جداگانه رسیدگی و postcheck شد.
- راهنمای رسمی Supabase برای RLS، EXECUTE، view و backup و مستند PostgreSQL 17 برای enum در بخش «مراجع» ثبت شده است.

هیچ ردیف واقعی برای آزمون ساخته، حذف، اصلاح یا بازسازی نشد است.

## ۳. ماتریس وضعیت pre-state زنده

جدول زیر وضعیت کشف‌شده **پیش از Migration** را نشان می‌دهد و نباید به‌عنوان نتیجهٔ اجرای live تفسیر شود.

| قابلیت | وضعیت live | لایهٔ اثر | شاهد و اثر |
|---|---|---|---|
| تأیید پرداخت توسط مدیر | خراب | Database, API, Security | تابع هم `refunded` را با enum موجود مقایسه می‌کند و هم `updated_at` را می‌نویسد؛ هیچ‌یک در schema زنده وجود ندارد |
| ثبت پرداخت توسط مدیر | خراب | API, Database | ثبت pending و تأیید در یک transaction انجام می‌شود؛ خطای تأیید، کل insert را rollback می‌کند |
| ثبت رسید توسط مشتری و انتظار برای تأیید | ناقص | Frontend, API | ثبت pending ممکن است، اما مدیر نمی‌تواند همان پرداخت را تأیید کند |
| refund کامل یا جزئی | خراب | Database, API | تابع refund با خطای enum/ستون پس از نوشتن ledger شکست می‌خورد و transaction کاملاً rollback می‌شود |
| درخواست تسویهٔ فروشنده | ناقص | API, Security | قفل مشورتی، کنترل payload هنگام replay و محاسبهٔ تعهدات باز ندارد |
| تأیید/رد تسویه | ناقص | API, Database | از ستون‌های legacy استفاده می‌کند؛ ستون‌های canonical تصمیم و کنترل تعهدات باز موجود نیست |
| پرداخت تسویه | قابل‌آزمون نیست | Database, API | ساختار قفل، reference یکتا و کنترل موجودی مناسب است؛ اجرای واقعی بدون مجوز انجام نشده |
| موجودی فروشنده | ناقص | API, Security | برای کاربر غیرمجاز صفر برمی‌گرداند؛ نسخهٔ canonical خطای دسترسی می‌دهد |
| صفحهٔ مالی فروشنده | خراب | Frontend, API | انتخاب `decision_note` و `decided_at` باعث خطای کل پرس‌وجوی تسویه می‌شود |
| ledger مالی و Audit | ناقص | Database, Security | INSERT مستقیم ممکن است؛ guard فقط UPDATE/DELETE را می‌پوشاند و TRUNCATE guard ندارد |
| نوشتن مستقیم در جداول مالی | خراب از نظر یکپارچگی | Database, Security, API | نقش authenticated دارای INSERT/UPDATE/DELETE است و policy مدیریتی نیز وجود دارد |
| خواندن گزارش مالی | ناقص | Database, API | view زنده shape متفاوتی دارد و کارمزد reversal را نادیده می‌گیرد؛ گزارش تطبیق مبلغ/اقلام قابل اتکا نیست |
| تنظیمات مالی | ناقص | Database, API | تنظیمات قابل ویرایش‌اند، اما trigger ثبت `updated_by/updated_at` در live وجود ندارد |

## ۴. اختلاف‌های قطعی schema

### ۴.۱ Enum پرداخت

وضعیت فعلی:

`pending, confirmed, rejected`

وضعیت موردنیاز canonical:

`pending, confirmed, failed, refunded`

`rejected` یک مقدار live-only است و باید حفظ شود. اصلاح باید صرفاً `failed` و `refunded` را به enum موجود اضافه کند؛ جایگزینی یا بازسازی enum مجاز نیست.

### ۴.۲ جدول پرداخت

- ستون `updated_at` وجود ندارد.
- constraint تأیید وضعیت و همراهی `confirmed_by/confirmed_at` وجود ندارد.
- `created_by` در catalog nullable است.
- طول مجاز idempotency در live حداکثر ۱۲۰ است، در حالی که RPC canonical تا ۲۰۰ را می‌پذیرد.
- index یکتای `ls_payments_reference_uniq` باید حفظ شود.

### ۴.۳ جدول refund

- ستون `status` در live از نوع `text` است، نه enum.
- ستون `updated_at` وجود ندارد.
- constraint وضعیت تأیید و همراهی `approved_by/approved_at` وجود ندارد.
- حد طول reason در live ۱۰۰۰ و در canonical ۲۰۰۰ است.
- index مرکب `(payment_id,status)` در live وجود ندارد.

اصلاح پیشنهادی نوع `text` را حفظ می‌کند تا وابستگی‌های live-only نشکنند؛ اعتبارسنجی و constraint آن در سطح SQL تقویت می‌شود.

### ۴.۴ جدول تسویه

ستون‌های canonical زیر در live وجود ندارند:

- `currency`
- `decided_by`
- `decided_at`
- `decision_note`

ستون‌های legacy زیر وجود دارند و باید حفظ شوند:

- `approved_by`
- `approved_at`
- `note`

constraint ماشین وضعیت تسویه نیز وجود ندارد. indexهای یکتای زیر live-only هستند و نباید حذف شوند:

- `ls_settlements_bank_reference_uniq`
- `ls_settlements_one_open_per_vendor`

### ۴.۵ ledger مالی

- ستون `seq` و index یکتای `ls_finance_events_seq_key` فقط در live دیده شده‌اند و باید حفظ شوند.
- constraintهای دقیق flow، memo، precision و currency canonical کامل نیستند.
- trigger UPDATE/DELETE وجود دارد، اما trigger جلوگیری از TRUNCATE وجود ندارد.
- تابع trigger `ls_finance_no_mutation()` برای نقش‌های API قابل EXECUTE است.
- index یکتای payout روی `settlement_id` وجود ندارد.

### ۴.۶ توابع و وابستگی‌ها

توابع زیر در live موجودند و باید پیش از اجرا snapshot شوند:

- `ls_finance_confirm_payment(uuid)`
- `ls_finance_record_payment(uuid,numeric,text,text,text,timestamptz,text)`
- `ls_finance_record_refund(uuid,numeric,text,text)`
- `ls_finance_request_settlement(uuid,numeric,text)`
- `ls_finance_decide_settlement(uuid,boolean,numeric,text)`
- `ls_finance_pay_settlement(uuid,text)`
- `ls_finance_vendor_balance(uuid)`
- `ls_finance_setting_number_018(text,numeric)`
- `ls_post_settlement_order_036(uuid)`

توابع کمکی `ls_is_admin` و `ls_is_vendor_member` نیز موجودند. `ls_is_admin` با `search_path=public` و ارجاع بدون schema تعریف شده و باید سخت‌سازی شود. توابع trigger مالی `ls_finance_settings_touch_018` و `ls_finance_events_immutable_018` در live وجود ندارند. تابع `ls_finance_decide_settlement` نیز روی `p_amount` و `p_reference` مقدار DEFAULT دارد؛ Migration برای حذف این defaultها ابتدا تابع را drop و سپس بدون default بازمی‌سازد.

### ۴.۷ view گزارش مالی

view زنده از قبل `security_invoker=true` بود، اما محاسبهٔ کارمزد آن فقط بر اساس `kind='commission'` و مبلغ بود و جهت reversal را نادیده می‌گرفت. shape فعلی آن `order_id, order_number, customer_id, vendor_id, total_amount, received, refunded, commission, net_position` است. Migration این shape را حفظ می‌کند و محاسبات `received/refunded/commission/net_position` را بر اساس `direction` اصلاح می‌کند. `CREATE OR REPLACE VIEW` برای تغییر shape امن نیست؛ view canonical با ستون‌های `line_count, line_total, payment_total, refund_total, net_paid, amount_matches` فقط در حالتی ساخته می‌شود که view اصلاً وجود نداشته باشد.

## ۵. اثر روی Frontend و Backend

- `src/vendorFinance.js:325` ستون‌های `decision_note` و `decided_at` را انتخاب می‌کند. در PostgREST نبود یک ستون، کل درخواست را fail می‌کند؛ این فقط یک نمایش ناقص نیست.
- `src/financeAdmin.js:488`، `src/financeAdmin.js:642` و `src/financeAdmin.js:647` یادداشت تصمیم را از `decision_note` می‌خوانند.
- `src/purchase.js:257` وضعیت `refunded` را برای نمایش بازگشت وجه لازم دارد.
- ثبت پرداخت مدیر در `src/financeAdmin.js` با RPC انجام می‌شود؛ بنابراین Frontend نباید برای دور زدن خطا، مستقیماً جدول را بنویسد.
- اصلاح ستون‌های canonical باید صفحه‌های موجود را دوباره متصل کند؛ تغییر نام ستون در Frontend یا fallback به دادهٔ ساختگی پیشنهاد نمی‌شود.
- هیچ درگاه پرداخت، callback یا تراکنش بانکی در این اصلاح ایجاد نمی‌شود. تأیید پرداخت همچنان اقدام انسانی مجاز است، نه نتیجهٔ آپلود رسید.

## ۶. اهداف و محدودهٔ اصلاح پیشنهادی

### اهداف

۱. هم‌راستا کردن schema و توابع مالی با قرارداد canonical سورس.
۲. حفظ سازگاری با داده و اشیای live-only.
۳. مسدودکردن DML مستقیم روی پرداخت، refund، تسویه و ledger.
۴. حفظ خواندن مجاز مشتری، فروشنده و مدیر در محدودهٔ همان سفارش/فروشنده.
۵. تضمین atomicity، idempotency، قفل هم‌زمانی و یکپارچگی ledger.
۶. نمایش درست یادداشت و زمان تصمیم تسویه در هر دو پنل.
۷. ثبت قابل ردیابی تغییر تنظیمات مالی و جلوگیری از تغییر/حذف ledger.

### خارج از محدوده

- تغییر نرخ کارمزد، سیاست refund، حداقل تسویه یا مدت بین تسویه‌ها.
- پرداخت واقعی، استرداد واقعی، اتصال به بانک یا درگاه.
- تغییر مالکیت یا حذف داده‌های واقعی.
- حذف `rejected` یا ستون‌های legacy.
- اجرای خودکار migration روی production.
- اصلاح RFQ، fulfillment یا Storage که باید impact report جداگانه داشته باشد.

تنظیمات فعلی باید بدون تغییر باقی بمانند: `checkout_deposit_percent=30`، `refund_commission_mode=keep`، `settlement_min_amount=100000`، `settlement_min_days=7` و دو تنظیم pricing موجود. نرخ کارمزد در live تعریف نشده است؛ رفتار canonical باید نرخ پیش‌فرض صفر را حفظ کند، نه اینکه نرخ جدیدی بسازد.

## ۷. ترتیب وابستگی اجرا

اجرای همهٔ مراحل در یک script تراکنشی خطرناک است. `ALTER TYPE ... ADD VALUE` در PostgreSQL 17 داخل transaction قابل انجام است، اما مقدار تازه تا پس از commit قابل استفاده نیست. بنابراین enum باید در مرحلهٔ مستقل commit شود و تعریف توابعی که از مقدار تازه استفاده می‌کنند بعداً بیاید.

| مرحله | اقدام | وابستگی و نکته |
|---|---|---|
| ۰ | Preflight، snapshot کامل pre-state، backup تازه و آزمون restore | پیش‌نیاز هر DDL |
| ۱ | افزودن `failed` و `refunded` با `IF NOT EXISTS` و commit مستقل | حفظ `rejected`؛ بدون استفاده از مقادیر جدید در همان transaction |
| ۲ | افزودن `updated_at` و ستون‌های canonical تسویه با default/conservative backfill | پس از commit enum؛ ستون‌های legacy حذف نمی‌شوند |
| ۳ | اعتبارسنجی داده و افزودن constraint/index به‌صورت کنترل‌شده | snapshot فعلی صفر ردیف است؛ preflight دوباره الزامی |
| ۴ | جایگزینی توابع مالی با نسخهٔ hardened و سازگار با schema live | همهٔ وابستگی‌ها باید موجود و دارای ACL درست باشند |
| ۵ | اصلاح triggerهای ledger/settings و mirror ستون‌های legacy تسویه | پیش از بازکردن DML از طریق RPC |
| ۶ | اصلاح ACL، EXECUTE و policyهای SELECT | DML جدول مالی revoke شود؛ SELECT فقط با RLS |
| ۷ | اصلاح `ls_finance_order_summary` با حفظ shape موجود و `security_invoker=true` | اگر view موجود باشد، ۹ ستون فعلی حفظ می‌شوند؛ اگر نباشد، view canonical ساخته می‌شود؛ محاسبهٔ commission از جهت ledger پیروی می‌کند |
| ۸ | آزمون PostgREST، مرورگر و رگرسیون محلی | سپس postcheck فقط‌خواندنی live |

مراحل ۲ تا ۷ بهتر است در clone/staging به‌صورت یک transaction قابل آزمون اجرا شوند تا در صورت خطا atomic باقی بماند. در live، روش اجرا باید بر اساس capability واقعی ابزار و snapshot تازه دوباره تعیین شود.

## ۸. سیاست دسترسی و یکپارچگی پیشنهادی

### جداول تراکنشی

برای `ls_payments`، `ls_refunds`، `ls_settlements` و `ls_finance_events`:

- RLS فعال بماند.
- `INSERT/UPDATE/DELETE` از `public`، `anon` و `authenticated` revoked شود.
- `SELECT` فقط به `authenticated` داده شود.
- policy خواندن، دسترسی مدیر، مشتری مربوط به سفارش و عضو فروشندهٔ مربوط را پوشش دهد.
- هیچ policy مدیریتی نباید به‌تنهایی مجوز نوشتن مستقیم ایجاد کند؛ مجوز جدول نیز revoked است.
- `service_role` صرفاً در مسیرهای مورد تأیید سرور استفاده شود و credential آن هرگز در Frontend یا workflow قرار نگیرد.

### توابع

- هر `SECURITY DEFINER` باید `search_path=pg_catalog, pg_temp`، کنترل داخلی نقش/مالکیت و `row_security=off` مشخص داشته باشد.
- EXECUTE توابع trigger-only از `PUBLIC/anon/authenticated` revoked شود.
- RPCهای مالی فقط برای `authenticated` قابل فراخوانی باشند و بررسی مجوز داخل تابع انجام شود.
- `ls_finance_vendor_balance` برای کاربر غیرمجاز خطا بدهد، نه صفر.
- توابع helper داخلی که نباید API شوند، EXECUTE مستقیم نداشته باشند.

### ledger و تنظیمات

- UPDATE/DELETE/TRUNCATE روی ledger توسط trigger مسدود شود.
- INSERT مستقیم توسط کاربر API ممکن نباشد؛ mutation فقط از RPC مجاز باشد.
- idempotency و payload mismatch در همهٔ RPCها بررسی شود.
- payout برای هر تسویه یکتا و bank reference یکتا باشد.
- trigger تنظیمات، `updated_by=auth.uid()` و `updated_at` را سمت سرور ثبت کند.
- mirror ستون‌های legacy تسویه نباید منبع حقیقت دوم شود؛ ستون‌های canonical مرجع باشند و legacy فقط برای سازگاری نگه داشته شوند.

## ۹. موارد live-only که باید حفظ شوند

۱. `ls_payments_reference_uniq`
۲. `ls_settlements_bank_reference_uniq`
۳. `ls_settlements_one_open_per_vendor`
۴. `ls_finance_events_seq` و `ls_finance_events_seq_key`
۵. enum label `rejected`
۶. ستون‌های `approved_by`، `approved_at` و `note` تسویه
۷. شش ردیف تنظیمات مالی موجود
۸. هر policy، trigger، تابع یا view کشف‌شده که وابستگی واقعی داشته باشد، حتی اگر در سورس محلی نباشد

قبل از ساخت migration، وابستگی هر شیء live-only با `pg_depend` و جست‌وجوی تعریف توابع بررسی شود. اگر وابستگی ناشناخته بود، شیء حذف یا جایگزین نمی‌شود و اصلاح به staging منتقل می‌شود.

## ۱۰. پیش‌شرط‌های اجرا

فهرست زیر پیش‌شرط‌های ثبت‌شده در زمان طراحی است. اجرای بعدی روی هر پروژهٔ تازه باید همهٔ موارد لازم را دوباره ارزیابی کند:

- [x] گزارش اثرات و Rollback تهیه و مجوز گستردهٔ اصلاحات لازم توسط مالک پروژه دریافت شد.
- [ ] یک backup تازه و قابل restore انجام نشد؛ مالک پروژه با توجه به صفر بودن سفارش‌ها و تراکنش‌های مالی، اجرای اصلاح افزایشی بدون backup حجمی را مجاز کرد. برای پروژهٔ تازه این استثنا قابل تعمیم نیست.
- [ ] روش restore دست‌کم یک بار روی محیط جداگانه آزموده شده باشد.
- [x] snapshot دقیق تعریف توابع، view، trigger، policy، grant، constraint، index، enum و ستون‌های affected ذخیره شده باشد.
- [x] migration با Supabase CLI ساخته شده و نام/ترتیب timestamp آن ثبت شده باشد.
- [x] migration روی fixture با schema legacy مشابه live موفق اجرا شده باشد.
- [x] سناریوهای مالی، idempotency، مجوز، Rollback و اجرای مجدد پس از Rollback در تست محلی موفق باشند.
- [ ] آزمون concurrency واقعی با دو اتصال مستقل، به‌ویژه replay هم‌زمان و payout هم‌زمان، در staging انجام شود.
- [ ] staging مستقل از production وجود دارد و سناریوی smoke روی آن موفق است.
- [ ] برنامهٔ نگهداری و توقف نوشتن در حین اجرا مشخص است.
- [ ] هیچ credential یا connection string در فایل migration، گزارش یا workflow قرار نگیرد.

### بررسی‌های SQL فقط‌خواندنی پیش از اجرا

- تعداد ردیف چهار جدول مالی و سفارش‌ها دوباره صفر/مطابق انتظار باشد.
- ردیف null در `created_by` و داده‌های نامعتبر constraint بررسی شود.
- enum فعلی و تمام labelها ثبت شود.
- تمام اختلاف ستون‌ها و constraintها ثبت شود.
- تمام توابع وابسته، ACL و owner ثبت شود.
- وجود `ls_post_settlement_order_036` و helperهای موردنیاز دوباره تأیید شود.
- policyهای effective و grantهای نقش‌ها ثبت شوند.
- تنظیمات مالی پیش و پس از migration بایت‌به‌بایت یکسان بماند.

اگر هر پیش‌شرط با snapshot تازه ناسازگار شد، migration دوباره باید بازبینی و روی fixture جدید آزموده شود.

## ۱۱. Backup

روش مناسب به plan و ابزارهای موجود بستگی دارد و در این گزارش به‌عنوان «موجود» فرض نشده است:

- در Dashboard، بخش Database > Backups بررسی شود.
- طبق راهنمای فعلی Supabase، backupهای روزانه برای Pro/Team/Enterprise قابل دسترسی‌اند؛ پروژهٔ Free باید export منظم و off-site داشته باشد.
- روش منطقی پیشنهادی Supabase، export جداگانهٔ roles، schema و data با `supabase db dump` است. این فرآیند در CLI از Docker استفاده می‌کند؛ وجود Docker باید پیش از اجرا بررسی شود.
- اگر Storage یا Auth هم باید در سناریوی بازیابی حفظ شوند، backup فقط دیتابیس کافی نیست و روش جداگانهٔ آنها لازم است.
- برای اجرای تازه روی پروژه‌ای دیگر، backup و restore drill همچنان الزامی‌اند؛ استثنای پروژهٔ فعلی فقط با مجوز صریح مالک و صفر بودن دادهٔ تراکنشی ثبت شده است.

## ۱۲. Rollback

### Rollback خودکار هنگام خطا

اگر migration در staging یا live پیش از commit شکست بخورد و کل transaction حفظ شده باشد، PostgreSQL تمام تغییرات همان transaction را برمی‌گرداند. استثنا مهم این است که labelهای enum که قبلاً در مرحلهٔ مستقل commit شده‌اند باقی می‌مانند؛ استفاده از آن‌ها باید متوقف و توابع قدیمی بازگردانده شوند.

### Rollback منطقی بعد از commit

فایل اجرایی `artifacts/live-finance-rollback-2026-11-28.sql` از snapshot دقیق تولید شده است؛ generator قابل بازتولید آن `scripts/generate-finance-rollback.mjs` است. این Rollback:

۱. exact definition توابع و ACL/EXECUTE قبلی را از snapshot بازمی‌گرداند.
۲. policyها، triggerها، CHECK constraintها و ACL جدول‌های مالی را بازمی‌گرداند.
۳. shape و تعریف view زنده و مجوزهای آن را بازمی‌گرداند.
۴. trigger/تابع/foreign keyهای افزوده‌شده توسط Migration را حذف می‌کند.
۵. nullableبودن `created_by/requested_by` را بازمی‌گرداند.
۶. ستون‌های افزوده‌شده و labelهای enum `failed/refunded` را **حفظ** می‌کند؛ این Rollback کاملِ ساختاری نیست و هیچ ردیف مالی را حذف نمی‌کند.
۷. `seq`، indexهای live-only، ستون‌های legacy و label `rejected` را حفظ می‌کند و `DROP VALUE` انجام نمی‌دهد.
۸. عمداً خطرها و توابع خرابِ pre-state را بازمی‌گرداند؛ پس از Rollback نباید مسیر مالی live بدون اصلاح مجدد فعال فرض شود.

Rollback و اجرای مجدد Migration پس از آن در fixture محلی آزموده شده‌اند. اجرای فایل Rollback روی live همچنان نیازمند backup تازه، restore drill و مجوز صریح است.

### اگر بعد از migration تراکنش واقعی ثبت شده باشد

هیچ ردیف مالی واقعی نباید برای Rollback حذف یا بازنویسی شود. ابتدا نوشتن متوقف شود، حساب‌ها و ledger تطبیق داده شوند و با ابزارهای مدیریتی/پشتیبانی و مالک پروژه تصمیم گرفته شود. در این حالت backup تازه و بازیابی کامل، گزینهٔ آخر است؛ حذف دستی داده راه‌حل نیست.

### بازیابی کامل

اگر schema و داده پس از migration قابل اعتماد نباشند، تنها بازیابی قابل اتکا restore از backup تازه به یک محیط جدید/staging است. بازیابی روی همان پروژه، downtime و ریسک از دست رفتن تراکنش‌های پس از backup دارد و نیازمند مجوز صریح است.

## ۱۳. ماتریس آزمون محلی اجباری

تست متمرکز `tests/finance-live-remediation.test.mjs` با PGlite و fixture drift زنده در تاریخ این گزارش با نتیجهٔ **۱۳ تست موفق، صفر شکست** پاس شد. این نتیجه فقط محیط محلی disposable را تأیید می‌کند، نه اجرای live یا concurrency چنداتصالی.

| سناریو | نتیجهٔ موردانتظار |
|---|---|
| ثبت pending توسط مشتری | یک ردیف pending؛ بدون ledger تا تأیید |
| replay همان idempotency | همان UUID؛ بدون ردیف تکراری |
| replay با مبلغ/سفارش متفاوت | خطای payload mismatch |
| ثبت و تأیید توسط مدیر | pending و confirmed در یک transaction؛ ledger منطبق |
| تأیید دوباره | idempotent؛ بدون commission تکراری |
| پرداخت بیشتر از total سفارش | خطا و rollback کامل |
| refund جزئی | وضعیت confirmed، ledger refund، کنترل سقف تجمعی |
| refund کامل | وضعیت refunded و مبلغ صفرِ باقی‌مانده |
| replay refund | بدون refund یا ledger تکراری |
| commission keep/proportional/refund | مطابق تنظیم موجود؛ بدون سود فروشندهٔ منفی |
| درخواست تسویهٔ مجاز | کنترل minimum، verified/active و موجودی |
| درخواستٔ دوم فراتر از موجودی آزاد | خطای outstanding commitment |
| تصمیم تسویه | ستون‌های canonical و mirror legacy منطبق |
| payout تکراری | idempotent یا خطای reference متفاوت |
| bank reference تکراری | خطا؛ payout دوم ثبت نشود |
| DML مستقیم authenticated | permission denied |
| UPDATE/DELETE/TRUNCATE ledger | خطای immutability |
| خواندن مالی توسط outsider | ردیف یا خطای دسترسی؛ بدون افشا |
| query صفحهٔ فروشنده | ستون‌های canonical موجود و پاسخ معتبر |
| view گزارش زنده | shape ۹ ستونی حفظ شود؛ received/refunded/commission/net با جهت ledger صحیح باشند |
| view canonical در نبود view | ستون‌های line count/total، payment/refund/net و amount_matches ساخته شوند |
| Rollback و reapply | pre-state و سپس forward migration روی fixture موفق اجرا شوند |

آزمون concurrency باید دست‌کم دو درخواست هم‌زمان با idempotency یکسان و دو payout هم‌زمان را پوشش دهد و هنوز انجام نشده است. PGlite برای منطق SQL مفید است، اما رفتار PostgREST، Auth و Storage Supabase باید جداگانه در staging آزموده شود.

## ۱۴. دامنهٔ postcheck انجام‌شده و آزمون‌های باقی‌مانده

- [x] snapshot schema و مقایسه با طرح.
- [x] حفظ شش تنظیم و هر شیء live-only.
- [x] صحت ACL و نبود DML مستقیم.
- [x] ثبت Migration و مستندسازی Rollback برای انتشار.
- [ ] اجرای queryهای Frontend با PostgREST واقعی و ستون‌های canonical.
- [ ] گزارش ممیز بدون جمع بی‌تفکیک ارز.
- [ ] smoke test نقش‌های مشتری، فروشنده، مدیر و outsider با Auth واقعی.
- [ ] آزمون concurrency و تراکنش واقعی در staging.

موارد علامت‌خورده انجام شده‌اند؛ موارد بدون علامت در این اصلاح انجام نشده‌اند و نباید از موفقیت postcheck کاتالوگ نتیجه‌گیری شوند.

## ۱۵. تأییدهای رسمی و مراجع

- [Supabase — Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security): فعال‌بودن RLS و `security_invoker=true` برای viewها.
- [Supabase — Securing your API](https://supabase.com/docs/guides/api/securing-your-api): کنترل EXECUTE توابع و revoke دسترسی پیش‌فرض.
- [Supabase — Database Advisor: authenticated Security Definer](https://supabase.com/docs/guides/observability/advisors?queryGroups=lint&lint=0029_authenticated_security_definer_function_executable): خطر EXECUTE توابع دارای دسترسی ویژه.
- [Supabase — Database Backups](https://supabase.com/docs/guides/platform/backups): تفاوت planها و توصیهٔ export منظم Free tier.
- [Supabase — Restore a Platform Project](https://supabase.com/docs/guides/self-hosting/restore-from-platform): export جداگانهٔ roles/schema/data با CLI.
- [PostgreSQL 17 — ALTER TYPE](https://www.postgresql.org/docs/17/sql-altertype.html): محدودیت استفاده از enum تازه تا commit و نبود Drop Value امن.
- سورس مرجع محلی: `supabase/migrations/018_finance_core.sql`، `supabase/migrations/026_finance_fixes.sql`، `supabase/migrations/035_security_finance_branch_hardening.sql` و `supabase/migrations/036_checkout_payment_workflows.sql`.

## ۱۶. وضعیت تحویل این گزارش

- گزارش اثرات: تکمیل‌شده.
- Migration اصلاحی: محلی‌آزموده و روی live ثبت‌شده؛ `20261128130124 finance_live_remediation` و `20261128132135 finance_live_settlement_sync_fix`.
- snapshot دقیق live: ذخیره‌شده؛ مسیر و hash در ابتدای گزارش.
- Rollback اجرایی و generator: ساخته‌شده و محلی‌آزموده؛ `artifacts/live-finance-rollback-2026-11-28.sql` و `scripts/generate-finance-rollback.mjs`.
- آزمون fixture legacy: **۱۳/۱۳ موفق**؛ اجرای مجدد Migration و Rollback/reapply نیز پوشش داده شده است.
- postcheck زنده: ساختار، ACL، RLS، constraint، trigger، view و صفر بودن ردیف‌های مالی در `13:21:48Z` تأیید شد.
- backup تازه و restore drill: انجام نشد؛ استثنا فقط برای همین پروژه و با مجوز مالک ثبت شده است.
- staging/PostgREST/Auth و concurrency چنداتصالی: انجام نشده.
- تغییر live: انجام و postcheck شد.
- تراکنش واقعی: انجام نشده.
