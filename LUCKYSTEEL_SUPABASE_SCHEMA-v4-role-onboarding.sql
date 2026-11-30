-- LuckySteel v4 role-aware onboarding migration
-- Run after LUCKYSTEEL_SUPABASE_SCHEMA.sql
-- Public signup may create customer/vendor_owner only. Admin is assigned by an existing admin.
create or replace function public.ls_bootstrap_profile()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  requested_role text := coalesce(new.raw_user_meta_data->>'requested_role','customer');
  safe_role ls_role := case when requested_role='vendor_owner' then 'vendor_owner'::ls_role else 'customer'::ls_role end;
  vendor_id uuid;
  base_name text := coalesce(nullif(new.raw_user_meta_data->>'full_name',''),'فروشگاه جدید');
  base_slug text := lower(regexp_replace(coalesce(nullif(new.raw_user_meta_data->>'full_name',''),'vendor-'||substr(new.id::text,1,8)), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(new.id::text,1,6);
begin
  insert into public.ls_profiles(id,full_name,phone,role)
  values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),new.phone,safe_role)
  on conflict (id) do update set full_name=excluded.full_name;
  if safe_role='vendor_owner' then
    insert into public.ls_vendors(owner_id,name,slug,status,verified)
    values(new.id,base_name,base_slug,'pending',false)
    on conflict (slug) do update set owner_id=excluded.owner_id
    returning id into vendor_id;
    insert into public.ls_vendor_users(vendor_id,user_id,is_manager)
    values(vendor_id,new.id,true)
    on conflict do nothing;
  end if;
  return new;
end $$;

-- Ensure trigger uses the role-aware function.
drop trigger if exists on_auth_user_created_ls on auth.users;
create trigger on_auth_user_created_ls after insert on auth.users
for each row execute function public.ls_bootstrap_profile();

-- Optional: after creating the first trusted management account, promote it manually:
-- update public.ls_profiles set role='admin' where id='YOUR_AUTH_USER_UUID';
