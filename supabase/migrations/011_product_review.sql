begin;
-- Existing drafts are pending; rejected records remain non-public drafts.
alter table public.ls_products
 add column if not exists rejection_reason text,
 add column if not exists review_revision bigint not null default 0;
alter table public.ls_products drop constraint if exists ls_product_reason_valid;
alter table public.ls_products
 add constraint ls_product_reason_valid check (rejection_reason is null or (status='draft' and length(trim(rejection_reason)) between 1 and 2000));
create or replace function public.ls_product_review_guard() returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
 if not coalesce(public.ls_is_admin(),false) then
  if new.status <> 'draft' or new.rejection_reason is not null then raise exception 'Admin review required'; end if;
  if tg_op='UPDATE' then
   if old.status <> 'draft' or new.vendor_id is distinct from old.vendor_id or new.id<>old.id then raise exception 'Draft ownership is immutable'; end if;
  end if;
 end if;
 if tg_op='UPDATE' then new.review_revision:=old.review_revision+1; else new.review_revision:=0; end if;
 return new;
end $$;
revoke all on function public.ls_product_review_guard() from public,anon,authenticated;
drop trigger if exists ls_product_review_guard on public.ls_products;
create trigger ls_product_review_guard before insert or update on public.ls_products for each row execute function public.ls_product_review_guard();
commit;
