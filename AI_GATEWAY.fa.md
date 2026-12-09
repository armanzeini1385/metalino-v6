# درگاه هوش مصنوعی، قرارداد API و استقرار

## وضعیت و مرز مسئولیت

پیاده‌سازی درگاه AI در این مخزن **محلی و قابل‌آزمون** است. هیچ مدل واقعی، Supabase live، سرویس embedding یا محیط production در این نشست پیکربندی یا آزموده نشده است.

- Backend احراز هویت، نقش، RLS، ابزارها، بودجه، approval و audit را کنترل می‌کند؛ Prompt تنها یک لایهٔ اضافی است.
- کلید provider و service role فقط روی سرور Node نگه داشته می‌شوند و هرگز وارد `VITE_*`، مرورگر، n8n یا دیتابیس نمی‌شوند.
- دستیار دسترسی مستقیم و نامحدود به جداول ندارد. ابزارهای مالی، بازگشت وجه، تسویه، تغییر وضعیت سفارش و ارسال در registry وجود ندارند.
- `AI_PROVIDER=local` یک پیاده‌سازی قطعی برای تست قرارداد است، **مدل زبانی واقعی نیست**.
- ترجمهٔ عربی و ترکیکی در این نسخه بازبینی‌شده محسوب نمی‌شود و انتشار خودکار محتوای ترجمه‌شده مجاز نیست.

فایل‌های مرتبط:

- `ai/server.mjs`: اجرای HTTP و خواندن تنظیمات سمت سرور.
- `ai/gateway.mjs`: احراز هویت، rate limit، CORS، orchestration و مسیرهای API.
- `ai/providers.mjs`: provider محلی و سازگار با OpenAI.
- `ai/contracts.mjs`: اعتبارسنجی دقیق envelope، citation و ابزار.
- `ai/tools.mjs`: فهرست سفید ابزارهای خواندن و اقدامات نیازمند تأیید.
- `ai/store.mjs`: فراخوانی RPCهای سمت سرور.
- `supabase/migrations/047_ai_gateway.sql`: schema، ACL، RLS، budget، RAG و audit.
- `supabase/rollback/047_ai_gateway_ROLLBACK.sql`: rollback عمداً fail-closed.
- `src/assistantPage.js`: رابط کاربری با نشست Supabase و بدون Secret.
- `n8n/metalino-ai-*.json`: ده ورک‌فلوی انتقال برای عملیات AI؛ فایل‌های Git با `active: false` می‌مانند و در instance فعلی منتشر و فعال‌اند. توکن ثابت ندارند: نگهبان `Require Caller Bearer` درخواست بی‌توکن را رد می‌کند و هدر کاربر به همین تابع لبه عبور داده می‌شود. جزئیات در `n8n/README.fa.md` است.

## پیش‌نیازهای دیتابیس

پیش از راه‌اندازی gateway، migrationهای قبلی به‌ترتیب شماره و سپس `047_ai_gateway.sql` باید در staging اجرا شوند. برای اجرای live، backup تازه، گزارش اثر و تأیید صریح لازم است.

Migration 047 این ساختارهای افزایشی را می‌سازد:

- registry مدل و ۱۱ کارشناس؛ بدون ذخیرهٔ credential.
- گفتگو، پیام و run متعلق به کاربر.
- approval با payload hash، انقضا، lease و اجرای مجددکنندهٔ کنترل‌شده.
- سند و chunk خصوصی/احرازشده، جست‌وجوی lexical و embedding اختیاری ۱۵۳۶بعدی.
- سقف روزانهٔ run، token و هزینه.
- RPCهای `SECURITY DEFINER` که پیش از اجرا عضویت `service_role` را بررسی می‌کنند.
- RLS برای خواندن داده‌های مجاز و audit برای گفتگو، run، تصمیم و اجرا.

### اثر و Rollback

هیچ دادهٔ تجاری موجود توسط 047 تغییر نمی‌شود، اما حذف جداول AI می‌تواند تاریخچه، citation، budget و شاهد اجرای approval را از بین ببرد. فایل rollback به همین دلیل عمداً با خطا متوقف می‌شود.

روش برگشت امن، migrationهای اصلاحی رو به جلو است: غیرفعال‌کردن agent/model، توقف gateway، حفظ رکوردها و drain کردن approvalهای باز با ACLهای فعلی. حذف دستی جداول یا weakening دسترسی‌ها بدون backup و بررسی وابستگی‌ها مجاز نیست.

## تنظیمات سمت سرور

فایل نمونه `ai/.env.example` را فقط در محیط خصوصی سرور به `.env` تبدیل کنید.

| متغیر | کاربرد |
| --- | --- |
| `AI_PROVIDER` | `local` یا `openai-compatible` |
| `AI_SUPABASE_URL` | نشانی پروژهٔ Supabase؛ جایگزین `SUPABASE_URL` |
| `AI_SERVICE_ROLE_KEY` | فقط سرور؛ برای RPCهای محافظ‌شدهٔ 047 |
| `AI_BASE_URL` | endpoint سازگار با OpenAI؛ برای غیرمحلی باید HTTPS باشد |
| `AI_API_KEY` | فقط سرور؛ حداقل ۱۶ کاراکتر |
| `AI_EMBEDDING_MODEL` | اختیاری؛ مدلی با بردار دقیقاً ۱۵۳۶بعدی |
| `AI_HOST` | پیش‌فرض `127.0.0.1` |
| `AI_PORT` | پیش‌فرض `8788` |
| `AI_WORKER_ID` | شناسهٔ worker در audit و lease |
| `AI_ALLOWED_ORIGINS` | originهای دقیق مرورگر، جداشده با کاما؛ بدون wildcard و path |

نمونهٔ محلی:

```env
AI_PROVIDER=local
AI_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
AI_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_SERVICE_ROLE_KEY
AI_HOST=127.0.0.1
AI_PORT=8788
AI_WORKER_ID=ai-gateway-local
AI_ALLOWED_ORIGINS=http://127.0.0.1:5180,http://localhost:5180
```

اجرای محلی:

```bash
node --env-file=ai/.env ai/server.mjs
```

`npm run ai:gateway` فایل `.env` را خودکار بارگذاری نمی‌کند؛ در production متغیرها را از secret manager یا process manager امن تزریق کنید.

کنترل سلامت:

```bash
curl http://127.0.0.1:8788/health
```

پاسخ نمونه:

```json
{"status":"ok","service":"ai-gateway","provider":"local","provider_configured":true}
```

`GET /health` عمومی است و نباید Secret یا جزئیات دیتابیس برگرداند. سایر endpointها به Bearer token معتبر Supabase نیاز دارند.

## پیکربندی مدل واقعی

تنظیم provider کافی نیست؛ registry دیتابیس نیز باید مدل فعال و قیمت‌گذاری درست داشته باشد. gateway شناسهٔ ثبت‌شدهٔ `model_name` را مستقیماً به `/chat/completions` می‌فرستد.

پس از backup و staging، یک مدل با شناسهٔ واقعی provider ثبت کنید؛ credential را در دیتابیس نگذارید:

```sql
insert into public.ls_ai_models_047
  (name, provider, enabled, input_cost_per_million, output_cost_per_million, max_output_tokens)
values
  ('CONFIGURED_MODEL_ID', 'openai-compatible', false, 0, 0, 2000);
```

سپس agentهای مدل `local-contract-v1` را فقط پس از آزمون به همین نام مدل متصل کنید و در نهایت مدل را فعال کنید. هزینه‌ها باید بر مبنای tariff واقعی provider و به ازای یک میلیون token محاسبه شوند؛ صفر قرار دادن هزینهٔ واقعی، سقف هزینه را بی‌اثر می‌کند.

مدل embedding اختیاری است. نبود آن جست‌وجوی lexical را حذف نمی‌کند. اگر فعال شود، ابعاد بردار باید دقیقاً ۱۵۳۶ باشد؛ در غیر این صورت ingestion و query معنایی fail می‌شوند. صحت vector، اتصال provider و کیفیت بازیابی فقط با آزمون staging قابل تأیید است.

## CORS و اتصال Frontend

- فقط originهای موجود در `AI_ALLOWED_ORIGINS` مجازند.
- preflight فقط `GET,POST,OPTIONS` و هدرهای `authorization,content-type,x-request-id` را می‌پذیرد.
- origin نامجاز با `403 origin_forbidden` رد می‌شود؛ wildcard استفاده نمی‌شود.
- پاسخ‌ها `Vary: Origin` و `Cache-Control: no-store` دارند.
- در production، TLS، دسترسی شبکهٔ محدود، secret manager و log monitoring باید مستقل از این کد تأمین شوند.

Frontend فقط نشانی عمومی gateway را از `VITE_AI_GATEWAY_URL` می‌خواند. token کاربر برای هر درخواست از `db.auth.getSession()` گرفته می‌شود. در `.env` مرورگر نباید `AI_API_KEY` یا `AI_SERVICE_ROLE_KEY` وجود داشته باشد.

## قرارداد API

پیش‌فرض JSON است. بدنهٔ درخواست حداکثر ۶۴KiB و پیام کاربر بین ۲ تا ۱۲٬۰۰۰ نویسه است. زبان پاسخ فقط `fa`، `ar` یا `tr` است. متن کامل پیام در run ذخیره می‌شود، اما query بازیابی برای سازگاری با سقف SQL به ۱٬۲۰۰ نویسهٔ اولیه محدود است.

| متد و مسیر | ورودی و خروجی |
| --- | --- |
| `GET /health` | وضعیت provider؛ بدون احراز هویت |
| `GET /ai/catalog` | agentهای مجاز کاربر و سیاست سقف/approval |
| `GET /ai/conversations?limit=20&offset=0` | گفتگوهای همین کاربر؛ حداکثر ۵۰ در صفحه |
| `GET /ai/conversations/:uuid` | گفتگو، پیام‌ها، runها و approvalهای همین کاربر |
| `POST /ai/chat` | ساخت/ادامهٔ گفتگو و اجرای run |
| `GET /ai/runs/:uuid` | وضعیت، خروجی، مصرف، هزینه و خطای run |
| `POST /ai/approvals/:uuid/decision` | تأیید یا رد انسانی با یادداشت |
| `POST /ai/approvals/:uuid/execute` | اجرای جداگانهٔ اقدام از پیش تأییدشده |
| `GET /ai/metrics?days=30` | سنجه‌های کاربر؛ ۱ تا ۳۶۵ روز |
| `GET /ai/documents?limit=20&offset=0` | اسناد قابل مشاهدهٔ کاربر |
| `POST /ai/documents` | افزودن/به‌روزرسانی سند و chunkهای بازیابی |

همهٔ مسیرها جز `/health` به `Authorization: Bearer <supabase-access-token>` نیاز دارند. gateway، token را از `/auth/v1/user` اعتبارسنجی و هویت آن را برای RPCهای backend استفاده می‌کند. RLS همچنان مرز نهایی داده است.

Rate limit پایه، به‌ازای هر کاربر در حافظهٔ همین فرایند: ۵ درخواست chat و ۳۰ درخواست خواندن در دقیقه. برای چند replica باید این محدودیت با store مشترک جایگزین شود.

### ارسال پیام

```json
{
  "message": "مشخصات و قیمت ثبت‌شدهٔ این محصول را بررسی کن.",
  "agent": "buyer",
  "locale": "fa",
  "conversation_id": null,
  "idempotency_key": "local-request-0000000001",
  "title": "بررسی محصول"
}
```

- `conversation_id` برای گفتگوی جدید `null` است.
- `idempotency_key` باید ۱۶ تا ۱۰۰ نویسه از `A-Z a-z 0-9 _ -` باشد.
- تکرار همان کلید با همان payload، run موجود را با `replay: true` برمی‌گرداند و هزینهٔ تازه نمی‌سازد.
- همان کلید با payload متفاوت، conflict است.
- agent باید در فهرست مجاز سرور باشد؛ تغییر agent در گفتگوی موجود مجاز نیست.

### خروجی نهایی مدل

```json
{
  "type": "final",
  "output": {
    "schema_version": "1.0",
    "agent": "buyer",
    "locale": "fa",
    "grounding": "supported",
    "summary": "خلاصهٔ کوتاه",
    "answer": "پاسخ مبتنی بر شواهد",
    "confidence": 0.7,
    "citations": [{"chunk_id":"00000000-0000-4000-8000-000000000001"}],
    "actions": [],
    "handoff": null
  }
}
```

قواعد fail-closed:

- خروجی باید دقیقاً JSON و طبق schema باشد؛ فیلد اضافه یا برچسب نادرست رد می‌شود.
- `agent` و `locale` باید با درخواست یکی باشند.
- هر citation باید UUID یک chunk واقعیِ بازیابی‌شده باشد؛ citation ساختگی رد می‌شود.
- `grounding: supported` بدون شواهد بازیابی‌شده پذیرفته نمی‌شود.
- confidence بین صفر و یک است و حداکثر ۵ اقدام در هر پاسخ مجاز است.
- handoff صرفاً ارجاع است و به‌خودی‌خود اجرای agent دیگر محسوب نمی‌شود.

درخواست ابزار خواندن:

```json
{
  "type": "tool_calls",
  "tool_calls": [
    {"tool":"catalog.search","payload":{"query":"میلگرد","limit":5}}
  ]
}
```

حداکثر ۴ tool call در هر دور مجاز است. tool call فقط باید در فهرست سفید agent و در ابزارهای خواندن ثبت‌شده باشد.

### ابزارهای خواندن

| ابزار | payload |
| --- | --- |
| `catalog.search` | `query` و `limit` |
| `price.history` | `product_id` و `limit` |
| `workspace.dashboard` | `workspace`، `limit`، `offset` |
| `order.summary` | `order_id` |
| `vendor.summary` | بدون payload |

اجرای tool با JWT کاربر یا RPC محافظ‌شدهٔ سمت سرور انجام می‌شود. دسترسی workspace و QC در backend بررسی می‌شود.

`catalog.search` عبارت را واژه‌به‌واژه می‌شمارد: رقم‌های فارسی و عربی پیش از مقایسه به لاتین یکسان‌سازی می‌شوند، فاصله و نشانه‌ها مرز واژه‌اند، و هر واژه باید در نام یا مشخصات کالا پیدا شود. واژهٔ کوتاه (سایز یا گرید مثل «۱۶»، «a3») باید یک واژهٔ کامل باشد تا شناسه‌های طولانی بی‌ربط وارد پاسخ نشوند؛ واژهٔ بلندتر می‌تواند پیشِ یک واژه باشد («میلگر» → «میلگرد»). این رفتار در مهاجرت‌های ۰۷۴ و ۰۷۵ و با پنج سنجه در `tests/sql-workflows.mjs` ثابت شده است.

### اقدام و تأیید انسانی

اقدام مجاز فقط `rfq.create`، `task.create` یا `content.publish` و متناسب با agent است. نمونه:

```json
{
  "tool": "rfq.create",
  "summary": "ثبت پیش‌نویس استعلام ساختاری",
  "payload": {
    "vendor_id": "00000000-0000-4000-8000-000000000002",
    "notes": "درخواست بررسی قیمت و موجودی",
    "lines": [
      {"product_id":"00000000-0000-4000-8000-000000000003","quantity":"10","notes":""}
    ]
  }
}
```

این UUIDها و متن‌ها صرفاً نمونهٔ ساختگی قرارداد هستند.

تصمیم انسانی:

```json
{"decision":"approve","note":"پس از بررسی دستی تأیید شد"}
```

یا `{"decision":"reject","note":"دلایل رد در این یادداشت ثبت می‌شود"}`. یادداشت باید ۵ تا ۱۰۰۰ نویسه باشد.

تأیید به‌تنهایی اقدام را اجرا نمی‌کند. کاربر باید `/execute` را جداگانه فراخوانی کند. backend پیش از اجرا، ownership، status، انقضا، tool، payload hash و دوبارهٔ مجوز RPC را بررسی می‌کند. اجرای موازی با lease کنترل می‌شود و نتیجه در audit و approval ثبت می‌شود. refusal یا expired قابل اجرا نیست.

## RAG و اسناد

نمونهٔ ثبت سند:

```json
{
  "source_type": "policy",
  "source_id": "local-policy-001",
  "title": "خط‌مشی محلی نمونه",
  "content": "متن مجاز و واقعی سند، دست‌کم ۱۰۰ نویسه.",
  "locale": "fa",
  "visibility": "private"
}
```

- `source_type`: `manual`، `product`، `page` یا `policy`.
- `source_id`: ۱ تا ۱۰۰ نویسه و یکتا برای هر مالک/نوع/زبان.
- `title`: ۳ تا ۲۰۰ نویسه.
- `content`: ۱۰۰ تا ۴۰٬۰۰۰ نویسه؛ هر پاراگراف حداکثر ۴۰۰۰ و سند حداکثر ۴۰ chunk.
- `visibility`: `private` فقط همان مالک؛ `authenticated` برای بازیابی کاربران احرازشده.
- سند و chunk حاوی دادهٔ واقعی باید با مجوز مالک/سازمان وارد شود؛ دادهٔ ساختگی را به‌جای سند واقعی منتشر نکنید.
- بردارهای embedding در صورت فعال بودن provider ساخته می‌شوند؛ در غیر این صورت بازیابی lexical است.
- منبع و chunk باید پیش از انتشار محتوای تجاری/تخصصی توسط انسان بازبینی شوند.

## عیب‌یابی و عملیاتی‌سازی

- `401 unauthorized`: token Supabase وجود یا اعتبار ندارد.
- `403 origin_forbidden`: origin مرورگر در allowlist نیست.
- `400 invalid_request/invalid_contract/invalid_tool_payload`: قرارداد ورودی، خروجی یا payload نقض شده است.
- `409`: idempotency conflict، وضعیت approval نامعتبر یا payload نامطابقت دارد.
- `413`: بدنه از سقف عبور کرده است.
- `429 rate_limited`: نرخ درخواست بیش از حد مجاز است.
- `503 provider_not_configured/provider_unavailable/invalid_provider_response/run_failed`: مدل آماده نیست یا پاسخ معتبر تولید نکرده است.

`x-request-id` را در پشتیبانی ثبت کنید. لاگ سرور شامل request ID، کد خطا و مدت است، اما نباید پیام، Secret، JWT یا payload کامل را چاپ کند.

پیش از live:

1. backup تازه و migrationهای staging را تأیید کنید.
2. مدل، tarif، budget، RLS و agent access را با حساب‌های واقعیِ آزمایشی بررسی کنید.
3. grounding، citation، tool scope، منع اقدام مالی، انقضا و اجرای دوبارهٔ approval را آزمون کنید.
4. CORS، TLS، rate limit مشترک چند replica، health check و alert خطا را پیکربندی کنید.
5. فقط `dist/` frontend را منتشر کنید؛ `.env`، `.uxv2-reference/` و `.uxv2-backup/` را منتشر نکنید.
6. بدون تأیید صریح، هزینهٔ provider، اجرای live یا انتشار عمومی را فعال نکنید.

## وضعیت آزمون محلی

آزمون‌های `tests/ai-gateway.test.mjs` قرارداد ابزار/پاسخ، مجوز نقش، approval، budget، RAG، CORS و سناریوهای fail-closed را پوشش می‌دهند. سناریوی مرورگر نیز گفتگوی پایدار، scoping نقش، mobile RTL، رد اقدام و اجرای جداگانهٔ approval را بررسی می‌کند.

این آزمون‌ها صحت اتصال به provider واقعی، Supabase live یا کیفیت پاسخ مدل واقعی را اثبات نمی‌کنند. نتیجهٔ نهایی اجرای محلی در `TEST_REPORT.fa.md` ثبت می‌شود.
