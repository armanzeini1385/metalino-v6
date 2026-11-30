begin;
drop function public.ls_create_stocked_product(uuid,text,text,text,numeric,numeric);
drop policy ls_initial_stock on public.ls_inventory;
drop policy ls_atomic_product on public.ls_products;
commit;
