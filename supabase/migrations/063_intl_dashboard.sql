-- 063: international dashboard (master section 16, BI global).
-- Impact: additive only, read-only. Creates three RPCs (two helpers, one overview)
-- and one registry row (bi.global). No table is created, altered or written.
-- All figures are aggregated from real CRM leads (country), orders and quote
-- offers (currency). No currency conversion, no fabricated market data, no map.
-- Rollback: 063_intl_dashboard_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create or replace function public.ls_intl_country_norm_063(p_value text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case
    when trim(coalesce(p_value, '')) = '' then 'ایران'
    when lower(trim(p_value)) in ('ایران','ایران اسلامی','iran','ir','islamic republic of iran') then 'ایران'
    else trim(p_value)
  end
$$;
revoke all on function public.ls_intl_country_norm_063(text) from public, anon, authenticated;

create or replace function public.ls_intl_actor_063()
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    raise exception 'برای مشاهدهٔ داشبورد بین‌المللی ابتدا وارد حساب شوید.' using errcode = '42501';
  end if;
  select p.role::text into v_role from public.ls_profiles p where p.id = v_uid;
  if v_role is null or v_role not in ('operations','admin','super_admin') then
    raise exception 'دسترسی داشبورد بین‌المللی برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  return v_role;
end $$;
revoke all on function public.ls_intl_actor_063() from public, anon, authenticated;

create or replace function public.ls_intl_overview_063(p_from date default null, p_to date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_intl_actor_063();
  v_today date := current_date;
  v_from date := coalesce(p_from, current_date - 89);
  v_to date := coalesce(p_to, current_date);
  v_start timestamptz;
  v_end timestamptz;
  v_open_stages constant text[] := array['new','contacted','qualified','proposal','negotiation'];
  v_leads jsonb;
  v_countries jsonb;
  v_orders jsonb;
  v_offers jsonb;
  v_trend jsonb;
  v_recent jsonb;
begin
  if v_from > v_to then
    raise exception 'بازهٔ داشبورد نامعتبر است.' using errcode = '22023';
  end if;
  if v_to > v_today then
    raise exception 'بازهٔ داشبورد نمی‌تواند از امروز جلوتر باشد.' using errcode = '22023';
  end if;
  if v_to - v_from > 365 then
    raise exception 'بازهٔ داشبورد حداکثر ۳۶۶ روز است.' using errcode = '22023';
  end if;
  v_start := v_from::timestamptz;
  v_end := (v_to + 1)::timestamptz;

  with base as (
    select public.ls_intl_country_norm_063(l.country) as norm,
           l.stage, l.score, l.budget
    from public.ls_crm_leads_060 l
    where l.created_at >= v_start and l.created_at < v_end
  )
  select jsonb_build_object(
    'total', count(*),
    'domestic', count(*) filter (where norm = 'ایران'),
    'international', count(*) filter (where norm <> 'ایران'),
    'countries', count(distinct norm) filter (where norm <> 'ایران'),
    'open', count(*) filter (where norm <> 'ایران' and stage = any (v_open_stages)),
    'won', count(*) filter (where norm <> 'ایران' and stage = 'won'),
    'lost', count(*) filter (where norm <> 'ایران' and stage = 'lost'),
    'avg_score', coalesce(round(avg(score) filter (where norm <> 'ایران'), 1), 0),
    'open_budget', coalesce(sum(budget) filter (where norm <> 'ایران' and stage = any (v_open_stages)), 0),
    'won_budget', coalesce(sum(budget) filter (where norm <> 'ایران' and stage = 'won'), 0)
  ) into v_leads
  from base;

  with base as (
    select public.ls_intl_country_norm_063(l.country) as norm,
           l.stage, l.score, l.budget
    from public.ls_crm_leads_060 l
    where l.created_at >= v_start and l.created_at < v_end
      and public.ls_intl_country_norm_063(l.country) <> 'ایران'
  ), agg as (
    select norm as country,
           count(*) as leads,
           count(*) filter (where stage = any (v_open_stages)) as open,
           count(*) filter (where stage = 'won') as won,
           count(*) filter (where stage = 'lost') as lost,
           coalesce(round(avg(score), 1), 0) as avg_score,
           coalesce(sum(budget), 0) as budget
    from base
    group by norm
  )
  select coalesce(jsonb_agg(to_jsonb(a) order by a.leads desc, a.country), '[]'::jsonb)
  into v_countries
  from (select * from agg order by leads desc, country limit 20) a;

  with ord as (
    select coalesce(nullif(trim(currency), ''), 'نامشخص') as currency,
           count(*) as count,
           coalesce(sum(total_amount), 0) as amount
    from public.ls_orders
    where created_at >= v_start and created_at < v_end
    group by 1
  )
  select jsonb_build_object(
    'total', coalesce(sum(o.count), 0),
    'currencies', count(*),
    'rows', coalesce(jsonb_agg(to_jsonb(o) order by o.count desc, o.currency), '[]'::jsonb)
  ) into v_orders
  from ord o;

  with offr as (
    select coalesce(nullif(trim(currency), ''), 'نامشخص') as currency,
           count(*) as count,
           coalesce(sum(total_amount), 0) as amount
    from public.ls_quote_offers
    where created_at >= v_start and created_at < v_end
    group by 1
  )
  select jsonb_build_object(
    'total', coalesce(sum(o.count), 0),
    'currencies', count(*),
    'rows', coalesce(jsonb_agg(to_jsonb(o) order by o.count desc, o.currency), '[]'::jsonb)
  ) into v_offers
  from offr o;

  with months as (
    select generate_series(
      date_trunc('month', v_to::timestamptz) - interval '11 months',
      date_trunc('month', v_to::timestamptz),
      interval '1 month'
    ) as m
  ), lead_months as (
    select date_trunc('month', l.created_at) as m,
           public.ls_intl_country_norm_063(l.country) as norm
    from public.ls_crm_leads_060 l
    where l.created_at >= date_trunc('month', v_to::timestamptz) - interval '11 months'
      and l.created_at < date_trunc('month', v_to::timestamptz) + interval '1 month'
  ), order_months as (
    select date_trunc('month', o.created_at) as m
    from public.ls_orders o
    where o.created_at >= date_trunc('month', v_to::timestamptz) - interval '11 months'
      and o.created_at < date_trunc('month', v_to::timestamptz) + interval '1 month'
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'month', to_char(mo.m, 'YYYY-MM'),
    'intl_leads', (select count(*) from lead_months lm where lm.m = mo.m and lm.norm <> 'ایران'),
    'domestic_leads', (select count(*) from lead_months lm where lm.m = mo.m and lm.norm = 'ایران'),
    'orders', (select count(*) from order_months om where om.m = mo.m)
  ) order by mo.m), '[]'::jsonb)
  into v_trend
  from months mo;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
  into v_recent
  from (
    select l.id,
           l.full_name,
           public.ls_intl_country_norm_063(l.country) as country,
           l.city,
           l.stage,
           l.score,
           l.created_at
    from public.ls_crm_leads_060 l
    where l.created_at >= v_start and l.created_at < v_end
      and public.ls_intl_country_norm_063(l.country) <> 'ایران'
    order by l.created_at desc
    limit 12
  ) r;

  return jsonb_build_object(
    'role', v_role,
    'from', v_from,
    'to', v_to,
    'today', v_today,
    'leads', v_leads,
    'countries', v_countries,
    'orders', v_orders,
    'offers', v_offers,
    'trend', v_trend,
    'recent_leads', v_recent,
    'meta', jsonb_build_object(
      'scope', 'crm_leads_country + orders_currency + quote_offer_currency',
      'currency_conversion', false,
      'map', false,
      'note', 'ارقام هر ارز جداگانه گزارش می‌شوند؛ تبدیل ارز و نقشهٔ جغرافیایی در این نسخه فعال نیست.'
    )
  );
end $$;
revoke all on function public.ls_intl_overview_063(date, date) from public, anon, authenticated;
grant execute on function public.ls_intl_overview_063(date, date) to authenticated, service_role;

insert into public.ls_module_registry_050
  (key, title, route, permission, flag_key, phase, status, sort_order, icon, parent, description)
values
  ('bi.global','داشبورد بین‌المللی','intl',
   array['operations','admin','super_admin'],null,6,'live',48,'globe',null,
   'نمای بین‌المللی سرنخ‌ها بر پایهٔ کشور، ارز سفارش‌ها و پیشنهادها و روند ۱۲ ماهه، بدون تبدیل ارز و بدون دادهٔ ساختگی')
on conflict (key) do update set
  title = excluded.title,
  route = excluded.route,
  permission = excluded.permission,
  flag_key = excluded.flag_key,
  phase = excluded.phase,
  status = excluded.status,
  sort_order = excluded.sort_order,
  icon = excluded.icon,
  parent = excluded.parent,
  description = excluded.description,
  updated_at = now();

commit;
