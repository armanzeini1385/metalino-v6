-- 033: امتیاز اعتباری راهنما بر پایهٔ شواهد ثبت‌شده؛ بدون امتیاز پیش‌فرض
begin;

create table if not exists public.ls_credit_scores (
  user_id uuid primary key references public.ls_profiles(id) on delete cascade,
  score numeric(5,2) not null check (score >= 0 and score <= 100),
  level text not null check (level in ('excellent','very_good','good','moderate','fair','weak')),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  computed_at timestamptz not null default now()
);
create index if not exists ls_credit_scores_score_idx on public.ls_credit_scores(score desc,user_id);

alter table public.ls_credit_scores enable row level security;
revoke all on public.ls_credit_scores from public, anon, authenticated;
grant select on public.ls_credit_scores to authenticated;

drop policy if exists ls_credit_scores_select on public.ls_credit_scores;
create policy ls_credit_scores_select on public.ls_credit_scores for select to authenticated
  using (user_id = auth.uid() or public.ls_is_admin());

-- نوشتن فقط در تابع مجاز؛ امتیاز کاربر نمی‌تواند از مسیر جدول تغییر کند.
drop policy if exists ls_credit_scores_no_client_insert on public.ls_credit_scores;
create policy ls_credit_scores_no_client_insert on public.ls_credit_scores as restrictive
  for insert to authenticated with check (false);
drop policy if exists ls_credit_scores_no_client_update on public.ls_credit_scores;
create policy ls_credit_scores_no_client_update on public.ls_credit_scores as restrictive
  for update to authenticated using (false) with check (false);
drop policy if exists ls_credit_scores_no_client_delete on public.ls_credit_scores;
create policy ls_credit_scores_no_client_delete on public.ls_credit_scores as restrictive
  for delete to authenticated using (false);

create or replace function public.ls_credit_compute(p_user uuid)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_orders bigint := 0;
  v_delivered bigint := 0;
  v_cancelled bigint := 0;
  v_documents bigint := 0;
  v_approved_documents bigint := 0;
  v_payment_orders bigint := 0;
  v_refunded_payments bigint := 0;
  v_tenure_days integer := 0;
  v_payment_ratio numeric := 0;
  v_parts jsonb;
  v_score numeric(5,2);
  v_level text;
  v_result public.ls_credit_scores%rowtype;
begin
  if auth.uid() is null then
    raise exception 'برای محاسبهٔ امتیاز باید وارد حساب شوید';
  end if;
  if p_user is null or not exists (select 1 from public.ls_profiles where id = p_user) then
    raise exception 'حساب کاربری برای محاسبهٔ امتیاز پیدا نشد';
  end if;
  if p_user <> auth.uid() and not public.ls_is_admin() then
    raise exception 'فقط مدیر سامانه می‌تواند امتیاز حساب دیگر را محاسبه کند';
  end if;

  -- مایگریشن‌های ۰۲۶ و ۰۲۷ به این جداول وابسته‌اند؛ نبود منبع به معنی صفر واقعی نیست.
  if to_regclass('public.ls_payments') is null or to_regclass('public.ls_refunds') is null then
    raise exception 'منابع پرداخت و استرداد برای محاسبهٔ واقعی امتیاز در دسترس نیستند';
  end if;
  if not exists (
    select 1
    where (
      select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'ls_payments'
        and column_name in ('id','order_id','customer_id','amount','status')
    ) = 5
    and (
      select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'ls_refunds'
        and column_name in ('payment_id','status')
    ) = 2
  ) then
    raise exception 'ساختار جداول پرداخت و استرداد برای محاسبهٔ امتیاز ناسازگار است';
  end if;

  -- قفل مشترک محاسبات هم‌زمان یک کاربر را سریال می‌کند.
  perform pg_advisory_xact_lock(hashtextextended('ls_credit_compute:' || p_user::text, 0));
  perform 1 from public.ls_profiles where id = p_user for share;

  select count(*),
         count(*) filter (where status::text = 'delivered'),
         count(*) filter (where status::text = 'cancelled')
  into v_orders, v_delivered, v_cancelled
  from public.ls_orders
  where customer_id = p_user;

  select count(*), count(*) filter (where status = 'approved')
  into v_documents, v_approved_documents
  from public.ls_documents
  where owner_id = p_user;

  select greatest(0, (current_date - created_at::date))::integer
  into v_tenure_days
  from public.ls_profiles
  where id = p_user;

  -- پوشش پرداخت به‌صورت میانگین نسبی هر سفارش است؛ مبالغ ارزهای مختلف جمع نمی‌شوند.
  execute $payments$
    select count(*), coalesce(avg(least(1.0, greatest(0.0, coalesce(p.paid,0) / o.total_amount))),0)
    from public.ls_orders o
    left join (
      select p.order_id, sum(p.amount) as paid
      from public.ls_payments p
      where p.status::text = 'confirmed'
      group by p.order_id
    ) p on p.order_id = o.id
    where o.customer_id = $1
      and o.total_amount is not null
      and o.total_amount > 0
      and o.total_amount < 'Infinity'::numeric
  $payments$
  into v_payment_orders, v_payment_ratio
  using p_user;

  execute $refunds$
    select count(distinct r.payment_id)
    from public.ls_refunds r
    join public.ls_payments p on p.id = r.payment_id
    where p.customer_id = $1
      and r.status::text <> 'rejected'
  $refunds$
  into v_refunded_payments
  using p_user;

  v_parts := jsonb_build_object(
    'payments', round(30 * v_payment_ratio, 2),
    'completed', case when v_orders = 0 then 0 else round(30 * v_delivered::numeric / v_orders, 2) end,
    'cancel_refund', case when v_orders = 0 then 0 else round(20 * greatest(0, 1 - least(1, (v_cancelled + v_refunded_payments)::numeric / v_orders)), 2) end,
    'documents', case when v_documents = 0 then 0 else round(10 * v_approved_documents::numeric / v_documents, 2) end,
    'tenure', round(10 * least(1, v_tenure_days::numeric / 365), 2)
  );
  v_score := least(100.00, greatest(0.00, round(
    (v_parts->>'payments')::numeric + (v_parts->>'completed')::numeric +
    (v_parts->>'cancel_refund')::numeric + (v_parts->>'documents')::numeric +
    (v_parts->>'tenure')::numeric, 2
  )));
  v_level := case
    when v_score >= 80 then 'excellent'
    when v_score >= 65 then 'very_good'
    when v_score >= 50 then 'good'
    when v_score >= 35 then 'moderate'
    when v_score >= 20 then 'fair'
    else 'weak'
  end;

  insert into public.ls_credit_scores(user_id,score,level,details,computed_at)
  values (
    p_user, v_score, v_level,
    jsonb_build_object(
      'advisory', true,
      'formula_version', 1,
      'weights', jsonb_build_object('payments',30,'completed',30,'cancel_refund',20,'documents',10,'tenure',10),
      'parts', v_parts,
      'evidence', jsonb_build_object(
        'orders', v_orders,
        'delivered_orders', v_delivered,
        'cancelled_orders', v_cancelled,
        'orders_with_positive_total', v_payment_orders,
        'confirmed_payment_coverage_ratio', round(v_payment_ratio, 6),
        'refunded_payments', v_refunded_payments,
        'documents', v_documents,
        'approved_documents', v_approved_documents,
        'tenure_days', v_tenure_days
      ),
      'notes', jsonb_build_array(
        'وزن‌ها: پرداخت ۳۰، تکمیل سفارش ۳۰، کمبود لغو و مرجوعی ۲۰، مدارک تأییدشده ۱۰، مدت عضویت ۱۰',
        'نبود سابقه، امتیاز مثبت برای آن جزء ایجاد نمی‌کند؛ مدت عضویت تا ۳۶۵ روز به‌صورت خطی محاسبه می‌شود',
        'این امتیاز راهنماست و اعتبار خرید، سقف اعتبار یا تعهد مالی ایجاد نمی‌کند'
      )
    ),
    now()
  )
  on conflict(user_id) do update set
    score = excluded.score,
    level = excluded.level,
    details = excluded.details,
    computed_at = excluded.computed_at
  returning * into v_result;

  return to_jsonb(v_result);
end
$$;

revoke all on function public.ls_credit_compute(uuid) from public, anon, authenticated;
grant execute on function public.ls_credit_compute(uuid) to authenticated;

commit;
