-- 069: home page section order + visibility as a versioned platform setting.
-- Impact: additive. Registers one new setting key ('home.config') in the 057
-- store, extends the 057 validator (unknown keys still rejected), and widens the
-- public read surface to include the new key. Saves go through the existing
-- super_admin-only ls_save_platform_setting_057 (audited, versioned by 051).
-- No table is altered; no existing key changes value.
-- Rollback: 069_home_sections_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

insert into public.ls_platform_settings_057(key, value) values
  ('home.config', jsonb_build_object('sections', jsonb_build_array(
    jsonb_build_object('id','hero','enabled',true,'order',1),
    jsonb_build_object('id','ticker','enabled',true,'order',2),
    jsonb_build_object('id','categories','enabled',true,'order',3),
    jsonb_build_object('id','quickbuy','enabled',true,'order',4),
    jsonb_build_object('id','journey','enabled',true,'order',5),
    jsonb_build_object('id','prices','enabled',true,'order',6),
    jsonb_build_object('id','vendors','enabled',true,'order',7),
    jsonb_build_object('id','freight','enabled',true,'order',8),
    jsonb_build_object('id','multi_supplier','enabled',true,'order',9),
    jsonb_build_object('id','trust','enabled',true,'order',10),
    jsonb_build_object('id','seller','enabled',true,'order',11),
    jsonb_build_object('id','insights','enabled',true,'order',12),
    jsonb_build_object('id','faq','enabled',true,'order',13),
    jsonb_build_object('id','cta','enabled',true,'order',14)
  )))
on conflict (key) do nothing;

create or replace function public.ls_validate_platform_value_057(p_key text, p_value jsonb)
returns void
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_item jsonb;
  v_item_key text;
  v_seen text[] := '{}';
begin
  if p_key = 'ui.mode' then
    if coalesce(p_value->>'mode','') not in ('original','alternative') then
      raise exception 'Invalid UI mode';
    end if;
    return;
  end if;

  if p_key = 'pipeline.steps' then
    if coalesce(jsonb_typeof(p_value->'steps'),'null') <> 'array' then
      raise exception 'Pipeline steps must be an array';
    end if;
    if jsonb_array_length(p_value->'steps') not between 4 and 16 then
      raise exception 'Pipeline requires between 4 and 16 steps';
    end if;
    for v_item in select value from jsonb_array_elements(p_value->'steps') loop
      v_item_key := v_item->>'key';
      if v_item_key !~ '^[a-z0-9_]{2,32}$' then
        raise exception 'Invalid pipeline step key: %', coalesce(v_item_key,'null');
      end if;
      if v_item_key = any(v_seen) then
        raise exception 'Duplicate pipeline step key: %', v_item_key;
      end if;
      v_seen := v_seen || v_item_key;
      if coalesce(length(btrim(v_item->>'label')),0) not between 2 and 60 then
        raise exception 'Invalid pipeline step label for %', v_item_key;
      end if;
      if coalesce(v_item->>'maps_to','') not in ('pending','confirmed','quality_check','loading','shipped','delivered','cancelled') then
        raise exception 'Invalid pipeline target status for %', v_item_key;
      end if;
      if coalesce(jsonb_typeof(v_item->'enabled'),'boolean') not in ('boolean','null') then
        raise exception 'Pipeline enabled must be boolean for %', v_item_key;
      end if;
    end loop;
    return;
  end if;

  if p_key = 'landing.config' then
    if coalesce(p_value->>'template','') not in ('industrial','marketplace','premium','interactive','minimal','product') then
      raise exception 'Invalid landing template';
    end if;
    if coalesce(p_value->>'hero','split') not in ('split','image','slider','minimal','product','video') then
      raise exception 'Invalid landing hero variant';
    end if;
    if coalesce(jsonb_typeof(p_value->'sections'),'null') <> 'array' then
      raise exception 'Landing sections must be an array';
    end if;
    if jsonb_array_length(p_value->'sections') not between 1 and 20 then
      raise exception 'Landing requires between 1 and 20 sections';
    end if;
    for v_item in select value from jsonb_array_elements(p_value->'sections') loop
      v_item_key := v_item->>'id';
      if v_item_key !~ '^[a-z0-9_]{2,32}$' then
        raise exception 'Invalid landing section id: %', coalesce(v_item_key,'null');
      end if;
      if v_item_key = any(v_seen) then
        raise exception 'Duplicate landing section id: %', v_item_key;
      end if;
      v_seen := v_seen || v_item_key;
      if coalesce(length(btrim(v_item->>'title')),0) not between 2 and 160 then
        raise exception 'Invalid landing section title for %', v_item_key;
      end if;
      if length(coalesce(v_item->>'body','')) > 600 then
        raise exception 'Landing section body too long for %', v_item_key;
      end if;
      if coalesce(jsonb_typeof(v_item->'enabled'),'null') <> 'boolean' then
        raise exception 'Landing section enabled must be boolean for %', v_item_key;
      end if;
      if coalesce(jsonb_typeof(v_item->'order'),'null') <> 'number' then
        raise exception 'Landing section order must be numeric for %', v_item_key;
      end if;
    end loop;
    return;
  end if;

  if p_key = 'home.config' then
    if coalesce(jsonb_typeof(p_value->'sections'),'null') <> 'array' then
      raise exception 'Home sections must be an array';
    end if;
    if jsonb_array_length(p_value->'sections') not between 4 and 24 then
      raise exception 'Home requires between 4 and 24 sections';
    end if;
    for v_item in select value from jsonb_array_elements(p_value->'sections') loop
      v_item_key := v_item->>'id';
      if v_item_key is null or v_item_key not in (
        'hero','ticker','categories','quickbuy','journey','prices','vendors',
        'freight','multi_supplier','trust','seller','insights','faq','cta') then
        raise exception 'Unknown home section id: %', coalesce(v_item_key,'null');
      end if;
      if v_item_key = any(v_seen) then
        raise exception 'Duplicate home section id: %', v_item_key;
      end if;
      v_seen := v_seen || v_item_key;
      if coalesce(jsonb_typeof(v_item->'enabled'),'null') <> 'boolean' then
        raise exception 'Home section enabled must be boolean for %', v_item_key;
      end if;
      if coalesce(jsonb_typeof(v_item->'order'),'null') <> 'number' then
        raise exception 'Home section order must be numeric for %', v_item_key;
      end if;
      if (v_item->>'order')::numeric < 1 or (v_item->>'order')::numeric > 24 then
        raise exception 'Home section order out of range for %', v_item_key;
      end if;
    end loop;
    return;
  end if;

  raise exception 'Unknown platform setting key: %', p_key;
end;
$$;
revoke all on function public.ls_validate_platform_value_057(text, jsonb) from public, anon, authenticated, service_role;

create or replace function public.ls_public_platform_057()
returns jsonb
language sql
stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  from public.ls_platform_settings_057
  where key in ('ui.mode', 'pipeline.steps', 'landing.config', 'home.config');
$$;
revoke all on function public.ls_public_platform_057() from public;
grant execute on function public.ls_public_platform_057() to anon, authenticated, service_role;

drop policy if exists ls_platform_public_read_057 on public.ls_platform_settings_057;
create policy ls_platform_public_read_057 on public.ls_platform_settings_057
  for select to anon, authenticated
  using (key in ('ui.mode','pipeline.steps','landing.config','home.config'));

commit;
