# ورک‌فلوی‌های n8n متالینو

این پوشه شامل دو ورک‌فلوی payment/logistics و ده ورک‌فلوی هوش مصنوعی است. همه عمداً `active: false` هستند تا فقط پس از تنظیم Credential و آزمون staging فعال شوند.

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

این آزمون ساختار JSON، نبود Secret ثابت، مسیرهای داخلی، Credential reference و retry را بررسی می‌کند؛ اتصال واقعی n8n یا Provider را تأیید نمی‌کند.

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

این نسخه‌ها Draft امن نیستند تا زمانی که Credential و نشانی gateway تنظیم نشوند: ارجاع Credential ناموجود در SDK ذخیره نشده و n8n برای Webhookها فعلاً «No credentials required» گزارش می‌کند. فعال‌سازی پیش از تکمیل این دو مورد ممنوع است.

### پیش‌نیاز سرور

1. migrationهای قبلی و `047_ai_gateway.sql` در staging اعمال و آزمون شده باشند.
2. gateway روی HTTPS از یک reverse proxy اجرا شود؛ bind پیش‌فرض `127.0.0.1` را برای دسترسی شبکه تغییر ندهید مگر اینکه TLS و کنترل شبکه آماده باشد.
3. فایل `ai/.env` را فقط روی سرور خصوصی بسازید. اجرای محلی با Node 20 یا جدیدتر:

```bash
node --env-file=ai/.env ai/server.mjs
```

دستور `npm run ai:gateway` فایل `.env` را خودکار بارگذاری نمی‌کند؛ در production متغیرها را از secret manager یا process manager امن تزریق کنید.

4. سلامت را پیش از اتصال n8n بررسی کنید:

```bash
curl https://YOUR-AI-GATEWAY.example/health
```

### ساخت Credential

در n8n 2.45.5 ابتدا از منوی **Credentials → New Credential → Header Auth** Credential را به‌صورت دستی بسازید و سپس در nodeها انتخاب کنید. n8n هشدار `PLAIN_GENERIC_AUTH` می‌دهد اگر HTTP Request بخواهد Credential عمومی جدید را از داخل node بسازد؛ ساخت Credential از منوی Credentials و انتخاب همان Credential موجود این هشدار را برای اتصال واقعی برطرف می‌کند.

- **Name**: `Metalino AI acting user bearer token`
- **Header Name**: `authorization`
- **Header Value**: `Bearer <short-lived-supabase-user-access-token>`

قواعد امنیتی:

- توکن باید access token کوتاه‌مدت همان کاربر انسانی باشد و فقط در Credential Store محافظت‌شدهٔ n8n نگهداری شود؛ هرگز در JSON ورک‌فلو، کد، لاگ یا گفتگو قرار نگیرد.
- `service_role`، anon key، رمز Supabase، refresh token و کلید provider جایگزین این توکن نیستند.
- هر اپراتور باید با هویت خودش اقدام کند؛ استفاده از توکن یک مدیر برای همهٔ کاربران مجاز نیست.
- Supabase access token منقضی می‌شود. این نسخه refresh token خودکار ندارد؛ پیش از انقضا Credential را به‌روزرسانی کنید یا از یک broker احرازشدهٔ سمت سرور استفاده کنید. تا آماره نشود، این ورک‌فلوی‌ها برای staging و اجرای انسانی آماده‌اند، نه یک سامانهٔ production چندکاربرهٔ خودکار.
- Credential و Executionها را فقط برای تیم مورد اعتماد نگه دارید؛ پیام گفتگو و متن سند می‌توانند محرمانه باشند.

### Import و اتصال

1. در instance فعلی، ده ورک‌فلو از جدول بالا را باز کنید؛ دوباره Import نکنید تا نسخهٔ تکراری ساخته نشود. برای instance دیگر، هر ده فایل `metalino-ai-*.json` را از **Workflows → Import from File** وارد کنید.
2. در همهٔ nodeهای `Webhook` و `HTTP Request`، Credential `Metalino AI acting user bearer token` را انتخاب کنید. شناسهٔ `REPLACE_WITH_N8N_AI_ACTING_USER_CREDENTIAL_ID` فقط placeholder است.
3. در nodeهای `HTTP Request`، `https://YOUR-AI-GATEWAY.example` را با نشانی HTTPS واقعی gateway بدون مسیر اضافی جایگزین کنید.
4. ورک‌فلویها را غیرفعال نگه دارید. تا وقتی Credential Webhook انتخاب نشده، n8n هدر `authorization` را بررسی نمی‌کند؛ فعال‌سازی در این حالت ممنوع است.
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

آزمون‌های محلی ساختار JSON، اتصال nodeها، Credential reference، نبود Secret ثابت، retry محدود، قرارداد ورودی و جدایی تصمیم/اجرا را بررسی می‌کنند. ساخت ده ورک‌فلو در n8n واقعی و غیرفعال‌بودن آن‌ها تأیید شده است؛ اجرای واقعی Webhook، اتصال Supabase live، provider/embedding واقعی، تازه‌سازی توکن و اجرای production تأیید نشده‌اند. علت اجرا نشدن، نبود Credential و نشانی gateway واقعی است.

```bash
node --test tests/n8n-workflows.test.mjs tests/n8n-ai-workflows.test.mjs tests/ai-gateway.test.mjs
```
