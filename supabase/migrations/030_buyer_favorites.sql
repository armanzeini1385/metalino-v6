-- 030: علاقه‌مندی‌های خریدار (جدول جدید؛ داده‌ی موجود تغییر نمی‌کند)
create table if not exists public.ls_favorites(
 user_id uuid not null references public.ls_profiles(id) on delete cascade,
 product_id uuid not null references public.ls_products(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(user_id,product_id));
create index if not exists ls_favorites_user_idx on public.ls_favorites(user_id,created_at desc);
alter table public.ls_favorites enable row level security;
revoke all on public.ls_favorites from public, anon;
grant select, insert, delete on public.ls_favorites to authenticated;
drop policy if exists ls_favorites_own_select on public.ls_favorites;
drop policy if exists ls_favorites_own_insert on public.ls_favorites;
drop policy if exists ls_favorites_own_delete on public.ls_favorites;
create policy ls_favorites_own_select on public.ls_favorites for select to authenticated using (user_id=auth.uid());
create policy ls_favorites_own_insert on public.ls_favorites for insert to authenticated with check (user_id=auth.uid());
create policy ls_favorites_own_delete on public.ls_favorites for delete to authenticated using (user_id=auth.uid());
