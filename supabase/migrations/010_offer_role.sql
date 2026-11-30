begin;
create or replace function public.ls_submit_itemized_offer(p_quote uuid,p_vendor uuid,p_days integer,p_note text,p_lines jsonb)
returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  oid_new uuid; qvendor uuid; line jsonb; pid uuid; seen uuid[] := '{}';
  qty numeric; price numeric; u text; amount numeric := 0;
begin
  if auth.uid() is null then raise exception 'ورود الزامی است'; end if;
  if not public.ls_is_vendor_member(p_vendor) then raise exception 'عضویت فعال فروشنده الزامی است'; end if;
  perform 1 from public.ls_vendor_users m join public.ls_vendors v on v.id=m.vendor_id
    where m.vendor_id=p_vendor and m.user_id=auth.uid() and v.status='active' and v.verified for share of m,v;
  if not found then raise exception 'فروشگاه مجاز نیست'; end if;
  select vendor_id into qvendor from public.ls_quotes where id=p_quote and status='submitted' for share;
  if not found then raise exception 'استعلام باز نیست'; end if;
  if qvendor is distinct from p_vendor then
    perform 1 from public.ls_quote_vendor_assignments where quote_id=p_quote and vendor_id=p_vendor for share;
    if not found then raise exception 'استعلام به این فروشگاه تخصیص ندارد'; end if;
  end if;
  if p_days is null or p_days not between 1 and 3650 or length(p_note)>2000 or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'پیشنهاد نامعتبر'; end if;
  if jsonb_array_length(p_lines) not between 1 and 100 then raise exception 'تعداد اقلام نامعتبر'; end if;
  insert into public.ls_quote_offers(quote_id,vendor_id,status,total_amount,currency,delivery_days,notes)
    values(p_quote,p_vendor,'draft',0,'IRR',p_days,nullif(trim(p_note),'')) returning id into oid_new;
  for line in select value from jsonb_array_elements(p_lines) loop
    if coalesce(line->>'quantity','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?$' or coalesce(line->>'unit_price','') !~ '^[0-9]{1,16}([.][0-9]{1,2})?$' then raise exception 'دقت مقدار یا قیمت نامعتبر'; end if;
    qty := (line->>'quantity')::numeric; price := (line->>'unit_price')::numeric; pid := (line->>'product_id')::uuid;
    if qty<=0 or price<=0 or round(qty*price,2)<=0 or pid=any(seen) then raise exception 'ردیف نامعتبر یا تکراری'; end if;
    select unit into u from public.ls_products where id=pid and vendor_id=p_vendor and status='active' for share;
    if not found or nullif(trim(u),'') is null then raise exception 'کالا برای این فروشگاه معتبر نیست'; end if;
    insert into public.ls_quote_offer_items(offer_id,product_id,unit,quantity,unit_price) values(oid_new,pid,u,qty,price);
    seen := array_append(seen,pid); amount := amount+round(qty*price,2);
  end loop;
  update public.ls_quote_offers set status='submitted', total_amount=amount, updated_at=now() where id=oid_new;
  return oid_new;
end $$;
commit;
