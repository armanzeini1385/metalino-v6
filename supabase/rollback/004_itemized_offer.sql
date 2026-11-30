begin;
drop policy ls_offer_insert_draft_only on public.ls_quote_offers;
drop policy ls_offer_update_draft_only on public.ls_quote_offers;
drop function public.ls_submit_itemized_offer(uuid,uuid,integer,text,jsonb);
commit;
