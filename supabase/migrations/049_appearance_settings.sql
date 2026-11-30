-- 049: public appearance palette with admin-only, audited updates.
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_appearance_settings_049 (
  id smallint primary key default 1 check (id = 1),
  primary_color text not null check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  accent_color text not null check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  background_color text not null check (background_color ~ '^#[0-9A-Fa-f]{6}$'),
  updated_by uuid references public.ls_profiles(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp()
);

insert into public.ls_appearance_settings_049(id, primary_color, accent_color, background_color)
values (1, '#0B6B4F', '#F28C28', '#FFFFFF')
on conflict (id) do nothing;

comment on table public.ls_appearance_settings_049 is 'Singleton public appearance palette. Direct client mutation is prohibited; updates use ls_save_appearance_049.';

alter table public.ls_appearance_settings_049 enable row level security;
revoke all on public.ls_appearance_settings_049 from public, anon, authenticated;
grant select on public.ls_appearance_settings_049 to anon, authenticated;

drop policy if exists ls_appearance_public_read_049 on public.ls_appearance_settings_049;
create policy ls_appearance_public_read_049 on public.ls_appearance_settings_049
  for select to anon, authenticated using (true);

create or replace function public.ls_save_appearance_049(
  p_primary_color text,
  p_accent_color text,
  p_background_color text,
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
    (id, primary_color, accent_color, background_color, updated_by, updated_at)
  values (1, v_primary, v_accent, v_background, v_actor, clock_timestamp())
  on conflict (id) do update set
    primary_color = excluded.primary_color,
    accent_color = excluded.accent_color,
    background_color = excluded.background_color,
    updated_by = excluded.updated_by,
    updated_at = excluded.updated_at
  returning jsonb_build_object(
    'primary_color', a.primary_color,
    'accent_color', a.accent_color,
    'background_color', a.background_color,
    'updated_at', a.updated_at
  ) into v_result;

  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'appearance.updated',
    'appearance',
    null,
    jsonb_build_object('previous', v_previous, 'setting_id', 1)
  );

  return v_result;
end;
$$;

revoke all on function public.ls_save_appearance_049(text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.ls_save_appearance_049(text, text, text, timestamptz) to authenticated;

commit;
