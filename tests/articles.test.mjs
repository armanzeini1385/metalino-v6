import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'

const ROOT = dirname(fileURLToPath(import.meta.url))
const MIGRATIONS = join(ROOT, '..', 'supabase', 'migrations')
const read = name => readFileSync(join(MIGRATIONS, name), 'utf8')

const BASE = `
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role anon nologin;
create role authenticated nologin;
grant usage on schema auth to anon, authenticated;

create table public.ls_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  parent_id uuid references public.ls_categories(id) on delete set null,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.ls_products (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid,
  category_id uuid references public.ls_categories(id) on delete set null,
  sku text unique not null,
  name text not null,
  slug text unique not null,
  specification text,
  unit text not null default 'kg',
  status text not null default 'draft',
  brand text,
  city text,
  attributes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.ls_product_prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.ls_products(id) on delete cascade,
  price numeric(18,2) not null,
  currency text not null default 'IRR',
  price_type text not null default 'spot',
  valid_from timestamptz not null default now(),
  valid_to timestamptz,
  source text
);
insert into public.ls_categories(name, slug) values
  ('ورق','sheet'), ('تیرآهن','beam'), ('میلگرد','rebar'),
  ('نبشی و ناودانی','angle-channel'), ('پروفیل','profile'), ('لوله','pipe'),
  ('استیل','steel'), ('سیم و کابل','wire-cable');
insert into public.ls_products(sku, name, slug, unit, status, category_id) values
  ('DEMO-S1','ورق سیاه ۲ میل','demo-s1','kg','active',(select id from public.ls_categories where slug='sheet')),
  ('DEMO-S2','ورق گالوانیزه','demo-s2','kg','active',(select id from public.ls_categories where slug='sheet')),
  ('DEMO-B1','تیرآهن ۱۶','demo-b1','kg','active',(select id from public.ls_categories where slug='beam')),
  ('DEMO-R1','میلگرد ۱۶ آجدار','demo-r1','kg','active',(select id from public.ls_categories where slug='rebar')),
  ('DEMO-D1','محصول غیرفعال','demo-d1','kg','draft',(select id from public.ls_categories where slug='sheet'));
insert into public.ls_product_prices(product_id, price, valid_from) values
  ((select id from public.ls_products where sku='DEMO-S1'), 420000, now() - interval '1 day');
`

const q = (db, sql, params) => db.query(sql, params)

test('084: three articles per main category with products and public read', async () => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(read('084_articles.sql'))

  const count = await q(db, 'select count(*)::int as n from public.ls_articles_084')
  assert.equal(count.rows[0].n, 24)
  const coverKinds = await q(db, "select slug, kind from public.ls_articles_084 where kind not in ('edu','compare','practical')")
  assert.equal(coverKinds.rows.length, 0)
  const emptyCats = await q(db, `select c.slug, count(a.id)::int as n from public.ls_categories c
    left join public.ls_articles_084 a on a.category_id = c.id group by c.slug having count(a.id) <> 3`)
  assert.deepEqual(emptyCats.rows, [])

  const list = await q(db, "select public.ls_articles_list_084('{}'::jsonb) as r")
  const all = list.rows[0].r
  assert.equal(all.total, 24)
  assert.equal(all.rows.length, 24)
  const sheetId = (await q(db, "select id from public.ls_categories where slug='sheet'")).rows[0].id
  const sheet = (await q(db, `select public.ls_articles_list_084(jsonb_build_object('category','${sheetId}')) as r`)).rows[0].r
  assert.equal(sheet.total, 3)
  assert.ok(sheet.rows.every(row => row.category_name === 'ورق'))
  const compare = (await q(db, `select public.ls_articles_list_084(jsonb_build_object('kind','compare')) as r`)).rows[0].r
  assert.equal(compare.total, 8)
  const search = (await q(db, `select public.ls_articles_list_084(jsonb_build_object('q','میلگرد')) as r`)).rows[0].r
  assert.ok(search.total >= 1)
  const page = (await q(db, `select public.ls_articles_list_084(jsonb_build_object('page',2,'page_size',5)) as r`)).rows[0].r
  assert.equal(page.page, 2)
  assert.equal(page.rows.length, 5)

  const article = (await q(db, `select public.ls_article_get_084('sheet-types') as r`)).rows[0].r
  assert.equal(article.article.category_name, 'ورق')
  assert.equal(article.article.kind, 'edu')
  assert.ok(Array.isArray(article.article.body) && article.article.body.length === 3)
  assert.equal(article.products.length, 2)
  assert.ok(article.products.every(p => p.sku !== 'DEMO-D1'))
  const priced = article.products.find(p => p.sku === 'DEMO-S1')
  assert.equal(Number(priced.price), 420000)

  await db.exec("insert into public.ls_articles_084(slug, kind, title, excerpt, published) values ('hidden-one','edu','پنهان','پنهان',false)")
  await assert.rejects(q(db, `select public.ls_article_get_084('hidden-one')`), /یافت نشد/)
  await assert.rejects(q(db, `select public.ls_article_get_084('nope')`), /یافت نشد/)

  await db.exec('set role anon')
  const anonList = await q(db, "select public.ls_articles_list_084('{}'::jsonb) as r")
  assert.equal(anonList.rows[0].r.total, 24)
  const anonArticle = await q(db, `select public.ls_article_get_084('beam-parts') as r`)
  assert.equal(anonArticle.rows[0].r.article.category_name, 'تیرآهن')
  await assert.rejects(q(db, 'select * from public.ls_articles_084'), /permission denied/i)
  await db.exec('reset role')

  await db.exec(read('084_articles_ROLLBACK.sql'))
  const gone = await q(db, "select to_regclass('public.ls_articles_084') as t, to_regclass('public.ls_article_products_084') as p")
  assert.equal(gone.rows[0].t, null)
  assert.equal(gone.rows[0].p, null)
  await db.close()
})
