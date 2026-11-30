begin;
lock table public.ls_purchases_021,public.ls_purchase_parts_021 in access exclusive mode;
do $$begin if exists(select from public.ls_purchases_021) then raise exception 'Rollback refused: purchases exist'; end if;end$$;
drop function public.ls_checkout_021(uuid[]);
drop table public.ls_purchase_parts_021,public.ls_purchases_021;
commit;
