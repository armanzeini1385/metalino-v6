-- 042: trigger-only guards must not be client-callable through PUBLIC.
begin;
set local search_path = pg_catalog, public, pg_temp;

revoke all on function public.ls_commerce_deny() from public, anon, authenticated;
revoke all on function public.ls_price_close_only() from public, anon, authenticated;

commit;
