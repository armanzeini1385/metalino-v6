-- 034: چند شرکت و شعبه؛ افزودنی، با دسترسی مدیر شعبه و قابلیت خاموش به‌صورت پیش‌فرض
begin;

create table if not exists public.ls_feature_flags (
  key text primary key,
  enabled boolean not null default false,
  note text,
  updated_at timestamptz not null default now()
);
insert into public.ls_feature_flags(key,enabled,note)
values ('multi_company',false,'ماژول ۹: چند شرکت و شعبه')
on conflict(key) do nothing;

create table if not exists public.ls_companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.ls_profiles(id),
  name text not null check (length(trim(name)) > 1),
  legal_name text,
  national_id text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ls_branches (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.ls_companies(id),
  name text not null check (length(trim(name)) > 1),
  city text,
  address text,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ls_branches_company_idx on public.ls_branches(company_id);

create table if not exists public.ls_branch_members (
  branch_id uuid not null references public.ls_branches(id) on delete cascade,
  user_id uuid not null references public.ls_profiles(id) on delete cascade,
  is_manager boolean not null default false,
  created_at timestamptz not null default now(),
  primary key(branch_id,user_id)
);
create index if not exists ls_branch_members_user_idx on public.ls_branch_members(user_id);

alter table public.ls_orders add column if not exists branch_id uuid references public.ls_branches(id);
do $fk$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.ls_orders'::regclass
      and conname = 'ls_orders_branch_id_fkey'
  ) then
    alter table public.ls_orders
      add constraint ls_orders_branch_id_fkey foreign key(branch_id) references public.ls_branches(id);
  end if;
end
$fk$;
create index if not exists ls_orders_branch_idx on public.ls_orders(branch_id);

-- توابع کمکی برای جلوگیری از حلقهٔ RLS
create or replace function public.ls_multi_company_enabled() returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select coalesce((select enabled from public.ls_feature_flags where key = 'multi_company'),false)
$$;

create or replace function public.ls_is_company_owner(p_company uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and exists (
    select 1 from public.ls_companies where id = p_company and owner_id = auth.uid()
  )
$$;

create or replace function public.ls_is_branch_member(p_branch uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and exists (
    select 1 from public.ls_branch_members where branch_id = p_branch and user_id = auth.uid()
  )
$$;

create or replace function public.ls_can_manage_branch(p_branch uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and (
    public.ls_is_admin()
    or exists (
      select 1
      from public.ls_branches b
      join public.ls_companies c on c.id = b.company_id
      where b.id = p_branch and c.owner_id = auth.uid()
    )
    or exists (
      select 1
      from public.ls_branch_members m
      where m.branch_id = p_branch and m.user_id = auth.uid() and m.is_manager
    )
  )
$$;

revoke all on function public.ls_multi_company_enabled(), public.ls_is_company_owner(uuid),
  public.ls_is_branch_member(uuid), public.ls_can_manage_branch(uuid) from public, anon, authenticated;
grant execute on function public.ls_multi_company_enabled(), public.ls_is_company_owner(uuid),
  public.ls_is_branch_member(uuid), public.ls_can_manage_branch(uuid) to authenticated;

-- ایمیل فقط داخل تابع محافظت‌شده خوانده می‌شود؛ ابتدا مجوز و قابلیت بررسی می‌گردد.
create or replace function public.ls_add_branch_member(
  p_branch uuid,
  p_email text,
  p_is_manager boolean default false
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_email text := lower(btrim(coalesce(p_email,'')));
  v_user uuid;
  v_matches integer := 0;
  v_has_profile_email boolean;
  v_member jsonb;
begin
  if auth.uid() is null then
    raise exception 'برای افزودن عضو باید وارد حساب شوید';
  end if;
  perform 1 from public.ls_feature_flags where key = 'multi_company' for share;
  if not public.ls_multi_company_enabled() then
    raise exception 'قابلیت چندشرکتی غیرفعال است';
  end if;
  if p_branch is null or not exists (select 1 from public.ls_branches where id = p_branch) then
    raise exception 'شعبه پیدا نشد';
  end if;
  if not public.ls_can_manage_branch(p_branch) then
    raise exception 'مدیریت این شعبه در اختیار شما نیست';
  end if;
  if length(v_email) not between 3 and 254
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'ایمیل معتبر وارد کنید';
  end if;
  if p_is_manager is null then
    raise exception 'نقش عضو شعبه را مشخص کنید';
  end if;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'ls_profiles' and column_name = 'email'
  ) into v_has_profile_email;

  if v_has_profile_email then
    execute $profile$
      select count(*), min(id)
      from public.ls_profiles
      where email is not null and lower(btrim(email)) = $1
    $profile$
    into v_matches, v_user
    using v_email;
    if v_matches > 1 then
      raise exception 'ایمیل به بیش از یک پروفایل مرتبط است؛ ابتدا ابهام ایمیل را برطرف کنید';
    end if;
  end if;

  if v_user is null then
    select count(*), min(u.id)
    into v_matches, v_user
    from auth.users u
    join public.ls_profiles p on p.id = u.id
    where u.email is not null and lower(btrim(u.email)) = v_email;
    if v_matches > 1 then
      raise exception 'ایمیل به بیش از یک حساب کاربری مرتبط است؛ ابتدا ابهام ایمیل را برطرف کنید';
    end if;
  end if;
  if v_user is null then
    raise exception 'حساب سازه‌یاری با این ایمیل پیدا نشد';
  end if;

  insert into public.ls_branch_members(branch_id,user_id,is_manager)
  values(p_branch,v_user,p_is_manager)
  on conflict(branch_id,user_id) do update set is_manager = excluded.is_manager
  returning jsonb_build_object(
    'branch_id',branch_id,
    'user_id',user_id,
    'is_manager',is_manager,
    'created_at',created_at
  ) into v_member;
  return v_member;
end
$$;
revoke all on function public.ls_add_branch_member(uuid,text,boolean) from public, anon, authenticated;
grant execute on function public.ls_add_branch_member(uuid,text,boolean) to authenticated;

alter table public.ls_feature_flags enable row level security;
alter table public.ls_companies enable row level security;
alter table public.ls_branches enable row level security;
alter table public.ls_branch_members enable row level security;

revoke all on public.ls_feature_flags, public.ls_companies, public.ls_branches, public.ls_branch_members
  from public, anon, authenticated;
grant select (key,enabled,updated_at), update (enabled,updated_at) on public.ls_feature_flags to authenticated;
grant select, insert (owner_id,name,legal_name,national_id,active),
  update (name,legal_name,national_id,active,updated_at) on public.ls_companies to authenticated;
grant select, insert (company_id,name,city,address,phone,active),
  update (name,city,address,phone,active,updated_at) on public.ls_branches to authenticated;
grant select, delete on public.ls_branch_members to authenticated;

drop policy if exists ls_ff_select on public.ls_feature_flags;
create policy ls_ff_select on public.ls_feature_flags for select to authenticated
  using (key = 'multi_company');
drop policy if exists ls_ff_admin_update on public.ls_feature_flags;
create policy ls_ff_admin_update on public.ls_feature_flags for update to authenticated
  using (public.ls_is_admin() and key = 'multi_company')
  with check (public.ls_is_admin() and key = 'multi_company');

drop policy if exists ls_companies_select on public.ls_companies;
create policy ls_companies_select on public.ls_companies for select to authenticated using (
  public.ls_is_admin() or owner_id = auth.uid() or exists (
    select 1 from public.ls_branches b
    where b.company_id = ls_companies.id and public.ls_is_branch_member(b.id)
  )
);
drop policy if exists ls_companies_insert on public.ls_companies;
create policy ls_companies_insert on public.ls_companies for insert to authenticated
  with check (public.ls_multi_company_enabled() and (owner_id = auth.uid() or public.ls_is_admin()));
drop policy if exists ls_companies_update on public.ls_companies;
create policy ls_companies_update on public.ls_companies for update to authenticated
  using (public.ls_multi_company_enabled() and (public.ls_is_admin() or owner_id = auth.uid()))
  with check (public.ls_multi_company_enabled() and (public.ls_is_admin() or owner_id = auth.uid()));

drop policy if exists ls_branches_select on public.ls_branches;
create policy ls_branches_select on public.ls_branches for select to authenticated using (
  public.ls_can_manage_branch(id) or public.ls_is_branch_member(id)
);
drop policy if exists ls_branches_insert on public.ls_branches;
create policy ls_branches_insert on public.ls_branches for insert to authenticated
  with check (public.ls_multi_company_enabled() and (public.ls_is_admin() or public.ls_is_company_owner(company_id)));
drop policy if exists ls_branches_update on public.ls_branches;
create policy ls_branches_update on public.ls_branches for update to authenticated
  using (public.ls_multi_company_enabled() and public.ls_can_manage_branch(id))
  with check (public.ls_multi_company_enabled() and public.ls_can_manage_branch(id));

drop policy if exists ls_bm_select on public.ls_branch_members;
create policy ls_bm_select on public.ls_branch_members for select to authenticated using (
  user_id = auth.uid() or public.ls_can_manage_branch(branch_id)
);
-- افزودن و تغییر نقش فقط از RPC؛ حذف عضو در پنل انجام می‌شود.
drop policy if exists ls_bm_rpc_only_insert on public.ls_branch_members;
create policy ls_bm_rpc_only_insert on public.ls_branch_members as restrictive
  for insert to authenticated with check (false);
drop policy if exists ls_bm_rpc_only_update on public.ls_branch_members;
create policy ls_bm_rpc_only_update on public.ls_branch_members as restrictive
  for update to authenticated using (false) with check (false);
drop policy if exists ls_bm_delete on public.ls_branch_members;
create policy ls_bm_delete on public.ls_branch_members for delete to authenticated
  using (public.ls_multi_company_enabled() and public.ls_can_manage_branch(branch_id));

-- مالک شرکت، مدیر شعبه و عضو شعبه سفارش‌های مرتبط را نیز می‌بینند.
drop policy if exists "ls orders access" on public.ls_orders;
create policy "ls orders access" on public.ls_orders for select to authenticated using (
  customer_id = auth.uid()
  or public.ls_is_admin()
  or public.ls_is_vendor_member(vendor_id)
  or (
    branch_id is not null
    and (public.ls_is_branch_member(branch_id) or public.ls_can_manage_branch(branch_id))
  )
);

commit;
