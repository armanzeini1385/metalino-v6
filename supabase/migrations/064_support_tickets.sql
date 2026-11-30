-- 064: support ticketing desk with SLA (master section 19).
-- Impact: additive only. Reuses the existing ls_tickets / ls_ticket_messages
-- tables; no table, column, index or policy is altered. Adds 3 helper functions,
-- 11 RPCs and updates the existing registry row support.ticketing to live.
-- Every write is role-checked server-side, validated, and audited.
-- SLA is derived at read time from priority + timestamps (no stored SLA state).
-- Rollback: 064_support_tickets_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

-- ---------------------------------------------------------------- helpers

create or replace function public.ls_ticket_actor_064()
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
    raise exception 'برای استفاده از تیکت پشتیبانی ابتدا وارد حساب شوید.' using errcode = '42501';
  end if;
  select p.role::text into v_role from public.ls_profiles p where p.id = v_uid;
  if v_role is null or v_role not in ('support', 'operations', 'admin', 'super_admin') then
    raise exception 'دسترسی میز پشتیبانی برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  return v_role;
end $$;
revoke all on function public.ls_ticket_actor_064() from public, anon, authenticated;

create or replace function public.ls_ticket_user_064()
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
    raise exception 'برای استفاده از تیکت پشتیبانی ابتدا وارد حساب شوید.' using errcode = '42501';
  end if;
  select p.role::text into v_role from public.ls_profiles p where p.id = v_uid;
  if v_role is null then
    raise exception 'پروفایل کاربری پیدا نشد.' using errcode = '42501';
  end if;
  return v_role;
end $$;
revoke all on function public.ls_ticket_user_064() from public, anon, authenticated;

create or replace function public.ls_ticket_sla_064(
  p_priority smallint,
  p_created timestamptz,
  p_first timestamptz,
  p_resolved timestamptz,
  p_now timestamptz default now()
)
returns jsonb
language sql
stable
set search_path = pg_catalog, pg_temp
as $$
  with cfg as (
    select
      case p_priority when 1 then 4 when 3 then 72 else 24 end as first_hours,
      case p_priority when 1 then 24 when 3 then 168 else 72 end as resolution_hours
  ), base as (
    select
      first_hours,
      resolution_hours,
      p_created + first_hours * interval '1 hour' as first_due,
      p_created + resolution_hours * interval '1 hour' as resolution_due
    from cfg
  )
  select jsonb_build_object(
    'priority', p_priority,
    'first_hours', first_hours,
    'resolution_hours', resolution_hours,
    'first_due_at', first_due,
    'resolution_due_at', resolution_due,
    'first_overdue', (p_resolved is null and p_first is null and p_now > first_due),
    'resolution_overdue', (p_resolved is null and p_now > resolution_due),
    'state', case
      when p_resolved is not null then case when p_resolved > resolution_due then 'done_late' else 'done' end
      when p_first is null and p_now > first_due then 'overdue'
      when p_now > resolution_due then 'overdue'
      when (p_first is null and first_due - p_now <= interval '4 hours')
        or (resolution_due - p_now <= interval '4 hours') then 'due_soon'
      else 'pending'
    end
  )
  from base
$$;
revoke all on function public.ls_ticket_sla_064(smallint, timestamptz, timestamptz, timestamptz, timestamptz) from public, anon, authenticated;

-- ------------------------------------------------------- staff console reads

create or replace function public.ls_tickets_overview_064(
  p_status text default null,
  p_category text default null,
  p_priority smallint default null,
  p_scope text default 'all',
  p_search text default null,
  p_limit int default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_ticket_actor_064();
  v_uid uuid := auth.uid();
  v_limit int := greatest(5, least(coalesce(p_limit, 50), 100));
  v_search text := nullif(trim(coalesce(p_search, '')), '');
  v_scope text := coalesce(nullif(trim(coalesce(p_scope, '')), ''), 'all');
begin
  if p_status is not null and p_status not in ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed') then
    raise exception 'وضعیت تیکت نامعتبر است.';
  end if;
  if p_category is not null and p_category not in ('general', 'order', 'shipping', 'payment', 'quality', 'account') then
    raise exception 'دستهٔ تیکت نامعتبر است.';
  end if;
  if p_priority is not null and p_priority not between 1 and 3 then
    raise exception 'اولویت تیکت نامعتبر است.';
  end if;
  if v_scope not in ('all', 'mine', 'unassigned') then
    raise exception 'دامنهٔ تیکت نامعتبر است.';
  end if;
  if v_search is not null and char_length(v_search) > 80 then
    raise exception 'عبارت جست‌وجو حداکثر ۸۰ نویسه است.';
  end if;

  return jsonb_build_object(
    'role', v_role,
    'now', now(),
    'filters', jsonb_build_object('status', p_status, 'category', p_category, 'priority', p_priority, 'scope', v_scope, 'search', v_search),
    'sla_policy', (
      select jsonb_agg(jsonb_build_object('priority', x.p, 'first_hours', x.f, 'resolution_hours', x.r) order by x.p)
      from (values (1, 4, 24), (2, 24, 72), (3, 72, 168)) as x(p, f, r)
    ),
    'staff', (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', coalesce(nullif(trim(p.full_name), ''), 'کارشناس'), 'role', p.role::text) order by p.full_name), '[]')
      from public.ls_profiles p
      where p.role::text in ('support', 'operations', 'admin', 'super_admin')
    ),
    'stats', (
      select jsonb_build_object(
        'total', count(*),
        'open', count(*) filter (where s.status = 'open'),
        'in_progress', count(*) filter (where s.status = 'in_progress'),
        'waiting_customer', count(*) filter (where s.status = 'waiting_customer'),
        'resolved', count(*) filter (where s.status = 'resolved'),
        'closed', count(*) filter (where s.status = 'closed'),
        'unassigned', count(*) filter (where s.assigned_to is null and s.status in ('open', 'in_progress')),
        'overdue', count(*) filter (where s.status in ('open', 'in_progress', 'waiting_customer') and s.sla->>'state' = 'overdue'),
        'due_soon', count(*) filter (where s.sla->>'state' = 'due_soon'),
        'resolved_on_time', count(*) filter (where s.sla->>'state' = 'done'),
        'resolved_late', count(*) filter (where s.sla->>'state' = 'done_late'),
        'avg_first_response_minutes', coalesce(round(avg(extract(epoch from (s.first_response_at - s.created_at)) / 60)), 0),
        'avg_resolution_minutes', coalesce(round(avg(extract(epoch from (s.resolved_at - s.created_at)) / 60)), 0)
      )
      from (
        select t.*, public.ls_ticket_sla_064(t.priority, t.created_at, t.first_response_at, t.resolved_at, now()) as sla
        from public.ls_tickets t
      ) s
    ),
    'total', (
      select count(*)
      from public.ls_tickets t
      left join public.ls_profiles c on c.id = t.customer_id
      where (p_status is null or t.status = p_status)
        and (p_category is null or t.category = p_category)
        and (p_priority is null or t.priority = p_priority)
        and (v_scope = 'all'
          or (v_scope = 'mine' and t.assigned_to = v_uid)
          or (v_scope = 'unassigned' and t.assigned_to is null))
        and (v_search is null
          or t.subject ilike '%' || v_search || '%'
          or t.ticket_number ilike '%' || v_search || '%'
          or coalesce(c.full_name, '') ilike '%' || v_search || '%')
    ),
    'rows', (
      select coalesce(jsonb_agg(to_jsonb(r) - 'status_rank' order by r.status_rank, r.priority, r.created_at desc), '[]')
      from (
        select
          t.id,
          t.ticket_number,
          t.subject,
          t.category,
          t.priority,
          t.status,
          t.customer_id,
          coalesce(nullif(trim(c.full_name), ''), 'مشتری') as customer_name,
          c.phone as customer_phone,
          t.assigned_to,
          nullif(trim(a.full_name), '') as assigned_name,
          t.order_id,
          t.created_at,
          t.updated_at,
          t.first_response_at,
          t.resolved_at,
          (select count(*) from public.ls_ticket_messages m where m.ticket_id = t.id) as message_count,
          (select max(m.created_at) from public.ls_ticket_messages m where m.ticket_id = t.id) as last_message_at,
          public.ls_ticket_sla_064(t.priority, t.created_at, t.first_response_at, t.resolved_at, now()) as sla,
          case t.status when 'open' then 1 when 'in_progress' then 2 when 'waiting_customer' then 3 when 'resolved' then 4 else 5 end as status_rank
        from public.ls_tickets t
        left join public.ls_profiles c on c.id = t.customer_id
        left join public.ls_profiles a on a.id = t.assigned_to
        where (p_status is null or t.status = p_status)
          and (p_category is null or t.category = p_category)
          and (p_priority is null or t.priority = p_priority)
          and (v_scope = 'all'
            or (v_scope = 'mine' and t.assigned_to = v_uid)
            or (v_scope = 'unassigned' and t.assigned_to is null))
          and (v_search is null
            or t.subject ilike '%' || v_search || '%'
            or t.ticket_number ilike '%' || v_search || '%'
            or coalesce(c.full_name, '') ilike '%' || v_search || '%')
        order by status_rank, t.priority, t.created_at desc
        limit v_limit
      ) r
    )
  );
end $$;
revoke all on function public.ls_tickets_overview_064(text, text, smallint, text, text, int) from public, anon, authenticated;
grant execute on function public.ls_tickets_overview_064(text, text, smallint, text, text, int) to authenticated, service_role;

create or replace function public.ls_tickets_detail_064(p_ticket uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_ticket_actor_064();
  t public.ls_tickets%rowtype;
begin
  select * into t from public.ls_tickets where id = p_ticket;
  if not found then
    raise exception 'تیکت پیدا نشد.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'role', v_role,
    'ticket', jsonb_build_object(
      'id', t.id,
      'ticket_number', t.ticket_number,
      'subject', t.subject,
      'category', t.category,
      'priority', t.priority,
      'status', t.status,
      'order_id', t.order_id,
      'created_at', t.created_at,
      'updated_at', t.updated_at,
      'first_response_at', t.first_response_at,
      'resolved_at', t.resolved_at
    ),
    'customer', (
      select jsonb_build_object('id', p.id, 'name', coalesce(nullif(trim(p.full_name), ''), 'مشتری'), 'phone', p.phone, 'role', p.role::text)
      from public.ls_profiles p where p.id = t.customer_id
    ),
    'assignee', (
      select jsonb_build_object('id', p.id, 'name', coalesce(nullif(trim(p.full_name), ''), 'کارشناس'), 'role', p.role::text)
      from public.ls_profiles p where p.id = t.assigned_to
    ),
    'sla', public.ls_ticket_sla_064(t.priority, t.created_at, t.first_response_at, t.resolved_at, now()),
    'messages', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id,
        'body', m.body,
        'is_internal', m.is_internal,
        'created_at', m.created_at,
        'author_id', m.author_id,
        'author_name', coalesce(nullif(trim(p.full_name), ''), 'سیستم'),
        'author_role', coalesce(p.role::text, 'system'),
        'is_staff', coalesce(p.role::text in ('support', 'operations', 'admin', 'super_admin'), false)
      ) order by m.created_at), '[]')
      from public.ls_ticket_messages m
      left join public.ls_profiles p on p.id = m.author_id
      where m.ticket_id = t.id
    )
  );
end $$;
revoke all on function public.ls_tickets_detail_064(uuid) from public, anon, authenticated;
grant execute on function public.ls_tickets_detail_064(uuid) to authenticated, service_role;

-- ------------------------------------------------------------ staff writes

create or replace function public.ls_tickets_reply_064(p_ticket uuid, p_body text, p_internal boolean default false)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_ticket_actor_064();
  v_uid uuid := auth.uid();
  v_internal boolean := coalesce(p_internal, false);
  v_body text := trim(coalesce(p_body, ''));
  t public.ls_tickets%rowtype;
  v_mid uuid;
begin
  if char_length(v_body) < 1 or char_length(v_body) > 8000 then
    raise exception 'متن پاسخ باید بین ۱ تا ۸۰۰۰ نویسه باشد.';
  end if;
  select * into t from public.ls_tickets where id = p_ticket for update;
  if not found then
    raise exception 'تیکت پیدا نشد.' using errcode = 'P0002';
  end if;
  if t.status in ('resolved', 'closed') then
    raise exception 'تیکت بسته است؛ ابتدا وضعیت آن را باز کنید.';
  end if;
  insert into public.ls_ticket_messages (ticket_id, author_id, body, is_internal)
  values (t.id, v_uid, v_body, v_internal)
  returning id into v_mid;
  update public.ls_tickets set
    first_response_at = case when not v_internal then coalesce(first_response_at, now()) else first_response_at end,
    status = case when not v_internal then 'waiting_customer' else status end,
    updated_at = now()
  where id = t.id;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'ticket.staff_replied', 'ticket', t.id,
    jsonb_build_object('ticket_number', t.ticket_number, 'internal', v_internal, 'role', v_role));
  return v_mid;
end $$;
revoke all on function public.ls_tickets_reply_064(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.ls_tickets_reply_064(uuid, text, boolean) to authenticated, service_role;

create or replace function public.ls_tickets_assign_064(p_ticket uuid, p_assignee uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_ticket_actor_064();
  v_uid uuid := auth.uid();
  v_admin boolean := v_role in ('admin', 'super_admin');
  t public.ls_tickets%rowtype;
begin
  if p_assignee is not null and not exists (
    select 1 from public.ls_profiles p
    where p.id = p_assignee and p.role::text in ('support', 'operations', 'admin', 'super_admin')
  ) then
    raise exception 'کاربر انتخاب‌شده کارشناس پشتیبانی نیست.';
  end if;
  if not v_admin and p_assignee is distinct from v_uid then
    raise exception 'فقط مدیر می‌تواند تیکت را به کارشناس دیگر بسپارد یا تخصیص را بردارد.';
  end if;
  select * into t from public.ls_tickets where id = p_ticket for update;
  if not found then
    raise exception 'تیکت پیدا نشد.' using errcode = 'P0002';
  end if;
  if t.assigned_to is not distinct from p_assignee then
    return;
  end if;
  update public.ls_tickets set assigned_to = p_assignee, updated_at = now() where id = t.id;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'ticket.assigned', 'ticket', t.id,
    jsonb_build_object('ticket_number', t.ticket_number, 'from', t.assigned_to, 'to', p_assignee, 'role', v_role));
end $$;
revoke all on function public.ls_tickets_assign_064(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ls_tickets_assign_064(uuid, uuid) to authenticated, service_role;

create or replace function public.ls_tickets_status_064(p_ticket uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_ticket_actor_064();
  v_uid uuid := auth.uid();
  v_admin boolean := v_role in ('admin', 'super_admin');
  t public.ls_tickets%rowtype;
begin
  if p_status is null or p_status not in ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed') then
    raise exception 'وضعیت تیکت نامعتبر است.';
  end if;
  select * into t from public.ls_tickets where id = p_ticket for update;
  if not found then
    raise exception 'تیکت پیدا نشد.' using errcode = 'P0002';
  end if;
  if t.status = p_status then
    return;
  end if;
  if t.status = 'closed' and not v_admin then
    raise exception 'تیکت بسته‌شده فقط توسط مدیر باز می‌شود.';
  end if;
  if t.status = 'resolved' and p_status in ('open', 'in_progress') and not v_admin then
    raise exception 'بازگشایی تیکت حل‌شده فقط برای مدیر مجاز است.';
  end if;
  update public.ls_tickets set
    status = p_status,
    resolved_at = case when p_status in ('resolved', 'closed') then coalesce(resolved_at, now()) else null end,
    updated_at = now()
  where id = t.id;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'ticket.status_changed', 'ticket', t.id,
    jsonb_build_object('ticket_number', t.ticket_number, 'from', t.status, 'to', p_status, 'role', v_role));
end $$;
revoke all on function public.ls_tickets_status_064(uuid, text) from public, anon, authenticated;
grant execute on function public.ls_tickets_status_064(uuid, text) to authenticated, service_role;

create or replace function public.ls_tickets_triage_064(p_ticket uuid, p_priority smallint, p_category text default null)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_ticket_actor_064();
  v_uid uuid := auth.uid();
  t public.ls_tickets%rowtype;
begin
  if p_priority is null or p_priority not between 1 and 3 then
    raise exception 'اولویت تیکت نامعتبر است.';
  end if;
  if p_category is not null and p_category not in ('general', 'order', 'shipping', 'payment', 'quality', 'account') then
    raise exception 'دستهٔ تیکت نامعتبر است.';
  end if;
  select * into t from public.ls_tickets where id = p_ticket for update;
  if not found then
    raise exception 'تیکت پیدا نشد.' using errcode = 'P0002';
  end if;
  update public.ls_tickets set
    priority = p_priority,
    category = coalesce(p_category, category),
    updated_at = now()
  where id = t.id;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'ticket.triaged', 'ticket', t.id,
    jsonb_build_object('ticket_number', t.ticket_number,
      'priority_from', t.priority, 'priority_to', p_priority,
      'category_from', t.category, 'category_to', coalesce(p_category, t.category), 'role', v_role));
end $$;
revoke all on function public.ls_tickets_triage_064(uuid, smallint, text) from public, anon, authenticated;
grant execute on function public.ls_tickets_triage_064(uuid, smallint, text) to authenticated, service_role;

-- --------------------------------------------------------- customer portal

create or replace function public.ls_ticket_create_064(
  p_subject text,
  p_body text,
  p_category text default 'general',
  p_order uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_ticket_user_064();
  v_uid uuid := auth.uid();
  v_subject text := trim(coalesce(p_subject, ''));
  v_body text := trim(coalesce(p_body, ''));
  v_category text := coalesce(nullif(trim(coalesce(p_category, '')), ''), 'general');
  v_num text;
  v_id uuid;
begin
  if char_length(v_subject) < 3 or char_length(v_subject) > 200 then
    raise exception 'موضوع تیکت باید بین ۳ تا ۲۰۰ نویسه باشد.';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 8000 then
    raise exception 'متن تیکت باید بین ۱ تا ۸۰۰۰ نویسه باشد.';
  end if;
  if v_category not in ('general', 'order', 'shipping', 'payment', 'quality', 'account') then
    raise exception 'دستهٔ تیکت نامعتبر است.';
  end if;
  if p_order is not null and not exists (
    select 1 from public.ls_orders o where o.id = p_order and o.customer_id = v_uid
  ) then
    raise exception 'سفارش انتخاب‌شده متعلق به شما نیست.';
  end if;
  v_num := 'SY-T-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  insert into public.ls_tickets (ticket_number, customer_id, order_id, subject, category, priority, status)
  values (v_num, v_uid, p_order, v_subject, v_category, 2, 'open')
  returning id into v_id;
  insert into public.ls_ticket_messages (ticket_id, author_id, body, is_internal)
  values (v_id, v_uid, v_body, false);
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'ticket.created', 'ticket', v_id,
    jsonb_build_object('ticket_number', v_num, 'category', v_category, 'role', v_role, 'order_id', p_order));
  return jsonb_build_object('id', v_id, 'ticket_number', v_num);
end $$;
revoke all on function public.ls_ticket_create_064(text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.ls_ticket_create_064(text, text, text, uuid) to authenticated, service_role;

create or replace function public.ls_my_tickets_064()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_ticket_user_064();
  v_uid uuid := auth.uid();
begin
  return jsonb_build_object(
    'role', v_role,
    'tickets', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]')
      from (
        select
          t.id,
          t.ticket_number,
          t.subject,
          t.category,
          t.priority,
          t.status,
          t.order_id,
          t.created_at,
          t.updated_at,
          t.first_response_at,
          t.resolved_at,
          (select count(*) from public.ls_ticket_messages m where m.ticket_id = t.id and not m.is_internal) as message_count,
          (select max(m.created_at) from public.ls_ticket_messages m where m.ticket_id = t.id and not m.is_internal) as last_message_at,
          (select left(m.body, 140) from public.ls_ticket_messages m
            where m.ticket_id = t.id and not m.is_internal order by m.created_at desc limit 1) as last_body,
          public.ls_ticket_sla_064(t.priority, t.created_at, t.first_response_at, t.resolved_at, now()) as sla
        from public.ls_tickets t
        where t.customer_id = v_uid
        order by t.created_at desc
        limit 50
      ) r
    )
  );
end $$;
revoke all on function public.ls_my_tickets_064() from public, anon, authenticated;
grant execute on function public.ls_my_tickets_064() to authenticated, service_role;

create or replace function public.ls_my_ticket_detail_064(p_ticket uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_ticket_user_064();
  v_uid uuid := auth.uid();
  t public.ls_tickets%rowtype;
begin
  select * into t from public.ls_tickets where id = p_ticket and customer_id = v_uid;
  if not found then
    raise exception 'این تیکت متعلق به شما نیست.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'role', v_role,
    'ticket', jsonb_build_object(
      'id', t.id,
      'ticket_number', t.ticket_number,
      'subject', t.subject,
      'category', t.category,
      'priority', t.priority,
      'status', t.status,
      'order_id', t.order_id,
      'created_at', t.created_at,
      'updated_at', t.updated_at,
      'first_response_at', t.first_response_at,
      'resolved_at', t.resolved_at
    ),
    'sla', public.ls_ticket_sla_064(t.priority, t.created_at, t.first_response_at, t.resolved_at, now()),
    'messages', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id,
        'body', m.body,
        'created_at', m.created_at,
        'author_id', m.author_id,
        'author_name', coalesce(nullif(trim(p.full_name), ''), 'پشتیبانی'),
        'is_staff', coalesce(p.role::text in ('support', 'operations', 'admin', 'super_admin'), false)
      ) order by m.created_at), '[]')
      from public.ls_ticket_messages m
      left join public.ls_profiles p on p.id = m.author_id
      where m.ticket_id = t.id and not m.is_internal
    )
  );
end $$;
revoke all on function public.ls_my_ticket_detail_064(uuid) from public, anon, authenticated;
grant execute on function public.ls_my_ticket_detail_064(uuid) to authenticated, service_role;

create or replace function public.ls_my_ticket_reply_064(p_ticket uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text := public.ls_ticket_user_064();
  v_uid uuid := auth.uid();
  v_body text := trim(coalesce(p_body, ''));
  t public.ls_tickets%rowtype;
  v_mid uuid;
begin
  if char_length(v_body) < 1 or char_length(v_body) > 8000 then
    raise exception 'متن پاسخ باید بین ۱ تا ۸۰۰۰ نویسه باشد.';
  end if;
  select * into t from public.ls_tickets where id = p_ticket and customer_id = v_uid for update;
  if not found then
    raise exception 'این تیکت متعلق به شما نیست.' using errcode = 'P0002';
  end if;
  if t.status = 'closed' then
    raise exception 'تیکت بسته است و امکان پاسخ ندارد.';
  end if;
  insert into public.ls_ticket_messages (ticket_id, author_id, body, is_internal)
  values (t.id, v_uid, v_body, false)
  returning id into v_mid;
  update public.ls_tickets set status = 'open', updated_at = now() where id = t.id;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'ticket.customer_replied', 'ticket', t.id,
    jsonb_build_object('ticket_number', t.ticket_number, 'from', t.status, 'role', v_role));
  return v_mid;
end $$;
revoke all on function public.ls_my_ticket_reply_064(uuid, text) from public, anon, authenticated;
grant execute on function public.ls_my_ticket_reply_064(uuid, text) to authenticated, service_role;

-- --------------------------------------------------------------- registry

insert into public.ls_module_registry_050 (key, title, route, permission, flag_key, phase, status, sort_order, icon, parent, description)
values ('support.ticketing', 'تیکت پشتیبانی', 'tickets', array['customer', 'vendor_owner', 'operations', 'support', 'admin', 'super_admin'], null, 2, 'live', 160, 'life-buoy', null,
  'میز تیکت پشتیبانی با SLA پاسخ اولیه و حل، تخصیص کارشناس، پاسخ عمومی/داخلی، سابقهٔ کامل و پنل مشتری')
on conflict (key) do update set
  title = excluded.title,
  route = excluded.route,
  permission = excluded.permission,
  phase = excluded.phase,
  status = excluded.status,
  sort_order = excluded.sort_order,
  icon = excluded.icon,
  parent = excluded.parent,
  description = excluded.description,
  updated_at = now();

commit;
