-- SazeYar marketplace workflows (review against the live project before applying)
-- Secure quote submission, offer acceptance -> real order, seller product writes,
-- order status history, and public contact form. Never disable RLS.

-- Public contact requests: public can submit, but cannot read or update them.
create table if not exists public.ls_contact_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  topic text not null,
  message text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);
alter table public.ls_contact_requests enable row level security;
drop policy if exists "ls contact requests insert public" on public.ls_contact_requests;
create policy "ls contact requests insert public" on public.ls_contact_requests
  for insert to anon, authenticated with check (
    length(trim(full_name)) between 2 and 160 and
    length(trim(phone)) between 7 and 40 and
    length(trim(topic)) between 2 and 100 and
    coalesce(length(message),0) <= 5000
  );
grant insert on public.ls_contact_requests to anon, authenticated;
revoke all on public.ls_contact_requests from anon, authenticated;
grant insert on public.ls_contact_requests to anon, authenticated;

-- Allow verified vendor members to manage their own product, price and inventory rows.
drop policy if exists "ls products vendor manage own" on public.ls_products;
create policy "ls products vendor manage own" on public.ls_products
  for all to authenticated
  using (public.ls_is_admin() or public.ls_is_vendor_member(vendor_id))
  with check (public.ls_is_admin() or public.ls_is_vendor_member(vendor_id));

drop policy if exists "ls prices vendor manage own" on public.ls_product_prices;
create policy "ls prices vendor manage own" on public.ls_product_prices
  for all to authenticated
  using (public.ls_is_admin() or exists (
    select 1 from public.ls_products p
    where p.id = product_id and public.ls_is_vendor_member(p.vendor_id)
  ))
  with check (public.ls_is_admin() or exists (
    select 1 from public.ls_products p
    where p.id = product_id and public.ls_is_vendor_member(p.vendor_id)
  ));

drop policy if exists "ls inventory vendor manage own" on public.ls_inventory;
create policy "ls inventory vendor manage own" on public.ls_inventory
  for all to authenticated
  using (public.ls_is_admin() or exists (
    select 1 from public.ls_products p
    where p.id = product_id and public.ls_is_vendor_member(p.vendor_id)
  ))
  with check (public.ls_is_admin() or exists (
    select 1 from public.ls_products p
    where p.id = product_id and public.ls_is_vendor_member(p.vendor_id)
  ));
grant select, insert, update, delete on public.ls_products, public.ls_product_prices, public.ls_inventory to authenticated;

-- Submit a request and assign it to one or more active vendors atomically.
create or replace function public.ls_submit_quote(p_notes text, p_vendor_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_quote_id uuid;
  v_vendor_id uuid;
  v_role text;
  v_count integer;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if coalesce(v_role,'') <> 'customer' and not public.ls_is_admin() then
    raise exception 'فقط حساب خریدار می‌تواند درخواست قیمت ثبت کند';
  end if;
  if coalesce(length(trim(p_notes)),0) < 5 then raise exception 'جزئیات درخواست کامل نیست'; end if;
  if p_vendor_ids is null or cardinality(p_vendor_ids) < 1 then raise exception 'حداقل یک فروشنده انتخاب کنید'; end if;
  select count(distinct u.vendor_id) into v_count from unnest(p_vendor_ids) as u(vendor_id);
  if v_count <> cardinality(p_vendor_ids) then raise exception 'فروشنده تکراری در فهرست انتخاب شده است'; end if;
  if exists (
    select 1 from unnest(p_vendor_ids) as u(vendor_id)
    left join public.ls_vendors v on v.id = u.vendor_id
    where v.id is null or v.status <> 'active'
  ) then raise exception 'یکی از فروشنده‌ها فعال یا معتبر نیست؛ فهرست را تازه‌سازی کنید'; end if;

  insert into public.ls_quotes(customer_id, vendor_id, status, notes)
  values (auth.uid(), case when cardinality(p_vendor_ids)=1 then p_vendor_ids[1] else null end,
          'submitted'::public.ls_quote_status, trim(p_notes))
  returning id into v_quote_id;

  foreach v_vendor_id in array p_vendor_ids loop
    insert into public.ls_quote_vendor_assignments(quote_id, vendor_id)
    values (v_quote_id, v_vendor_id)
    on conflict (quote_id, vendor_id) do nothing;
  end loop;
  return v_quote_id;
end;
$$;
revoke all on function public.ls_submit_quote(text, uuid[]) from public;
grant execute on function public.ls_submit_quote(text, uuid[]) to authenticated;

-- Accept a submitted offer and create the actual order in one transaction.
create or replace function public.ls_accept_quote_offer(p_offer_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_offer public.ls_quote_offers%rowtype;
  v_quote public.ls_quotes%rowtype;
  v_order_id uuid;
  v_order_number text;
  v_city text;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select * into v_offer from public.ls_quote_offers where id = p_offer_id for update;
  if not found then raise exception 'پیشنهاد قیمت پیدا نشد'; end if;
  select * into v_quote from public.ls_quotes where id = v_offer.quote_id for update;
  if not found or v_quote.customer_id <> auth.uid() then raise exception 'این پیشنهاد متعلق به حساب شما نیست'; end if;
  if v_quote.status not in ('submitted'::public.ls_quote_status, 'priced'::public.ls_quote_status) then
    raise exception 'وضعیت درخواست اجازه انتخاب پیشنهاد نمی‌دهد';
  end if;
  if v_offer.status <> 'submitted' then raise exception 'این پیشنهاد دیگر قابل انتخاب نیست'; end if;
  if exists(select 1 from public.ls_orders o where o.quote_id = v_quote.id and o.status <> 'cancelled'::public.ls_order_status) then
    raise exception 'برای این درخواست قبلاً سفارش ایجاد شده است';
  end if;
  v_city := substring(coalesce(v_quote.notes,'') from 'شهر تحویل: ([^\n]+)');
  v_order_number := 'SY-' || to_char(now(),'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into public.ls_orders(order_number, customer_id, vendor_id, quote_id, status, total_amount, currency, delivery_city, eta)
  values (v_order_number, auth.uid(), v_offer.vendor_id, v_quote.id, 'pending'::public.ls_order_status,
          v_offer.total_amount, coalesce(v_offer.currency,'IRR'), v_city,
          case when v_offer.delivery_days is not null then now() + make_interval(days => v_offer.delivery_days) else null end)
  returning id into v_order_id;

  update public.ls_quote_offers set status='accepted', updated_at=now() where id=v_offer.id;
  update public.ls_quotes set status='accepted'::public.ls_quote_status where id=v_quote.id;
  insert into public.ls_order_status_history(order_id,status,note,created_by)
  values(v_order_id,'pending'::public.ls_order_status,'سفارش با پذیرش پیشنهاد قیمت ایجاد شد',auth.uid());
  return v_order_id;
end;
$$;
revoke all on function public.ls_accept_quote_offer(uuid) from public;
grant execute on function public.ls_accept_quote_offer(uuid) to authenticated;

-- Seller/admin order status updates are authorized and audited server-side.
create or replace function public.ls_update_order_status(p_order_id uuid, p_status public.ls_order_status, p_note text default null)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_order public.ls_orders%rowtype;
  v_allowed boolean := false;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select * into v_order from public.ls_orders where id=p_order_id for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if not public.ls_is_admin() and not public.ls_is_vendor_member(v_order.vendor_id) then
    raise exception 'شما مجاز به تغییر وضعیت این سفارش نیستید';
  end if;
  if public.ls_is_admin() then
    v_allowed := true;
  else
    v_allowed := (v_order.status='pending' and p_status in ('confirmed','cancelled'))
      or (v_order.status='confirmed' and p_status in ('quality_check','cancelled'))
      or (v_order.status='quality_check' and p_status in ('loading','cancelled'))
      or (v_order.status='loading' and p_status='shipped')
      or (v_order.status='shipped' and p_status='delivered');
  end if;
  if not v_allowed then raise exception 'تغییر وضعیت انتخاب‌شده مجاز نیست'; end if;
  update public.ls_orders set status=p_status, updated_at=now() where id=p_order_id;
  insert into public.ls_order_status_history(order_id,status,note,created_by)
  values(p_order_id,p_status,nullif(trim(coalesce(p_note,'')),''),auth.uid());
  return true;
end;
$$;
revoke all on function public.ls_update_order_status(uuid, public.ls_order_status, text) from public;
grant execute on function public.ls_update_order_status(uuid, public.ls_order_status, text) to authenticated;

-- A customer may request seller onboarding, but this never grants seller privileges.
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
  v_slug text;
begin
  if auth.uid() is null then raise exception 'برای ثبت درخواست فروشندگی وارد حساب شوید'; end if;
  select role::text into v_role from public.ls_profiles where id=auth.uid();
  if coalesce(v_role,'') <> 'customer' then raise exception 'این حساب در حال حاضر امکان ثبت درخواست فروشندگی ندارد'; end if;
  if length(trim(coalesce(p_name,''))) < 2 then raise exception 'نام فروشگاه معتبر نیست'; end if;
  select id into v_id from public.ls_vendors where owner_id=auth.uid() order by created_at desc limit 1;
  if v_id is not null then return v_id; end if;
  v_slug := lower(regexp_replace(trim(p_name), '[^a-zA-Z0-9آ-ی]+', '-', 'g')) || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,8);
  insert into public.ls_vendors(owner_id,name,slug,city,description,status,verified)
  values(auth.uid(),trim(p_name),v_slug,nullif(trim(coalesce(p_city,'')),''),nullif(trim(coalesce(p_description,'')),''),'pending'::public.ls_vendor_status,false)
  returning id into v_id;
  insert into public.ls_vendor_users(vendor_id,user_id,is_manager) values(v_id,auth.uid(),true)
  on conflict(vendor_id,user_id) do nothing;
  return v_id;
end;
$$;
revoke all on function public.ls_request_vendor_account(text,text,text) from public;
grant execute on function public.ls_request_vendor_account(text,text,text) to authenticated;

-- Public stock is visible only for products that are already active.
drop policy if exists "ls inventory public active products read" on public.ls_inventory;
create policy "ls inventory public active products read" on public.ls_inventory
  for select to anon, authenticated using (
    exists(select 1 from public.ls_products p where p.id=product_id and p.status='active'::public.ls_product_status)
  );

-- Admin approval is the only path that grants vendor role.
create or replace function public.ls_admin_approve_vendor(p_vendor_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null or not public.ls_is_admin() then raise exception 'فقط مدیر سامانه می‌تواند فروشنده را تأیید کند'; end if;
  select owner_id into v_owner from public.ls_vendors where id=p_vendor_id for update;
  if not found then raise exception 'فروشگاه پیدا نشد'; end if;
  if v_owner is null then raise exception 'این فروشگاه مالک مشخصی ندارد'; end if;
  update public.ls_vendors set status='active'::public.ls_vendor_status, verified=true, updated_at=now() where id=p_vendor_id;
  update public.ls_profiles set role='vendor_owner'::public.ls_role, updated_at=now() where id=v_owner;
  insert into public.ls_vendor_users(vendor_id,user_id,is_manager) values(p_vendor_id,v_owner,true)
  on conflict(vendor_id,user_id) do update set is_manager=true;
  insert into public.ls_audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'vendor.approved','ls_vendors',p_vendor_id,jsonb_build_object('owner_id',v_owner));
  return true;
end;
$$;
revoke all on function public.ls_admin_approve_vendor(uuid) from public;
grant execute on function public.ls_admin_approve_vendor(uuid) to authenticated;

-- Admin-only inbox for submitted contact requests.
drop policy if exists "ls contact requests admin read" on public.ls_contact_requests;
create policy "ls contact requests admin read" on public.ls_contact_requests
  for select to authenticated using (public.ls_is_admin());
drop policy if exists "ls contact requests admin update" on public.ls_contact_requests;
create policy "ls contact requests admin update" on public.ls_contact_requests
  for update to authenticated using (public.ls_is_admin()) with check (public.ls_is_admin());
grant select, update on public.ls_contact_requests to authenticated;
