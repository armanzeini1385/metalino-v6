-- 040: allow the quote owner to accept a submitted offer from a priced quote.
begin;
set local search_path = pg_catalog, public, pg_temp;

create or replace function public.ls_quote_offer_write_guard_002b()
returns trigger
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $function$
declare
  q public.ls_quotes%rowtype;
  assigned boolean;
  customer_acceptance boolean := false;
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
    if not found then raise exception 'Quote not found'; end if;
    if tg_op = 'UPDATE' and old.status = 'submitted' and new.status = 'accepted'
      and q.status in ('submitted','priced')
      and (q.customer_id = auth.uid() or coalesce(public.ls_is_admin(),false)) then
      customer_acceptance := true;
    end if;
    if not customer_acceptance then
      if q.status <> 'submitted'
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
      if not assigned then raise exception 'Vendor is not assigned to this quote'; end if;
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
$function$;
revoke all on function public.ls_quote_offer_write_guard_002b()
  from public, anon, authenticated;

commit;
