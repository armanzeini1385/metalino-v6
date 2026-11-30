-- SazeYar security hardening: prevent users from self-assigning privileged roles.
-- Safe to run after 001_luckysteel_core.sql. Does not drop or rewrite existing data.

create or replace function public.ls_guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Self-service signup always starts as customer. Vendor access must be granted
  -- through a trusted admin workflow, not user_metadata or a client-side request.
  if auth.uid() is not null and not public.ls_is_admin() then
    if tg_op = 'INSERT' then
      new.role := 'customer';
    elsif new.role is distinct from old.role then
      raise exception 'Profile role cannot be changed by the account owner';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_ls_guard_profile_role_insert on public.ls_profiles;
drop trigger if exists trg_ls_guard_profile_role_update on public.ls_profiles;
create trigger trg_ls_guard_profile_role_insert
before insert on public.ls_profiles
for each row execute function public.ls_guard_profile_role();
create trigger trg_ls_guard_profile_role_update
before update of role on public.ls_profiles
for each row execute function public.ls_guard_profile_role();

-- Replace broad profile access with least-privilege policies.
drop policy if exists "ls profiles own" on public.ls_profiles;
drop policy if exists "ls profiles select own" on public.ls_profiles;
drop policy if exists "ls profiles update own fields" on public.ls_profiles;
create policy "ls profiles select own" on public.ls_profiles
for select using (id = auth.uid() or public.ls_is_admin());
create policy "ls profiles update own fields" on public.ls_profiles
for update using (id = auth.uid() or public.ls_is_admin())
with check (id = auth.uid() or public.ls_is_admin());

-- Prevent direct client-side role changes through table privileges. Admin role
-- assignment should be implemented later through a trusted server/RPC workflow.
revoke insert, update, delete on table public.ls_profiles from authenticated;
grant select on table public.ls_profiles to authenticated;
grant update (full_name, phone, avatar_url) on table public.ls_profiles to authenticated;

-- Public reads remain governed by RLS; authenticated users can no longer create
-- their own profile rows or promote themselves. Auth trigger creates profiles.
