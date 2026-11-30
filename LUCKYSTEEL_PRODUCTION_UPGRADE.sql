-- LuckySteel production upgrade / seed
-- Run AFTER: LUCKYSTEEL_SUPABASE_SCHEMA.sql and LUCKYSTEEL_SUPABASE_SCHEMA-v4-role-onboarding.sql
-- Safe to re-run.

create index if not exists idx_ls_products_status_category on public.ls_products(status, category_id);
create index if not exists idx_ls_products_vendor on public.ls_products(vendor_id);
create index if not exists idx_ls_prices_product_valid on public.ls_product_prices(product_id, valid_from desc);
create index if not exists idx_ls_inventory_low on public.ls_inventory(available_qty);
create index if not exists idx_ls_orders_customer_status on public.ls_orders(customer_id, status, created_at desc);
create index if not exists idx_ls_orders_vendor_status on public.ls_orders(vendor_id, status, created_at desc);
create index if not exists idx_ls_quotes_customer_created on public.ls_quotes(customer_id, requested_at desc);
create index if not exists idx_ls_vendor_metrics_vendor_date on public.ls_vendor_daily_metrics(vendor_id, metric_date desc);
create index if not exists idx_ls_notifications_user_unread on public.ls_notifications(user_id, read_at, created_at desc);

-- Keep customer profile creation automatic.
create or replace function public.ls_bootstrap_customer_profile()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if coalesce(new.raw_user_meta_data->>'requested_role','customer') <> 'vendor_owner' then
    insert into public.ls_customer_profiles(user_id)
    values(new.id)
    on conflict (user_id) do nothing;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created_customer_ls on auth.users;
create trigger on_auth_user_created_customer_ls
  after insert on auth.users
  for each row execute function public.ls_bootstrap_customer_profile();

-- Categories
insert into public.ls_categories(name,slug,sort_order,is_active) values
('میلگرد','rebar',10,true),
('تیرآهن','beam',20,true),
('ورق','sheet',30,true),
('پروفیل','profile',40,true),
('نبشی و ناودانی','angle-channel',50,true),
('لوله','pipe',60,true)
on conflict (slug) do update set name=excluded.name, sort_order=excluded.sort_order, is_active=true;

-- Demo/seed vendors that behave like normal marketplace vendors.
insert into public.ls_vendors(owner_id,name,slug,city,description,status,verified,local_seo_score)
values
(null,'LuckySteel Direct','luckysteel-direct','تهران','فروش مستقیم و تأمین پروژه‌ای LuckySteel','active',true,96),
(null,'آهن‌گستر تهران','ahangostar-tehran','تهران','تأمین‌کننده مقاطع فولادی و پروژه‌ای','active',true,91),
(null,'فولاد شرق','foulad-shargh','مشهد','تأمین مقاطع ساختمانی و صنعتی','active',true,86),
(null,'فولاد پارس','foulad-pars','شیراز','تأمین‌کننده فولاد جنوب','active',true,84)
on conflict (slug) do update set city=excluded.city, description=excluded.description, status='active', verified=true, local_seo_score=excluded.local_seo_score;

-- Products + inventory + current prices.
with seed as (
  select * from (values
    ('LS-R16-A3','میلگرد آجدار A3 Ø16','rebar','میلگرد','Ø16 • A3 • استاندارد ساختمانی','kg','ذوب‌آهن اصفهان','اصفهان','luckysteel-direct',684000::numeric,8200::numeric,'https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=1200&q=84'),
    ('LS-R18-A3','میلگرد آجدار A3 Ø18','rebar','میلگرد','Ø18 • A3 • شاخه 12 متری','kg','ذوب‌آهن اصفهان','اصفهان','ahangostar-tehran',691000::numeric,6200::numeric,'https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=1200&q=84'),
    ('LS-B18-IPE','تیرآهن IPE 18','beam','تیرآهن','IPE 18 • 12 متری • ST37','branch','ذوب‌آهن اصفهان','اصفهان','ahangostar-tehran',12850000::numeric,740::numeric,'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=84'),
    ('LS-B20-IPE','تیرآهن IPE 20','beam','تیرآهن','IPE 20 • 12 متری • ST37','branch','ذوب‌آهن اصفهان','اصفهان','foulad-shargh',14200000::numeric,510::numeric,'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=84'),
    ('LS-S2-ST37','ورق سیاه ST37','sheet','ورق','2×1250×2500 • ST37','kg','فولاد مبارکه','اصفهان','luckysteel-direct',742000::numeric,12600::numeric,'https://images.unsplash.com/photo-1565793298595-6a879b1d9492?auto=format&fit=crop&w=1200&q=84'),
    ('LS-S3-GALV','ورق گالوانیزه','sheet','ورق','0.7×1000×2000 • گالوانیزه','kg','فولاد مبارکه','اصفهان','ahangostar-tehran',965000::numeric,4200::numeric,'https://images.unsplash.com/photo-1565793298595-6a879b1d9492?auto=format&fit=crop&w=1200&q=84'),
    ('LS-P4040','پروفیل صنعتی 40×40','profile','پروفیل','40×40 • ضخامت 2 • 6 متری','kg','پروفیل شرق','مشهد','foulad-shargh',816000::numeric,3600::numeric,'https://images.unsplash.com/photo-1565793298595-6a879b1d9492?auto=format&fit=crop&w=1200&q=84'),
    ('LS-U120','ناودانی UPN 120','channel','نبشی و ناودانی','UPN 120 • ST37 • 6 متری','branch','فولاد پارس','شیراز','foulad-pars',11980000::numeric,390::numeric,'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=84'),
    ('LS-A5050','نبشی 50×50','angle','نبشی و ناودانی','50×50 • ضخامت 5 • 6 متری','kg','فولاد پارس','شیراز','foulad-pars',798000::numeric,2800::numeric,'https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=1200&q=84'),
    ('LS-PIPE4','لوله صنعتی 4 اینچ','pipe','لوله','4 اینچ • ضخامت 3.2 • 6 متری','kg','فولاد شرق','مشهد','foulad-shargh',915000::numeric,1900::numeric,'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=84')
  ) as t(sku,name,cat_slug,cat_name,spec,unit,brand,city,vendor_slug,price,qty,image_url)
), inserted as (
  insert into public.ls_products(vendor_id,category_id,sku,name,slug,specification,unit,status,brand,city,attributes)
  select v.id,c.id,s.sku,s.name,lower(s.sku),s.spec,s.unit,'active',s.brand,s.city,
         jsonb_build_object('seeded',true,'source','LuckySteel production upgrade')
  from seed s
  join public.ls_categories c on c.slug = case when s.cat_slug='channel' then 'angle-channel' when s.cat_slug='angle' then 'angle-channel' else s.cat_slug end
  join public.ls_vendors v on v.slug=s.vendor_slug
  on conflict (sku) do update set
    name=excluded.name, specification=excluded.specification, unit=excluded.unit, status='active', brand=excluded.brand, city=excluded.city, vendor_id=excluded.vendor_id, category_id=excluded.category_id
  returning id, sku
)
select 1;

with seed as (
  select * from (values
    ('LS-R16-A3',684000::numeric,8200::numeric,'https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=1200&q=84'),
    ('LS-R18-A3',691000::numeric,6200::numeric,'https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=1200&q=84'),
    ('LS-B18-IPE',12850000::numeric,740::numeric,'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=84'),
    ('LS-B20-IPE',14200000::numeric,510::numeric,'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=84'),
    ('LS-S2-ST37',742000::numeric,12600::numeric,'https://images.unsplash.com/photo-1565793298595-6a879b1d9492?auto=format&fit=crop&w=1200&q=84'),
    ('LS-S3-GALV',965000::numeric,4200::numeric,'https://images.unsplash.com/photo-1565793298595-6a879b1d9492?auto=format&fit=crop&w=1200&q=84'),
    ('LS-P4040',816000::numeric,3600::numeric,'https://images.unsplash.com/photo-1565793298595-6a879b1d9492?auto=format&fit=crop&w=1200&q=84'),
    ('LS-U120',11980000::numeric,390::numeric,'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=84'),
    ('LS-A5050',798000::numeric,2800::numeric,'https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=1200&q=84'),
    ('LS-PIPE4',915000::numeric,1900::numeric,'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=84')
  ) as t(sku,price,qty,image_url)
)
insert into public.ls_inventory(product_id,available_qty,reserved_qty)
select p.id,s.qty,0 from seed s join public.ls_products p on p.sku=s.sku
on conflict(product_id) do update set available_qty=excluded.available_qty, updated_at=now();

with seed as (
  select * from (values
    ('LS-R16-A3',684000::numeric),('LS-R18-A3',691000::numeric),('LS-B18-IPE',12850000::numeric),('LS-B20-IPE',14200000::numeric),
    ('LS-S2-ST37',742000::numeric),('LS-S3-GALV',965000::numeric),('LS-P4040',816000::numeric),('LS-U120',11980000::numeric),('LS-A5050',798000::numeric),('LS-PIPE4',915000::numeric)
  ) as t(sku,price)
)
insert into public.ls_product_prices(product_id,price,currency,price_type,source)
select p.id,s.price,'IRR','spot','LuckySteel seed / initial catalog'
from seed s join public.ls_products p on p.sku=s.sku
where not exists(select 1 from public.ls_product_prices pp where pp.product_id=p.id and pp.source='LuckySteel seed / initial catalog');

with seed as (
  select * from (values
    ('LS-R16-A3','https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=1200&q=84'),
    ('LS-R18-A3','https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=1200&q=84'),
    ('LS-B18-IPE','https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=84'),
    ('LS-B20-IPE','https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=84'),
    ('LS-S2-ST37','https://images.unsplash.com/photo-1565793298595-6a879b1d9492?auto=format&fit=crop&w=1200&q=84'),
    ('LS-S3-GALV','https://images.unsplash.com/photo-1565793298595-6a879b1d9492?auto=format&fit=crop&w=1200&q=84'),
    ('LS-P4040','https://images.unsplash.com/photo-1565793298595-6a879b1d9492?auto=format&fit=crop&w=1200&q=84'),
    ('LS-U120','https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=84'),
    ('LS-A5050','https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=1200&q=84'),
    ('LS-PIPE4','https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=84')
  ) as t(sku,url)
)
insert into public.ls_product_images(product_id,url,alt_text,sort_order)
select p.id,s.url,p.name,0 from seed s join public.ls_products p on p.sku=s.sku
where not exists(select 1 from public.ls_product_images i where i.product_id=p.id and i.url=s.url);

-- Useful public market snapshot view.
create or replace view public.ls_market_snapshot
with (security_invoker=true) as
select p.id,p.sku,p.name,p.specification,p.unit,p.brand,p.city,c.name as category_name,
       v.id as vendor_id,v.name as vendor_name,v.city as vendor_city,v.verified,
       coalesce(i.available_qty,0) as available_qty,
       pp.price,pp.currency,pp.valid_from
from public.ls_products p
left join public.ls_categories c on c.id=p.category_id
left join public.ls_vendors v on v.id=p.vendor_id
left join public.ls_inventory i on i.product_id=p.id
left join lateral (
  select x.price,x.currency,x.valid_from from public.ls_product_prices x
  where x.product_id=p.id and (x.valid_to is null or x.valid_to>now())
  order by x.valid_from desc limit 1
) pp on true
where p.status='active' and coalesce(v.status,'active')='active';

-- Ensure public reads are available to the anon/authenticated catalog path.
grant select on public.ls_market_snapshot to anon, authenticated;

-- Enrich the frontend-facing marketplace view with the first product image.
create or replace view public.ls_market_products
with (security_invoker=true) as
select
  p.id,p.sku,p.name,p.slug,p.specification,p.unit,p.brand,p.city,
  c.name as category_name,
  v.id as vendor_id,v.name as vendor_name,v.city as vendor_city,v.verified,
  i.available_qty,
  pp.price,pp.currency,pp.valid_from,
  img.url as image_url
from public.ls_products p
left join public.ls_categories c on c.id=p.category_id
left join public.ls_vendors v on v.id=p.vendor_id
left join public.ls_inventory i on i.product_id=p.id
left join lateral (
  select x.price,x.currency,x.valid_from from public.ls_product_prices x
  where x.product_id=p.id and (x.valid_to is null or x.valid_to>now())
  order by x.valid_from desc limit 1
) pp on true
left join lateral (
  select pi.url from public.ls_product_images pi where pi.product_id=p.id order by pi.sort_order asc,pi.id asc limit 1
) img on true
where p.status='active';

grant select on public.ls_market_products to anon, authenticated;
