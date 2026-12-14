-- 084: published articles per main category + article<->product links.
-- Read-only public blog content served through security-definer functions;
-- tables themselves stay closed to anon/authenticated.
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_articles_084 (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  category_id uuid references public.ls_categories(id) on delete set null,
  kind text not null check (kind in ('edu','compare','practical','general')),
  title text not null,
  excerpt text not null,
  body jsonb not null default '[]'::jsonb,
  cover text,
  minutes int not null default 3,
  published boolean not null default true,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ls_articles_084_category_idx
  on public.ls_articles_084(category_id, published_at desc);
create index if not exists ls_articles_084_published_idx
  on public.ls_articles_084(published_at desc) where published;

create table if not exists public.ls_article_products_084 (
  article_id uuid not null references public.ls_articles_084(id) on delete cascade,
  product_id uuid not null references public.ls_products(id) on delete cascade,
  sort_order int not null default 0,
  primary key (article_id, product_id)
);

alter table public.ls_articles_084 enable row level security;
alter table public.ls_article_products_084 enable row level security;
revoke all on table public.ls_articles_084 from anon, authenticated;
revoke all on table public.ls_article_products_084 from anon, authenticated;

create or replace function public.ls_articles_list_084(p_filters jsonb default '{}'::jsonb)
returns jsonb language sql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
  with f as (
    select nullif(btrim(coalesce(p_filters->>'q','')),'') as q,
           case when coalesce(p_filters->>'category','') ~* '^[0-9a-f-]{36}$'
                then (p_filters->>'category')::uuid end as cat,
           nullif(btrim(coalesce(p_filters->>'kind','')),'') as kind,
           greatest(1, coalesce(nullif(p_filters->>'page','')::int, 1)) as page,
           greatest(1, least(coalesce(nullif(p_filters->>'page_size','')::int, 60), 100)) as size
  ), matched as (
    select a.id, a.slug, a.title, a.excerpt, a.kind, a.minutes, a.cover,
           a.published_at, a.category_id
      from public.ls_articles_084 a, f
     where a.published
       and (f.cat is null or a.category_id = f.cat)
       and (f.kind is null or a.kind = f.kind)
       and (f.q is null or a.title ilike '%'||f.q||'%' or a.excerpt ilike '%'||f.q||'%')
  )
  select jsonb_build_object(
    'total', (select count(*) from matched),
    'page', (select page from f),
    'page_size', (select size from f),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'slug', m.slug, 'title', m.title, 'excerpt', m.excerpt,
        'kind', m.kind, 'minutes', m.minutes, 'cover', m.cover,
        'published_at', m.published_at, 'category_id', m.category_id,
        'category_name', (select c.name from public.ls_categories c where c.id = m.category_id),
        'category_slug', (select c.slug from public.ls_categories c where c.id = m.category_id)
      ) order by m.published_at desc, m.title)
      from (select * from matched order by published_at desc, title
            limit (select size from f) offset ((select page from f) - 1) * (select size from f)) m
    ), '[]'::jsonb)
  );
$$;
revoke all on function public.ls_articles_list_084(jsonb) from public;
grant execute on function public.ls_articles_list_084(jsonb) to anon, authenticated;

create or replace function public.ls_article_get_084(p_slug text)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_article public.ls_articles_084;
  v_products jsonb;
begin
  select * into v_article
    from public.ls_articles_084
   where slug = lower(btrim(coalesce(p_slug, '')))
     and published;
  if not found then
    raise exception 'این مطلب یافت نشد.' using errcode = 'P0002';
  end if;

  -- Featured links come first; the rest of the category's active products fill
  -- the list so a growing catalog keeps the sidebar useful.
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'sku', s.sku, 'name', s.name, 'slug', s.slug,
           'unit', s.unit, 'category', s.category,
           'price', s.price, 'currency', s.currency, 'price_from', s.price_from
         ) order by s.featured desc, s.sort_order, s.name), '[]'::jsonb)
    into v_products
    from (
      select p.id, p.sku, p.name, p.slug, p.unit,
             c.name as category, pr.price, pr.currency, pr.valid_from as price_from,
             (l.article_id is not null) as featured,
             coalesce(l.sort_order, 999) as sort_order
        from public.ls_products p
        left join public.ls_article_products_084 l
               on l.article_id = v_article.id and l.product_id = p.id
        left join public.ls_categories c on c.id = p.category_id
        left join lateral (
          select pp.price, pp.currency, pp.valid_from
            from public.ls_product_prices pp
           where pp.product_id = p.id
             and pp.price_type = 'spot'
             and pp.valid_from <= now()
             and (pp.valid_to is null or pp.valid_to > now())
           order by pp.valid_from desc
           limit 1
        ) pr on true
       where p.status = 'active'
         and (p.category_id = v_article.category_id or l.article_id is not null)
       order by (l.article_id is not null) desc, coalesce(l.sort_order, 999), p.name
       limit 6
    ) s;

  return jsonb_build_object(
    'article', jsonb_build_object(
      'id', v_article.id, 'slug', v_article.slug, 'title', v_article.title,
      'excerpt', v_article.excerpt, 'body', v_article.body, 'kind', v_article.kind,
      'minutes', v_article.minutes, 'cover', v_article.cover,
      'published_at', v_article.published_at, 'category_id', v_article.category_id,
      'category_name', (select c.name from public.ls_categories c where c.id = v_article.category_id),
      'category_slug', (select c.slug from public.ls_categories c where c.id = v_article.category_id)
    ),
    'products', v_products
  );
end $$;
revoke all on function public.ls_article_get_084(text) from public;
grant execute on function public.ls_article_get_084(text) to anon, authenticated;

with seed(slug, cat_slug, kind, title, excerpt, minutes, cover, published_at, body) as (values
('sheet-types','sheet','edu',
 'انواع ورق فولادی و کاربرد هر کدام',
 'ورق سیاه، روغنی، گالوانیزه و آجدار هر کدام جای خودشان را دارند؛ انتخاب درست به محیط نصب و شکل مصرف بستگی دارد.',
 4,'coil','2026-12-12'::timestamptz,
 jsonb_build_array(
  $p$ورق فولادی معمولاً به دو شکل کویل (رول) و شیت برش‌خورده عرضه می‌شود. اگر تجهیزات برش و صاف‌کنی دارید، کویل اقتصادی‌تر است؛ برای مصرف محدود و کارگاهی، شیت آماده انتخاب راحت‌تری است.$p$,
  $p$ورق سیاه نورد گرم پرکاربردترین گزینه برای سازه، مخزن، قالب و قطعات صنعتی است. ورق روغنی برای قطعاتی که سطح تمیز و بدون زنگ سطحی می‌خواهند، ورق گالوانیزه برای محیط مرطوب و فضای باز، و ورق آجدار برای کف، پله و سکوی ضدلغزش استفاده می‌شود.$p$,
  $p$پیش از سفارش، ضخامت، ابعاد شیت و نوع فولاد را از نقشه یا کاربرد مشخص کنید. در متالینو ورق‌ها با ضخامت، ابعاد، برند و شهر انبار قابل جست‌وجو هستند و می‌توانید پیشنهاد فروشندگان مختلف را کنار هم ببینید.$p$)),
('sheet-black-vs-galvanized','sheet','compare',
 'ورق سیاه یا گالوانیزه؟ کدام را انتخاب کنیم',
 'تفاوت اصلی در پوشش روی است؛ همین لایه نازک، عمر ورق را در محیط مرطوب چند برابر می‌کند و قیمت را بالا می‌برد.',
 3,'coil','2026-12-11'::timestamptz,
 jsonb_build_array(
  $p$ورق سیاه بدون پوشش محافظ تولید می‌شود و ارزان‌ترین گزینه است؛ برای رنگ‌آمیزی و محیط خشک مناسب است. ورق گالوانیزه لایه‌ای از روی روی سطح دارد که از زنگ‌زدگی جلوگیری می‌کند و برای فضای باز، سردخانه و محیط مرطوب انتخاب بهتری است.$p$,
  $p$اگر قطعه بعد از نصب رنگ می‌شود و در فضای سرپوشیده کار می‌کند، ورق سیاه اقتصادی‌تر است. اگر رنگ‌آمیزی دوره‌ای سخت یا پرهزینه است، هزینهٔ بیشتر گالوانیزه در طول عمر جبران می‌شود.$p$,
  $p$برای تماس با مواد غذایی یا محیط شیمیایی، حتی گالوانیزه هم همیشه کافی نیست و باید استیل در نظر گرفته شود. جوش و برش ورق گالوانیزه به تهویه و حذف موضعی پوشش نیاز دارد.$p$)),
('sheet-order-size','sheet','practical',
 'سفارش ورق بر اساس ابعاد و وزن؛ بدون اشتباه',
 'با چند محاسبهٔ ساده می‌توانید وزن تقریبی، پرت برش و مشخصات دقیق استعلام ورق را مشخص کنید.',
 4,'coil','2026-12-10'::timestamptz,
 jsonb_build_array(
  $p$ابعاد و ضخامت را از نقشه بردارید و پرت برش را جدا حساب کنید. شیت‌های استاندارد معمولاً یک در دو یا ۱٫۲۵ در ۲٫۵ متر هستند؛ اگر ابعاد قطعه بزرگ‌تر است، جهت برش و تعداد اتصال را از قبل مشخص کنید.$p$,
  $p$برای برآورد سریع وزن، حجم ورق را در چگالی فولاد ضرب کنید. قاعدهٔ کارگاهی این است: ضخامت به میلی‌متر × مساحت به متر مربع × ۷٫۸۵، وزن تقریبی به کیلوگرم را می‌دهد.$p$,
  $p$در استعلام ضخامت اسمی، تلورانس مجاز، ابعاد برش، نوع فولاد و بسته‌بندی حمل را بنویسید. وقتی همهٔ فروشندگان با یک مشخصات قیمت بدهند، مقایسهٔ پیشنهادها واقعی و قابل‌اعتماد می‌شود.$p$)),
('beam-parts','beam','edu',
 'اجزای تیرآهن و معنی سایز آن',
 'بال، جان و ارتفاع سه واژه‌ای هستند که پیش از خرید تیرآهن باید بشناسید؛ سایز به‌تنهایی همهٔ مشخصات را نمی‌گوید.',
 3,'beam','2026-12-09'::timestamptz,
 jsonb_build_array(
  $p$تیرآهن از دو بال بالا و پایین و یک جان عمودی بین آن‌ها ساخته می‌شود. ارتفاع کل، عرض بال و ضخامت جان با هم ظرفیت باربری مقطع را تعیین می‌کنند؛ به همین دلیل فقط گفتن «تیرآهن ۱۶» برای استعلام کافی نیست.$p$,
  $p$عدد سایز معمولاً ارتفاع تقریبی مقطع به سانتی‌متر است. سبک یا سنگین بودن تیرآهن به ضخامت جداره‌ها مربوط است، نه به عدد ارتفاع؛ دو تیرآهن با سایز یکسان می‌توانند وزن و ظرفیت متفاوت داشته باشند.$p$,
  $p$وزن هر شاخه را از فروشنده بگیرید؛ شاخهٔ استاندارد معمولاً ۱۲ متری است و اختلاف وزن بین کارخانه‌ها در خرید تنی اهمیت دارد. در متالینو می‌توانید تیرآهن را با سایز و شهر انبار فیلتر کنید.$p$)),
('beam-light-heavy','beam','compare',
 'تیرآهن سبک یا سنگین؟ مقایسهٔ کاربردی',
 'در ارتفاع یکسان، تیرآهن سنگین جدارهٔ ضخیم‌تر و ظرفیت بیشتری دارد؛ اما همیشه گران‌ترین گزینه بهترین انتخاب نیست.',
 3,'beam','2026-12-08'::timestamptz,
 jsonb_build_array(
  $p$تیرآهن سنگین در همان ارتفاع، ضخامت بال و جان بیشتری دارد و در نتیجه وزن و ظرفیت خمشی بالاتری ارائه می‌کند. تیرآهن سبک با وزن کمتر برای بارهای متوسط و سازه‌های سبک اقتصادی‌تر است.$p$,
  $p$اگر دهانه بزرگ یا بار سنگین دارید، صرفه‌جویی در وزن مقطع معمولاً به ضرر ایمنی و اجرا تمام می‌شود. در مقابل، برای تیرهای فرعی و سازه‌های کم‌بار، استفاده از مقطع سنگین هزینهٔ بی‌جهت است.$p$,
  $p$انتخاب نهایی باید بر اساس محاسبات سازه باشد. در استعلام نوع سبک یا سنگین، استاندارد و نام کارخانه را ذکر کنید تا پیشنهادها با هم قابل مقایسه باشند.$p$)),
('beam-buy-checklist','beam','practical',
 'چک‌لیست خرید تیرآهن برای پروژه',
 'پیش از ثبت سفارش تیرآهن، این چند مورد را مشخص کنید تا نه در قیمت و نه در تحویل غافلگیر نشوید.',
 3,'beam','2026-12-07'::timestamptz,
 jsonb_build_array(
  $p$در استعلام بنویسید: سایز، سبک یا سنگین، استاندارد، نام کارخانه (اگر مهم است)، طول شاخه، تعداد و شهر انبار. اگر مقطع باید دقیقاً مطابق نقشه باشد، تلورانس ابعادی را هم بپرسید.$p$,
  $p$هنگام تحویل، سلامت ظاهری بار را بررسی کنید: تابیدگی، ترک، خوردگی عمیق و آسیب لبه‌ها. وزن باسکول را با وزن اعلامی فروشنده مقایسه کنید و اختلاف مجاز را از قبل توافق کنید.$p$,
  $p$برای پروژه‌های بزرگ، تحویل مرحله‌ای را هماهنگ کنید تا هزینهٔ انبارش و دوباره‌کاری حمل کم شود. شرایط تخلیه و تجهیزات لازم را هم پیش از ارسال مشخص کنید.$p$)),
('rebar-select','rebar','edu',
 'میلگرد مناسب پروژه را چطور انتخاب کنیم؟',
 'قبل از سفارش میلگرد، سایز، نوع آجدار، محل انبار و مقدار لازم را مشخص کنید تا استعلام دقیق‌تری بگیرید.',
 4,'rebar','2026-12-06'::timestamptz,
 jsonb_build_array(
  $p$انتخاب میلگرد از نقشه و دفترچهٔ محاسبات شروع می‌شود؛ سایز و نوع میلگرد را حدس نزنید. مشخص کنید میلگرد در ستون، تیر، دال یا فونداسیون مصرف می‌شود تا فروشنده و طراح با یک زبان صحبت کنند.$p$,
  $p$میلگرد آجدار برای آرماتوربندی سازه استفاده می‌شود و میلگرد ساده معمولاً در کارهای غیرسازه‌ای. استاندارد، گرید و نام کارخانه اطلاعاتی است که باید در استعلام ذکر شود تا پیشنهادها قابل مقایسه باشند.$p$,
  $p$مقدار لازم را بر اساس متراژ واقعی و با احتساب پرت برش حساب کنید. در متالینو می‌توانید میلگردها را بر اساس سایز، برند و شهر انبار فیلتر کنید و پیشنهاد فروشندگان مختلف را کنار هم ببینید.$p$)),
('rebar-a2-a3','rebar','compare',
 'میلگرد A2 یا A3؟ تفاوت در چیست',
 'هر دو میلگرد آجدارند، اما گرید فولاد و رفتارشان در سازه متفاوت است؛ انتخاب بین آن‌ها تصمیم محاسباتی است.',
 3,'rebar','2026-12-05'::timestamptz,
 jsonb_build_array(
  $p$میلگرد A2 و A3 عمدتاً در تنش تسلیم فولاد تفاوت دارند. گرید بالاتر مقاومت بیشتری در همان سطح مقطع می‌دهد و می‌تواند وزن آرماتور را کم کند، اما رفتار شکل‌پذیری و جزئیات اجرایی هم باید در نظر گرفته شود.$p$,
  $p$جوش‌پذیری میلگرد با گرید بالاتر محدودتر می‌شود و در بعضی جزئیات باید از وصلهٔ مکانیکی یا همپوشانی مطابق نقشه استفاده کرد. بنابراین جایگزینی گرید بدون تأیید طراح سازه توصیه نمی‌شود.$p$,
  $p$در استعلام، گرید، سایز، استاندارد و کارخانه را دقیق بنویسید. اگر فروشنده گرید دیگری پیشنهاد داد، قبل از خرید تأیید فنی بگیرید.$p$)),
('rebar-quantity','rebar','practical',
 'مقدار میلگرد پروژه را چطور حساب کنیم؟',
 'از فهرست طول هر سایز شروع کنید و با وزن متری و پرت برش، به برآورد قابل اتکایی برای سفارش برسید.',
 4,'rebar','2026-12-04'::timestamptz,
 jsonb_build_array(
  $p$ابتدا از نقشه، متر طول میلگرد هر سایز را جدا کنید. سپس وزن هر متر طول همان سایز را ضرب کنید تا وزن کل به دست آید؛ این روش از حدس زدن تعداد شاخه دقیق‌تر است.$p$,
  $p$پرت برش را فراموش نکنید. بسته به جزئیات اجرا، معمولاً چند درصد به مقدار اضافه می‌شود تا برش‌های کوتاه و وصله‌ها جبران شوند. طول شاخهٔ خریداری‌شده و برنامهٔ برش کارگاهی را هم در محاسبه بیاورید.$p$,
  $p$برآورد وزن برای هماهنگی حمل و کنترل باسکول ضروری است. اختلاف مجاز وزن تحویلی را از قبل با فروشنده توافق کنید تا در تسویهٔ نهایی اختلاف پیش نیاید.$p$)),
('angle-uses','angle-channel','edu',
 'نبشی و ناودانی چه کاربردی دارند؟',
 'این دو مقطع سادهٔ فولادی در اتصالات و قاب‌بندی نقش پررنگی دارند؛ شناخت شکل و نام‌گذاری آن‌ها خرید را ساده می‌کند.',
 3,'angle','2026-12-03'::timestamptz,
 jsonb_build_array(
  $p$نبشی مقطعی L شکل است و بیشتر برای اتصالات، مهاربندی، قاب‌بندی و جزئیات اجرایی به کار می‌رود. ناودانی مقطعی U شکل است و در پل‌ها، قاب‌ها، شاسی و سازه‌های سبک استفاده می‌شود.$p$,
  $p$نبشی در دو نوع پر و سبک عرضه می‌شود و تفاوتشان در ضخامت است. ابعاد نبشی و ناودانی معمولاً با میلی‌متر نوشته می‌شود؛ مثلاً نبشی ۵۰ در ۵۰ با ضخامت ۵.$p$,
  $p$قبل از سفارش، کاربرد را از نقشه مشخص کنید؛ یک نبشی نازک برای اتصال سبک مناسب است اما برای باربری کافی نیست. در متالینو هر دو مقطع دستهٔ جداگانه دارند و مشخصات ثبت‌شده هر محصول قابل مشاهده است.$p$)),
('angle-light-heavy','angle-channel','compare',
 'نبشی پر یا سبک؟ راهنمای کوتاه انتخاب',
 'تفاوت نبشی پر و سبک در ضخامت است؛ همین چند میلی‌متر، وزن، ظرفیت و قیمت را تغییر می‌دهد.',
 3,'angle','2026-12-02'::timestamptz,
 jsonb_build_array(
  $p$نبشی پر ضخامت بیشتری دارد و برای اتصالات باربر، مهاربند و جزئیاتی که نیرو منتقل می‌کنند مناسب‌تر است. نبشی سبک با وزن کمتر برای قاب‌های سبک، حفاظ و کارهای تزئینی اقتصادی است.$p$,
  $p$گاهی ترکیب دو نبشی پشت‌به‌پشت، راه‌حل اقتصادی‌تری از یک مقطع بزرگ‌تر است. این تصمیم باید بر اساس نقشه و نظر طراح سازه گرفته شود، نه فقط بر اساس موجودی بازار.$p$,
  $p$هنگام مقایسهٔ قیمت، وزن شاخه را هم بسنجید؛ قیمت کیلویی یکسان با وزن متفاوت، مبلغ نهایی متفاوتی می‌سازد. نوع پر یا سبک را در استعلام صریح بنویسید.$p$)),
('angle-buy','angle-channel','practical',
 'خرید نبشی و ناودانی؛ چند نکتهٔ اجرایی',
 'طول شاخه، ضخامت و شرایط حمل سه چیزی هستند که در خرید نبشی و ناودانی بیشترین اشتباه را ایجاد می‌کنند.',
 3,'angle','2026-12-01'::timestamptz,
 jsonb_build_array(
  $p$طول شاخهٔ نبشی و ناودانی معمولاً ۶ یا ۱۲ متر است؛ در استعلام بنویسید کدام طول را می‌خواهید. اگر برش کارگاهی دارید، برنامهٔ برش را طوری بچینید که پرت کم شود.$p$,
  $p$ضخامت اسمی و تلورانس را بپرسید و وزن شاخه را با محاسبهٔ تقریبی مقایسه کنید. زنگ سطحی سبک معمولاً مشکل اجرایی ایجاد نمی‌کند، اما قبل از رنگ‌آمیزی باید پاک شود.$p$,
  $p$برای حمل، بسته‌بندی و مهار بار را از قبل هماهنگ کنید؛ شاخه‌های بلند در حمل شهری محدودیت دارند. در متالینو مشخصات و شهر انبار هر پیشنهاد را ببینید و بعد انتخاب کنید.$p$)),
('profile-types','profile','edu',
 'پروفیل ساختمانی و صنعتی چیست؟',
 'قوطی‌های فولادی توخالی در دو خانوادهٔ ساختمانی و صنعتی عرضه می‌شوند و ضخامت، مرز اصلی این دو است.',
 3,'profile','2026-11-30'::timestamptz,
 jsonb_build_array(
  $p$پروفیل یا قوطی، مقطعی توخالی با شکل مربع، مستطیل یا دایره است. پروفیل ساختمانی ضخامت بیشتری دارد و برای سازه‌های سبک، نرده، سایبان و قاب‌بندی باربر استفاده می‌شود.$p$,
  $p$پروفیل صنعتی و مبلی ضخامت کمتر و سطح تمیزتری دارد و بیشتر در ساخت مبلمان، شاسی‌های سبک و کارهای تزئینی به کار می‌رود. انتخاب اشتباه بین این دو می‌تواند به ضعف سازه یا هزینهٔ اضافه منجر شود.$p$,
  $p$ابعاد و ضخامت را از نقشه یا نیاز واقعی بردارید و در استعلام بنویسید. اگر محصولی مشخصات ثبت‌شده ندارد، از فروشنده بخواهید ضخامت و استاندارد را تأیید کند.$p$)),
('profile-building-vs-furniture','profile','compare',
 'قوطی ساختمانی یا مبلی؟',
 'در ظاهر شبیه هم هستند، اما ضخامت و کاربردشان متفاوت است؛ استفادهٔ مبلی در جای باربر یک اشتباه رایج است.',
 3,'profile','2026-11-29'::timestamptz,
 jsonb_build_array(
  $p$قوطی ساختمانی ضخامت بیشتر، وزن بالاتر و ظرفیت باربری بهتری دارد. قوطی مبلی با ضخامت کمتر سطح صاف‌تر و ظاهر بهتری دارد و برای قطعات تزئینی و سبک مناسب است.$p$,
  $p$اگر قطعه در معرض بار یا لرزش است، از قوطی ساختمانی استفاده کنید؛ حتی اگر ظاهر آن اهمیت دارد، می‌توان بعداً رنگ و پرداخت کرد. استفاده از مبلی در سازهٔ باربر به دلیل ضخامت کم، ریسک‌پذیر است.$p$,
  $p$در استعلام، کاربرد و ضخامت را با هم بنویسید تا فروشنده پیشنهاد درست بدهد. وزن هر شاخه و طول برش هم در برآورد نهایی مؤثر است.$p$)),
('profile-thickness','profile','practical',
 'ضخامت و ابعاد قوطی را چطور سفارش دهیم؟',
 'با مشخص کردن کاربرد، ابعاد مقطع و ضخامت واقعی، سفارش قوطی بدون دوباره‌کاری انجام می‌شود.',
 3,'profile','2026-11-28'::timestamptz,
 jsonb_build_array(
  $p$ضخامت را با توجه به بار و کاربرد انتخاب کنید، نه فقط بر اساس موجودی. ابعاد مقطع (مثلاً ۴۰ در ۴۰ یا ۴۰ در ۸۰) و شکل گوشه‌ها را از نقشه بردارید.$p$,
  $p$طول شاخهٔ رایج ۶ متر است؛ برنامهٔ برش را طوری بچینید که پرت کم شود و حمل قطعات بلند دردسر نداشته باشد. برای قطعات بلندتر، امکان تولید یا اتصال را از قبل بپرسید.$p$,
  $p$در استعلام ضخامت اسمی و تلورانس را مشخص کنید. اگر جوشکاری دارید، ضخامت کمتر از حد نیاز می‌تواند باعث سوختگی و ضعف اتصال شود.$p$)),
('pipe-seamless','pipe','edu',
 'لوله درزدار و مانیسمان؛ تفاوت اساسی',
 'روش ساخت لوله، کاربرد و محدودیت‌های آن را تعیین می‌کند؛ درز جوش نقطهٔ حساس لوله‌های درزدار است.',
 3,'pipe','2026-11-27'::timestamptz,
 jsonb_build_array(
  $p$لولهٔ درزدار از رول کردن ورق و جوش دادن درز ساخته می‌شود. لولهٔ مانیسمان بدون درز و یکپارچه است و به همین دلیل در فشار و دمای بالا انتخاب مطمئن‌تری است.$p$,
  $p$برای خطوط انتقال سیال، دیگ و تجهیزات تحت فشار، مانیسمان توصیه می‌شود. برای سازه، حفاظ، آب و کاربردهای عمومی، لولهٔ درزدار اقتصادی است.$p$,
  $p$قطر خارجی، ضخامت و نوع رزوه یا اتصال را دقیق در استعلام بنویسید. قطر اسمی با قطر واقعی یکی نیست و اشتباه در این مورد باعث ناسازگاری اتصالات می‌شود.$p$)),
('pipe-galvanized-vs-black','pipe','compare',
 'لوله گالوانیزه یا سیاه؟',
 'پوشش روی، تفاوت اصلی است؛ یکی برای محیط خورنده ساخته شده و دیگری برای رنگ‌آمیزی و کاربرد خشک.',
 3,'pipe','2026-11-26'::timestamptz,
 jsonb_build_array(
  $p$لولهٔ گالوانیزه لایهٔ روی دارد و در برابر رطوبت و خوردگی مقاوم‌تر است؛ برای آبیاری، حفاظ، سازه‌های فضای باز و محیط مرطوب مناسب است. لولهٔ سیاه ارزان‌تر است و برای رنگ‌آمیزی و محیط خشک انتخاب می‌شود.$p$,
  $p$جوشکاری لولهٔ گالوانیزه به تهویه نیاز دارد و پوشش روی باید در محل جوش حذف و بعد ترمیم شود. اگر اتصال رزوه‌ای است، سلامت رزوه و پوشش آن را بررسی کنید.$p$,
  $p$برای محیط شور یا تماس با مواد شیمیایی، حتی گالوانیزه هم همیشه کافی نیست و باید گزینه‌های مقاوم‌تر بررسی شود. نوع پوشش را در استعلام صریح بنویسید.$p$)),
('pipe-diameter','pipe','practical',
 'انتخاب قطر و ضخامت لوله برای پروژه',
 'قطر و ضخامت لوله را از روی کاربرد و فشار مشخص کنید؛ حدس زدن قطر، رایج‌ترین منبع اشتباه در سفارش است.',
 3,'pipe','2026-11-25'::timestamptz,
 jsonb_build_array(
  $p$قطر و ضخامت را از نقشه یا محاسبات بردارید و واحد آن را مشخص کنید؛ در بازار هم اینچ و هم میلی‌متر رایج است. اگر اتصال به تجهیزات موجود وصل می‌شود، قطر واقعی را اندازه بگیرید.$p$,
  $p$طول شاخهٔ رایج ۶ متر است؛ برنامهٔ حمل و برش را از قبل مشخص کنید. برای مسیرهای بلند، تعداد اتصالات و افت فشار را هم در نظر بگیرید.$p$,
  $p$در استعلام کاربری لوله (آب، سازه، حفاظت، انتقال سیال) را ذکر کنید تا فروشنده نوع درزدار یا مانیسمان و ضخامت مناسب را پیشنهاد دهد.$p$)),
('stainless-grades','steel','edu',
 'گریدهای رایج استیل: ۳۰۴ و ۳۱۶',
 'استیل یک جنس واحد نیست؛ گرید آن تعیین می‌کند در برابر چه محیطی مقاوم است و چقدر هزینه دارد.',
 3,'stainless','2026-11-24'::timestamptz,
 jsonb_build_array(
  $p$استیل ۳۰۴ رایج‌ترین و اقتصادی‌ترین گرید در صنایع عمومی است و برای بسیاری از کاربردهای داخلی و محیط‌های معمولی کافی است. استیل ۳۱۶ با افزودن مولیبدن، مقاومت بیشتری در برابر کلرید و مواد شیمیایی دارد.$p$,
  $p$استیل به شکل ورق، میلگرد، لوله، پروفیل و اتصالات عرضه می‌شود. ظاهر و مقاومت بالای آن باعث شده در صنایع غذایی، بیمارستانی و نما کاربرد گسترده‌ای داشته باشد.$p$,
  $p$گرید را دقیق در استعلام بنویسید؛ «استیل» به‌تنهایی کافی نیست. اگر محیط نصب شور یا شیمیایی است، ۳۱۶ و در موارد خاص گریدهای بالاتر را بررسی کنید.$p$)),
('stainless-vs-galvanized','steel','compare',
 'استیل یا فولاد گالوانیزه؟',
 'هر دو در برابر خوردگی مقاوم‌اند، اما سطح مقاومت، ظاهر و قیمتشان فاصلهٔ زیادی با هم دارد.',
 3,'stainless','2026-11-23'::timestamptz,
 jsonb_build_array(
  $p$استیل در برابر خوردگی مقاومت بالاتری دارد، ظاهر تمیز و بهداشتی ارائه می‌کند و در محیط شور و شیمیایی دوام بیشتری دارد. در مقابل، فولاد گالوانیزه بسیار اقتصادی‌تر است و برای سازه‌های بزرگ و کاربردهای عمومی مناسب است.$p$,
  $p$اگر قطعه در تماس با مواد غذایی، آب شور یا مواد شیمیایی است، استیل انتخاب منطقی است. اگر سازهٔ بزرگ در فضای باز بدون تماس شیمیایی دارید، گالوانیزه معمولاً توجیه اقتصادی بهتری دارد.$p$,
  $p$هنگام مقایسه، عمر مفید و هزینهٔ نگهداری را هم حساب کنید؛ قیمت اولیهٔ کمتر همیشه ارزان‌ترین گزینه در طول زمان نیست. گرید و نوع پوشش را در استعلام مشخص کنید.$p$)),
('stainless-storage','steel','practical',
 'خرید و نگهداری استیل؛ نکات مهم',
 'استیل هم اگر درست انبار نشود آسیب می‌بیند؛ جداسازی و نگهداری خشک عمر و ظاهر آن را حفظ می‌کند.',
 3,'stainless','2026-11-22'::timestamptz,
 jsonb_build_array(
  $p$هنگام خرید، گرید، ضخامت، پرداخت سطح و استاندارد را در استعلام بنویسید. برای ورق و میلگرد استیل، سطح بدون خط و خش و بدون لکهٔ زنگ اهمیت دارد.$p$,
  $p$در انبار، استیل را از فولاد ساده جدا نگه دارید تا براده و ذرات آهن روی سطح آن ننشیند و باعث زنگ سطحی نشود. محیط خشک و تهویه‌شده عمر ظاهری را حفظ می‌کند.$p$,
  $p$برای جوشکاری، الکترود و سیم جوش هم‌گرید استفاده کنید و سطح را قبل و بعد از جوش تمیز کنید. در صورت نیاز به پرداخت، روش پسیواسیون را از تولیدکننده بپرسید.$p$)),
('cable-types','wire-cable','edu',
 'انواع سیم و کابل مسی',
 'سیم تک‌رشته، کابل چندرشته و کابل با عایق‌های مختلف؛ شناخت این تفاوت‌ها برای انتخاب درست ضروری است.',
 3,'wire','2026-11-21'::timestamptz,
 jsonb_build_array(
  $p$سیم معمولاً تک‌رشته است و در سیم‌کشی داخلی ساده استفاده می‌شود. کابل از چند رشتهٔ هادی با عایق و روکش محافظ ساخته می‌شود و برای مسیرهای صنعتی، زیرزمینی و محیط‌های سخت‌تر مناسب است.$p$,
  $p$عایق‌های رایج مثل PVC و XLPE تحمل دمایی متفاوتی دارند. کابل مسی هدایت و انعطاف بهتری دارد و در مصرف نهایی و اتصالات حساس ترجیح داده می‌شود.$p$,
  $p$برای مصارف ساختمانی، استاندارد عایق، سطح مقطع و نوع کابل را رعایت کنید. مشخصات کابل را در استعلام دقیق بنویسید؛ تعداد رشته و سطح مقطع نباید حدس زده شود.$p$)),
('cable-copper-aluminum','wire-cable','compare',
 'کابل مسی یا آلومینیومی؟',
 'مس هدایت بهتری دارد اما سنگین و گران‌تر است؛ آلومینیوم سبک و ارزان است و جای خودش را در خطوط دارد.',
 3,'wire','2026-11-20'::timestamptz,
 jsonb_build_array(
  $p$مس هدایت الکتریکی بالاتری دارد و برای همان جریان، سطح مقطع کمتری لازم است. این مزیت در اتصالات، مصرف نهایی و مسیرهای محدود اهمیت زیادی دارد.$p$,
  $p$آلومینیوم سبک‌تر و ارزان‌تر است و در خطوط انتقال و مقاطع بزرگ اقتصادی است. اما اتصال آن به تجهیزات نیاز به سرآبندی و روش صحیح دارد تا مقاومت اتصال بالا نرود.$p$,
  $p$انتخاب بین این دو به جریان، طول مسیر، محیط و بودجه بستگی دارد. نوع هادی، سطح مقطع و استاندارد را در استعلام مشخص کنید تا پیشنهادها هم‌ارز باشند.$p$)),
('cable-size','wire-cable','practical',
 'سطح مقطع کابل را چطور انتخاب کنیم؟',
 'سطح مقطع فقط بر اساس جریان بار انتخاب نمی‌شود؛ طول مسیر، افت ولتاژ و شرایط نصب هم تعیین‌کننده‌اند.',
 3,'wire','2026-11-19'::timestamptz,
 jsonb_build_array(
  $p$ابتدا جریان بار و نوع مصرف را مشخص کنید، سپس طول مسیر را در نظر بگیرید. در مسیرهای بلند، افت ولتاژ می‌تواند سطح مقطع بزرگ‌تری از حداقل لازم برای جریان را ایجاب کند.$p$,
  $p$شرایط نصب (زیر گچ، داخل سینی کابل، زیرزمینی) بر ظرفیت کابل اثر می‌گذارد. برای محیط مرطوب یا فضای باز، نوع عایق و روکش مناسب انتخاب کنید.$p$,
  $p$در استعلام، جریان، طول مسیر، تعداد رشته و محیط نصب را بنویسید. کابل استاندارد با علامت‌گذاری واضح انتخاب کنید و از خرید کابل بدون مشخصات معتبر پرهیز کنید.$p$))
)
insert into public.ls_articles_084 (slug, category_id, kind, title, excerpt, minutes, cover, published_at, body)
select s.slug, c.id, s.kind, s.title, s.excerpt, s.minutes, s.cover, s.published_at, s.body
  from seed s
  left join public.ls_categories c on c.slug = s.cat_slug
on conflict (slug) do nothing;

insert into public.ls_article_products_084 (article_id, product_id, sort_order)
select a.id, p.id,
       row_number() over (partition by a.id order by p.name)
  from public.ls_articles_084 a
  join public.ls_products p on p.category_id = a.category_id and p.status = 'active'
on conflict do nothing;

commit;
