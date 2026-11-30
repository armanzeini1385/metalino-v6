-- 062: daily reports + phone-call reports (master section 8).
-- Impact: additive only. Creates two RPC-only tables, seven RPCs and one registry
-- row (operations.reports). No existing table is altered.
-- Every write is role-checked server-side, audited, and validated; phone calls
-- linked to a CRM lead also append a CRM activity through the existing 060 RPC.
-- Rollback: 062_daily_reports_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_daily_reports_062 (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.ls_profiles(id) on delete cascade,
  report_date date not null default current_date,
  role_snapshot text not null,
  calls_made int not null default 0 check (calls_made between 0 and 500),
  calls_answered int not null default 0 check (calls_answered between 0 and 500),
  leads_touched int not null default 0 check (leads_touched between 0 and 500),
  orders_touched int not null default 0 check (orders_touched between 0 and 500),
  rfqs_handled int not null default 0 check (rfqs_handled between 0 and 500),
  issues text check (issues is null or char_length(issues) <= 2000),
  summary text not null check (char_length(trim(summary)) between 10 and 2000),
  plan_next text check (plan_next is null or char_length(plan_next) <= 2000),
  status text not null default 'draft' check (status in ('draft','submitted','reviewed')),
  submitted_at timestamptz,
  reviewed_by uuid references public.ls_profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) <= 1000),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (user_id, report_date),
  check (calls_answered <= calls_made)
);
create index if not exists ls_daily_reports_date_062 on public.ls_daily_reports_062 (report_date desc, user_id);

comment on table public.ls_daily_reports_062 is
  'One daily work report per staff member per day: call/order/RFQ counters, summary, plan, and manager review. RPC-only.';

create table if not exists public.ls_phone_reports_062 (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.ls_profiles(id) on delete cascade,
  lead_id uuid references public.ls_crm_leads_060(id) on delete set null,
  contact_name text check (contact_name is null or char_length(trim(contact_name)) between 2 and 120),
  phone text not null check (phone ~ '^\+?[0-9]{7,20}$'),
  direction text not null check (direction in ('in','out')),
  outcome text not null check (outcome in ('answered','no_answer','left_message','wrong_number','callback','interested','not_interested','done','open')),
  subject text not null check (char_length(trim(subject)) between 3 and 160),
  notes text check (notes is null or char_length(notes) <= 2000),
  duration_seconds int check (duration_seconds is null or duration_seconds between 0 and 7200),
  follow_up_at timestamptz,
  follow_up_done boolean not null default false,
  occurred_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists ls_phone_reports_user_062 on public.ls_phone_reports_062 (user_id, occurred_at desc);
create index if not exists ls_phone_reports_due_062 on public.ls_phone_reports_062 (follow_up_at) where follow_up_done = false and follow_up_at is not null;

comment on table public.ls_phone_reports_062 is
  'Structured phone-call report per staff member, optionally linked to a CRM lead (which also gets a 060 activity row). RPC-only.';

alter table public.ls_daily_reports_062 enable row level security;
alter table public.ls_phone_reports_062 enable row level security;
revoke all on public.ls_daily_reports_062 from public, anon, authenticated;
revoke all on public.ls_phone_reports_062 from public, anon, authenticated;

create or replace function public.ls_reports_actor_062()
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
    raise exception 'برای ثبت گزارش ابتدا وارد حساب شوید.' using errcode = '42501';
  end if;
  select p.role::text into v_role from public.ls_profiles p where p.id = v_uid;
  if v_role is null or v_role not in ('operations','support','qc','admin','super_admin') then
    raise exception 'دسترسی گزارش‌های روزانه برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  return v_role;
end $$;
revoke all on function public.ls_reports_actor_062() from public, anon, authenticated;

create or replace function public.ls_reports_phone_norm_062(p_value text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select nullif(
    regexp_replace(
      translate(coalesce(p_value, ''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'),
      '[\s\-()]', '', 'g'
    ),
    ''
  )
$$;
revoke all on function public.ls_reports_phone_norm_062(text) from public, anon, authenticated;

create or replace function public.ls_daily_report_save_062(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_reports_actor_062();
  v_uid uuid := auth.uid();
  v_date date := current_date;
  v_calls int;
  v_answered int;
  v_leads int;
  v_orders int;
  v_rfqs int;
  v_summary text;
  v_issues text;
  v_plan text;
  v_submit boolean := false;
  v_existing public.ls_daily_reports_062%rowtype;
  v_row public.ls_daily_reports_062%rowtype;
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'اطلاعات گزارش نامعتبر است.' using errcode = '22023';
  end if;

  if nullif(p_payload->>'report_date', '') is not null then
    if (p_payload->>'report_date') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'تاریخ گزارش نامعتبر است.' using errcode = '22023';
    end if;
    v_date := (p_payload->>'report_date')::date;
    if to_char(v_date, 'YYYY-MM-DD') <> (p_payload->>'report_date') then
      raise exception 'تاریخ گزارش نامعتبر است.' using errcode = '22023';
    end if;
  end if;
  if v_date > current_date then
    raise exception 'گزارش برای تاریخ آینده ثبت نمی‌شود.' using errcode = '22023';
  end if;
  if v_date < current_date - 14 then
    raise exception 'ثبت گزارش بیش از ۱۴ روز گذشته مجاز نیست.' using errcode = '22023';
  end if;

  if coalesce(p_payload->>'calls_made', '') !~ '^\d{1,3}$'
     or coalesce(p_payload->>'calls_answered', '') !~ '^\d{1,3}$'
     or coalesce(p_payload->>'leads_touched', '') !~ '^\d{1,3}$'
     or coalesce(p_payload->>'orders_touched', '') !~ '^\d{1,3}$'
     or coalesce(p_payload->>'rfqs_handled', '') !~ '^\d{1,3}$' then
    raise exception 'شمارنده‌های گزارش باید عدد صحیح بین ۰ تا ۵۰۰ باشند.' using errcode = '22023';
  end if;
  v_calls := (p_payload->>'calls_made')::int;
  v_answered := (p_payload->>'calls_answered')::int;
  v_leads := (p_payload->>'leads_touched')::int;
  v_orders := (p_payload->>'orders_touched')::int;
  v_rfqs := (p_payload->>'rfqs_handled')::int;
  if v_calls > 500 or v_answered > 500 or v_leads > 500 or v_orders > 500 or v_rfqs > 500 then
    raise exception 'شمارنده‌های گزارش باید عدد صحیح بین ۰ تا ۵۰۰ باشند.' using errcode = '22023';
  end if;
  if v_answered > v_calls then
    raise exception 'تماس‌های پاسخ‌داده‌شده نمی‌تواند از کل تماس‌ها بیشتر باشد.' using errcode = '22023';
  end if;

  v_summary := nullif(btrim(coalesce(p_payload->>'summary', '')), '');
  if v_summary is null or char_length(v_summary) < 10 or char_length(v_summary) > 2000 then
    raise exception 'خلاصهٔ گزارش باید بین ۱۰ تا ۲۰۰۰ نویسه باشد.' using errcode = '22023';
  end if;
  v_issues := nullif(btrim(coalesce(p_payload->>'issues', '')), '');
  v_plan := nullif(btrim(coalesce(p_payload->>'plan_next', '')), '');
  if v_issues is not null and char_length(v_issues) > 2000 then
    raise exception 'متن مشکلات حداکثر ۲۰۰۰ نویسه است.' using errcode = '22023';
  end if;
  if v_plan is not null and char_length(v_plan) > 2000 then
    raise exception 'متن برنامهٔ روز بعد حداکثر ۲۰۰۰ نویسه است.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payload->'submit') = 'boolean' then
    v_submit := (p_payload->>'submit')::boolean;
  end if;

  select * into v_existing
  from public.ls_daily_reports_062
  where user_id = v_uid and report_date = v_date
  for update;
  if found and v_existing.status = 'reviewed' then
    raise exception 'گزارش بازبینی‌شده قابل ویرایش نیست.' using errcode = '42501';
  end if;

  if found then
    update public.ls_daily_reports_062 set
      role_snapshot = v_role,
      calls_made = v_calls,
      calls_answered = v_answered,
      leads_touched = v_leads,
      orders_touched = v_orders,
      rfqs_handled = v_rfqs,
      issues = v_issues,
      summary = v_summary,
      plan_next = v_plan,
      status = case when v_submit then 'submitted' else 'draft' end,
      submitted_at = case when v_submit then clock_timestamp() else null end,
      updated_at = clock_timestamp()
    where id = v_existing.id
    returning * into v_row;
  else
    insert into public.ls_daily_reports_062
      (user_id, report_date, role_snapshot, calls_made, calls_answered, leads_touched,
       orders_touched, rfqs_handled, issues, summary, plan_next, status, submitted_at)
    values
      (v_uid, v_date, v_role, v_calls, v_answered, v_leads,
       v_orders, v_rfqs, v_issues, v_summary, v_plan,
       case when v_submit then 'submitted' else 'draft' end,
       case when v_submit then clock_timestamp() else null end)
    returning * into v_row;
  end if;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'daily_report.saved', 'daily_report', v_row.id, jsonb_build_object(
    'date', v_date,
    'status', v_row.status,
    'calls_made', v_calls,
    'calls_answered', v_answered,
    'role', v_role
  ));

  return jsonb_build_object(
    'id', v_row.id,
    'report_date', v_row.report_date,
    'status', v_row.status,
    'submitted_at', v_row.submitted_at,
    'updated_at', v_row.updated_at
  );
end $$;
revoke all on function public.ls_daily_report_save_062(jsonb) from public, anon;
grant execute on function public.ls_daily_report_save_062(jsonb) to authenticated, service_role;

create or replace function public.ls_daily_report_review_062(p_id uuid, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_reports_actor_062();
  v_uid uuid := auth.uid();
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_row public.ls_daily_reports_062%rowtype;
begin
  if v_role not in ('operations','admin','super_admin') then
    raise exception 'بازبینی گزارش فقط برای مدیر یا عملیات مجاز است.' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'شناسهٔ گزارش لازم است.' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 1000 then
    raise exception 'متن بازبینی حداکثر ۱۰۰۰ نویسه است.' using errcode = '22023';
  end if;
  select * into v_row from public.ls_daily_reports_062 where id = p_id for update;
  if not found then
    raise exception 'گزارش یافت نشد.' using errcode = 'P0002';
  end if;
  if v_row.user_id = v_uid then
    raise exception 'بازبینی گزارش خودتان مجاز نیست.' using errcode = '42501';
  end if;
  if v_row.status <> 'submitted' then
    raise exception 'فقط گزارش ارسال‌شده قابل بازبینی است.' using errcode = '22023';
  end if;
  update public.ls_daily_reports_062 set
    status = 'reviewed',
    reviewed_by = v_uid,
    reviewed_at = clock_timestamp(),
    review_note = v_note,
    updated_at = clock_timestamp()
  where id = p_id
  returning * into v_row;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'daily_report.reviewed', 'daily_report', p_id, jsonb_build_object(
    'report_date', v_row.report_date,
    'author_id', v_row.user_id,
    'reviewer_role', v_role,
    'has_note', v_note is not null
  ));

  return jsonb_build_object('id', v_row.id, 'status', v_row.status, 'reviewed_at', v_row.reviewed_at);
end $$;
revoke all on function public.ls_daily_report_review_062(uuid, text) from public, anon;
grant execute on function public.ls_daily_report_review_062(uuid, text) to authenticated, service_role;

create or replace function public.ls_phone_report_add_062(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_reports_actor_062();
  v_uid uuid := auth.uid();
  v_team boolean := v_role in ('operations','support','admin','super_admin');
  v_phone text;
  v_direction text;
  v_outcome text;
  v_subject text;
  v_contact text;
  v_notes text;
  v_duration int;
  v_lead uuid;
  v_occurred timestamptz := clock_timestamp();
  v_follow timestamptz;
  v_note_for_crm text;
  v_row public.ls_phone_reports_062%rowtype;
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'اطلاعات تماس نامعتبر است.' using errcode = '22023';
  end if;

  v_phone := public.ls_reports_phone_norm_062(p_payload->>'phone');
  if v_phone is null or v_phone !~ '^\+?[0-9]{7,20}$' then
    raise exception 'شمارهٔ تماس معتبر نیست.' using errcode = '22023';
  end if;
  v_direction := coalesce(nullif(p_payload->>'direction', ''), 'out');
  if v_direction not in ('in','out') then
    raise exception 'جهت تماس نامعتبر است.' using errcode = '22023';
  end if;
  v_outcome := coalesce(nullif(p_payload->>'outcome', ''), 'answered');
  if v_outcome not in ('answered','no_answer','left_message','wrong_number','callback','interested','not_interested','done','open') then
    raise exception 'نتیجهٔ تماس نامعتبر است.' using errcode = '22023';
  end if;
  v_subject := nullif(btrim(coalesce(p_payload->>'subject', '')), '');
  if v_subject is null or char_length(v_subject) < 3 or char_length(v_subject) > 160 then
    raise exception 'موضوع تماس باید بین ۳ تا ۱۶۰ نویسه باشد.' using errcode = '22023';
  end if;
  v_contact := nullif(btrim(coalesce(p_payload->>'contact_name', '')), '');
  if v_contact is not null and char_length(v_contact) < 2 then
    raise exception 'نام مخاطب باید حداقل ۲ نویسه باشد.' using errcode = '22023';
  end if;
  if v_contact is not null and char_length(v_contact) > 120 then
    raise exception 'نام مخاطب حداکثر ۱۲۰ نویسه است.' using errcode = '22023';
  end if;
  v_notes := nullif(btrim(coalesce(p_payload->>'notes', '')), '');
  if v_notes is not null and char_length(v_notes) > 2000 then
    raise exception 'یادداشت تماس حداکثر ۲۰۰۰ نویسه است.' using errcode = '22023';
  end if;

  if nullif(p_payload->>'duration_seconds', '') is not null then
    if (p_payload->>'duration_seconds') !~ '^\d{1,4}$' then
      raise exception 'مدت تماس باید عدد صحیح بین ۰ تا ۷۲۰۰ ثانیه باشد.' using errcode = '22023';
    end if;
    v_duration := (p_payload->>'duration_seconds')::int;
    if v_duration > 7200 then
      raise exception 'مدت تماس باید عدد صحیح بین ۰ تا ۷۲۰۰ ثانیه باشد.' using errcode = '22023';
    end if;
  end if;

  if nullif(p_payload->>'occurred_at', '') is not null then
    if (p_payload->>'occurred_at') !~ '^\d{4}-\d{2}-\d{2}' then
      raise exception 'زمان تماس نامعتبر است.' using errcode = '22023';
    end if;
    v_occurred := (p_payload->>'occurred_at')::timestamptz;
    if v_occurred > clock_timestamp() + interval '5 minutes' then
      raise exception 'زمان تماس نمی‌تواند در آینده باشد.' using errcode = '22023';
    end if;
    if v_occurred < clock_timestamp() - interval '30 days' then
      raise exception 'ثبت تماس بیش از ۳۰ روز گذشته مجاز نیست.' using errcode = '22023';
    end if;
  end if;

  if nullif(p_payload->>'follow_up_at', '') is not null then
    if (p_payload->>'follow_up_at') !~ '^\d{4}-\d{2}-\d{2}' then
      raise exception 'زمان پیگیری نامعتبر است.' using errcode = '22023';
    end if;
    v_follow := (p_payload->>'follow_up_at')::timestamptz;
    if v_follow < clock_timestamp() - interval '5 minutes' then
      raise exception 'زمان پیگیری باید در آینده باشد.' using errcode = '22023';
    end if;
    if v_follow > clock_timestamp() + interval '120 days' then
      raise exception 'زمان پیگیری حداکثر ۱۲۰ روز بعد است.' using errcode = '22023';
    end if;
  end if;

  if nullif(p_payload->>'lead_id', '') is not null then
    if (p_payload->>'lead_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'شناسهٔ سرنخ نامعتبر است.' using errcode = '22023';
    end if;
    v_lead := (p_payload->>'lead_id')::uuid;
    if not v_team then
      raise exception 'اتصال تماس به سرنخ فقط برای کارشناسان مجاز است.' using errcode = '42501';
    end if;
    if not exists (select 1 from public.ls_crm_leads_060 where id = v_lead) then
      raise exception 'سرنخ یافت نشد.' using errcode = 'P0002';
    end if;
  end if;

  insert into public.ls_phone_reports_062
    (user_id, lead_id, contact_name, phone, direction, outcome, subject, notes,
     duration_seconds, follow_up_at, occurred_at)
  values
    (v_uid, v_lead, v_contact, v_phone, v_direction, v_outcome, v_subject, v_notes,
     v_duration, v_follow, v_occurred)
  returning * into v_row;

  if v_lead is not null then
    v_note_for_crm := v_subject || case when v_notes is not null then ' — ' || v_notes else '' end;
    if char_length(v_note_for_crm) > 2000 then
      v_note_for_crm := left(v_note_for_crm, 2000);
    end if;
    perform public.ls_crm_lead_activity_add_060(
      v_lead,
      case when v_direction = 'in' then 'call_in' else 'call_out' end,
      v_outcome,
      v_note_for_crm,
      v_follow,
      v_occurred
    );
  end if;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'phone_report.created', 'phone_report', v_row.id, jsonb_build_object(
    'lead_id', v_lead,
    'direction', v_direction,
    'outcome', v_outcome,
    'follow_up_at', v_follow,
    'role', v_role
  ));

  return jsonb_build_object(
    'id', v_row.id,
    'lead_id', v_row.lead_id,
    'phone', v_row.phone,
    'direction', v_row.direction,
    'outcome', v_row.outcome,
    'follow_up_at', v_row.follow_up_at,
    'occurred_at', v_row.occurred_at
  );
end $$;
revoke all on function public.ls_phone_report_add_062(jsonb) from public, anon;
grant execute on function public.ls_phone_report_add_062(jsonb) to authenticated, service_role;

create or replace function public.ls_phone_followup_done_062(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_reports_actor_062();
  v_uid uuid := auth.uid();
  v_team boolean := v_role in ('operations','support','admin','super_admin');
  v_row public.ls_phone_reports_062%rowtype;
begin
  if p_id is null then
    raise exception 'شناسهٔ تماس لازم است.' using errcode = '22023';
  end if;
  select * into v_row from public.ls_phone_reports_062 where id = p_id for update;
  if not found or (v_row.user_id <> v_uid and not v_team) then
    raise exception 'تماس یافت نشد.' using errcode = 'P0002';
  end if;
  update public.ls_phone_reports_062
     set follow_up_done = true
   where id = p_id;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'phone_report.followup_done', 'phone_report', p_id, jsonb_build_object('author_id', v_row.user_id));
  return jsonb_build_object('id', p_id, 'follow_up_done', true);
end $$;
revoke all on function public.ls_phone_followup_done_062(uuid) from public, anon;
grant execute on function public.ls_phone_followup_done_062(uuid) to authenticated, service_role;

create or replace function public.ls_reports_overview_062(p_from date default null, p_to date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_reports_actor_062();
  v_uid uuid := auth.uid();
  v_team boolean := v_role in ('operations','support','admin','super_admin');
  v_from date := coalesce(p_from, current_date);
  v_to date := coalesce(p_to, v_from);
  v_today jsonb;
  v_reports jsonb;
  v_phone_stats jsonb;
  v_recent_phone jsonb;
  v_phone_totals jsonb;
  v_team_rows jsonb;
  v_followups jsonb;
  v_my_reports jsonb;
begin
  if v_to < v_from then
    raise exception 'بازهٔ گزارش نامعتبر است.' using errcode = '22023';
  end if;
  if v_to - v_from > 31 then
    raise exception 'بازهٔ گزارش حداکثر ۳۱ روز است.' using errcode = '22023';
  end if;
  if v_to > current_date then
    raise exception 'بازهٔ گزارش نمی‌تواند از امروز جلوتر باشد.' using errcode = '22023';
  end if;

  select to_jsonb(x) into v_today
  from (
    select d.id, d.report_date, d.calls_made, d.calls_answered, d.leads_touched,
           d.orders_touched, d.rfqs_handled, d.issues, d.summary, d.plan_next,
           d.status, d.submitted_at, d.reviewed_at, d.review_note, d.updated_at
    from public.ls_daily_reports_062 d
    where d.user_id = v_uid and d.report_date = current_date
  ) x;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.report_date desc, x.updated_at desc), '[]'::jsonb)
  into v_reports
  from (
    select d.id, d.user_id, p.full_name as author_name, d.role_snapshot as role,
           d.report_date, d.calls_made, d.calls_answered, d.leads_touched,
           d.orders_touched, d.rfqs_handled, d.issues, d.summary, d.plan_next,
           d.status, d.submitted_at, d.reviewed_at, d.review_note, d.updated_at
    from public.ls_daily_reports_062 d
    join public.ls_profiles p on p.id = d.user_id
    where d.report_date between v_from and v_to
      and (v_team or d.user_id = v_uid)
    order by d.report_date desc, d.updated_at desc
    limit 200
  ) x;

  select jsonb_build_object(
    'reports', count(*),
    'submitted', count(*) filter (where d.status in ('submitted','reviewed')),
    'reviewed', count(*) filter (where d.status = 'reviewed'),
    'calls_made', coalesce(sum(d.calls_made), 0),
    'calls_answered', coalesce(sum(d.calls_answered), 0),
    'leads_touched', coalesce(sum(d.leads_touched), 0),
    'orders_touched', coalesce(sum(d.orders_touched), 0),
    'rfqs_handled', coalesce(sum(d.rfqs_handled), 0)
  ) into v_phone_stats
  from public.ls_daily_reports_062 d
  where d.report_date between v_from and v_to
    and (v_team or d.user_id = v_uid);

  select coalesce(jsonb_agg(to_jsonb(x) order by x.occurred_at desc), '[]'::jsonb)
  into v_recent_phone
  from (
    select r.id, r.user_id, p.full_name as author_name, r.contact_name, r.phone,
           r.direction, r.outcome, r.subject, r.notes, r.duration_seconds,
           r.follow_up_at, r.follow_up_done, r.lead_id, r.occurred_at
    from public.ls_phone_reports_062 r
    join public.ls_profiles p on p.id = r.user_id
    where r.occurred_at::date between v_from and v_to
      and (v_team or r.user_id = v_uid)
    order by r.occurred_at desc
    limit 25
  ) x;

  select jsonb_build_object(
    'calls', count(*),
    'answered', count(*) filter (where r.outcome = 'answered'),
    'inbound', count(*) filter (where r.direction = 'in'),
    'outbound', count(*) filter (where r.direction = 'out'),
    'open_followups', count(*) filter (
      where r.follow_up_done = false and r.follow_up_at is not null
        and r.follow_up_at <= clock_timestamp() + interval '1 day')
  ) into v_phone_totals
  from public.ls_phone_reports_062 r
  where r.occurred_at::date between v_from and v_to
    and (v_team or r.user_id = v_uid);

  select coalesce(jsonb_agg(to_jsonb(x) order by x.calls desc, x.author_name), '[]'::jsonb)
  into v_team_rows
  from (
    select d.user_id, p.full_name as author_name, d.role_snapshot as role,
           count(*) as reports,
           coalesce(sum(d.calls_made), 0) as calls,
           coalesce(sum(d.calls_answered), 0) as answered,
           coalesce(sum(d.leads_touched), 0) as leads,
           coalesce(sum(d.orders_touched), 0) as orders,
           coalesce(sum(d.rfqs_handled), 0) as rfqs
    from public.ls_daily_reports_062 d
    join public.ls_profiles p on p.id = d.user_id
    where d.report_date between v_from and v_to
      and (v_team or d.user_id = v_uid)
    group by d.user_id, p.full_name, d.role_snapshot
    limit 50
  ) x;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.follow_up_at), '[]'::jsonb)
  into v_followups
  from (
    select r.id, r.contact_name, r.phone, r.outcome, r.follow_up_at,
           r.user_id, p.full_name as author_name
    from public.ls_phone_reports_062 r
    join public.ls_profiles p on p.id = r.user_id
    where r.follow_up_done = false
      and r.follow_up_at is not null
      and r.follow_up_at <= clock_timestamp() + interval '1 day'
      and (v_team or r.user_id = v_uid)
    order by r.follow_up_at
    limit 10
  ) x;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.report_date desc), '[]'::jsonb)
  into v_my_reports
  from (
    select d.id, d.report_date, d.status, d.calls_made, d.calls_answered,
           d.summary, d.updated_at
    from public.ls_daily_reports_062 d
    where d.user_id = v_uid
    order by d.report_date desc
    limit 7
  ) x;

  return jsonb_build_object(
    'role', v_role,
    'team', v_team,
    'can_review', v_role in ('operations','admin','super_admin'),
    'from', v_from,
    'to', v_to,
    'today', v_today,
    'reports', v_reports,
    'daily_stats', v_phone_stats,
    'phone_stats', v_phone_totals,
    'recent_phone', v_recent_phone,
    'team_rows', v_team_rows,
    'followups', v_followups,
    'my_reports', v_my_reports
  );
end $$;
revoke all on function public.ls_reports_overview_062(date, date) from public, anon;
grant execute on function public.ls_reports_overview_062(date, date) to authenticated, service_role;

insert into public.ls_module_registry_050
  (key, title, route, permission, flag_key, phase, status, sort_order, icon, parent, description)
values
  ('operations.reports','گزارش روزانه و تلفنی','reports',
   array['operations','support','qc','admin','super_admin'],null,2,'live',47,'clipboard-list',null,
   'ثبت گزارش پایان روز، گزارش تماس تلفنی و داشبورد تیمی با بازبینی مدیر')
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
  updated_at = clock_timestamp();

commit;
