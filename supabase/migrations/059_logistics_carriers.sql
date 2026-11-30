-- 059: logistics carriers registry, routes/tariffs, reviews, docs, public comparison & freight estimate
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_carriers_059 (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 120),
  contact_name text,
  phone text check (phone is null or phone ~ '^[0-9+\- ]{6,20}$'),
  email text,
  coverage_provinces text[] not null default '{}',
  vehicle_types text[] not null default '{}',
  fleet_size integer not null default 0 check (fleet_size >= 0),
  capacity_tons numeric(10,2) not null default 0 check (capacity_tons >= 0),
  services text[] not null default '{}',
  public_contact boolean not null default false,
  docs_verified boolean not null default false,
  status text not null default 'pending' check (status in ('pending','verified','suspended','rejected')),
  status_note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists ls_carriers_059_name_uidx on public.ls_carriers_059 (lower(name));

create table if not exists public.ls_carrier_routes_059 (
  id uuid primary key default gen_random_uuid(),
  carrier_id uuid not null references public.ls_carriers_059(id) on delete cascade,
  origin_city text not null check (length(btrim(origin_city)) between 2 and 80),
  dest_city text not null check (length(btrim(dest_city)) between 2 and 80),
  distance_km numeric(8,1) not null check (distance_km > 0),
  vehicle_type text not null default 'truck' check (vehicle_type in ('truck','trailer','van','pickup')),
  base_price numeric(14,0) not null default 0 check (base_price >= 0),
  price_per_ton numeric(14,0) not null default 0 check (price_per_ton >= 0),
  min_charge numeric(14,0) not null default 0 check (min_charge >= 0),
  currency text not null default 'IRT' check (currency in ('IRR','IRT','USD','EUR')),
  eta_hours numeric(6,1) not null check (eta_hours > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (carrier_id, origin_city, dest_city, vehicle_type)
);

create table if not exists public.ls_carrier_reviews_059 (
  id uuid primary key default gen_random_uuid(),
  carrier_id uuid not null references public.ls_carriers_059(id) on delete cascade,
  order_id uuid,
  rating integer not null check (rating between 1 and 5),
  on_time boolean,
  comment text check (comment is null or length(comment) <= 500),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (carrier_id, order_id)
);

create table if not exists public.ls_carrier_docs_059 (
  id uuid primary key default gen_random_uuid(),
  carrier_id uuid not null references public.ls_carriers_059(id) on delete cascade,
  title text not null check (length(btrim(title)) between 2 and 120),
  storage_path text not null unique,
  doc_type text not null default 'other' check (doc_type in ('license','insurance','vehicle','contract','other')),
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default now()
);

alter table public.ls_carriers_059 enable row level security;
alter table public.ls_carrier_routes_059 enable row level security;
alter table public.ls_carrier_reviews_059 enable row level security;
alter table public.ls_carrier_docs_059 enable row level security;
revoke all on public.ls_carriers_059 from public, anon, authenticated;
revoke all on public.ls_carrier_routes_059 from public, anon, authenticated;
revoke all on public.ls_carrier_reviews_059 from public, anon, authenticated;
revoke all on public.ls_carrier_docs_059 from public, anon, authenticated;

create or replace function public.ls_carrier_actor_059()
returns uuid language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare v_role text; v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'ورود لازم است'; end if;
  select role::text into v_role from public.ls_profiles where id = v_actor;
  if v_role is null or v_role not in ('admin','super_admin','operations') then
    raise exception 'دسترسی مدیریت باربری لازم است';
  end if;
  return v_actor;
end $$;

create or replace function public.ls_carriers_list_059(p_status text default null)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare v_actor uuid;
begin
  v_actor := public.ls_carrier_actor_059();
  return jsonb_build_object(
    'carriers', coalesce((
      select jsonb_agg(row_to_json(c) order by c.created_at desc)
      from (
        select k.*,
          (select count(*) from public.ls_carrier_routes_059 r where r.carrier_id = k.id and r.active) as route_count,
          (select round(avg(rv.rating)::numeric, 1) from public.ls_carrier_reviews_059 rv where rv.carrier_id = k.id) as score,
          (select count(*) from public.ls_carrier_reviews_059 rv where rv.carrier_id = k.id) as review_count
        from public.ls_carriers_059 k
        where p_status is null or k.status = p_status
      ) c
    ), '[]'::jsonb),
    'total', (select count(*) from public.ls_carriers_059 k where p_status is null or k.status = p_status)
  );
end $$;

create or replace function public.ls_carrier_save_059(p_id uuid, p_payload jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare v_actor uuid; v_row public.ls_carriers_059%rowtype; v_name text;
begin
  v_actor := public.ls_carrier_actor_059();
  v_name := btrim(coalesce(p_payload->>'name',''));
  if length(v_name) < 2 then raise exception 'نام شرکت باربری لازم است'; end if;
  if p_id is null then
    insert into public.ls_carriers_059(name, contact_name, phone, email, coverage_provinces, vehicle_types, fleet_size, capacity_tons, services, public_contact, created_by)
    values (v_name, nullif(btrim(coalesce(p_payload->>'contact_name','')),''), nullif(btrim(coalesce(p_payload->>'phone','')),''), nullif(btrim(coalesce(p_payload->>'email','')),''),
      coalesce((select array_agg(value) from jsonb_array_elements_text(coalesce(p_payload->'coverage_provinces','[]'::jsonb))), '{}'),
      coalesce((select array_agg(value) from jsonb_array_elements_text(coalesce(p_payload->'vehicle_types','[]'::jsonb))), '{}'),
      coalesce((p_payload->>'fleet_size')::int, 0), coalesce((p_payload->>'capacity_tons')::numeric, 0),
      coalesce((select array_agg(value) from jsonb_array_elements_text(coalesce(p_payload->'services','[]'::jsonb))), '{}'),
      coalesce((p_payload->>'public_contact')::boolean, false), v_actor)
    returning * into v_row;
  else
    update public.ls_carriers_059 k set
      name = v_name,
      contact_name = nullif(btrim(coalesce(p_payload->>'contact_name','')),''),
      phone = nullif(btrim(coalesce(p_payload->>'phone','')),''),
      email = nullif(btrim(coalesce(p_payload->>'email','')),''),
      coverage_provinces = coalesce((select array_agg(value) from jsonb_array_elements_text(coalesce(p_payload->'coverage_provinces','[]'::jsonb))), '{}'),
      vehicle_types = coalesce((select array_agg(value) from jsonb_array_elements_text(coalesce(p_payload->'vehicle_types','[]'::jsonb))), '{}'),
      fleet_size = coalesce((p_payload->>'fleet_size')::int, k.fleet_size),
      capacity_tons = coalesce((p_payload->>'capacity_tons')::numeric, k.capacity_tons),
      services = coalesce((select array_agg(value) from jsonb_array_elements_text(coalesce(p_payload->'services','[]'::jsonb))), '{}'),
      public_contact = coalesce((p_payload->>'public_contact')::boolean, k.public_contact),
      updated_at = now()
    where k.id = p_id
    returning * into v_row;
    if not found then raise exception 'شرکت باربری پیدا نشد'; end if;
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'carrier.saved', 'carrier', v_row.id, jsonb_build_object('name', v_row.name, 'created', p_id is null));
  return to_jsonb(v_row);
end $$;

create or replace function public.ls_carrier_set_status_059(p_id uuid, p_status text, p_note text default null)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare v_actor uuid; v_role text; v_row public.ls_carriers_059%rowtype; v_prev text;
begin
  v_actor := auth.uid();
  if v_actor is null then raise exception 'ورود لازم است'; end if;
  select role::text into v_role from public.ls_profiles where id = v_actor;
  if v_role not in ('admin','super_admin') then raise exception 'تأیید باربری فقط با مدیر است'; end if;
  if p_status not in ('pending','verified','suspended','rejected') then raise exception 'وضعیت نامعتبر است'; end if;
  select status into v_prev from public.ls_carriers_059 where id = p_id for update;
  if not found then raise exception 'شرکت باربری پیدا نشد'; end if;
  update public.ls_carriers_059 set status = p_status, status_note = nullif(btrim(coalesce(p_note,'')),''), updated_at = now()
  where id = p_id returning * into v_row;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'carrier.status', 'carrier', p_id, jsonb_build_object('previous', v_prev, 'next', p_status, 'note', nullif(btrim(coalesce(p_note,'')),'')));
  return to_jsonb(v_row);
end $$;

create or replace function public.ls_carrier_routes_list_059(p_carrier uuid)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare v_actor uuid;
begin
  v_actor := public.ls_carrier_actor_059();
  return coalesce((
    select jsonb_agg(to_jsonb(r) order by r.origin_city, r.dest_city)
    from public.ls_carrier_routes_059 r where r.carrier_id = p_carrier
  ), '[]'::jsonb);
end $$;

create or replace function public.ls_carrier_docs_list_059(p_carrier uuid)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare v_actor uuid;
begin
  v_actor := public.ls_carrier_actor_059();
  return coalesce((
    select jsonb_agg(to_jsonb(d) order by d.created_at desc)
    from public.ls_carrier_docs_059 d where d.carrier_id = p_carrier
  ), '[]'::jsonb);
end $$;

create or replace function public.ls_carrier_route_save_059(p_id uuid, p_carrier uuid, p_payload jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare v_actor uuid; v_row public.ls_carrier_routes_059%rowtype;
begin
  v_actor := public.ls_carrier_actor_059();
  if not exists (select 1 from public.ls_carriers_059 where id = p_carrier) then raise exception 'شرکت باربری پیدا نشد'; end if;
  if p_id is null then
    insert into public.ls_carrier_routes_059(carrier_id, origin_city, dest_city, distance_km, vehicle_type, base_price, price_per_ton, min_charge, currency, eta_hours, active)
    values (p_carrier, btrim(p_payload->>'origin_city'), btrim(p_payload->>'dest_city'),
      (p_payload->>'distance_km')::numeric, coalesce(p_payload->>'vehicle_type','truck'),
      coalesce((p_payload->>'base_price')::numeric,0), coalesce((p_payload->>'price_per_ton')::numeric,0),
      coalesce((p_payload->>'min_charge')::numeric,0), coalesce(p_payload->>'currency','IRT'), (p_payload->>'eta_hours')::numeric,
      coalesce((p_payload->>'active')::boolean,true))
    returning * into v_row;
  else
    update public.ls_carrier_routes_059 r set
      origin_city = btrim(coalesce(p_payload->>'origin_city', r.origin_city)),
      dest_city = btrim(coalesce(p_payload->>'dest_city', r.dest_city)),
      distance_km = coalesce((p_payload->>'distance_km')::numeric, r.distance_km),
      vehicle_type = coalesce(p_payload->>'vehicle_type', r.vehicle_type),
      base_price = coalesce((p_payload->>'base_price')::numeric, r.base_price),
      price_per_ton = coalesce((p_payload->>'price_per_ton')::numeric, r.price_per_ton),
      min_charge = coalesce((p_payload->>'min_charge')::numeric, r.min_charge),
      currency = coalesce(p_payload->>'currency', r.currency),
      eta_hours = coalesce((p_payload->>'eta_hours')::numeric, r.eta_hours),
      active = coalesce((p_payload->>'active')::boolean, r.active),
      updated_at = now()
    where r.id = p_id and r.carrier_id = p_carrier
    returning * into v_row;
    if not found then raise exception 'مسیر پیدا نشد'; end if;
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'carrier.route_saved', 'carrier_route', v_row.id, jsonb_build_object('carrier_id', p_carrier, 'origin', v_row.origin_city, 'dest', v_row.dest_city, 'distance_km', v_row.distance_km));
  return to_jsonb(v_row);
end $$;

create or replace function public.ls_carrier_route_delete_059(p_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare v_actor uuid; v_carrier uuid;
begin
  v_actor := public.ls_carrier_actor_059();
  delete from public.ls_carrier_routes_059 where id = p_id returning carrier_id into v_carrier;
  if v_carrier is null then raise exception 'مسیر پیدا نشد'; end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'carrier.route_deleted', 'carrier_route', p_id, jsonb_build_object('carrier_id', v_carrier));
  return true;
end $$;

create or replace function public.ls_carrier_review_save_059(p_carrier uuid, p_order uuid, p_rating integer, p_on_time boolean, p_comment text default null)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare v_actor uuid; v_row public.ls_carrier_reviews_059%rowtype;
begin
  v_actor := public.ls_carrier_actor_059();
  if not exists (select 1 from public.ls_carriers_059 where id = p_carrier) then raise exception 'شرکت باربری پیدا نشد'; end if;
  insert into public.ls_carrier_reviews_059(carrier_id, order_id, rating, on_time, comment, created_by)
  values (p_carrier, p_order, p_rating, p_on_time, nullif(btrim(coalesce(p_comment,'')),''), v_actor)
  on conflict (carrier_id, order_id) do update set rating = excluded.rating, on_time = excluded.on_time, comment = excluded.comment
  returning * into v_row;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'carrier.review_saved', 'carrier', p_carrier, jsonb_build_object('rating', v_row.rating, 'on_time', v_row.on_time));
  return to_jsonb(v_row);
end $$;

create or replace function public.ls_carrier_doc_save_059(p_id uuid, p_carrier uuid, p_title text, p_path text, p_type text default 'other')
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare v_actor uuid; v_row public.ls_carrier_docs_059%rowtype; v_path text;
begin
  v_actor := public.ls_carrier_actor_059();
  if not exists (select 1 from public.ls_carriers_059 where id = p_carrier) then raise exception 'شرکت باربری پیدا نشد'; end if;
  v_path := btrim(coalesce(p_path,''));
  if v_path !~ ('^(carriers/' || p_carrier::text || '/|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/)[^/]+\.(pdf|jpe?g|png|webp)$') then
    raise exception 'مسیر فایل مدرک باید داخل پوشه باربری یا پوشه کاربر و با پسوند مجاز باشد';
  end if;
  if p_id is null then
    insert into public.ls_carrier_docs_059(carrier_id, title, storage_path, doc_type, created_by)
    values (p_carrier, btrim(p_title), v_path, coalesce(p_type,'other'), v_actor)
    returning * into v_row;
  else
    update public.ls_carrier_docs_059 d set title = btrim(p_title), storage_path = v_path, doc_type = coalesce(p_type,'other')
    where d.id = p_id and d.carrier_id = p_carrier
    returning * into v_row;
    if not found then raise exception 'مدرک پیدا نشد'; end if;
  end if;
  update public.ls_carriers_059 k set docs_verified = (
    not exists (select 1 from public.ls_carrier_docs_059 d where d.carrier_id = p_carrier and d.status <> 'verified')
    and exists (select 1 from public.ls_carrier_docs_059 d where d.carrier_id = p_carrier and d.status = 'verified')
  ), updated_at = now()
  where k.id = p_carrier;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'carrier.doc_saved', 'carrier_doc', v_row.id, jsonb_build_object('carrier_id', p_carrier, 'type', v_row.doc_type));
  return to_jsonb(v_row);
end $$;

create or replace function public.ls_carrier_doc_review_059(p_id uuid, p_status text, p_note text default null)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare v_actor uuid; v_role text; v_row public.ls_carrier_docs_059%rowtype; v_docs_ok boolean;
begin
  v_actor := auth.uid();
  if v_actor is null then raise exception 'ورود لازم است'; end if;
  select role::text into v_role from public.ls_profiles where id = v_actor;
  if v_role not in ('admin','super_admin') then raise exception 'تأیید مدرک فقط با مدیر است'; end if;
  if p_status not in ('verified','rejected') then raise exception 'وضعیت بازبینی نامعتبر است'; end if;
  update public.ls_carrier_docs_059 set status = p_status, note = nullif(btrim(coalesce(p_note,'')),''), reviewed_by = v_actor, reviewed_at = clock_timestamp()
  where id = p_id returning * into v_row;
  if not found then raise exception 'مدرک پیدا نشد'; end if;
  select not exists (select 1 from public.ls_carrier_docs_059 d where d.carrier_id = v_row.carrier_id and d.status <> 'verified')
    and exists (select 1 from public.ls_carrier_docs_059 d where d.carrier_id = v_row.carrier_id and d.status = 'verified')
  into v_docs_ok;
  update public.ls_carriers_059 set docs_verified = v_docs_ok, updated_at = now() where id = v_row.carrier_id;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_actor, 'carrier.doc_reviewed', 'carrier_doc', p_id, jsonb_build_object('carrier_id', v_row.carrier_id, 'status', p_status));
  return to_jsonb(v_row);
end $$;

create or replace function public.ls_public_carriers_059(p_origin_city text default null, p_dest_city text default null, p_tons numeric default null, p_vehicle text default null)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  return jsonb_build_object(
    'carriers', coalesce((
      select jsonb_agg(x order by x->>'name')
      from (
        select jsonb_build_object(
          'id', k.id,
          'name', k.name,
          'coverage_provinces', k.coverage_provinces,
          'vehicle_types', k.vehicle_types,
          'fleet_size', k.fleet_size,
          'capacity_tons', k.capacity_tons,
          'services', k.services,
          'docs_verified', k.docs_verified,
          'phone', case when k.public_contact then k.phone else null end,
          'score', (select round(avg(rv.rating)::numeric, 1) from public.ls_carrier_reviews_059 rv where rv.carrier_id = k.id),
          'review_count', (select count(*) from public.ls_carrier_reviews_059 rv where rv.carrier_id = k.id),
          'routes', coalesce((
            select jsonb_agg(jsonb_build_object('origin_city', r.origin_city, 'dest_city', r.dest_city, 'vehicle_type', r.vehicle_type, 'distance_km', r.distance_km, 'eta_hours', r.eta_hours, 'currency', r.currency))
            from (
              select * from public.ls_carrier_routes_059 r0
              where r0.carrier_id = k.id and r0.active
                and (p_origin_city is null or lower(r0.origin_city) = lower(btrim(p_origin_city)))
                and (p_dest_city is null or lower(r0.dest_city) = lower(btrim(p_dest_city)))
                and (p_vehicle is null or r0.vehicle_type = p_vehicle)
              order by r0.distance_km limit 5
            ) r
          ), '[]'::jsonb)
        ) as x
        from public.ls_carriers_059 k
        where k.status = 'verified'
          and (p_tons is null or k.capacity_tons >= p_tons)
      ) c
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.ls_freight_estimate_059(p_origin text, p_dest text, p_tons numeric, p_vehicle text default 'truck')
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare v_origin text := btrim(coalesce(p_origin,'')); v_dest text := btrim(coalesce(p_dest,''));
begin
  if length(v_origin) < 2 or length(v_dest) < 2 then raise exception 'مبدأ و مقصد لازم است'; end if;
  if p_tons is null or p_tons <= 0 or p_tons > 10000 then raise exception 'وزن بار نامعتبر است'; end if;
  if coalesce(p_vehicle,'truck') not in ('truck','trailer','van','pickup') then raise exception 'نوع خودرو نامعتبر است'; end if;
  return jsonb_build_object(
    'origin', v_origin, 'dest', v_dest, 'tons', p_tons, 'vehicle', coalesce(p_vehicle,'truck'),
    'quotes', coalesce((
      select jsonb_agg(q order by (q->>'price')::numeric, (q->>'eta_hours')::numeric)
      from (
        select jsonb_build_object(
          'carrier_id', k.id,
          'name', k.name,
          'score', (select round(avg(rv.rating)::numeric,1) from public.ls_carrier_reviews_059 rv where rv.carrier_id = k.id),
          'price', round(greatest(r.min_charge, r.base_price + r.price_per_ton * p_tons)),
          'currency', r.currency,
          'distance_km', r.distance_km,
          'eta_hours', r.eta_hours,
          'vehicle_type', r.vehicle_type,
          'route_id', r.id
        ) as q
        from public.ls_carrier_routes_059 r
        join public.ls_carriers_059 k on k.id = r.carrier_id
        where r.active and k.status = 'verified'
          and lower(r.origin_city) = lower(v_origin)
          and lower(r.dest_city) = lower(v_dest)
          and r.vehicle_type = coalesce(p_vehicle,'truck')
          and k.capacity_tons >= p_tons
      ) q0
    ), '[]'::jsonb)
  );
end $$;

revoke all on function public.ls_carrier_actor_059() from public, anon, authenticated;
revoke all on function public.ls_carriers_list_059(text) from public, anon;
revoke all on function public.ls_carrier_save_059(uuid, jsonb) from public, anon;
revoke all on function public.ls_carrier_set_status_059(uuid, text, text) from public, anon;
revoke all on function public.ls_carrier_route_save_059(uuid, uuid, jsonb) from public, anon;
revoke all on function public.ls_carrier_routes_list_059(uuid) from public, anon;
revoke all on function public.ls_carrier_docs_list_059(uuid) from public, anon;
revoke all on function public.ls_carrier_route_delete_059(uuid) from public, anon;
revoke all on function public.ls_carrier_review_save_059(uuid, uuid, integer, boolean, text) from public, anon;
revoke all on function public.ls_carrier_doc_save_059(uuid, uuid, text, text, text) from public, anon;
revoke all on function public.ls_carrier_doc_review_059(uuid, text, text) from public, anon;
grant execute on function public.ls_carriers_list_059(text) to authenticated;
grant execute on function public.ls_carrier_save_059(uuid, jsonb) to authenticated;
grant execute on function public.ls_carrier_set_status_059(uuid, text, text) to authenticated;
grant execute on function public.ls_carrier_route_save_059(uuid, uuid, jsonb) to authenticated;
grant execute on function public.ls_carrier_routes_list_059(uuid) to authenticated;
grant execute on function public.ls_carrier_docs_list_059(uuid) to authenticated;
grant execute on function public.ls_carrier_route_delete_059(uuid) to authenticated;
grant execute on function public.ls_carrier_review_save_059(uuid, uuid, integer, boolean, text) to authenticated;
grant execute on function public.ls_carrier_doc_save_059(uuid, uuid, text, text, text) to authenticated;
grant execute on function public.ls_carrier_doc_review_059(uuid, text, text) to authenticated;
revoke all on function public.ls_public_carriers_059(text, text, numeric, text) from public;
grant execute on function public.ls_public_carriers_059(text, text, numeric, text) to anon, authenticated;
revoke all on function public.ls_freight_estimate_059(text, text, numeric, text) from public;
grant execute on function public.ls_freight_estimate_059(text, text, numeric, text) to anon, authenticated;

update public.ls_module_registry_050
set status = 'live'
where key in ('logistics.carriers','logistics.rates') and status <> 'live';

commit;
