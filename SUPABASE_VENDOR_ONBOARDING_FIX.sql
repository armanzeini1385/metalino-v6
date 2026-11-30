-- SazeYar: repair seller signup and application status flow
-- Run in Supabase SQL Editor for the same project used by the frontend.
-- This does NOT approve vendors or grant seller privileges.

create or replace function public.ls_request_vendor_account(
  p_name text,
  p_city text default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_role text;
  v_id uuid;
  v_status text;
  v_slug text;
begin
  if auth.uid() is null then
    raise exception 'برای ثبت درخواست فروشندگی وارد حساب شوید';
  end if;

  select role::text into v_role
  from public.ls_profiles
  where id = auth.uid();

  if coalesce(v_role, '') not in ('customer', 'vendor_owner') then
    raise exception 'این حساب امکان ثبت درخواست فروشندگی ندارد';
  end if;

  if length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'نام فروشگاه معتبر نیست';
  end if;

  select id, status::text into v_id, v_status
  from public.ls_vendors
  where owner_id = auth.uid()
  order by created_at desc
  limit 1;

  if v_id is not null then
    -- Keep pending applicants as customers until an administrator approves them.
    if v_status <> 'active' then
      update public.ls_profiles
      set role = 'customer'::public.ls_role, updated_at = now()
      where id = auth.uid() and role = 'vendor_owner'::public.ls_role;
    end if;
    return v_id;
  end if;

  v_slug := lower(regexp_replace(trim(p_name), '[^a-zA-Z0-9آ-ی]+', '-', 'g'))
            || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

  insert into public.ls_vendors(owner_id, name, slug, city, description, status, verified)
  values (
    auth.uid(), trim(p_name), v_slug,
    nullif(trim(coalesce(p_city, '')), ''),
    nullif(trim(coalesce(p_description, '')), ''),
    'pending'::public.ls_vendor_status, false
  )
  returning id into v_id;

  -- Do not create vendor membership or activate seller permissions before approval.
  update public.ls_profiles
  set role = 'customer'::public.ls_role, updated_at = now()
  where id = auth.uid() and role = 'vendor_owner'::public.ls_role;

  return v_id;
end;
$$;

revoke all on function public.ls_request_vendor_account(text, text, text) from public;
grant execute on function public.ls_request_vendor_account(text, text, text) to authenticated;

create or replace function public.ls_my_vendor_application()
returns table (
  id uuid,
  name text,
  city text,
  status text,
  verified boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select v.id, v.name, v.city, v.status::text, v.verified, v.created_at
  from public.ls_vendors v
  where auth.uid() is not null and v.owner_id = auth.uid()
  order by v.created_at desc
  limit 1;
$$;

revoke all on function public.ls_my_vendor_application() from public;
grant execute on function public.ls_my_vendor_application() to authenticated;
