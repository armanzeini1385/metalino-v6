-- 076: add the METALINO team roles to the ls_role enum.
-- Kept in its own file (same pattern as 050a) because a new enum value cannot
-- be used in the same transaction that adds it. 077 uses the values.
-- Rollback: no-op; Postgres cannot remove enum values and profiles may use them.
begin;
set local search_path = pg_catalog, public, pg_temp;

alter type public.ls_role add value if not exists 'marketer';
alter type public.ls_role add value if not exists 'sales_agent';
alter type public.ls_role add value if not exists 'sales_manager';
alter type public.ls_role add value if not exists 'finance_agent';
alter type public.ls_role add value if not exists 'warehouse_agent';
alter type public.ls_role add value if not exists 'office_agent';
alter type public.ls_role add value if not exists 'tech_manager';
alter type public.ls_role add value if not exists 'tech_support';

commit;
