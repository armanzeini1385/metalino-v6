-- 051: versioned settings history with super_admin restore and audit.
-- Impact: additive only. Adds one append-only history table, one trigger on the
-- 049 appearance singleton, and two RPCs. The public appearance API is
-- unchanged; every save through ls_save_appearance_049 now also records a
-- version. Restore is super_admin-only and audited; no direct client writes.
-- Rollback: 051_settings_versions_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_settings_versions_051 (
  id bigint generated always as identity primary key,
  setting_key text not null check (setting_key ~ '^[a-z0-9_]+(\.[a-z0-9_]+)*$'),
  version int not null check (version > 0),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  action text not null default 'save' check (action in ('seed','save','restore')),
  actor_id uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  unique (setting_key, version)
);

comment on table public.ls_settings_versions_051 is
  'Append-only settings history. Rows are written by the appearance trigger only; restore is super_admin-only through ls_restore_settings_051.';

create or replace function public.ls_capture_appearance_version_051()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_version int;
  v_action text;
begin
  perform pg_advisory_xact_lock(hashtext('ls_settings_versions_051'));
  select coalesce(max(version), 0) + 1 into v_version
  from public.ls_settings_versions_051
  where setting_key = 'appearance';
  v_action := case
    when tg_op = 'INSERT' then 'seed'
    when current_setting('ls051.restore', true) = '1' then 'restore'
    else 'save'
  end;
  insert into public.ls_settings_versions_051
    (setting_key, version, snapshot, action, actor_id)
  values ('appearance', v_version,
    jsonb_build_object(
      'primary_color', new.primary_color,
      'accent_color', new.accent_color,
      'background_color', new.background_color),
    v_action, new.updated_by);
  return new;
end;
$$;
revoke all on function public.ls_capture_appearance_version_051() from public, anon, authenticated;

insert into public.ls_settings_versions_051(setting_key, version, snapshot, action)
select 'appearance', 1,
  jsonb_build_object(
    'primary_color', primary_color,
    'accent_color', accent_color,
    'background_color', background_color),
  'seed'
from public.ls_appearance_settings_049
where id = 1
  and not exists (
    select 1 from public.ls_settings_versions_051 where setting_key = 'appearance'
  );

drop trigger if exists ls_capture_appearance_version_051 on public.ls_appearance_settings_049;
create trigger ls_capture_appearance_version_051
after insert or update on public.ls_appearance_settings_049
for each row execute function public.ls_capture_appearance_version_051();

alter table public.ls_settings_versions_051 enable row level security;
revoke all on public.ls_settings_versions_051 from public, anon, authenticated;
grant select on public.ls_settings_versions_051 to authenticated;

drop policy if exists ls_settings_versions_select_051 on public.ls_settings_versions_051;
create policy ls_settings_versions_select_051 on public.ls_settings_versions_051
  for select to authenticated using (public.ls_is_admin());

create or replace function public.ls_is_super_admin_051()
returns boolean
language sql
stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select exists (
    select 1 from public.ls_profiles
    where id = auth.uid() and role::text = 'super_admin'
  );
$$;
revoke all on function public.ls_is_super_admin_051() from public, anon;
grant execute on function public.ls_is_super_admin_051() to authenticated, service_role;

create or replace function public.ls_list_settings_versions_051(
  p_key text default 'appearance',
  p_limit int default 20
)
returns jsonb
language plpgsql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_result jsonb;
begin
  if auth.uid() is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', v.id,
    'setting_key', v.setting_key,
    'version', v.version,
    'action', v.action,
    'actor_id', v.actor_id,
    'created_at', v.created_at,
    'snapshot', v.snapshot
  ) order by v.version desc), '[]'::jsonb)
  into v_result
  from (
    select * from public.ls_settings_versions_051
    where setting_key = p_key
    order by version desc
    limit v_limit
  ) v;
  return jsonb_build_object('setting_key', p_key, 'versions', v_result);
end;
$$;
revoke all on function public.ls_list_settings_versions_051(text, int) from public, anon;
grant execute on function public.ls_list_settings_versions_051(text, int) to authenticated, service_role;

create or replace function public.ls_restore_settings_051(
  p_version_id bigint,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_version public.ls_settings_versions_051%rowtype;
  v_previous jsonb;
  v_current_updated_at timestamptz;
  v_primary text;
  v_accent text;
  v_background text;
  v_result jsonb;
begin
  if auth.uid() is null or not public.ls_is_super_admin_051() then
    raise exception 'Super administrator access required';
  end if;
  select * into v_version
  from public.ls_settings_versions_051
  where id = p_version_id and setting_key = 'appearance';
  if not found then
    raise exception 'Settings version not found';
  end if;
  v_primary := upper(v_version.snapshot->>'primary_color');
  v_accent := upper(v_version.snapshot->>'accent_color');
  v_background := upper(v_version.snapshot->>'background_color');
  if v_primary is null or v_primary !~ '^#[0-9A-F]{6}$'
    or v_accent is null or v_accent !~ '^#[0-9A-F]{6}$'
    or v_background is null or v_background !~ '^#[0-9A-F]{6}$' then
    raise exception 'Invalid stored settings snapshot';
  end if;

  select jsonb_build_object(
    'primary_color', primary_color,
    'accent_color', accent_color,
    'background_color', background_color,
    'updated_at', updated_at
  ), updated_at
  into v_previous, v_current_updated_at
  from public.ls_appearance_settings_049
  where id = 1
  for update;

  if p_expected_updated_at is not null
    and (v_current_updated_at is null or v_current_updated_at <> p_expected_updated_at) then
    raise exception 'Appearance changed concurrently';
  end if;

  perform set_config('ls051.restore', '1', true);
  update public.ls_appearance_settings_049
  set primary_color = v_primary,
      accent_color = v_accent,
      background_color = v_background,
      updated_by = auth.uid(),
      updated_at = clock_timestamp()
  where id = 1
  returning jsonb_build_object(
    'primary_color', primary_color,
    'accent_color', accent_color,
    'background_color', background_color,
    'updated_at', updated_at
  ) into v_result;

  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'settings.restored', 'appearance', null, jsonb_build_object(
    'previous', v_previous,
    'restored_from_version', v_version.version,
    'restored_version_id', v_version.id
  ));

  return jsonb_build_object(
    'restored_from_version', v_version.version,
    'snapshot', v_result
  );
end;
$$;
revoke all on function public.ls_restore_settings_051(bigint, timestamptz) from public, anon;
grant execute on function public.ls_restore_settings_051(bigint, timestamptz) to authenticated, service_role;

commit;