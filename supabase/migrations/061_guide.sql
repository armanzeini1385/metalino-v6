-- 061_guide.sql — بخش ۷ مستر: آموزش، راهنمای شروع، مسیر آموزش نقش‌ها و ربات راهنما
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_guide_steps_061 (
  id uuid primary key default gen_random_uuid(),
  step_key text not null unique check (step_key ~ '^[a-z][a-z0-9_]{2,40}$'),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  body text not null check (char_length(btrim(body)) between 10 and 2000),
  route text check (route is null or route ~ '^[a-zA-Z][a-zA-Z0-9]{1,40}$'),
  action_label text check (action_label is null or char_length(btrim(action_label)) between 2 and 40),
  role_scope text not null default 'all'
    check (role_scope in ('all','customer','vendor','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin')),
  sort_order integer not null default 100 check (sort_order between 0 and 999),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ls_guide_steps_061_scope_idx on public.ls_guide_steps_061 (role_scope, sort_order) where active;

create table if not exists public.ls_guide_progress_061 (
  user_id uuid not null references public.ls_profiles(id) on delete cascade,
  step_id uuid not null references public.ls_guide_steps_061(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, step_id)
);

create index if not exists ls_guide_progress_061_step_idx on public.ls_guide_progress_061 (step_id);

create table if not exists public.ls_guide_state_061 (
  user_id uuid primary key references public.ls_profiles(id) on delete cascade,
  dismissed_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.ls_guide_faq_061 (
  id uuid primary key default gen_random_uuid(),
  question text not null unique check (char_length(btrim(question)) between 4 and 200),
  answer text not null check (char_length(btrim(answer)) between 5 and 2000),
  keywords text[] not null default '{}' check (cardinality(keywords) <= 12),
  role_scope text not null default 'all'
    check (role_scope in ('all','customer','vendor','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin')),
  sort_order integer not null default 100 check (sort_order between 0 and 999),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ls_guide_faq_061_scope_idx on public.ls_guide_faq_061 (role_scope, sort_order) where active;

alter table public.ls_guide_steps_061 enable row level security;
alter table public.ls_guide_progress_061 enable row level security;
alter table public.ls_guide_state_061 enable row level security;
alter table public.ls_guide_faq_061 enable row level security;

revoke all on public.ls_guide_steps_061 from public, anon, authenticated;
revoke all on public.ls_guide_progress_061 from public, anon, authenticated;
revoke all on public.ls_guide_state_061 from public, anon, authenticated;
revoke all on public.ls_guide_faq_061 from public, anon, authenticated;

-- helpers --------------------------------------------------------------------

create or replace function public.ls_guide_actor_061()
returns jsonb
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
    raise exception 'برای استفاده از راهنما ابتدا وارد حساب شوید.' using errcode = '42501';
  end if;
  select p.role::text into v_role from public.ls_profiles p where p.id = v_uid;
  if v_role is null then
    raise exception 'پروفایل کاربری یافت نشد؛ دوباره وارد شوید.' using errcode = '42501';
  end if;
  return jsonb_build_object('uid', v_uid, 'role', v_role);
end;
$$;

create or replace function public.ls_guide_scopes_061(p_role text)
returns text[]
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case
    when p_role in ('vendor_owner', 'vendor_staff') then array['all', 'vendor', p_role]
    else array['all', p_role]
  end
$$;

-- learner RPCs ---------------------------------------------------------------

create or replace function public.ls_guide_overview_061()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor jsonb := public.ls_guide_actor_061();
  v_uid uuid := (v_actor ->> 'uid')::uuid;
  v_scopes text[] := public.ls_guide_scopes_061(v_actor ->> 'role');
  v_out jsonb;
begin
  with scoped as (
    select s.id, s.step_key, s.title, s.body, s.route, s.action_label, s.sort_order, pr.completed_at
    from public.ls_guide_steps_061 s
    left join public.ls_guide_progress_061 pr on pr.step_id = s.id and pr.user_id = v_uid
    where s.active and s.role_scope = any (v_scopes)
  )
  select jsonb_build_object(
    'role', v_actor ->> 'role',
    'steps', coalesce(jsonb_agg(jsonb_build_object(
      'id', id,
      'key', step_key,
      'title', title,
      'body', body,
      'route', route,
      'action_label', action_label,
      'sort_order', sort_order,
      'completed', completed_at is not null,
      'completed_at', completed_at
    ) order by sort_order, title), '[]'::jsonb),
    'total', count(*),
    'done', count(completed_at),
    'percent', case when count(*) = 0 then 0 else round(100.0 * count(completed_at) / count(*))::int end,
    'next_key', (
      select s2.step_key
      from public.ls_guide_steps_061 s2
      left join public.ls_guide_progress_061 pr2 on pr2.step_id = s2.id and pr2.user_id = v_uid
      where s2.active and s2.role_scope = any (v_scopes) and pr2.completed_at is null
      order by s2.sort_order, s2.title
      limit 1
    )
  ) into v_out
  from scoped;

  v_out := v_out || jsonb_build_object(
    'dismissed', exists (
      select 1 from public.ls_guide_state_061 st
      where st.user_id = v_uid and st.dismissed_at is not null
    ),
    'faq_suggestions', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'question', f.question, 'answer', f.answer) order by f.sort_order)
      from (
        select * from public.ls_guide_faq_061 f2
        where f2.active and f2.role_scope = any (v_scopes)
        order by f2.sort_order, f2.question
        limit 4
      ) f
    ), '[]'::jsonb)
  );
  return v_out;
end;
$$;

create or replace function public.ls_guide_complete_061(p_step_key text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor jsonb := public.ls_guide_actor_061();
  v_uid uuid := (v_actor ->> 'uid')::uuid;
  v_scopes text[] := public.ls_guide_scopes_061(v_actor ->> 'role');
  v_step public.ls_guide_steps_061;
  v_inserted int := 0;
  v_out jsonb;
begin
  select * into v_step
  from public.ls_guide_steps_061
  where step_key = lower(btrim(coalesce(p_step_key, ''))) and active;
  if not found then
    raise exception 'این مرحله یافت نشد یا غیرفعال است.' using errcode = 'P0002';
  end if;
  if not (v_step.role_scope = any (v_scopes)) then
    raise exception 'این مرحله برای نقش شما تعریف نشده است.' using errcode = '42501';
  end if;

  insert into public.ls_guide_progress_061 (user_id, step_id)
  values (v_uid, v_step.id)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
    values (v_uid, 'guide.step_completed', 'guide_step', v_step.id, jsonb_build_object('step_key', v_step.step_key));
  end if;

  select public.ls_guide_overview_061() into v_out;
  return v_out;
end;
$$;

create or replace function public.ls_guide_reset_061()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor jsonb := public.ls_guide_actor_061();
  v_uid uuid := (v_actor ->> 'uid')::uuid;
  v_removed int;
  v_out jsonb;
begin
  delete from public.ls_guide_progress_061 where user_id = v_uid;
  get diagnostics v_removed = row_count;
  delete from public.ls_guide_state_061 where user_id = v_uid;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'guide.reset', 'guide_progress', v_uid, jsonb_build_object('removed', v_removed));

  select public.ls_guide_overview_061() into v_out;
  return v_out;
end;
$$;

create or replace function public.ls_guide_dismiss_061(p_dismissed boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor jsonb := public.ls_guide_actor_061();
  v_uid uuid := (v_actor ->> 'uid')::uuid;
begin
  insert into public.ls_guide_state_061 (user_id, dismissed_at, updated_at)
  values (v_uid, case when p_dismissed then now() else null end, now())
  on conflict (user_id) do update
    set dismissed_at = excluded.dismissed_at, updated_at = now();

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'guide.dismissed', 'guide_state', v_uid, jsonb_build_object('dismissed', p_dismissed));

  return jsonb_build_object('dismissed', p_dismissed);
end;
$$;

create or replace function public.ls_guide_bot_ask_061(p_query text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor jsonb := public.ls_guide_actor_061();
  v_scopes text[] := public.ls_guide_scopes_061(v_actor ->> 'role');
  v_q text := btrim(coalesce(p_query, ''));
  v_faq jsonb;
  v_steps jsonb;
begin
  if char_length(v_q) < 2 or char_length(v_q) > 300 then
    raise exception 'پرسش باید بین ۲ تا ۳۰۰ نویسه باشد.' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', 'faq', 'question', question, 'answer', answer, 'route', null, 'score', score
  ) order by score desc, sort_order), '[]'::jsonb)
  into v_faq
  from (
    select f.*,
      (case when f.question ilike '%' || v_q || '%' then 10 else 0 end)
      + (select count(*) from unnest(f.keywords) k
         where k <> '' and (v_q ilike '%' || k || '%' or k ilike '%' || v_q || '%')) as score
    from public.ls_guide_faq_061 f
    where f.active and f.role_scope = any (v_scopes)
  ) f
  where score > 0
  limit 3;

  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', 'step', 'key', step_key, 'question', title, 'answer', body, 'route', route, 'score', score
  ) order by score desc, sort_order), '[]'::jsonb)
  into v_steps
  from (
    select s.*,
      (case when s.title ilike '%' || v_q || '%' then 5 else 0 end)
      + (case when s.body ilike '%' || v_q || '%' then 2 else 0 end) as score
    from public.ls_guide_steps_061 s
    where s.active and s.role_scope = any (v_scopes)
  ) s
  where score > 0
  limit 3;

  return jsonb_build_object(
    'query', v_q,
    'matches', coalesce(v_faq, '[]'::jsonb) || coalesce(v_steps, '[]'::jsonb),
    'suggestions', coalesce((
      select jsonb_agg(jsonb_build_object('question', f.question) order by f.sort_order)
      from (
        select * from public.ls_guide_faq_061 f2
        where f2.active and f2.role_scope = any (v_scopes)
        order by f2.sort_order, f2.question
        limit 3
      ) f
    ), '[]'::jsonb)
  );
end;
$$;

-- admin RPCs ----------------------------------------------------------------

create or replace function public.ls_guide_admin_overview_061()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor jsonb := public.ls_guide_actor_061();
begin
  if (v_actor ->> 'role') not in ('admin', 'super_admin') then
    raise exception 'این بخش فقط برای مدیران است.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'key', s.step_key, 'title', s.title, 'body', s.body,
        'route', s.route, 'action_label', s.action_label, 'role_scope', s.role_scope,
        'sort_order', s.sort_order, 'active', s.active,
        'completed_users', (select count(*) from public.ls_guide_progress_061 p where p.step_id = s.id)
      ) order by s.sort_order, s.title)
      from public.ls_guide_steps_061 s
    ), '[]'::jsonb),
    'faq', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'question', f.question, 'answer', f.answer,
        'keywords', f.keywords, 'role_scope', f.role_scope,
        'sort_order', f.sort_order, 'active', f.active
      ) order by f.sort_order, f.question)
      from public.ls_guide_faq_061 f
    ), '[]'::jsonb),
    'stats', jsonb_build_object(
      'learners', (select count(distinct user_id) from public.ls_guide_progress_061),
      'completions', (select count(*) from public.ls_guide_progress_061)
    )
  );
end;
$$;

create or replace function public.ls_guide_step_save_061(p_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor jsonb := public.ls_guide_actor_061();
  v_uid uuid := (v_actor ->> 'uid')::uuid;
  v_key text := lower(btrim(coalesce(p_payload ->> 'key', '')));
  v_title text := btrim(coalesce(p_payload ->> 'title', ''));
  v_body text := btrim(coalesce(p_payload ->> 'body', ''));
  v_route text := nullif(btrim(coalesce(p_payload ->> 'route', '')), '');
  v_action text := nullif(btrim(coalesce(p_payload ->> 'action_label', '')), '');
  v_scope text := coalesce(nullif(btrim(p_payload ->> 'role_scope'), ''), 'all');
  v_order int := coalesce((p_payload ->> 'sort_order')::int, 100);
  v_active boolean := coalesce((p_payload ->> 'active')::boolean, true);
  v_id uuid := p_id;
begin
  if (v_actor ->> 'role') not in ('admin', 'super_admin') then
    raise exception 'این بخش فقط برای مدیران است.' using errcode = '42501';
  end if;
  if v_key !~ '^[a-z][a-z0-9_]{2,40}$' then
    raise exception 'کلید مرحله نامعتبر است؛ حروف انگلیسی کوچک، عدد و زیرخط.' using errcode = '22023';
  end if;
  if char_length(v_title) not between 3 and 120 then
    raise exception 'عنوان مرحله باید بین ۳ تا ۱۲۰ نویسه باشد.' using errcode = '22023';
  end if;
  if char_length(v_body) not between 10 and 2000 then
    raise exception 'متن مرحله باید بین ۱۰ تا ۲۰۰۰ نویسه باشد.' using errcode = '22023';
  end if;
  if v_route is not null and v_route !~ '^[a-zA-Z][a-zA-Z0-9]{1,40}$' then
    raise exception 'نشانی مقصد مرحله نامعتبر است.' using errcode = '22023';
  end if;
  if v_action is not null and char_length(v_action) not between 2 and 40 then
    raise exception 'برچسب دکمه باید بین ۲ تا ۴۰ نویسه باشد.' using errcode = '22023';
  end if;
  if v_scope not in ('all','customer','vendor','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin') then
    raise exception 'دامنه نقش مرحله نامعتبر است.' using errcode = '22023';
  end if;
  if v_order not between 0 and 999 then
    raise exception 'ترتیب نمایش باید بین ۰ تا ۹۹۹ باشد.' using errcode = '22023';
  end if;

  if exists (select 1 from public.ls_guide_steps_061 s where s.step_key = v_key and (v_id is null or s.id <> v_id)) then
    raise exception 'کلید مرحله تکراری است.' using errcode = '23505';
  end if;

  if v_id is null then
    insert into public.ls_guide_steps_061 (step_key, title, body, route, action_label, role_scope, sort_order, active)
    values (v_key, v_title, v_body, v_route, v_action, v_scope, v_order, v_active)
    returning id into v_id;
  else
    update public.ls_guide_steps_061
       set step_key = v_key, title = v_title, body = v_body, route = v_route,
           action_label = v_action, role_scope = v_scope, sort_order = v_order,
           active = v_active, updated_at = now()
     where id = v_id;
    if not found then
      raise exception 'مرحله مورد نظر یافت نشد.' using errcode = 'P0002';
    end if;
  end if;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'guide.step_saved', 'guide_step', v_id, jsonb_build_object('step_key', v_key, 'active', v_active));

  return jsonb_build_object('id', v_id, 'key', v_key);
end;
$$;

create or replace function public.ls_guide_faq_save_061(p_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor jsonb := public.ls_guide_actor_061();
  v_uid uuid := (v_actor ->> 'uid')::uuid;
  v_question text := btrim(coalesce(p_payload ->> 'question', ''));
  v_answer text := btrim(coalesce(p_payload ->> 'answer', ''));
  v_keywords text[] := coalesce(array(
    select btrim(k) from jsonb_array_elements_text(coalesce(p_payload -> 'keywords', '[]'::jsonb)) k where btrim(k) <> ''
  ), '{}');
  v_scope text := coalesce(nullif(btrim(p_payload ->> 'role_scope'), ''), 'all');
  v_order int := coalesce((p_payload ->> 'sort_order')::int, 100);
  v_active boolean := coalesce((p_payload ->> 'active')::boolean, true);
  v_id uuid := p_id;
begin
  if (v_actor ->> 'role') not in ('admin', 'super_admin') then
    raise exception 'این بخش فقط برای مدیران است.' using errcode = '42501';
  end if;
  if char_length(v_question) not between 4 and 200 then
    raise exception 'پرسش باید بین ۴ تا ۲۰۰ نویسه باشد.' using errcode = '22023';
  end if;
  if char_length(v_answer) not between 5 and 2000 then
    raise exception 'پاسخ باید بین ۵ تا ۲۰۰۰ نویسه باشد.' using errcode = '22023';
  end if;
  if cardinality(v_keywords) > 12 or exists (select 1 from unnest(v_keywords) k where char_length(k) > 40) then
    raise exception 'حداکثر ۱۲ کلیدواژه و هر کدام تا ۴۰ نویسه مجاز است.' using errcode = '22023';
  end if;
  if v_scope not in ('all','customer','vendor','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin') then
    raise exception 'دامنه نقش پرسش نامعتبر است.' using errcode = '22023';
  end if;
  if v_order not between 0 and 999 then
    raise exception 'ترتیب نمایش باید بین ۰ تا ۹۹۹ باشد.' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.ls_guide_faq_061 (question, answer, keywords, role_scope, sort_order, active)
    values (v_question, v_answer, v_keywords, v_scope, v_order, v_active)
    returning id into v_id;
  else
    update public.ls_guide_faq_061
       set question = v_question, answer = v_answer, keywords = v_keywords,
           role_scope = v_scope, sort_order = v_order, active = v_active, updated_at = now()
     where id = v_id;
    if not found then
      raise exception 'پرسش مورد نظر یافت نشد.' using errcode = 'P0002';
    end if;
  end if;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'guide.faq_saved', 'guide_faq', v_id, jsonb_build_object('role_scope', v_scope, 'active', v_active));

  return jsonb_build_object('id', v_id);
end;
$$;

-- seed content ---------------------------------------------------------------

insert into public.ls_guide_steps_061 (step_key, title, body, route, action_label, role_scope, sort_order) values
  ('profile', 'پروفایل خود را کامل کنید', 'نام، شماره تماس و شهر خود را ثبت کنید تا پیشنهادها و پیگیری‌ها دقیق‌تر شوند.', 'settings', 'تکمیل پروفایل', 'all', 10),
  ('market_price', 'بازار و قیمت روز را ببینید', 'در تابلو بازار، قیمت‌های ثبت‌شده و محصولات فعال فروشندگان را مقایسه کنید.', 'market', 'تابلو بازار', 'all', 20),
  ('first_rfq', 'اولین استعلام قیمت را ثبت کنید', 'محصول، مقدار و محل تحویل را مشخص کنید؛ پیشنهاد فروشندگان تأییدشده کنار هم نمایش داده می‌شود.', 'rfq', 'ثبت استعلام', 'all', 30),
  ('transport', 'هزینه حمل را برآورد کنید', 'برای محموله، مبدأ، مقصد و وزن را وارد کنید و برآورد حمل را ببینید.', 'logistics', 'برآورد حمل', 'all', 40),
  ('ask_bot', 'از ربات راهنما بپرسید', 'هر جا سؤالی داشتید، ربات راهنما را باز کنید؛ پاسخ از میان همین مراحل و پرسش‌های متداول داده می‌شود.', 'guide', 'پرسش از ربات', 'all', 50),
  ('crm_profile', 'پروفایل خرید و همکاری را تکمیل کنید', 'نوع فعالیت، حجم خرید و محصولات موردنیاز شما برای پیشنهاد دقیق‌تر و پیگیری تیم فروش ثبت می‌شود.', 'crmform', 'تکمیل پروفایل خرید', 'customer', 60),
  ('orders_track', 'سفارش و تحویل را پیگیری کنید', 'وضعیت سفارش، حمل و تحویل را از صفحه سفارش‌ها دنبال کنید.', 'orders', 'سفارش‌های من', 'customer', 70),
  ('docs_credit', 'مدارک و امتیاز اعتباری', 'مدارک لازم را بارگذاری کنید و امتیاز اعتباری خود را ببینید.', 'documents', 'مدارک', 'customer', 80),
  ('vendor_apply', 'درخواست فروشندگی را تکمیل کنید', 'اطلاعات فروشگاه را ثبت کنید؛ پس از تأیید مدیر، پنل فروشنده فعال می‌شود.', 'vendorOnboarding', 'درخواست فروشندگی', 'vendor', 60),
  ('vendor_products', 'محصول و موجودی ثبت کنید', 'محصولات، قیمت و موجودی فروشگاه را به‌روز نگه دارید تا در بازار نمایش داده شود.', 'inventory', 'مدیریت کالا', 'vendor', 70),
  ('vendor_settle', 'تسویه و مالی فروشگاه', 'وضعیت تسویه‌ها و مطالبات فروشگاه را از بخش مالی فروشگاه ببینید.', 'vendorFinance', 'مالی فروشگاه', 'vendor', 80),
  ('ops_queue', 'صف عملیات سفارش', 'سفارش‌های منتظر اقدام و گردش وضعیت را از مرکز عملیات پیگیری کنید.', 'operations', 'مرکز عملیات', 'operations', 60),
  ('ops_crm', 'سرنخ‌های مشتریان', 'سرنخ‌های جدید، پیگیری‌های امروز و تماس‌های ثبت‌شده را در CRM ببینید.', 'crm', 'مدیریت مشتریان', 'operations', 70),
  ('support_crm', 'پیگیری مشتریان', 'سرنخ‌ها و تاریخچه تماس مشتریان را برای پاسخ دقیق‌تر مرور کنید.', 'crm', 'مدیریت مشتریان', 'support', 60),
  ('support_ops', 'وضعیت سفارش‌ها', 'برای پاسخ به مشتری، وضعیت واقعی سفارش را از مرکز عملیات ببینید.', 'operations', 'مرکز عملیات', 'support', 70),
  ('qc_queue', 'کارهای کنترل کیفیت', 'سفارش‌های نیازمند کنترل کیفی و نتیجه بازرسی را در مرکز عملیات ببینید.', 'operations', 'مرکز عملیات', 'qc', 60),
  ('admin_crm', 'سرنخ‌ها و قیف فروش', 'قیف فروش، تماس‌ها و امتیاز سرنخ‌ها را در CRM مدیریت کنید.', 'crm', 'مدیریت مشتریان', 'admin', 60),
  ('admin_finance', 'مالی و تسویه', 'پرداخت‌ها، تسویه و استرداد را در بخش مدیریت مالی بررسی کنید.', 'finance', 'مدیریت مالی', 'admin', 70),
  ('admin_users', 'کاربران و فروشندگان', 'نقش کاربران و وضعیت فروشندگان را مدیریت کنید.', 'users', 'کاربران', 'admin', 80),
  ('control_tour', 'تور مرکز کنترل', 'وضعیت ماژول‌ها، پرچم‌های فعال‌سازی و ظاهر سازمانی را از مرکز کنترل ببینید.', 'control', 'مرکز کنترل', 'super_admin', 5),
  ('sa_crm', 'سرنخ‌ها و قیف فروش', 'قیف فروش و عملکرد تیم را در CRM بررسی کنید.', 'crm', 'مدیریت مشتریان', 'super_admin', 60),
  ('sa_finance', 'مالی و تسویه', 'پرداخت‌ها و تسویه‌ها را در مدیریت مالی ببینید.', 'finance', 'مدیریت مالی', 'super_admin', 70),
  ('sa_users', 'کاربران و فروشندگان', 'نقش‌ها و دسترسی کاربران را مدیریت کنید.', 'users', 'کاربران', 'super_admin', 80)
on conflict (step_key) do nothing;

insert into public.ls_guide_faq_061 (question, answer, keywords, role_scope, sort_order) values
  ('چطور اولین استعلام قیمت را ثبت کنم؟', 'از صفحه استعلام قیمت، محصول و مقدار را وارد کنید و محل تحویل را مشخص کنید. پس از ثبت، پیشنهاد فروشندگان تأییدشده در همان صفحه نمایش داده می‌شود.', array['استعلام','قیمت','rfq','درخواست'], 'all', 10),
  ('تفاوت استعلام قیمت و سفارش چیست؟', 'استعلام برای دریافت پیشنهاد قیمت است و تعهد خرید ایجاد نمی‌کند. سفارش پس از انتخاب پیشنهاد و طی مراحل پرداخت و تأیید ثبت می‌شود.', array['استعلام','سفارش','تفاوت','خرید'], 'all', 20),
  ('سفارشم را چطور پیگیری کنم؟', 'از صفحه سفارش‌ها، سفارش موردنظر را باز کنید؛ وضعیت پردازش، حمل و تحویل در همان صفحه قابل مشاهده است.', array['پیگیری','سفارش','وضعیت','تحویل'], 'all', 30),
  ('هزینه حمل چگونه محاسبه می‌شود؟', 'در صفحه حمل و باربری، مبدأ، مقصد و مشخصات محموله را وارد کنید. برآورد بر اساس همین اطلاعات نمایش داده می‌شود و نرخ نهایی پس از تأیید باربری ثبت می‌شود.', array['حمل','باربری','هزینه','کرایه'], 'all', 40),
  ('مدارک و امتیاز اعتباری کجاست؟', 'مدارک را از صفحه مدارک بارگذاری کنید. امتیاز اعتباری بر اساس اطلاعات و مدارک تأییدشده محاسبه و در صفحه امتیاز اعتباری نمایش داده می‌شود.', array['مدارک','اعتبار','امتیاز','بارگذاری'], 'all', 50),
  ('چطور فروشنده شوم؟', 'از صفحه درخواست فروشندگی اطلاعات فروشگاه را ثبت کنید. پس از بررسی و تأیید مدیر سیستم، دسترسی پنل فروشنده فعال می‌شود.', array['فروشنده','فروشندگی','ثبت‌نام','همکاری'], 'all', 60),
  ('قیمت‌های بازار از کجا می‌آید؟', 'قیمت‌ها از پیشنهادها و قیمت‌های ثبت‌شده فروشندگان تأییدشده در سامانه خوانده می‌شود؛ اگر قیمت معتبری ثبت نشده باشد، به‌جای عدد ساختگی پیام نبود قیمت نمایش داده می‌شود.', array['قیمت','بازار','منبع','اعتبار'], 'all', 70),
  ('چطور محصول جدید ثبت کنم؟', 'از بخش محصولات و موجودی پنل فروشنده، محصول جدید را با نام، مشخصات، قیمت و موجودی ثبت کنید. محصول پس از ذخیره در بازار نمایش داده می‌شود.', array['محصول','ثبت','موجودی','فروشنده'], 'vendor', 80),
  ('تسویه فروشنده چگونه انجام می‌شود؟', 'وضعیت تسویه‌ها در بخش مالی فروشگاه نمایش داده می‌شود. تأیید نهایی پرداخت فقط توسط مدیر مالی و بر اساس سوابق ثبت‌شده انجام می‌شود.', array['تسویه','مالی','پرداخت','فروشنده'], 'vendor', 90),
  ('سرنخ جدید از کجا می‌آید؟', 'سرنخ‌ها از فرم پروفایل خرید و همکاری، تماس‌ها و ثبت‌نام‌ها ساخته می‌شوند و در صفحه مدیریت مشتریان با امتیاز و مرحله قیف فروش نمایش داده می‌شوند.', array['سرنخ','crm','مشتری','تماس'], 'admin', 100),
  ('پرچم‌های فعال‌سازی ماژول‌ها کجاست؟', 'در مرکز کنترل سازمانی، وضعیت هر ماژول و امکان فعال یا غیرفعال کردن آن برای نقش‌ها و درصد مشخص وجود دارد و هر تغییر در گزارش رویدادها ثبت می‌شود.', array['مرکز کنترل','پرچم','ماژول','فعال‌سازی'], 'super_admin', 110)
on conflict (question) do nothing;

insert into public.ls_module_registry_050
  (key, title, route, permission, flag_key, phase, status, sort_order, icon, parent, description)
values
  ('core.guide', 'راهنما و آموزش', 'guide', array['customer','vendor_owner','vendor_staff','operations','support','qc','admin','super_admin'], null, 1, 'live', 15, 'compass', null, 'راهنمای شروع نقش‌ها، پیشرفت آموزش و ربات پاسخ‌گو')
on conflict (key) do update
  set title = excluded.title, route = excluded.route, permission = excluded.permission,
      status = excluded.status, sort_order = excluded.sort_order, description = excluded.description,
      updated_at = now();

-- privileges ----------------------------------------------------------------

revoke all on function public.ls_guide_actor_061() from public, anon, authenticated;
revoke all on function public.ls_guide_scopes_061(text) from public, anon, authenticated;

revoke all on function public.ls_guide_overview_061() from public, anon;
revoke all on function public.ls_guide_complete_061(text) from public, anon;
revoke all on function public.ls_guide_reset_061() from public, anon;
revoke all on function public.ls_guide_dismiss_061(boolean) from public, anon;
revoke all on function public.ls_guide_bot_ask_061(text) from public, anon;
revoke all on function public.ls_guide_admin_overview_061() from public, anon;
revoke all on function public.ls_guide_step_save_061(uuid, jsonb) from public, anon;
revoke all on function public.ls_guide_faq_save_061(uuid, jsonb) from public, anon;

grant execute on function public.ls_guide_overview_061() to authenticated;
grant execute on function public.ls_guide_complete_061(text) to authenticated;
grant execute on function public.ls_guide_reset_061() to authenticated;
grant execute on function public.ls_guide_dismiss_061(boolean) to authenticated;
grant execute on function public.ls_guide_bot_ask_061(text) to authenticated;
grant execute on function public.ls_guide_admin_overview_061() to authenticated;
grant execute on function public.ls_guide_step_save_061(uuid, jsonb) to authenticated;
grant execute on function public.ls_guide_faq_save_061(uuid, jsonb) to authenticated;

commit;
