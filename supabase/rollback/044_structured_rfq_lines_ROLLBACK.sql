-- Rollback is intentionally fail-closed: structured requests and accepted-order
-- lineage must not be rewritten or weakened by removing their validation.
begin;
set local search_path = pg_catalog, public, pg_temp;
do $$ begin
  raise exception 'ROLLBACK 044 FAILED CLOSED: removing structured RFQ validation or offer-item lineage would allow mismatched offers and orders. Preserve the additive columns and deploy a forward corrective migration after a verified backup and impact review.';
end $$;
commit;
