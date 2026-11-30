begin;
set local search_path=pg_catalog,public;
create or replace function public.ls_guard_vendor_fields() returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$ begin
 if current_user='authenticated' and not public.ls_is_admin() and (to_jsonb(new)-array['name','city','description','updated_at']) is distinct from (to_jsonb(old)-array['name','city','description','updated_at']) then raise exception 'Restricted vendor fields'; end if;return new;end $$;
revoke all on function public.ls_guard_vendor_fields() from public,anon,authenticated;
drop trigger if exists ls_guard_vendor_fields on public.ls_vendors;
create trigger ls_guard_vendor_fields before update on public.ls_vendors for each row execute function public.ls_guard_vendor_fields();
commit;
