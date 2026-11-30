-- 002b: marketplace offer foundation required by 003 onward.
-- Idempotent for a clean/repeated install; no historical rows are rewritten.
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_quote_offers (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.ls_quotes(id) on delete cascade,
  vendor_id uuid not null references public.ls_vendors(id) on delete restrict,
  status text not null default 'draft',
  total_amount numeric(20,2) not null default 0,
  currency text not null default 'IRR',
  delivery_days integer,
  valid_until timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ls_quote_offers_status_check check (status in ('draft','submitted','accepted','rejected','expired','withdrawn')),
  constraint ls_quote_offers_amount_check check (total_amount >= 0 and total_amount < 'Infinity'::numeric and total_amount = round(total_amount,2)),
  constraint ls_quote_offers_currency_check check (currency ~ '^[A-Z]{3}$'),
  constraint ls_quote_offers_delivery_check check (delivery_days is null or delivery_days between 1 and 3650),
  constraint ls_quote_offers_notes_check check (notes is null or length(notes) <= 2000),
  constraint ls_quote_offers_submitted_check check (status not in ('submitted','accepted') or total_amount > 0)
);
alter table public.ls_quote_offers
  add column if not exists valid_until timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
create unique index if not exists ls_quote_offers_quote_vendor_002b
  on public.ls_quote_offers(quote_id,vendor_id);
create index if not exists ls_quote_offers_quote_002b on public.ls_quote_offers(quote_id,status);

create table if not exists public.ls_quote_offer_items (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.ls_quote_offers(id) on delete cascade,
  quote_item_id uuid references public.ls_quote_items(id) on delete set null,
  product_id uuid references public.ls_products(id) on delete restrict,
  unit text,
  quantity numeric(14,3),
  unit_price numeric(18,2),
  constraint ls_quote_offer_items_quantity_check check (quantity is null or (quantity > 0 and quantity < 'Infinity'::numeric and quantity = round(quantity,3))),
  constraint ls_quote_offer_items_price_check check (unit_price is null or (unit_price > 0 and unit_price < 'Infinity'::numeric and unit_price = round(unit_price,2))),
  constraint ls_quote_offer_items_unit_check check (unit is null or nullif(trim(unit),'') is not null)
);
alter table public.ls_quote_offer_items
  add column if not exists quote_item_id uuid references public.ls_quote_items(id) on delete set null;
create unique index if not exists ls_quote_offer_items_product_002b
  on public.ls_quote_offer_items(offer_id,product_id) where product_id is not null;
create index if not exists ls_quote_offer_items_offer_002b on public.ls_quote_offer_items(offer_id);

create table if not exists public.ls_quote_vendor_assignments (
  quote_id uuid not null references public.ls_quotes(id) on delete cascade,
  vendor_id uuid not null references public.ls_vendors(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key(quote_id,vendor_id)
);
alter table public.ls_quote_vendor_assignments
  add column if not exists created_at timestamptz not null default now();
create index if not exists ls_quote_assignments_vendor_002b
  on public.ls_quote_vendor_assignments(vendor_id,quote_id);

-- Used by the quote SELECT policy. It deliberately checks active + verified
-- stores instead of relying on the weaker pre-007 membership helper.
create or replace function public.ls_quote_has_vendor_assignment(target_quote_id uuid)
returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select exists(
    select 1
    from public.ls_quotes q
    where q.id = target_quote_id
      and q.status = 'submitted'
      and (q.expires_at is null or q.expires_at > clock_timestamp())
      and (
        exists (
          select 1 from public.ls_vendors v
          join public.ls_vendor_users vu on vu.vendor_id = v.id
          where v.id = q.vendor_id and vu.user_id = auth.uid()
            and v.status = 'active' and v.verified
        )
        or exists (
          select 1 from public.ls_quote_vendor_assignments a
          join public.ls_vendors v on v.id = a.vendor_id
          join public.ls_vendor_users vu on vu.vendor_id = v.id
          where a.quote_id = q.id and vu.user_id = auth.uid()
            and v.status = 'active' and v.verified
        )
      )
  );
$$;

create or replace function public.ls_my_vendor_application()
returns table (
  id uuid,
  name text,
  city text,
  status text,
  verified boolean,
  created_at timestamptz
)
language sql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select v.id, v.name, v.city, v.status::text, v.verified, v.created_at
  from public.ls_vendors v
  where auth.uid() is not null and v.owner_id = auth.uid()
  order by v.created_at desc
  limit 1;
$$;

revoke all on function public.ls_quote_has_vendor_assignment(uuid) from public, anon, authenticated;
revoke all on function public.ls_my_vendor_application() from public, anon, authenticated;
grant execute on function public.ls_quote_has_vendor_assignment(uuid) to authenticated;
grant execute on function public.ls_my_vendor_application() to authenticated;

-- Direct clients may edit only their own draft notes. SECURITY DEFINER RPCs
-- run as the owner and therefore retain the legitimate submit/accept workflow.
create or replace function public.ls_quote_direct_write_guard_002b()
returns trigger
language plpgsql security invoker
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if current_user = 'authenticated' and not coalesce(public.ls_is_admin(),false) then
    if not exists(select 1 from public.ls_quote_offer_items i where i.offer_id=old.id) then
      raise exception 'Cannot change the vendor of an offer that has lines';
    end if;
    if old.status <> 'draft' or new.status <> 'draft' then
      raise exception 'Direct quote changes are limited to drafts';
    end if;
    if new.id is distinct from old.id
      or new.customer_id is distinct from old.customer_id
      or new.requested_at is distinct from old.requested_at
      or new.expires_at is distinct from old.expires_at
      or (old.vendor_id is null and new.vendor_id is not null)
      or (old.vendor_id is not null and new.vendor_id is distinct from old.vendor_id) then
      raise exception 'Protected quote fields';
    end if;
    if new.vendor_id is not null and not exists(
      select 1 from public.ls_vendors v where v.id=new.vendor_id and v.status='active' and v.verified
    ) then raise exception 'Vendor is not eligible'; end if;
    if coalesce(length(new.notes),0) > 20000 then
      raise exception 'Quote notes are too long';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.ls_quote_direct_write_guard_002b() from public, anon, authenticated;
drop trigger if exists trg_ls_quote_direct_write_002b on public.ls_quotes;
create trigger trg_ls_quote_direct_write_002b
before update on public.ls_quotes
for each row execute function public.ls_quote_direct_write_guard_002b();

create or replace function public.ls_quote_offer_write_guard_002b()
returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  q public.ls_quotes%rowtype;
  assigned boolean;
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id or new.quote_id <> old.quote_id or new.vendor_id <> old.vendor_id
      or new.created_at <> old.created_at then
      raise exception 'Offer identity is immutable';
    end if;
    if not (
      (old.status = 'draft' and new.status in ('draft','submitted','rejected','withdrawn'))
      or (old.status = 'submitted' and new.status in ('submitted','accepted','rejected','expired','withdrawn'))
      or (old.status in ('accepted','rejected','expired','withdrawn') and new.status = old.status)
    ) then
      raise exception 'Invalid offer transition';
    end if;
  end if;

  if tg_op = 'INSERT' or new.status in ('draft','submitted','accepted') then
    select * into q from public.ls_quotes where id = new.quote_id for share;
    if not found or q.status <> 'submitted'
      or (q.expires_at is not null and q.expires_at <= clock_timestamp()) then
      raise exception 'Quote is not open for offers';
    end if;
    select exists(
      select 1 from public.ls_vendors v
      join public.ls_vendor_users vu on vu.vendor_id = v.id
      where v.id = new.vendor_id and vu.user_id = auth.uid()
        and v.status = 'active' and v.verified
    ) into assigned;
    if not assigned then
      select exists(
        select 1 from public.ls_quote_vendor_assignments a
        join public.ls_vendors v on v.id = a.vendor_id
        join public.ls_vendor_users vu on vu.vendor_id = v.id
        where a.quote_id = new.quote_id and a.vendor_id = new.vendor_id
          and vu.user_id = auth.uid() and v.status = 'active' and v.verified
      ) into assigned;
    end if;
    if not assigned then
      raise exception 'Vendor is not assigned to this quote';
    end if;
  end if;

  if new.status in ('submitted','accepted') then
    if new.total_amount is null or new.total_amount <= 0
      or new.total_amount >= 'Infinity'::numeric
      or (new.valid_until is not null and new.valid_until <= clock_timestamp()) then
      raise exception 'Offer amount or validity is invalid';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.ls_quote_offer_write_guard_002b() from public, anon, authenticated;
drop trigger if exists trg_ls_quote_offer_write_002b on public.ls_quote_offers;
create trigger trg_ls_quote_offer_write_002b
before insert or update of status,total_amount,currency,delivery_days,valid_until,notes
on public.ls_quote_offers
for each row execute function public.ls_quote_offer_write_guard_002b();

-- Later migrations replace the acceptance function. These triggers keep the
-- expiry invariant at the final definition of the ordered install as well.
create or replace function public.ls_quote_offer_accept_guard_002b()
returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare q public.ls_quotes%rowtype;
begin
  select * into q from public.ls_quotes where id = new.quote_id for update;
  if not found or q.customer_id is distinct from auth.uid() then
    raise exception 'Offer acceptance requires the quote owner';
  end if;
  if q.status not in ('submitted','priced')
    or (q.expires_at is not null and q.expires_at <= clock_timestamp())
    or (new.valid_until is not null and new.valid_until <= clock_timestamp()) then
    raise exception 'Quote or offer has expired';
  end if;
  return new;
end;
$$;
revoke all on function public.ls_quote_offer_accept_guard_002b() from public, anon, authenticated;
drop trigger if exists trg_ls_quote_offer_accept_002b on public.ls_quote_offers;
create trigger trg_ls_quote_offer_accept_002b
before update of status on public.ls_quote_offers
for each row when (old.status is distinct from new.status and new.status = 'accepted')
execute function public.ls_quote_offer_accept_guard_002b();

create or replace function public.ls_quote_accept_guard_002b()
returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare o public.ls_quote_offers%rowtype;
begin
  if new.expires_at is not null and new.expires_at <= clock_timestamp() then
    raise exception 'Quote has expired';
  end if;
  select * into o from public.ls_quote_offers
  where quote_id = new.id and status = 'accepted'
  order by updated_at desc limit 1 for update;
  if not found or (o.valid_until is not null and o.valid_until <= clock_timestamp()) then
    raise exception 'Accepted offer is missing or expired';
  end if;
  if not exists(select 1 from public.ls_orders where quote_id = new.id) then
    raise exception 'Accepted quote requires an order';
  end if;
  return new;
end;
$$;
revoke all on function public.ls_quote_accept_guard_002b() from public, anon, authenticated;
drop trigger if exists trg_ls_quote_accept_002b on public.ls_quotes;
create trigger trg_ls_quote_accept_002b
before update of status on public.ls_quotes
for each row when (old.status is distinct from new.status and new.status = 'accepted')
execute function public.ls_quote_accept_guard_002b();

create or replace function public.ls_quote_offer_item_guard_002b()
returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare o public.ls_quote_offers%rowtype; p public.ls_products%rowtype;
begin
  select * into o from public.ls_quote_offers where id = new.offer_id for share;
  if not found or o.status <> 'draft' then raise exception 'Offer lines require a draft offer'; end if;
  if tg_op = 'UPDATE' and (new.id <> old.id or new.offer_id <> old.offer_id or new.product_id <> old.product_id) then
    raise exception 'Offer line identity is immutable';
  end if;
  select * into p from public.ls_products where id = new.product_id for share;
  if not found or p.vendor_id <> o.vendor_id or p.status <> 'active'
    or nullif(trim(p.unit),'') is null or p.unit <> new.unit
    or new.quantity is null or new.quantity <= 0 or new.quantity >= 'Infinity'::numeric
    or new.unit_price is null or new.unit_price <= 0 or new.unit_price >= 'Infinity'::numeric then
    raise exception 'Invalid offer line';
  end if;
  if new.quote_item_id is not null and not exists(
    select 1 from public.ls_quote_items qi
    where qi.id = new.quote_item_id and qi.quote_id = o.quote_id
      and (qi.product_id is null or qi.product_id = new.product_id)
  ) then raise exception 'Quote line mismatch'; end if;
  return new;
end;
$$;
revoke all on function public.ls_quote_offer_item_guard_002b() from public, anon, authenticated;
drop trigger if exists trg_ls_quote_offer_item_002b on public.ls_quote_offer_items;
create trigger trg_ls_quote_offer_item_002b
before insert or update on public.ls_quote_offer_items
for each row execute function public.ls_quote_offer_item_guard_002b();

drop trigger if exists trg_ls_quote_offers_updated_002b on public.ls_quote_offers;
create trigger trg_ls_quote_offers_updated_002b
before update on public.ls_quote_offers
for each row execute function public.ls_touch_updated_at();

alter table public.ls_quote_offers enable row level security;
alter table public.ls_quote_offer_items enable row level security;
alter table public.ls_quote_vendor_assignments enable row level security;
revoke all on public.ls_quote_offers, public.ls_quote_offer_items, public.ls_quote_vendor_assignments
  from public, anon, authenticated;
grant select on public.ls_quote_offers, public.ls_quote_offer_items, public.ls_quote_vendor_assignments
  to authenticated;
grant select, insert, update, delete on public.ls_quotes, public.ls_quote_items to authenticated;

-- Replace only foundation policies; later restrictive policies remain additive.
drop policy if exists ls_quotes_select_related_002b on public.ls_quotes;
create policy ls_quotes_select_related_002b on public.ls_quotes
as restrictive for select to authenticated using (
  public.ls_is_admin()
  or customer_id = auth.uid()
  or (status = 'submitted' and public.ls_quote_has_vendor_assignment(id))
);
drop policy if exists ls_quotes_insert_draft_002b on public.ls_quotes;
create policy ls_quotes_insert_draft_002b on public.ls_quotes
as restrictive for insert to authenticated with check (
  public.ls_is_admin()
  or (customer_id = auth.uid() and status = 'draft'
      and (vendor_id is null or exists(select 1 from public.ls_vendors v where v.id = vendor_id and v.status = 'active' and v.verified)))
);
drop policy if exists ls_quotes_update_draft_002b on public.ls_quotes;
create policy ls_quotes_update_draft_002b on public.ls_quotes
as restrictive for update to authenticated
using (public.ls_is_admin() or (customer_id = auth.uid() and status = 'draft'))
with check (public.ls_is_admin() or (customer_id = auth.uid() and status = 'draft'));
drop policy if exists ls_quotes_delete_draft_002b on public.ls_quotes;
create policy ls_quotes_delete_draft_002b on public.ls_quotes
as restrictive for delete to authenticated
using (public.ls_is_admin() or (customer_id = auth.uid() and status = 'draft'));

drop policy if exists ls_quote_items_select_related_002b on public.ls_quote_items;
create policy ls_quote_items_select_related_002b on public.ls_quote_items
as restrictive for select to authenticated using (
  exists(select 1 from public.ls_quotes q where q.id = quote_id and (
    public.ls_is_admin() or q.customer_id = auth.uid()
    or (q.status in ('submitted','priced','accepted') and public.ls_quote_has_vendor_assignment(q.id))
  ))
);
drop policy if exists ls_quote_items_write_draft_002b on public.ls_quote_items;
create policy ls_quote_items_write_draft_002b on public.ls_quote_items
as restrictive for insert to authenticated with check (
  exists(select 1 from public.ls_quotes q where q.id = quote_id
    and (public.ls_is_admin() or (q.customer_id = auth.uid() and q.status = 'draft')))
);
drop policy if exists ls_quote_items_update_draft_002b on public.ls_quote_items;
create policy ls_quote_items_update_draft_002b on public.ls_quote_items
as restrictive for update to authenticated
using (exists(select 1 from public.ls_quotes q where q.id = quote_id
  and (public.ls_is_admin() or (q.customer_id = auth.uid() and q.status = 'draft'))))
with check (exists(select 1 from public.ls_quotes q where q.id = quote_id
  and (public.ls_is_admin() or (q.customer_id = auth.uid() and q.status = 'draft'))));
drop policy if exists ls_quote_items_delete_draft_002b on public.ls_quote_items;
create policy ls_quote_items_delete_draft_002b on public.ls_quote_items
as restrictive for delete to authenticated using (
  exists(select 1 from public.ls_quotes q where q.id = quote_id
    and (public.ls_is_admin() or (q.customer_id = auth.uid() and q.status = 'draft')))
);

drop policy if exists ls_offers_select_related_002b on public.ls_quote_offers;
create policy ls_offers_select_related_002b on public.ls_quote_offers
as restrictive for select to authenticated using (
  public.ls_is_admin() or public.ls_is_vendor_member(vendor_id)
  or exists(select 1 from public.ls_quotes q where q.id = quote_id
    and q.customer_id = auth.uid() and status <> 'draft')
);
drop policy if exists ls_offer_items_select_related_002b on public.ls_quote_offer_items;
create policy ls_offer_items_select_related_002b on public.ls_quote_offer_items
as restrictive for select to authenticated using (
  exists(select 1 from public.ls_quote_offers o where o.id = offer_id and (
    public.ls_is_admin() or public.ls_is_vendor_member(o.vendor_id)
    or (o.status <> 'draft' and exists(select 1 from public.ls_quotes q where q.id = o.quote_id and q.customer_id = auth.uid()))
  ))
);
drop policy if exists ls_quote_assignments_select_002b on public.ls_quote_vendor_assignments;
create policy ls_quote_assignments_select_002b on public.ls_quote_vendor_assignments
as restrictive for select to authenticated using (
  public.ls_is_admin() or public.ls_is_vendor_member(vendor_id)
  or exists(select 1 from public.ls_quotes q where q.id = quote_id and q.customer_id = auth.uid())
);

commit;
