# ورک‌فلوی‌های n8n متالینو

این پوشه شامل دو ورک‌فلوی payment/logistics و ده ورک‌فلوی هوش مصنوعی است. فایل‌های این پوشه همه با `active: false` نگه داشته می‌شوند تا ورودیِ Git امن بماند. در instance فعلی، ده ورک‌فلوی هوش مصنوعی در تاریخ ۲۰۲۶-۱۲-۰۷ منتشر و فعال شدند؛ دو ورک‌فلوی سازه‌یار هنوز وارد instance نشده‌اند و همان‌طور غیرفعال‌اند.

- `sazeyar-trusted-event-intake.json`: یک Webhook داخلی با Header Auth، اعتبارسنجی قرارداد و ارسال به inbox سرور.
- `sazeyar-webhook-worker.json`: Schedule هر دقیقه برای پردازش batch با lease و retry.

## مراحل Import در n8n

1. در n8n به **Workflows → Import from File** بروید.
2. هر دو فایل JSON این پوشه را جداگانه Import کنید.
3. در **Credentials → New Credential** دو Credential از نوع **Header Auth** بسازید:
   - `Sazeyar n8n ingress token`: نام هدر `x-sazeyar-n8n-token` و مقدار یک Secret تصادفی حداقل ۳۲ نویسه‌ای.
   - `Sazeyar integration worker token`: نام هدر `authorization` و مقدار `Bearer ` + همان `INTEGRATION_WORKER_TOKEN` سرور. توکن باید حداقل ۳۲ نویسه باشد.
4. در هر دو ورک‌فلوی، Credential مربوط به HTTP Request را انتخاب کنید. در ورک‌فلوی intake، Credential Webhook را نیز انتخاب کنید.
5. در نودهای HTTP Request، `https://YOUR-INTEGRATION-HOST.example` را با نشانی HTTPS سرور integrations جایگزین کنید.
6. ورک‌فلوی intake را با یک رویداد آزمایشی غیرواقعی اجرا کنید؛ سپس Worker را یک‌بار دستی Execute کنید.
7. فقط پس از موفقیت staging، ورک‌فلوی intake و Worker را در n8n **Active** کنید. Worker نباید هم‌زمان با worker دیگری روی همان inbox اجرا شود مگر اینکه lease پایگاه داده تضمین کند.

هیچ Service Role Key، Supabase Key، Webhook Secret یا توکن واقعی داخل JSON قرار نمی‌گیرد. n8n فقط Header Auth را در Credential Store خود نگه می‌دارد؛ سرور integrations تنها مصرف‌کنندهٔ Service Role Key است.

## قرارداد رویداد داخلی

Webhook ورک‌فلوی intake یک JSON object با این ساختار می‌پذیرد:

```json
{
  "provider": "payment",
  "id": "stable-provider-event-id",
  "type": "payment.succeeded",
  "occurred_at": "2026-11-27T12:00:00.000Z",
  "data": {
    "payment_id": "YOUR-PAYMENT-UUID",
    "provider_payment_id": "YOUR-PROVIDER-REFERENCE"
  }
}
```

مقادیر مجاز:

- `payment`: `payment.succeeded`, `payment.failed`, `payment.refunded`
- `logistics`: `shipment.accepted`, `shipment.in_transit`, `shipment.delivered`, `shipment.exception`

`id` باید پایدار و یکتا باشد. سرور hash از payload نرمال‌شده می‌سازد؛ تکرار همان `id` با همان payload replay است و همان `id` با payload متفاوت خطای 409 می‌دهد. برای `shipment.delivered` نیز رویداد فقط observation ثبت می‌کند و سفارش را تحویل‌شده نمی‌کند.

## مرز امنیتی و پردازش

- Webhook بیرونی Provider باید مستقیماً از `/integrations/payment` یا `/integrations/logistics` با HMAC-SHA256 استفاده کند؛ این دو مسیر عمومی امضای `timestamp.rawBody` را بررسی می‌کنند.
- `/internal/webhooks/enqueue` فقط برای سامانه‌های داخلی مورد اعتماد مانند n8n است و با `INTEGRATION_WORKER_TOKEN` محافظت می‌شود. آن را عمومی نکنید و امضای Provider را با Header Auth جایگزین نکنید.
- `/internal/webhooks/process` نیز با همان توکن محافظت می‌شود و فقط inbox را claim و process می‌کند.
- n8n برای خطای شبکه/سرور retry کوتاه دارد؛ دیتابیس هشت تلاش با backoff و سپس dead-letter دارد.
- لاک اجرا در **Executions** n8n و لاک هر رویداد در `ls_webhook_inbox_045` و Audit Log ثبت می‌شود.
- پرداخت موفق یا refunded هیچ تأیید مالی، پرداخت قطعی یا بازگشت وجه خودکاری ایجاد نمی‌کند. تصمیم انسانی در workspace مالی باقی می‌ماند.

## آزمون محلی فایل‌ها

```bash
node --test tests/n8n-workflows.test.mjs tests/n8n-ai-workflows.test.mjs tests/integration-server.test.mjs
```

این آزمون ساختار JSON، نبود Secret ثابت، مسیرهای داخلی، عبور هدر توکن از node ورودی به node درخواست، نبود هرگونه اعتبارنامه در ده ورک‌فلوی هوش مصنوعی و retry محدود را بررسی می‌کند؛ اتصال واقعی n8n یا Provider را تأیید نمی‌کند.

## ورک‌فلوی‌های هوش مصنوعی متالینو

n8n در این مجموعه فقط لایهٔ انتقال است. احراز هویت، نقش، RLS، انتخاب agent، RAG، citation، محدودیت ابزار، approval، بودجه و audit همچنان در `ai/gateway.mjs` و migration 047 انجام می‌شود. هیچ ورک‌فلویی Service Role Key، کلید provider، رمز عبور یا دسترسی مستقیم به Supabase ندارد.

| فایل | متد و مسیر gateway | کاربرد |
| --- | --- | --- |
| `metalino-ai-chat.json` | `POST /ai/chat` | ارسال پیام با `idempotency_key` پایدار و دریافت run |
| `metalino-ai-catalog.json` | `GET /ai/catalog` | خواندن agentهای مجاز کاربر |
| `metalino-ai-conversations.json` | `GET /ai/conversations` | فهرست گفتگوهای همان کاربر |
| `metalino-ai-conversation-detail.json` | `GET /ai/conversations/:uuid` | جزئیات گفتگوی همان کاربر |
| `metalino-ai-run-status.json` | `GET /ai/runs/:uuid` | وضعیت، خروجی، مصرف و خطای run |
| `metalino-ai-metrics.json` | `GET /ai/metrics` | سنجه‌های مجاز؛ SQL همچنان محدودیت مدیر را اعمال می‌کند |
| `metalino-ai-documents.json` | `GET /ai/documents` | فهرست اسناد قابل مشاهدهٔ کاربر |
| `metalino-ai-document-ingest.json` | `POST /ai/documents` | ثبت سند مجاز با کنترل متن، پاراگراف و حجم UTF-8 |
| `metalino-ai-approval-decision.json` | `POST /ai/approvals/:uuid/decision` | ثبت تأیید یا رد انسانی؛ هیچ اجرایی ندارد |
| `metalino-ai-approval-execute.json` | `POST /ai/approvals/:uuid/execute` | اجرای جداگانه فقط با `confirm_execution: true` |

### وضعیت ساخت در n8n واقعی

در تاریخ ۲۰۲۶-۱۱-۲۹، هر ده ورک‌فلوی جدید متالینو با Workflow SDK رسمی در پروژهٔ شخصی `8lX0BtKAJrmBYesw` ساخته و فقط با خواندن تأیید شدند. همه غیرفعال هستند و هیچکدام فعال نشده‌اند. چهار ورک‌فلوی قبلی ROMA/Omraniyan تغییر، حذف، غیرفعال‌سازی یا بازنشر نشده‌اند.

| ورک‌فلو | شناسه | نشانی |
| --- | --- | --- |
| Metalino AI — Chat | `eGJMs9jlcSxjdVBx` | https://zvkfctks-n8n-eu.iranserver.app/workflow/eGJMs9jlcSxjdVBx |
| Metalino AI — Agent Catalog | `aaK56Vdc4WhUlHlt` | https://zvkfctks-n8n-eu.iranserver.app/workflow/aaK56Vdc4WhUlHlt |
| Metalino AI — Conversations | `Hr5Lc5NsYWZF9DGS` | https://zvkfctks-n8n-eu.iranserver.app/workflow/Hr5Lc5NsYWZF9DGS |
| Metalino AI — Conversation Detail | `nMjh8qNte8rysyVj` | https://zvkfctks-n8n-eu.iranserver.app/workflow/nMjh8qNte8rysyVj |
| Metalino AI — Run Status | `aCp6oDZskHMtOCdB` | https://zvkfctks-n8n-eu.iranserver.app/workflow/aCp6oDZskHMtOCdB |
| Metalino AI — Metrics | `C4b0IdJsMrcCRs01` | https://zvkfctks-n8n-eu.iranserver.app/workflow/C4b0IdJsMrcCRs01 |
| Metalino AI — Documents | `N4CR6YPwMVXgxOYW` | https://zvkfctks-n8n-eu.iranserver.app/workflow/N4CR6YPwMVXgxOYW |
| Metalino AI — Authorized Document Ingestion | `9xw4Qe5rFoy8FEcv` | https://zvkfctks-n8n-eu.iranserver.app/workflow/9xw4Qe5rFoy8FEcv |
| Metalino AI — Human Approval Decision | `rCySY28dNWOErLOg` | https://zvkfctks-n8n-eu.iranserver.app/workflow/rCySY28dNWOErLOg |
| Metalino AI — Separate Approval Execution | `FpNB5xyshQteG2vh` | https://zvkfctks-n8n-eu.iranserver.app/workflow/FpNB5xyshQteG2vh |

نشانی gateway در همهٔ ده ورک‌فلوی همین instance در تاریخ ۲۰۲۶-۱۲-۰۳ به تابع لبهٔ مستقرشده تنظیم شد. در تاریخ ۲۰۲۶-۱۲-۰۷ مدل احراز هویت از «توکن ثابت مشترک» به «عبور توکن فراخوان» تغییر کرد: این ده ورک‌فلو دیگر هیچ اعتبارنامه‌ای (Credential) مصرف نمی‌کنند و هیچ توکن ثابتی در آن‌ها نیست.

### پیش‌نیاز سرور

مسیر فعلی استقرار، تابع لبهٔ Supabase با نام `ai-gateway` در پروژهٔ زنده است (نسخهٔ ۳، ۲۰۲۶-۱۲-۰۴، شامل پشتیبانی از `AI_MODEL`): `https://rdbutldpcxrdjhderowv.supabase.co/functions/v1/ai-gateway`. اگر روی محیط دیگری gateway مستقل Node اجرا می‌کنید، بخش زیر آن مسیر را مستند می‌کند.

1. migrationهای قبلی و `047_ai_gateway.sql` در staging اعمال و آزمون شده باشند.
2. gateway روی HTTPS از یک reverse proxy اجرا شود؛ bind پیش‌فرض `127.0.0.1` را برای دسترسی شبکه تغییر ندهید مگر اینکه TLS و کنترل شبکه آماده باشد.
3. فایل `ai/.env` را فقط روی سرور خصوصی بسازید. اجرای محلی با Node 20 یا جدیدتر:

```bash
node --env-file=ai/.env ai/server.mjs
```

دستور `npm run ai:gateway` فایل `.env` را خودکار بارگذاری نمی‌کند؛ در production متغیرها را از secret manager یا process manager امن تزریق کنید.

3.1. برای مدل واقعی، این Secretها را فقط در داشبورد Supabase (Edge Functions → Secrets) و با حساب مالک پروژه ثبت کنید؛ هرگز در فایل، JSON ورک‌فلو یا Git نوشته نشوند:

- `AI_PROVIDER` = `openai-compatible`
- `AI_BASE_URL` = `https://api.openai.com/v1`
- `AI_API_KEY` = کلید ارائه‌دهنده (فقط در داشبورد)
- `AI_MODEL` = `gpt-4o-mini` (نام مدل ثبت‌شده در دیتابیس تغییر نمی‌کند؛ همین متغیر مدل ارسالی به ارائه‌دهنده را تعیین می‌کند)
- اختیاری `AI_EMBEDDING_MODEL` = `text-embedding-3-small` (برای بازیابی برداری؛ وگرنه بازیابی متنی انجام می‌شود)
- `AI_ALLOWED_ORIGINS` = فهرست دقیق مبدأهای مجاز با کاما، مثل `http://127.0.0.1:5174,http://localhost:5174`؛ تا تنظیم نشود، درخواست مرورگر با پاسخ پیش‌پرواز ۴۰۳ رد می‌شود.

تا وقتی `AI_PROVIDER` تنظیم نشود، تابع عمداً روی ارائه‌دهندهٔ محلی قراردادگرا (`local`) می‌ماند و `/health` مقدار `provider: local` برمی‌گرداند.

4. سلامت را پیش از اتصال n8n بررسی کنید:

```bash
curl -H "Authorization: Bearer <publishable-key>" https://rdbutldpcxrdjhderowv.supabase.co/functions/v1/ai-gateway/health
```

### مدل احراز هویت ده ورک‌فلوی هوش مصنوعی: عبور توکن فراخوان

از ۲۰۲۶-۱۲-۰۷ این ده ورک‌فلو توکن ثابت مشترک ندارند. زنجیره بدین صورت است:

1. node `Webhook` با `authentication: none` باز است؛ درِ n8n روی یک توکن مشترک بسته نمی‌شود، چون آن توکن هم‌زمان هم برای همه یکسان است و هم ساعتی منقضی می‌شود.
2. node `Require Caller Bearer` بی‌درنگ درخواستی را که هدر `Authorization` آن یک توکن `Bearer` واقعی نباشد رد می‌کند (خطای workflow و پاسخ ۵۰۰؛ هیچ درخواستی به Supabase نمی‌رود). این همان fail-closed است.
3. node `HTTP Request` همان هدر `Authorization` را از خروجی `Webhook` به تابع لبهٔ `ai-gateway` می‌فرستد: `={{ $('نام Webhook').first().json.headers.authorization }}`.
4. مرز اصلی همان‌جا می‌ماند: پلتفرم Supabase با `verify_jwt: true` امضای توکن را می‌سنجد و gateway هویت را از `/auth/v1/user` می‌گیرد؛ RLS تصمیم می‌گیرد چه داده‌ای دیده می‌شود. n8n فقط لایهٔ انتقال است.

قواعد امنیتی:

- هیچ `service_role`، anon key، کلید ارائه‌دهنده، رمز عبور یا توکن کاربری در JSON ورک‌فلو، node یا لاگ نوشته نمی‌شود؛ تنها چیزی که عبور می‌کند توکن خودِ فراخوان است.
- فراخوان باید با هویت خودش توکن بیاورد (کاربر انسانی یا سرویس احرازشدهٔ سمت سرور). توکن هر کاربر فقط داده‌های همان کاربر را می‌بیند.
- توکن در دادهٔ اجرای n8n (هدر ورودی Webhook) ذخیره می‌شود. پیش از استفادهٔ گسترده، در تنظیمات instance گزینهٔ execution data masking/locking را روشن کنید و اجرای قدیمی را پاک کنید.
- اعتبارنامهٔ قدیمی `Metalino AI acting user bearer token` (شناسهٔ `WxcGNhzjMq99piya`) دیگر از هیچ nodeای مصرف نمی‌شود؛ چون `authentication: none` است، اثری بر درخواست ندارد و مالک می‌تواند از منوی Credentials آن را حذف کند.
- پیام گفتگو و متن سند می‌تواند محرمانه باشد؛ دسترسی به Executionها را فقط برای تیم مورد اعتماد نگه دارید.

### ساخت اعتبارنامه (تنها دو ورک‌فلوی سازه‌یار)

ده ورک‌فلوی هوش مصنوعی از این بخش خارج شده‌اند و توکن ثابت نمی‌خواهند؛ فقط دو ورک‌فلوی سازه‌یار اعتبارنامهٔ Header Auth می‌سازند. در n8n 2.45.5 اگر اعتبارنامه‌ای لازم بود، نخست از منوی **Credentials → New Credential → Header Auth** آن را دستی بسازید و سپس در node انتخاب کنید؛ ساخت اعتبارنامه از منوی Credentials هشدار `PLAIN_GENERIC_AUTH` را برطرف می‌کند.

- **Name**: `Sazeyar integration worker token` (فقط برای دو ورک‌فلوی سازه‌یار؛ ده ورک‌فلوی هوش مصنوعی هیچ اعتبارنامه‌ای نمی‌خواهند)
- **Header Name**: `authorization`
- **Header Value**: `Bearer <INTEGRATION_WORKER_TOKEN>`

قواعد امنیتی:

- توکن worker فقط در Credential Store محافظت‌شدهٔ n8n نگهداری شود؛ هرگز در JSON ورک‌فلو، کد، لاگ یا گفتگو قرار نگیرد.
- `service_role`، anon key، رمز Supabase، refresh token و کلید provider جایگزین این توکن نیستند.
- هر اپراتور باید با هویت خودش اقدام کند؛ استفاده از توکن یک مدیر برای همهٔ کاربران مجاز نیست.
- در مدل «عبور توکن فراخوان» هیچ توکنی برای تازه‌سازی یا جایگزینی در n8n ذخیره نمی‌شود؛ توکن به‌صورت زنده از فراخوان می‌آید و با همان عمر کوتاه اعتبار دارد. اگر فراخوانی سمت سرور نیاز دارید، همان سرویس باید توکن کاربر را همراه درخواست بفرستد.
- Credential و Executionها را فقط برای تیم مورد اعتماد نگه دارید؛ پیام گفتگو و متن سند می‌توانند محرمانه باشند.

### Import و اتصال

1. در instance فعلی، ده ورک‌فلو از جدول بالا را باز کنید؛ دوباره Import نکنید تا نسخهٔ تکراری ساخته نشود. برای instance دیگر، هر ده فایل `metalino-ai-*.json` را از **Workflows → Import from File** وارد کنید.
2. هیچ nodeای از این ده ورک‌فلو اعتبارنامه نمی‌خواهد؛ node `Require Caller Bearer` مستقیماً پس از `Webhook` می‌آید و `HTTP Request` هدر `Authorization` را از همان `Webhook` برمی‌دارد. شناسهٔ قدیمی `REPLACE_WITH_N8N_AI_ACTING_USER_CREDENTIAL_ID` از فایل‌ها حذف شده است.
3. نشانی همهٔ nodeهای `HTTP Request` در instance فعلی از قبل به `https://rdbutldpcxrdjhderowv.supabase.co/functions/v1/ai-gateway` تنظیم شده است؛ فقط بررسی کنید مسیرها پیشوند تکراری نداشته باشند.
4. در instance فعلی هر ده ورک‌فلو منتشر و فعال‌اند؛ مسیر production با همان توکن فراخوان کار می‌کند و درخواست بی‌توکن در node `Require Caller Bearer` رد می‌شود. اگر instance تازه‌ای می‌سازید، تا پایان همین فهرست فعال‌سازی را عقب بیندازید.
5. ابتدا `catalog` را اجرا کنید؛ پاسخ باید agentهای مجاز همان حساب را برگرداند. سپس یک گفتگوی ساختگی با `idempotency_key` جدید بسازید و run را از ورک‌فلوی وضعیت بخوانید.
6. تصمیم و اجرا را با یک approval ساختگی آزمایش کنید. پس از موفقیت staging و تأیید جداگانهٔ مالک، فقط ورک‌فلوی موردنیاز را **Active** کنید.

### نمونهٔ ورودی chat

```json
{
  "message": "مشخصات ثبت‌شدهٔ میلگرد را بررسی کن.",
  "agent": "buyer",
  "locale": "fa",
  "conversation_id": null,
  "idempotency_key": "metalino-staging-request-0001"
}
```

`idempotency_key` باید ۱۶ تا ۱۰۰ نویسه از `A-Z a-z 0-9 _ -` باشد و برای retry همان درخواست ثابت بماند. پیام تا ۱۲٬۰۰۰ نویسه پذیرفته می‌شود؛ gateway برای بازیابی فقط ۱٬۲۰۰ نویسهٔ اولیه را استفاده می‌کند و متن کامل در run باقی می‌ماند.

### نمونهٔ تصمیم انسانی

```json
{
  "approval_id": "00000000-0000-4000-8000-000000000001",
  "decision": "approve",
  "note": "پس از بررسی انسانی و کنترل اقلام تأیید شد."
}
```

این UUID صرفاً نمونهٔ ساختاری است. برای رد، `decision` را `reject` کنید. تصمیم فقط در approval ثبت می‌شود و هیچ اتصالی به ورک‌فلوی اجرا ندارد.

### نمونهٔ اجرای جداگانه

```json
{
  "approval_id": "00000000-0000-4000-8000-000000000001",
  "confirm_execution": true
}
```

اجرا فقط پس از تأیید انسانی، مجدد بررسی ownership/status/انقضا/payload hash و claim با lease ممکن است. retry شبکه باعث اجرای دوبارهٔ یک اقدام تأییدشده نمی‌شود؛ در صورت ابهام، وضعیت approval را پیش از تکرار بخوانید.

### نمونهٔ ثبت سند

```json
{
  "source_type": "policy",
  "source_id": "staging-policy-001",
  "title": "خط‌مشی ساختگی staging",
  "content": "این یک متن ساختگی برای آزمون محلی است و هیچ دادهٔ واقعی یا تراکنشی در آن وجود ندارد.",
  "locale": "fa",
  "visibility": "private"
}
```

متن باید حداقل ۱۰۰ نویسه باشد. ورک‌فلوی حداکثر ۴۰ پاراگراف، حداکثر ۴۰۰۰ نویسه برای هر پاراگراف و حداکثر ۶۰٬۰۰۰ بایت UTF-8 را اعمال می‌کند تا از سقف ۶۴KiB gateway فراتر نرود. ثبت سند واقعی نیازمند مجوز مالک/سازمان است و دادهٔ ساختگی را جایگزین سند واقعی نکنید.

### وضعیت تأیید

آزمون‌های محلی ساختار JSON، اتصال nodeها، نبود هرگونه Secret ثابت، نبود هر اعتبارنامه در ده ورک‌فلوی هوش مصنوعی، حضور node نگهبان، عبور هدر توکن، retry محدود، قرارداد ورودی و جدایی تصمیم/اجرا را بررسی می‌کنند. ساخت ده ورک‌فلو در n8n واقعی، انتشار و فعال‌بودنشان و نشانی gateway در همهٔ nodeها به تابع لبهٔ مستقرشده (نسخهٔ ۳) تأیید شده است. رفتار زندهٔ مسیر production آزموده شد: درخواست بدون توکن در همان node نگهبان رد می‌شود و هیچ درخواستی به بیرون نمی‌رود؛ درخواست با توکن آزمایشی تا تابع لبه می‌رسد و از Supabase پاسخ ۴۰۱ می‌گیرد، یعنی هدر واقعاً عبور داده می‌شود و مرز احراز هویت همان‌جاست. آنچه تأیید نشده: پاسخ موفق با توکن واقعی یک کاربر (نیازمند ورود مالک با همان هویت) و ثبت Secretهای ارائه‌دهنده؛ تا وقتی `AI_PROVIDER` ثبت نشود، مدل واقعی روشن نیست و ارائه‌دهندهٔ محلیِ قراردادگرا پاسخ می‌دهد.

```bash
node --test tests/n8n-workflows.test.mjs tests/n8n-ai-workflows.test.mjs tests/ai-gateway.test.mjs
```
