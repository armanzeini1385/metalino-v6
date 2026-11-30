-- 054: per-user notification inbox with server-only emission and read state.
-- Impact: additive only. One table, one emitter for service_role, and three
-- self-service RPCs (list, mark one, mark all). No business flow is switched
-- to emit notifications here; producers are wired per module in later phases.
-- Rollback: 054_notification_center_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_notifications_054 (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.ls_profiles(id) on delete cascade,
  kind text not null check (kind in ('order','payment','document','rfq','finance','account','system')),
  title text not null check (char_length(title) between 1 and 160),
  body text check (body is null or char_length(body) <= 2000),
  link text check (link is null or (link like '#/%' and char_length(link) <= 200)),
  metadata jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);

comment on table public.ls_notifications_054 is
  'Inbox rows written only by trusted server code (ls_emit_notification_054). Owners read and mark their own rows; no client insert/update/delete.';

create index if not exists ls_notifications_unread_054
  on public.ls_notifications_054(recipient_id, created_at desc)
  where read_at is null;
create index if not exists ls_notifications_recent_054
  on public.ls_notifications_054(recipient_id, created_at desc);

alter table public.ls_notifications_054 enable row level security;
revoke all on public.ls_notifications_054 from public, anon, authenticated;
grant select on public.ls_notifications_054 to authenticated;

drop policy if exists ls_notifications_select_054 on public.ls_notifications_054;
create policy ls_notifications_select_054 on public.ls_notifications_054
  for select to authenticated using (recipient_id = auth.uid());

create or replace function public.ls_emit_notification_054(
  p_recipient uuid,
  p_kind text,
  p_title text,
  p_body text default null,
  p_link text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_id uuid;
begin
  if p_kind not in ('order','payment','document','rfq','finance','account','system') then
    raise exception 'Unknown notification kind';
  end if;
  if p_title is null or char_length(p_title) < 1 or char_length(p_title) > 160 then
    raise exception 'Invalid notification title';
  end if;
  if p_body is not null and char_length(p_body) > 2000 then
    raise exception 'Notification body too long';
  end if;
  if p_link is not null and (p_link not like '#/%' or char_length(p_link) > 200) then
    raise exception 'Invalid notification link';
  end if;
  if not exists (select 1 from public.ls_profiles where id = p_recipient) then
    raise exception 'Recipient not found';
  end if;
  insert into public.ls_notifications_054(recipient_id, kind, title, body, link, metadata)
  values (p_recipient, p_kind, p_title, nullif(btrim(coalesce(p_body, '')), ''), p_link, coalesce(p_metadata, '{}'::jsonb))
  returning id into v_id;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'notification.emitted', 'ls_notifications_054', v_id, jsonb_build_object(
    'recipient', p_recipient,
    'kind', p_kind,
    'link', p_link
  ));
  return v_id;
end;
$$;
revoke all on function public.ls_emit_notification_054(uuid,text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.ls_emit_notification_054(uuid,text,text,text,text,jsonb) to service_role;

create or replace function public.ls_list_notifications_054(
  p_limit integer default 20,
  p_unread_only boolean default false
)
returns jsonb
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_unread integer;
  v_items jsonb;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select count(*)::integer into v_unread
  from public.ls_notifications_054
  where recipient_id = v_uid and read_at is null;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'kind', n.kind,
    'title', n.title,
    'body', n.body,
    'link', n.link,
    'metadata', n.metadata,
    'read_at', n.read_at,
    'created_at', n.created_at
  ) order by n.created_at desc), '[]'::jsonb)
  into v_items
  from (
    select * from public.ls_notifications_054
    where recipient_id = v_uid and (not coalesce(p_unread_only, false) or read_at is null)
    order by created_at desc
    limit v_limit
  ) n;
  return jsonb_build_object('unread', v_unread, 'items', v_items);
end;
$$;
revoke all on function public.ls_list_notifications_054(integer,boolean) from public, anon;
grant execute on function public.ls_list_notifications_054(integer,boolean) to authenticated, service_role;

create or replace function public.ls_mark_notification_054(p_id uuid, p_read boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_read_at timestamptz;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.ls_notifications_054
  set read_at = case when coalesce(p_read, true) then clock_timestamp() else null end
  where id = p_id and recipient_id = auth.uid()
  returning read_at into v_read_at;
  if not found then raise exception 'Notification not found'; end if;
  return jsonb_build_object('id', p_id, 'read_at', v_read_at);
end;
$$;
revoke all on function public.ls_mark_notification_054(uuid,boolean) from public, anon;
grant execute on function public.ls_mark_notification_054(uuid,boolean) to authenticated, service_role;

create or replace function public.ls_mark_all_notifications_054()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.ls_notifications_054
  set read_at = clock_timestamp()
  where recipient_id = auth.uid() and read_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.ls_mark_all_notifications_054() from public, anon;
grant execute on function public.ls_mark_all_notifications_054() to authenticated, service_role;

update public.ls_module_registry_050
set status = 'beta',
    route = 'control',
    updated_at = clock_timestamp()
where key = 'control.notifications' and status = 'planned';

commit;