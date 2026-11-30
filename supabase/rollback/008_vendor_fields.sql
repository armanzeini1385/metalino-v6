begin;
set local search_path=pg_catalog,public;
drop trigger ls_guard_vendor_fields on public.ls_vendors;drop function public.ls_guard_vendor_fields();
commit;
