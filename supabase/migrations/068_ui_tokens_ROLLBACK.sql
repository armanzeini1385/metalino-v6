-- Rollback for 068_ui_tokens.sql.
-- Restores the original 051 snapshot/restore functions (colors only), drops the 068
-- save RPC and validator, then removes the tokens column. Palette data is untouched.
begin;
set local search_path = pg_catalog, public, pg_temp;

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

drop function if exists public.ls_save_appearance_068(text, text, text, jsonb, timestamptz);
drop function if exists public.ls_normalize_tokens_068(jsonb);

do $do$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'ls_appearance_tokens_object_068'
      and conrelid = 'public.ls_appearance_settings_049'::regclass
  ) then
    alter table public.ls_appearance_settings_049
      drop constraint ls_appearance_tokens_object_068;
  end if;
end;
$do$;

alter table public.ls_appearance_settings_049
  drop column if exists tokens;

commit;
