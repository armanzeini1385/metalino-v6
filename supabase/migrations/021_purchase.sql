begin;
create table public.ls_purchases_021(id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.ls_profiles(id), offers uuid[] not null, created_at timestamptz not null default now(), unique(customer_id,offers));
create table public.ls_purchase_parts_021(purchase_id uuid not null references public.ls_purchases_021(id),order_id uuid primary key references public.ls_orders(id));
alter table public.ls_purchases_021 enable row level security;
alter table public.ls_purchase_parts_021 enable row level security;
revoke all on public.ls_purchases_021,public.ls_purchase_parts_021 from public,anon,authenticated;
grant select on public.ls_purchases_021,public.ls_purchase_parts_021 to authenticated;
create policy buyer on public.ls_purchases_021 for select to authenticated using(customer_id=(select auth.uid()));
create policy buyer on public.ls_purchase_parts_021 for select to authenticated using(exists(select from public.ls_purchases_021 p where p.id=purchase_id));
create function public.ls_checkout_021(p_offers uuid[]) returns uuid language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare ids uuid[]; pid uuid; item uuid; child uuid; n int; vendors int; quotes int; inserted boolean;
begin
 if auth.uid() is null or coalesce(cardinality(p_offers),0) not between 2 and 32 then raise exception 'Invalid selection';end if;
 select array_agg(distinct a order by a) into ids from unnest(p_offers) a;
 if cardinality(ids)<>cardinality(p_offers) or array_position(ids,null) is not null then raise exception 'Duplicate or missing offer';end if;
 insert into public.ls_purchases_021(customer_id,offers) values(auth.uid(),ids) on conflict(customer_id,offers) do nothing returning id into pid;
 if pid is null then select id into strict pid from public.ls_purchases_021 where customer_id=auth.uid() and offers=ids; return pid; end if;
 select count(*),count(distinct f.vendor_id),count(distinct f.quote_id) into n,vendors,quotes from public.ls_quote_offers f join public.ls_quotes q on q.id=f.quote_id where f.id=any(ids) and q.customer_id=auth.uid();
 if n<>cardinality(ids) or vendors<2 or quotes<>n then raise exception 'Choose one offer per request from at least two vendors'; end if;
 foreach item in array ids loop
 child:=public.ls_accept_quote_offer(item);
 insert into public.ls_purchase_parts_021 values(pid,child);
 end loop; return pid;
end $$;
revoke all on function public.ls_checkout_021(uuid[]) from public,anon;
grant execute on function public.ls_checkout_021(uuid[]) to authenticated;
commit;
