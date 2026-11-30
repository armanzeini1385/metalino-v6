begin;
drop policy ls_quote_update_vendor on public.ls_quotes;
drop policy ls_offer_draft_target on public.ls_quote_offers;
commit;
