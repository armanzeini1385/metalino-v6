# درگاه یکپارچه‌سازی‌ها و قرارداد وب‌هوک

## وضعیت

این بسته **محلی و sandbox** است. هیچ اتصال واقعی به درگاه پرداخت، شرکت حمل، Supabase live یا سرویس بیرونی ایجاد نشده است. فایل‌های زیر اکنون قابل استفاده‌اند:

- `supabase/migrations/045_webhook_inbox.sql`: inbox، idempotency، lease/retry، شاهد پرداخت و رویداد حمل.
- `supabase/rollback/045_webhook_inbox_ROLLBACK.sql`: rollback عمداً fail-closed.
- `integrations/webhook.mjs`: اعتبارسنجی HMAC روی raw body، محدودیت اندازه/time skew و canonical payload hash.
- `integrations/store.mjs`: کلاینت RPC فقط با service role سمت سرور.
- `integrations/server.mjs`: سرور HTTP برای ingress، enqueue داخلی n8n و worker داخلی.
- `integrations/worker.mjs`: پردازش یک batch برای cron یا scheduler.
- `n8n/sazeyar-trusted-event-intake.json`: دریافت رویداد n8n با Header Auth و ارسال به enqueue داخلی.
- `n8n/sazeyar-webhook-worker.json`: پردازش زمان‌بندی‌شدهٔ inbox با worker token.
- `n8n/README.fa.md`: راهنمای واردکردن workflow و ساخت credentialها.
- `tests/webhook.test.mjs`، `tests/integration-server.test.mjs`، `tests/n8n-workflows.test.mjs` و `tests/sql-workflows.mjs`: آزمون امضا، deduplication، مجوز، retry، workflow و مرزهای مالی/تحویل.

## اثر migration و rollback

Migration 045 فقط سه جدول افزایشی، index و RPC محافظ می‌سازد و دادهٔ موجود را تغییر نمی‌دهد. جدول‌ها RLS دارند و `anon`/`authenticated` هیچ دسترسی مستقیمی ندارند. حذف این ساختار می‌تواند رویداد تکراری را دوباره پردازش کند یا شاهد مالی را از بین ببرد؛ بنابراین rollback عمداً اجرا نمی‌شود. پیش از هر اجرای live، backup تازه و آزمایش staging لازم است. اجرای live در این نشست انجام نشده است.

## قرارداد مشترک

Endpointها:

- `POST /integrations/payment`
- `POST /integrations/logistics`

Headers:

- `Content-Type: application/json`
- `X-Sazeyar-Signature: t=<unix-seconds>,v1=<hex-hmac-sha256>`
- `X-Provider-Event-Id`: اختیاری؛ اگر نباشد `id` بدن استفاده می‌شود.

امضا روی رشتهٔ دقیق `timestamp + "." + rawBody` و با secret حداقل ۳۲ کاراکتری محاسبه می‌شود. بازهٔ مجاز timestamp پنج دقیقه است. حداکثر بدن ۲۶۲۱۴۴ بایت است. hash ذخیره‌شده از JSON با کلیدهای مرتب‌شده ساخته می‌شود تا ترتیب کلیدها conflict کاذب ایجاد نکند.

بدن نمونهٔ **ساختگی** برای حمل:

```json
{
  "id": "local-evt-001",
  "type": "shipment.delivered",
  "occurred_at": "2026-11-27T10:00:00.000Z",
  "data": {
    "shipment_id": "00000000-0000-4000-8000-000000000001"
  }
}
```

بدن نمونهٔ **ساختگی** برای پرداخت:

```json
{
  "id": "local-evt-002",
  "type": "payment.succeeded",
  "occurred_at": "2026-11-27T10:00:00.000Z",
  "data": {
    "payment_id": "00000000-0000-4000-8000-000000000002",
    "provider_payment_id": "sandbox-provider-payment-001",
    "amount": "123.45",
    "currency": "IRR"
  }
}
```

`provider_payment_id` باید برای همهٔ رویدادهای یک پرداخت یکسان بماند. مبلغ و ارز در صورت ارسال باید دقیقاً با پرداخت داخلی مطابقت داشته باشند.

## enqueue داخلی مورد اعتماد n8n

Endpoint `POST /internal/webhooks/enqueue` برای اتصال n8n به همین سرور است و **جایگزین امضای HMAC provider نیست**. این endpoint فقط با bearer token داخلی حداقل ۳۲ کاراکتری در دسترس است:

```text
Authorization: Bearer <INTEGRATION_WORKER_TOKEN>
Content-Type: application/json
```

بدن نمونهٔ **ساختگی**:

```json
{
  "provider": "payment",
  "id": "n8n-local-evt-001",
  "type": "payment.succeeded",
  "occurred_at": "2026-11-27T10:00:00.000Z",
  "data": {
    "payment_id": "00000000-0000-4000-8000-000000000002",
    "provider_payment_id": "sandbox-n8n-payment-001"
  }
}
```

- `provider` فقط `payment` یا `logistics` است.
- نوع‌های مجاز در workflow intake عبارت‌اند از `payment.succeeded`، `payment.failed`، `payment.refunded`، `shipment.accepted`، `shipment.in_transit`، `shipment.delivered` و `shipment.exception`.
- شناسهٔ رویداد پایدار و یکتا باید در `id` یا `X-Provider-Event-Id` قرار گیرد.
- `data` باید object باشد.
- payload hash از رویداد normalize‌شده ساخته می‌شود؛ فیلد routing به‌نام `provider` در hash داخلی گنجانده نمی‌شود.
- توکن نامعتبر `401`، provider نامعتبر `422 invalid_provider` و استفاده از شناسه با payload متفاوت `409 event_conflict` است.
- رویداد تکراری با payload یکسان مانند ingress عمومی، deduplication دیتابیس را طی می‌کند.
- service role key فقط در سرور integrations استفاده می‌شود؛ n8n آن را دریافت نمی‌کند.

## مرزهای امنیتی

- `payment.succeeded` و `payment.refunded` فقط شاهد ثبت می‌کنند؛ وضعیت پرداخت، refund، ledger یا تأیید مدیر را تغییر نمی‌دهند.
- `payment.failed` فقط پرداخت `pending` را `failed` می‌کند؛ پرداخت `confirmed` تنزل نمی‌یابد.
- رویدادهای حمل فقط `ls_shipment_events` را اضافه می‌کنند. وضعیت سفارش/ارسال و `ls_delivery_confirmations_037` تغییر نمی‌کند.
- شناسهٔ تکراری با payload یکسان `duplicate` است؛ با hash متفاوت `conflict` و terminal می‌شود.
- claim با `FOR UPDATE SKIP LOCKED` انجام می‌شود. attempts حداکثر ۸ است؛ backoff از ۳۰ ثانیه تا ۱۵ دقیقه رشد می‌کند و سپس dead-letter می‌شود.
- audit لاگ برای پردازش موفق و هر retry ثبت می‌شود. payload و secret در لاگ سرور چاپ نمی‌شود.

## اجرای محلی

1. `npm test` و `npm run test:sql` را اجرا کنید.
2. فایل `integrations/.env.example` را در پوشهٔ سرور به `.env` تبدیل و مقادیر محلی را پر کنید. این فایل هرگز داخل frontend قرار نمی‌گیرد.
3. سرور را با `node integrations/server.mjs` اجرا کنید.
4. worker را با `npm run integrations:worker` اجرا کنید یا از endpoint داخلی `/internal/webhooks/process` با bearer token استفاده کنید.

### واردکردن n8n

1. در n8n از **Import from File** هر دو فایل JSON داخل `n8n/` را وارد کنید.
2. credential از نوع Header Auth با نام `Sazeyar n8n ingress token` بسازید؛ آن برای webhook ورودی n8n است.
3. credential دوم Header Auth با نام `Sazeyar integration worker token` بسازید و همان `INTEGRATION_WORKER_TOKEN` سرور را در آن قرار دهید.
4. در node ارسال HTTP، `https://YOUR-INTEGRATION-HOST.example/internal/webhooks/enqueue` را با نشانی سرور واقعی خودتان جایگزین کنید.
5. workflowها عمداً `active: false` هستند. ابتدا رویدادهای ساختگی staging را آزمایش، retry و duplicate/conflict را بررسی و تازه در صورت مجوز فعالشان کنید.
6. برای worker زمان‌بندی‌شده، نشانی `/internal/webhooks/process` و header `x-worker-id: n8n-sazeyar-worker` حفظ می‌شود.

retry کوتاه n8n فقط تلاش مجدد انتقال درخواست است. inbox دیتابیس با سقف ۸ تلاش، backoff و dead-letter مرجع authoritative پردازش است. جزئیات در `n8n/README.fa.md` آمده است.

متغیرهای سمت سرور:

- `INTEGRATION_SUPABASE_URL` یا `SUPABASE_URL`
- `INTEGRATION_SERVICE_ROLE_KEY`
- `WEBHOOK_SECRET_PAYMENT`
- `WEBHOOK_SECRET_LOGISTICS`
- `INTEGRATION_WORKER_TOKEN`
- `INTEGRATION_PORT` و `INTEGRATION_HOST` اختیاری

هیچ‌یک از این مقادیر نباید در `.env.local`، کد، workflow یا repository قرار گیرد.

## فعال‌سازی live

فقط پس از backup تازه، اجرای staging migration 045 و تست با حساب‌های مجاز: secret واقعی را در secret manager سرور تنظیم کنید، URL عمومی endpoint را نزد provider ثبت کنید و worker را با scheduler اجرا کنید کنید. فرمت امضای provider واقعی باید در adapter سرور به قرارداد بالا نگاشت شود؛ این مخزن ادعای اتصال live به provider مشخصی ندارد.
