-- 068: design tokens (font, radius, shadow, density, card style) for the public UI.
-- Impact: additive. Adds one jsonb column to the 049 appearance singleton (default '{}'),
--   replaces the 051 version-capture trigger so snapshots include tokens,
--   adds ls_save_appearance_068 (colors + tokens, admin-only, audited, optimistic lock),
--   and extends ls_restore_settings_051 to restore tokens with the palette.
--   The public read surface is unchanged; no data is deleted or rewritten.
-- Rollback: 068_ui_tokens_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

alter table public.ls_appearance_settings_049
  add column if not exists tokens jsonb not null default '{}'::jsonb;

do $do$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ls_appearance_tokens_object_068'
      and conrelid = 'public.ls_appearance_settings_049'::regclass
  ) then
    alter table public.ls_appearance_settings_049
      add constraint ls_appearance_tokens_object_068 check (jsonb_typeof(tokens) = 'object');
  end if;
end;
$do$;

create or replace function public.ls_normalize_tokens_068(p_tokens jsonb)
returns jsonb
language plpgsql
immutable
set search_path = pg_catalog, pg_temp
as $$
declare
  v_tokens jsonb := coalesce(p_tokens, '{}'::jsonb);
  v_font text;
  v_radius text;
  v_shadow text;
  v_density text;
  v_card text;
  v_key text;
begin
  if jsonb_typeof(v_tokens) <> 'object' then
    raise exception 'Invalid UI tokens';
  end if;
  for v_key in select jsonb_object_keys(v_tokens) loop
    if v_key not in ('font', 'radius', 'shadow', 'density', 'card_style') then
      raise exception 'Unknown UI token: %', v_key;
    end if;
  end loop;
  v_font := coalesce(v_tokens->>'font', 'peyda');
  v_radius := coalesce(v_tokens->>'radius', 'soft');
  v_shadow := coalesce(v_tokens->>'shadow', 'soft');
  v_density := coalesce(v_tokens->>'density', 'comfortable');
  v_card := coalesce(v_tokens->>'card_style', 'elevated');
  if v_font not in ('peyda', 'system') then
    raise exception 'Invalid font token';
  end if;
  if v_radius not in ('sharp', 'soft', 'round') then
    raise exception 'Invalid radius token';
  end if;
  if v_shadow not in ('flat', 'soft', 'strong') then
    raise exception 'Invalid shadow token';
  end if;
  if v_density not in ('compact', 'comfortable', 'spacious') then
    raise exception 'Invalid density token';
  end if;
  if v_card not in ('elevated', 'outline', 'flat') then
    raise exception 'Invalid card style token';
  end if;
  return jsonb_build_object(
    'font', v_font,
    'radius', v_radius,
    'shadow', v_shadow,
    'density', v_density,
    'card_style', v_card
  );
end;
$$;
revoke all on function public.ls_normalize_tokens_068(jsonb) from public, anon, authenticated;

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
      'background_color', new.background_color,
      'tokens', new.tokens),
    v_action, new.updated_by);
  return new;
end;
$$;
revoke all on function public.ls_capture_appearance_version_051() from public, anon, authenticated;

create or replace function public.ls_save_appearance_068(
  p_primary_color text,
  p_accent_color text,
  p_background_color text,
  p_tokens jsonb default '{}'::jsonb,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_actor uuid := auth.uid();
  v_tokens jsonb := public.ls_normalize_tokens_068(p_tokens);
  v_previous jsonb;
  v_result jsonb;
  v_current_updated_at timestamptz;
  v_primary text := upper(p_primary_color);
  v_accent text := upper(p_accent_color);
  v_background text := upper(p_background_color);
begin
  if v_actor is null or not public.ls_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if v_primary !~ '^#[0-9A-F]{6}$'
    or v_accent !~ '^#[0-9A-F]{6}$'
    or v_background !~ '^#[0-9A-F]{6}$' then
    raise exception 'Invalid appearance color';
  end if;

  select jsonb_build_object(
    'primary_color', primary_color,
    'accent_color', accent_color,
    'background_color', background_color,
    'tokens', tokens,
    'updated_at', updated_at
  ), updated_at
  into v_previous, v_current_updated_at
  from public.ls_appearance_settings_049
  where id = 1;

  if p_expected_updated_at is not null
    and (v_current_updated_at is null or v_current_updated_at <> p_expected_updated_at) then
    raise exception 'Appearance changed concurrently';
  end if;

  insert into public.ls_appearance_settings_049 as a
    (id, primary_color, accent_color, background_color, tokens, updated_by, updated_at)
  values (1, v_primary, v_accent, v_background, v_tokens, v_actor, clock_timestamp())
  on conflict (id) do update set
    primary_color = excluded.primary_color,
    accent_color = excluded.accent_color,
    background_color = excluded.background_color,
    tokens = excluded.tokens,
    updated_by = excluded.updated_by,
    updated_at = excluded.updated_at
  returning jsonb_build_object(
    'primary_color', a.primary_color,
    'accent_color', a.accent_color,
    'background_color', a.background_color,
    'tokens', a.tokens,
    'updated_at', a.updated_at
  ) into v_result;

  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'appearance.updated',
    'appearance',
    null,
    jsonb_build_object('previous', v_previous, 'setting_id', 1, 'tokens', v_tokens)
  );

  return v_result;
end;
$$;
revoke all on function public.ls_save_appearance_068(text, text, text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.ls_save_appearance_068(text, text, text, jsonb, timestamptz) to authenticated;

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
  v_tokens jsonb;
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
  v_tokens := public.ls_normalize_tokens_068(v_version.snapshot->'tokens');

  select jsonb_build_object(
    'primary_color', primary_color,
    'accent_color', accent_color,
    'background_color', background_color,
    'tokens', tokens,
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
      tokens = v_tokens,
      updated_by = auth.uid(),
      updated_at = clock_timestamp()
  where id = 1
  returning jsonb_build_object(
    'primary_color', primary_color,
    'accent_color', accent_color,
    'background_color', background_color,
    'tokens', tokens,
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
