begin;
-- Refuse to discard rejection decisions. Export and resolve them before rollback.
do $$ begin if exists(select 1 from public.ls_products where rejection_reason is not null) then raise exception 'Resolve outstanding rejection reasons before rollback'; end if; end $$;
drop trigger ls_product_review_guard on public.ls_products;
drop function public.ls_product_review_guard();
alter table public.ls_products drop constraint ls_product_reason_valid, drop column rejection_reason, drop column review_revision;
commit;
