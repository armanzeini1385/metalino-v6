begin;
set local search_path = pg_catalog, public, pg_temp;
drop policy if exists ls_offer_draft_target on public.ls_quote_offers;
create policy ls_offer_draft_target on public.ls_quote_offers as restrictive for update to authenticated using(true) with check(public.ls_is_admin() or exists(select 1 from public.ls_quotes q where q.id=quote_id and q.status='submitted' and (q.expires_at is null or q.expires_at>clock_timestamp()) and (q.vendor_id=ls_quote_offers.vendor_id or exists(select 1 from public.ls_quote_vendor_assignments a where a.quote_id=q.id and a.vendor_id=ls_quote_offers.vendor_id))));
drop policy if exists ls_quote_update_vendor on public.ls_quotes;
create policy ls_quote_update_vendor on public.ls_quotes as restrictive for update to authenticated using(true) with check(public.ls_is_admin() or vendor_id is null or exists(select 1 from public.ls_vendors v where v.id=vendor_id and v.status='active' and v.verified));
commit;
