-- 092: server-side guest cart / guest request / guest inquiry for phase-one virtual staff.
-- Additive only: two tables and three security-definer RPCs. Guest sync goes through
-- ls_guest_sync_phase1_092 (anon + authenticated), while reading is limited to
-- office_agent / admin / super_admin. Nothing in existing tables or functions changes.
-- Rollback: supabase/rollback/092_guest_sync_phase1_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_guest_carts_092 (
  session_id text primary key,
  cart jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ls_guest_requests_092 (
  id uuid primary key default gen_random_uuid(),
  session_id text not null,
  kind text not null check (kind in ('request', 'inquiry')),
  external_id text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, kind, external_id)
);

create index if not exists ls_guest_requests_092_created_idx
  on public.ls_guest_requests_092 (created_at desc);
create index if not exists ls_guest_requests_092_kind_idx
  on public.ls_guest_requests_092 (kind, created_at desc);

alter table public.ls_guest_carts_092 enable row level security;
alter table public.ls_guest_requests_092 enable row level security;

revoke all on public.ls_guest_carts_092 from public, anon, authenticated;
revoke all on public.ls_guest_requests_092 from public, anon, authenticated;

create or replace function public.ls_guest_sync_phase1_092(
  p_session text,
  p_kind text,
  p_payload jsonb,
  p_at timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_session text := nullif(btrim(coalesce(p_session, '')), '');
  v_kind text := lower(btrim(coalesce(p_kind, '')));
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_at timestamptz := coalesce(p_at, now());
  v_obj jsonb;
  v_external text;
begin
  if v_session is null or length(v_session) > 128 then
    raise exception 'شناسهٔ نشست مهمان معتبر نیست.' using errcode = '22023';
  end if;
  if v_kind not in ('cart', 'request', 'inquiry') then
    raise exception 'نوع همگام‌سازی مهمان معتبر نیست.' using errcode = '22023';
  end if;
  if jsonb_typeof(v_payload) <> 'object' then
    raise exception 'دادهٔ ارسالی مهمان معتبر نیست.' using errcode = '22023';
  end if;

  if v_kind = 'cart' then
    if jsonb_typeof(v_payload -> 'cart') is distinct from 'array' then
      raise exception 'سبد خرید مهمان معتبر نیست.' using errcode = '22023';
    end if;
    insert into public.ls_guest_carts_092 (session_id, cart, created_at, updated_at)
    values (v_session, v_payload -> 'cart', v_at, v_at)
    on conflict (session_id) do update
      set cart = excluded.cart,
          updated_at = greatest(public.ls_guest_carts_092.updated_at, excluded.updated_at);
    return jsonb_build_object('ok', true, 'kind', 'cart', 'session', v_session);
  end if;

  v_obj := v_payload -> v_kind;
  if v_obj is null or jsonb_typeof(v_obj) <> 'object' then
    raise exception 'ردیف درخواست مهمان معتبر نیست.' using errcode = '22023';
  end if;
  v_external := nullif(btrim(coalesce(v_obj ->> 'id', '')), '');
  if v_external is null or length(v_external) > 160 then
    raise exception 'شناسهٔ درخواست مهمان معتبر نیست.' using errcode = '22023';
  end if;

  insert into public.ls_guest_requests_092 (session_id, kind, external_id, payload, created_at, updated_at)
  values (v_session, v_kind, v_external, v_obj, v_at, v_at)
  on conflict (session_id, kind, external_id) do update
    set payload = excluded.payload,
        updated_at = greatest(public.ls_guest_requests_092.updated_at, excluded.updated_at);

  return jsonb_build_object('ok', true, 'kind', v_kind, 'session', v_session, 'id', v_external);
end $$;

create or replace function public.ls_guest_requests_list_092(p_limit integer default 200)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text;
  v_limit integer := greatest(1, least(coalesce(p_limit, 200), 500));
begin
  if auth.uid() is null then
    raise exception 'برای این عملیات باید وارد حساب شوید.' using errcode = '42501';
  end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null or v_role not in ('office_agent', 'admin', 'super_admin') then
    raise exception 'مشاهدهٔ درخواست‌های مهمان فقط برای کارمند اداری و مدیران مجاز است.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(r) order by r.created_at desc)
    from (
      select id, session_id, kind, external_id, payload, created_at, updated_at
      from public.ls_guest_requests_092
      order by created_at desc
      limit v_limit
    ) r
  ), '[]'::jsonb);
end $$;

create or replace function public.ls_guest_carts_list_092(p_limit integer default 200)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_role text;
  v_limit integer := greatest(1, least(coalesce(p_limit, 200), 500));
begin
  if auth.uid() is null then
    raise exception 'برای این عملیات باید وارد حساب شوید.' using errcode = '42501';
  end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null or v_role not in ('office_agent', 'admin', 'super_admin') then
    raise exception 'مشاهدهٔ سبدهای مهمان فقط برای کارمند اداری و مدیران مجاز است.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(r) order by r.updated_at desc)
    from (
      select session_id, cart, created_at, updated_at
      from public.ls_guest_carts_092
      order by updated_at desc
      limit v_limit
    ) r
  ), '[]'::jsonb);
end $$;

revoke all on function public.ls_guest_sync_phase1_092(text, text, jsonb, timestamptz) from public;
revoke all on function public.ls_guest_requests_list_092(integer) from public, anon;
revoke all on function public.ls_guest_carts_list_092(integer) from public, anon;

grant execute on function public.ls_guest_sync_phase1_092(text, text, jsonb, timestamptz) to anon, authenticated, service_role;
grant execute on function public.ls_guest_requests_list_092(integer) to authenticated, service_role;
grant execute on function public.ls_guest_carts_list_092(integer) to authenticated, service_role;
commit;
