-- 046: additive specialist workspaces. Global roles and finance/fulfillment
-- authorization remain unchanged; every grant and workspace mutation is audited.
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_workspaces_046 (
  code text primary key check (code in ('business','accounting','credit','procurement','catalog','logistics','support','content_seo')),
  title text not null,
  description text not null,
  sort_order smallint not null unique
);

insert into public.ls_workspaces_046(code,title,description,sort_order) values
  ('business','مدیریت کسب‌وکار','نمای سفارش‌ها و صف کار تحلیلی و مدیریتی',10),
  ('accounting','حسابداری','نمای پرداخت، استرداد و تسویه بدون اختیار تأیید مالی',20),
  ('credit','اعتبار','نمای امتیازهای راهنمای ثبت‌شده و پیگیری اعتبار',30),
  ('procurement','تدارکات','نمای استعلام‌ها و پیشنهادهای ثبت‌شده',40),
  ('catalog','کاتالوگ','نمای وضعیت کالاها و پیگیری تکمیل کاتالوگ',50),
  ('logistics','لجستیک','نمای ارسال‌ها بدون اختیار تغییر وضعیت سفارش',60),
  ('support','پشتیبانی','نمای یادداشت‌های داخلی سفارش و صف پیگیری',70),
  ('content_seo','محتوا و سئو','گردش محتوای فارسی، عربی و ترکیبی با بازبینی انسانی',80)
on conflict (code) do update set
  title = excluded.title,
  description = excluded.description,
  sort_order = excluded.sort_order;

create table if not exists public.ls_workspace_grants_046 (
  user_id uuid not null references public.ls_profiles(id) on delete cascade,
  workspace text not null references public.ls_workspaces_046(code) on delete restrict,
  capability text not null check (capability in ('view','operate','approve')),
  expires_at timestamptz,
  granted_by uuid not null references public.ls_profiles(id) on delete restrict,
  granted_at timestamptz not null default clock_timestamp(),
  revoked_by uuid references public.ls_profiles(id) on delete restrict,
  revoked_at timestamptz,
  note text check (note is null or length(note) <= 500),
  primary key (user_id, workspace),
  constraint ls_workspace_grants_expiry_046 check (expires_at is null or expires_at > granted_at),
  constraint ls_workspace_grants_revocation_046 check (
    (revoked_at is null and revoked_by is null)
    or (revoked_at is not null and revoked_by is not null)
  )
);
create index if not exists ls_workspace_grants_active_046
  on public.ls_workspace_grants_046(workspace, user_id)
  where revoked_at is null;

create table if not exists public.ls_workspace_tasks_046 (
  id uuid primary key default gen_random_uuid(),
  workspace text not null references public.ls_workspaces_046(code) on delete restrict,
  title text not null check (char_length(btrim(title)) between 3 and 200),
  description text not null default '' check (length(description) <= 4000),
  status text not null default 'open' check (status in ('open','in_progress','blocked','done')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  created_by uuid not null references public.ls_profiles(id) on delete restrict,
  assigned_to uuid references public.ls_profiles(id) on delete set null,
  due_at timestamptz,
  related_type text not null default 'none' check (related_type in ('none','order','quote','payment','refund','settlement','product','shipment','content')),
  related_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint ls_workspace_tasks_relation_046 check (
    (related_type = 'none' and related_id is null)
    or (related_type <> 'none' and related_id is not null)
  )
);
create index if not exists ls_workspace_tasks_queue_046
  on public.ls_workspace_tasks_046(workspace, status, priority desc, created_at desc, id desc);

create table if not exists public.ls_workspace_content_046 (
  id uuid primary key default gen_random_uuid(),
  workspace text not null default 'content_seo' references public.ls_workspaces_046(code) on delete restrict check (workspace = 'content_seo'),
  locale text not null check (locale in ('fa','ar','tr')),
  source_locale text not null check (source_locale in ('fa','ar','tr')),
  content_type text not null check (content_type in ('page','product','seo_meta','blog')),
  title text not null check (char_length(btrim(title)) between 3 and 200),
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and length(slug) <= 160),
  body text not null check (char_length(btrim(body)) between 20 and 20000),
  seo_title text check (seo_title is null or char_length(btrim(seo_title)) between 3 and 160),
  seo_description text check (seo_description is null or char_length(btrim(seo_description)) between 10 and 320),
  status text not null default 'draft' check (status in ('draft','in_review','approved','published')),
  translation_reviewed boolean not null default false,
  review_note text check (review_note is null or char_length(btrim(review_note)) between 5 and 2000),
  created_by uuid not null references public.ls_profiles(id) on delete restrict,
  updated_by uuid not null references public.ls_profiles(id) on delete restrict,
  reviewed_by uuid references public.ls_profiles(id) on delete set null,
  reviewed_at timestamptz,
  published_by uuid references public.ls_profiles(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (workspace, locale, slug),
  constraint ls_workspace_content_review_046 check (
    status not in ('approved','published')
    or (reviewed_by is not null and reviewed_at is not null and char_length(btrim(review_note)) between 5 and 2000)
  ),
  constraint ls_workspace_content_publication_046 check (
    status <> 'published'
    or (published_by is not null and published_at is not null and reviewed_by is not null and reviewed_at is not null)
  )
);
create index if not exists ls_workspace_content_queue_046
  on public.ls_workspace_content_046(status, locale, updated_at desc, id desc);

create or replace function public.ls_touch_updated_at_046()
returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  new.updated_at = clock_timestamp();
  return new;
end;
$$;
revoke all on function public.ls_touch_updated_at_046() from public, anon, authenticated;

drop trigger if exists trg_ls_workspace_tasks_updated_046 on public.ls_workspace_tasks_046;
create trigger trg_ls_workspace_tasks_updated_046
before update on public.ls_workspace_tasks_046
for each row execute function public.ls_touch_updated_at_046();
drop trigger if exists trg_ls_workspace_content_updated_046 on public.ls_workspace_content_046;
create trigger trg_ls_workspace_content_updated_046
before update on public.ls_workspace_content_046
for each row execute function public.ls_touch_updated_at_046();

alter table public.ls_workspaces_046 enable row level security;
alter table public.ls_workspace_grants_046 enable row level security;
alter table public.ls_workspace_tasks_046 enable row level security;
alter table public.ls_workspace_content_046 enable row level security;
revoke all on public.ls_workspaces_046, public.ls_workspace_grants_046,
  public.ls_workspace_tasks_046, public.ls_workspace_content_046
  from public, anon, authenticated;
grant select on public.ls_workspaces_046, public.ls_workspace_grants_046,
  public.ls_workspace_tasks_046, public.ls_workspace_content_046
  to authenticated;

create or replace function public.ls_workspace_can_046(
  p_user uuid,
  p_workspace text,
  p_capability text
)
returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select p_user is not null
    and p_capability in ('view','operate','approve')
    and (
      exists (select 1 from public.ls_profiles p where p.id = p_user and p.role = 'admin')
      or exists (
        select 1
        from public.ls_workspace_grants_046 g
        where g.user_id = p_user
          and g.workspace = p_workspace
          and g.revoked_at is null
          and (g.expires_at is null or g.expires_at > clock_timestamp())
          and case g.capability
            when 'view' then 1
            when 'operate' then 2
            when 'approve' then 3
            else 0
          end >= case p_capability
            when 'view' then 1
            when 'operate' then 2
            when 'approve' then 3
          end
      )
    );
$$;
revoke all on function public.ls_workspace_can_046(uuid, text, text) from public, anon, authenticated;
grant execute on function public.ls_workspace_can_046(uuid, text, text) to authenticated;

drop policy if exists ls_workspaces_read_046 on public.ls_workspaces_046;
create policy ls_workspaces_read_046 on public.ls_workspaces_046
for select to authenticated using (true);
drop policy if exists ls_workspace_grants_read_046 on public.ls_workspace_grants_046;
create policy ls_workspace_grants_read_046 on public.ls_workspace_grants_046
for select to authenticated using (user_id = auth.uid() or public.ls_is_admin());
drop policy if exists ls_workspace_tasks_read_046 on public.ls_workspace_tasks_046;
create policy ls_workspace_tasks_read_046 on public.ls_workspace_tasks_046
for select to authenticated using (public.ls_workspace_can_046(auth.uid(), workspace, 'view'));
drop policy if exists ls_workspace_content_read_046 on public.ls_workspace_content_046;
create policy ls_workspace_content_read_046 on public.ls_workspace_content_046
for select to authenticated using (public.ls_workspace_can_046(auth.uid(), workspace, 'view'));

create or replace function public.ls_my_workspaces_046()
returns table(code text, title text, description text, capability text, expires_at timestamptz, sort_order smallint)
language sql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select w.code, w.title, w.description, 'approve'::text, null::timestamptz, w.sort_order
  from public.ls_workspaces_046 w
  where auth.uid() is not null and public.ls_is_admin()
  union all
  select w.code, w.title, w.description, g.capability, g.expires_at, w.sort_order
  from public.ls_workspace_grants_046 g
  join public.ls_workspaces_046 w on w.code = g.workspace
  where g.user_id = auth.uid()
    and g.revoked_at is null
    and (g.expires_at is null or g.expires_at > clock_timestamp())
  order by sort_order, code;
$$;
revoke all on function public.ls_my_workspaces_046() from public, anon, authenticated;
grant execute on function public.ls_my_workspaces_046() to authenticated;

create or replace function public.ls_workspace_grant_046(
  p_user uuid,
  p_workspace text,
  p_capability text,
  p_expires_at timestamptz default null,
  p_note text default null
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_previous text;
begin
  if auth.uid() is null or not public.ls_is_admin() then
    raise exception 'Only an administrator may assign workspace access';
  end if;
  if p_user is null or not exists (select 1 from public.ls_profiles where id = p_user) then
    raise exception 'User profile not found';
  end if;
  if p_capability not in ('view','operate','approve') then raise exception 'Invalid workspace capability'; end if;
  if p_expires_at is not null and (p_expires_at <= clock_timestamp() or p_expires_at > clock_timestamp() + interval '5 years') then
    raise exception 'Workspace expiry must be in the future and within five years';
  end if;
  if coalesce(length(p_note), 0) > 500 then raise exception 'Grant note is too long'; end if;
  perform 1 from public.ls_workspaces_046 where code = p_workspace for share;
  if not found then raise exception 'Workspace not found'; end if;

  select capability into v_previous from public.ls_workspace_grants_046
    where user_id = p_user and workspace = p_workspace for update;
  insert into public.ls_workspace_grants_046(user_id, workspace, capability, expires_at, granted_by, granted_at, revoked_by, revoked_at, note)
  values (p_user, p_workspace, p_capability, p_expires_at, auth.uid(), clock_timestamp(), null, null, nullif(trim(p_note), ''))
  on conflict (user_id, workspace) do update set
    capability = excluded.capability,
    expires_at = excluded.expires_at,
    granted_by = excluded.granted_by,
    granted_at = excluded.granted_at,
    revoked_by = null,
    revoked_at = null,
    note = excluded.note;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'workspace.grant_assigned', 'ls_workspace_grants_046', p_user,
    jsonb_build_object('workspace', p_workspace, 'capability', p_capability, 'previous_capability', v_previous, 'expires_at', p_expires_at));
  return true;
end;
$$;
revoke all on function public.ls_workspace_grant_046(uuid, text, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.ls_workspace_grant_046(uuid, text, text, timestamptz, text) to authenticated;

create or replace function public.ls_workspace_revoke_046(p_user uuid, p_workspace text, p_note text default null)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_grant public.ls_workspace_grants_046%rowtype;
begin
  if auth.uid() is null or not public.ls_is_admin() then
    raise exception 'Only an administrator may revoke workspace access';
  end if;
  if coalesce(length(p_note), 0) > 500 then raise exception 'Revocation note is too long'; end if;
  select * into v_grant from public.ls_workspace_grants_046
    where user_id = p_user and workspace = p_workspace for update;
  if not found then raise exception 'Workspace grant not found'; end if;
  if v_grant.revoked_at is not null then return false; end if;
  update public.ls_workspace_grants_046
    set revoked_by = auth.uid(), revoked_at = clock_timestamp(), note = nullif(trim(p_note), '')
    where user_id = p_user and workspace = p_workspace;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'workspace.grant_revoked', 'ls_workspace_grants_046', p_user,
    jsonb_build_object('workspace', p_workspace, 'capability', v_grant.capability));
  return true;
end;
$$;
revoke all on function public.ls_workspace_revoke_046(uuid, text, text) from public, anon, authenticated;
grant execute on function public.ls_workspace_revoke_046(uuid, text, text) to authenticated;

create or replace function public.ls_workspace_task_create_046(
  p_workspace text,
  p_title text,
  p_description text default '',
  p_priority text default 'normal',
  p_assignee uuid default null,
  p_due_at timestamptz default null,
  p_related_type text default 'none',
  p_related_id uuid default null
)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_task uuid;
begin
  if auth.uid() is null or not public.ls_workspace_can_046(auth.uid(), p_workspace, 'operate') then
    raise exception 'Workspace operation permission required';
  end if;
  if char_length(btrim(p_title)) not between 3 and 200 then raise exception 'Task title must contain 3 to 200 characters'; end if;
  if coalesce(length(p_description), 0) > 4000 then raise exception 'Task description is too long'; end if;
  if coalesce(p_priority, 'normal') not in ('low','normal','high','urgent') then raise exception 'Invalid task priority'; end if;
  if p_assignee is not null and not public.ls_workspace_can_046(p_assignee, p_workspace, 'operate') then
    raise exception 'Assignee does not have workspace operation permission';
  end if;
  if p_due_at is not null and p_due_at <= clock_timestamp() then raise exception 'Task due date must be in the future'; end if;
  if coalesce(p_related_type, 'none') not in ('none','order','quote','payment','refund','settlement','product','shipment','content') then
    raise exception 'Invalid related record type';
  end if;
  if (p_related_type = 'none' and p_related_id is not null) or (p_related_type <> 'none' and p_related_id is null) then
    raise exception 'Related record type and identifier must be supplied together';
  end if;
  insert into public.ls_workspace_tasks_046(workspace, title, description, priority, created_by, assigned_to, due_at, related_type, related_id)
  values (p_workspace, trim(p_title), coalesce(trim(p_description), ''), coalesce(p_priority, 'normal'), auth.uid(), p_assignee, p_due_at, coalesce(p_related_type, 'none'), p_related_id)
  returning id into v_task;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'workspace.task_created', 'ls_workspace_tasks_046', v_task,
    jsonb_build_object('workspace', p_workspace, 'priority', coalesce(p_priority, 'normal'), 'assigned_to', p_assignee));
  return v_task;
end;
$$;
revoke all on function public.ls_workspace_task_create_046(text, text, text, text, uuid, timestamptz, text, uuid) from public, anon, authenticated;
grant execute on function public.ls_workspace_task_create_046(text, text, text, text, uuid, timestamptz, text, uuid) to authenticated;

create or replace function public.ls_workspace_task_update_046(
  p_task uuid,
  p_status text default null,
  p_priority text default null,
  p_assignee uuid default null,
  p_clear_assignee boolean default false,
  p_due_at timestamptz default null,
  p_clear_due_at boolean default false,
  p_note text default null
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_task public.ls_workspace_tasks_046%rowtype;
  v_assignee uuid;
  v_due timestamptz;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_task from public.ls_workspace_tasks_046 where id = p_task for update;
  if not found then raise exception 'Workspace task not found'; end if;
  if not public.ls_workspace_can_046(auth.uid(), v_task.workspace, 'operate') then
    raise exception 'Workspace operation permission required';
  end if;
  if p_status is not null and p_status not in ('open','in_progress','blocked','done') then raise exception 'Invalid task status'; end if;
  if p_priority is not null and p_priority not in ('low','normal','high','urgent') then raise exception 'Invalid task priority'; end if;
  if coalesce(length(p_note), 0) > 1000 then raise exception 'Task update note is too long'; end if;
  v_assignee := case when p_clear_assignee then null when p_assignee is not null then p_assignee else v_task.assigned_to end;
  v_due := case when p_clear_due_at then null when p_due_at is not null then p_due_at else v_task.due_at end;
  if v_assignee is not null and not public.ls_workspace_can_046(v_assignee, v_task.workspace, 'operate') then
    raise exception 'Assignee does not have workspace operation permission';
  end if;
  if p_due_at is not null and p_due_at <= clock_timestamp() then raise exception 'Task due date must be in the future'; end if;
  if coalesce(p_status, v_task.status) = v_task.status
    and coalesce(p_priority, v_task.priority) = v_task.priority
    and v_assignee is not distinct from v_task.assigned_to
    and v_due is not distinct from v_task.due_at
    and nullif(trim(p_note), '') is null then
    raise exception 'No task changes supplied';
  end if;
  update public.ls_workspace_tasks_046
    set status = coalesce(p_status, status),
        priority = coalesce(p_priority, priority),
        assigned_to = v_assignee,
        due_at = v_due
    where id = p_task;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'workspace.task_updated', 'ls_workspace_tasks_046', p_task,
    jsonb_build_object('workspace', v_task.workspace, 'previous_status', v_task.status, 'status', coalesce(p_status, v_task.status), 'note', nullif(trim(p_note), '')));
  return true;
end;
$$;
revoke all on function public.ls_workspace_task_update_046(uuid, text, text, uuid, boolean, timestamptz, boolean, text) from public, anon, authenticated;
grant execute on function public.ls_workspace_task_update_046(uuid, text, text, uuid, boolean, timestamptz, boolean, text) to authenticated;

create or replace function public.ls_workspace_dashboard_046(
  p_workspace text,
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_limit integer := greatest(1, least(50, coalesce(p_limit, 20)));
  v_offset integer := greatest(0, least(10000, coalesce(p_offset, 0)));
  v_items jsonb := '[]'::jsonb;
  v_total bigint := 0;
  v_open bigint := 0;
  v_progress bigint := 0;
  v_blocked bigint := 0;
begin
  if auth.uid() is null or not public.ls_workspace_can_046(auth.uid(), p_workspace, 'view') then
    raise exception 'Workspace view permission required';
  end if;

  if p_workspace = 'business' then
    with source as (
      select o.id, 'order'::text as kind, o.order_number as title, o.status::text as status,
        o.total_amount as amount, o.currency, o.created_at,
        jsonb_build_object('city', o.delivery_city, 'eta', o.eta) as meta
      from public.ls_orders o
    ), page as (
      select * from source order by created_at desc, id desc limit v_limit offset v_offset
    )
    select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc, page.id desc), '[]'::jsonb),
      (select count(*) from source) into v_items, v_total from page;
  elsif p_workspace = 'accounting' then
    with source as (
      select p.id, 'payment'::text as kind, o.order_number as title, p.status::text as status,
        p.amount, p.currency, p.created_at,
        jsonb_build_object('order_id', p.order_id, 'method', p.method) as meta
      from public.ls_payments p join public.ls_orders o on o.id = p.order_id
      union all
      select r.id, 'refund'::text as kind, o.order_number as title, r.status::text as status,
        r.amount, 'IRR'::text as currency, r.created_at,
        jsonb_build_object('order_id', r.order_id, 'payment_id', r.payment_id) as meta
      from public.ls_refunds r join public.ls_orders o on o.id = r.order_id
      union all
      select s.id, 'settlement'::text as kind, v.name as title, s.status::text as status,
        coalesce(s.amount_approved, s.amount_requested) as amount, s.currency, s.created_at,
        jsonb_build_object('vendor_id', s.vendor_id, 'amount_requested', s.amount_requested) as meta
      from public.ls_settlements s join public.ls_vendors v on v.id = s.vendor_id
    ), page as (
      select * from source order by created_at desc, id desc limit v_limit offset v_offset
    )
    select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc, page.id desc), '[]'::jsonb),
      (select count(*) from source) into v_items, v_total from page;
  elsif p_workspace = 'credit' then
    with source as (
      select c.user_id as id, 'credit_score'::text as kind,
        coalesce(cp.company_name, p.full_name, 'حساب کاربر') as title, c.level as status,
        null::numeric as amount, null::text as currency, c.computed_at as created_at,
        jsonb_build_object('user_id', c.user_id, 'score', c.score, 'advisory', true) as meta
      from public.ls_credit_scores c
      join public.ls_profiles p on p.id = c.user_id
      left join public.ls_customer_profiles cp on cp.user_id = c.user_id
    ), page as (
      select * from source order by created_at desc, id desc limit v_limit offset v_offset
    )
    select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc, page.id desc), '[]'::jsonb),
      (select count(*) from source) into v_items, v_total from page;
  elsif p_workspace = 'procurement' then
    with source as (
      select q.id, 'rfq'::text as kind,
        coalesce(cp.company_name, 'خریدار') || ' • ' || left(q.id::text, 8) as title,
        q.status::text as status, null::numeric as amount, null::text as currency, q.requested_at as created_at,
        jsonb_build_object('request_mode', q.request_mode, 'excerpt', left(coalesce(q.notes, ''), 240),
          'vendor_count', (select count(*) from public.ls_quote_vendor_assignments a where a.quote_id = q.id),
          'offer_count', (select count(*) from public.ls_quote_offers o where o.quote_id = q.id)) as meta
      from public.ls_quotes q
      left join public.ls_customer_profiles cp on cp.user_id = q.customer_id
      where q.status <> 'draft'
    ), page as (
      select * from source order by created_at desc, id desc limit v_limit offset v_offset
    )
    select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc, page.id desc), '[]'::jsonb),
      (select count(*) from source) into v_items, v_total from page;
  elsif p_workspace = 'catalog' then
    with source as (
      select p.id, 'product'::text as kind, p.name as title, p.status::text as status,
        null::numeric as amount, null::text as currency, p.updated_at as created_at,
        jsonb_build_object('sku', p.sku, 'vendor', v.name, 'brand', p.brand, 'unit', p.unit) as meta
      from public.ls_products p left join public.ls_vendors v on v.id = p.vendor_id
    ), page as (
      select * from source order by created_at desc, id desc limit v_limit offset v_offset
    )
    select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc, page.id desc), '[]'::jsonb),
      (select count(*) from source) into v_items, v_total from page;
  elsif p_workspace = 'logistics' then
    with source as (
      select s.id, 'shipment'::text as kind, o.order_number as title, s.status as status,
        null::numeric as amount, null::text as currency, s.created_at,
        jsonb_build_object('order_id', o.id, 'order_status', o.status, 'carrier', s.carrier, 'tracking_code', s.tracking_code, 'eta', s.eta) as meta
      from public.ls_shipments s join public.ls_orders o on o.id = s.order_id
    ), page as (
      select * from source order by created_at desc, id desc limit v_limit offset v_offset
    )
    select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc, page.id desc), '[]'::jsonb),
      (select count(*) from source) into v_items, v_total from page;
  elsif p_workspace = 'support' then
    with source as (
      select n.id, 'support_note'::text as kind, o.order_number as title, o.status::text as status,
        null::numeric as amount, null::text as currency, n.created_at,
        jsonb_build_object('order_id', o.id, 'author', p.full_name, 'note', n.note) as meta
      from public.ls_order_support_notes_037 n
      join public.ls_orders o on o.id = n.order_id
      join public.ls_profiles p on p.id = n.author_id
    ), page as (
      select * from source order by created_at desc, id desc limit v_limit offset v_offset
    )
    select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc, page.id desc), '[]'::jsonb),
      (select count(*) from source) into v_items, v_total from page;
  elsif p_workspace = 'content_seo' then
    with source as (
      select c.id, c.content_type as kind, c.title, c.status,
        null::numeric as amount, null::text as currency, c.updated_at as created_at,
        jsonb_build_object('locale', c.locale, 'slug', c.slug, 'translation_reviewed', c.translation_reviewed) as meta
      from public.ls_workspace_content_046 c
    ), page as (
      select * from source order by created_at desc, id desc limit v_limit offset v_offset
    )
    select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc, page.id desc), '[]'::jsonb),
      (select count(*) from source) into v_items, v_total from page;
  else
    raise exception 'Workspace not found';
  end if;

  select count(*) filter (where status = 'open'),
    count(*) filter (where status = 'in_progress'),
    count(*) filter (where status = 'blocked')
  into v_open, v_progress, v_blocked
  from public.ls_workspace_tasks_046 where workspace = p_workspace;

  return jsonb_build_object(
    'workspace', p_workspace,
    'items', v_items,
    'total', v_total,
    'has_more', v_offset + jsonb_array_length(v_items) < v_total,
    'tasks', jsonb_build_object('open', v_open, 'in_progress', v_progress, 'blocked', v_blocked),
    'generated_at', clock_timestamp()
  );
end;
$$;
revoke all on function public.ls_workspace_dashboard_046(text, integer, integer) from public, anon, authenticated;
grant execute on function public.ls_workspace_dashboard_046(text, integer, integer) to authenticated;

create or replace function public.ls_workspace_content_create_046(
  p_locale text,
  p_content_type text,
  p_title text,
  p_slug text,
  p_body text,
  p_seo_title text default null,
  p_seo_description text default null,
  p_source_locale text default 'fa'
)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_content uuid;
begin
  if auth.uid() is null or not public.ls_workspace_can_046(auth.uid(), 'content_seo', 'operate') then
    raise exception 'Content workspace operation permission required';
  end if;
  if p_locale not in ('fa','ar','tr') or coalesce(p_source_locale, 'fa') not in ('fa','ar','tr') then raise exception 'Unsupported content locale'; end if;
  if p_content_type not in ('page','product','seo_meta','blog') then raise exception 'Invalid content type'; end if;
  if char_length(btrim(p_title)) not between 3 and 200 then raise exception 'Content title must contain 3 to 200 characters'; end if;
  if p_slug is null or p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' or length(p_slug) > 160 then raise exception 'Invalid content slug'; end if;
  if char_length(btrim(p_body)) not between 20 and 20000 then raise exception 'Content body must contain 20 to 20000 characters'; end if;
  if p_seo_title is not null and char_length(btrim(p_seo_title)) not between 3 and 160 then raise exception 'Invalid SEO title'; end if;
  if p_seo_description is not null and char_length(btrim(p_seo_description)) not between 10 and 320 then raise exception 'Invalid SEO description'; end if;
  insert into public.ls_workspace_content_046(workspace, locale, source_locale, content_type, title, slug, body, seo_title, seo_description, created_by, updated_by)
  values ('content_seo', p_locale, coalesce(p_source_locale, 'fa'), p_content_type, trim(p_title), p_slug, btrim(p_body), nullif(btrim(p_seo_title), ''), nullif(btrim(p_seo_description), ''), auth.uid(), auth.uid())
  returning id into v_content;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'workspace.content_created', 'ls_workspace_content_046', v_content,
    jsonb_build_object('locale', p_locale, 'source_locale', coalesce(p_source_locale, 'fa'), 'content_type', p_content_type));
  return v_content;
end;
$$;
revoke all on function public.ls_workspace_content_create_046(text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.ls_workspace_content_create_046(text, text, text, text, text, text, text, text) to authenticated;

create or replace function public.ls_workspace_content_submit_046(p_content uuid)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_content public.ls_workspace_content_046%rowtype;
begin
  if auth.uid() is null or not public.ls_workspace_can_046(auth.uid(), 'content_seo', 'operate') then
    raise exception 'Content workspace operation permission required';
  end if;
  select * into v_content from public.ls_workspace_content_046 where id = p_content for update;
  if not found then raise exception 'Content record not found'; end if;
  if v_content.status <> 'draft' then raise exception 'Only draft content can be submitted for review'; end if;
  update public.ls_workspace_content_046 set status = 'in_review', updated_by = auth.uid() where id = p_content;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'workspace.content_submitted', 'ls_workspace_content_046', p_content,
    jsonb_build_object('locale', v_content.locale, 'previous_status', v_content.status));
  return true;
end;
$$;
revoke all on function public.ls_workspace_content_submit_046(uuid) from public, anon, authenticated;
grant execute on function public.ls_workspace_content_submit_046(uuid) to authenticated;

create or replace function public.ls_workspace_content_review_046(
  p_content uuid,
  p_decision text,
  p_note text,
  p_translation_reviewed boolean default false
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_content public.ls_workspace_content_046%rowtype;
begin
  if auth.uid() is null or not public.ls_workspace_can_046(auth.uid(), 'content_seo', 'approve') then
    raise exception 'Content approval permission required';
  end if;
  if p_decision not in ('approve','reject') then raise exception 'Invalid content review decision'; end if;
  if char_length(btrim(p_note)) not between 5 and 2000 then raise exception 'A substantive review note is required'; end if;
  select * into v_content from public.ls_workspace_content_046 where id = p_content for update;
  if not found then raise exception 'Content record not found'; end if;
  if v_content.status <> 'in_review' then raise exception 'Only content awaiting review can be reviewed'; end if;
  if p_decision = 'approve' and v_content.locale <> 'fa' and not (v_content.translation_reviewed or p_translation_reviewed) then
    raise exception 'Human review of translated commercial content is required';
  end if;
  update public.ls_workspace_content_046
    set status = case when p_decision = 'approve' then 'approved' else 'draft' end,
        translation_reviewed = v_content.translation_reviewed or (v_content.locale <> 'fa' and p_translation_reviewed),
        review_note = trim(p_note),
        reviewed_by = auth.uid(),
        reviewed_at = clock_timestamp(),
        updated_by = auth.uid()
    where id = p_content;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'workspace.content_reviewed', 'ls_workspace_content_046', p_content,
    jsonb_build_object('decision', p_decision, 'locale', v_content.locale, 'translation_reviewed', v_content.translation_reviewed or p_translation_reviewed));
  return true;
end;
$$;
revoke all on function public.ls_workspace_content_review_046(uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.ls_workspace_content_review_046(uuid, text, text, boolean) to authenticated;

create or replace function public.ls_workspace_content_publish_046(p_content uuid)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_content public.ls_workspace_content_046%rowtype;
begin
  if auth.uid() is null or not public.ls_workspace_can_046(auth.uid(), 'content_seo', 'approve') then
    raise exception 'Content approval permission required';
  end if;
  select * into v_content from public.ls_workspace_content_046 where id = p_content for update;
  if not found then raise exception 'Content record not found'; end if;
  if v_content.status <> 'approved' or v_content.reviewed_by is null or v_content.reviewed_at is null then
    raise exception 'Content must be approved before publication';
  end if;
  if v_content.locale <> 'fa' and not v_content.translation_reviewed then
    raise exception 'Human review of translated commercial content is required';
  end if;
  update public.ls_workspace_content_046
    set status = 'published', published_by = auth.uid(), published_at = clock_timestamp(), updated_by = auth.uid()
    where id = p_content;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'workspace.content_published', 'ls_workspace_content_046', p_content,
    jsonb_build_object('locale', v_content.locale, 'reviewed_by', v_content.reviewed_by));
  return true;
end;
$$;
revoke all on function public.ls_workspace_content_publish_046(uuid) from public, anon, authenticated;
grant execute on function public.ls_workspace_content_publish_046(uuid) to authenticated;

commit;
