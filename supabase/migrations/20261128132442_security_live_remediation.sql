-- Close live privilege drift without changing business rows.
begin;
set local search_path = pg_catalog, public, pg_temp;

do $preflight$
declare
  relation_name text;
  function_signature text;
begin
  foreach relation_name in array array[
    'public.ls_reservation_issues_017',
    'public.ls_order_holds',
    'ls_acl_009.previous'
  ] loop
    if to_regclass(relation_name) is null then
      raise exception 'Security remediation preflight failed: % is missing', relation_name;
    end if;
  end loop;
  foreach function_signature in array array[
    'public.guard_017_ls_inventory()',
    'public.guard_017_ls_order_holds()',
    'public.guard_017_ls_order_items()',
    'public.guard_017_ls_orders()',
    'public.ls_doc_log_insert()',
    'public.ls_publish_ready()',
    'public.ls_record_stock()',
    'public.ls_shipping_transition_019()',
    'public.rls_auto_enable()',
    'public.ls_touch_updated_at()'
  ] loop
    if to_regprocedure(function_signature) is null then
      raise exception 'Security remediation preflight failed: % is missing', function_signature;
    end if;
  end loop;
end $preflight$;

do $view_hardening$
declare
  v_definition text;
begin
  select pg_get_viewdef('public.ls_reservation_issues_017'::regclass, true)
    into strict v_definition;
  execute format(
    'create or replace view public.ls_reservation_issues_017 with (security_invoker = true) as %s',
    v_definition
  );
end $view_hardening$;
revoke all on public.ls_reservation_issues_017 from public, anon, authenticated;

revoke all on table public.ls_order_holds from public, anon, authenticated;
drop policy if exists ls_order_holds_deny_client_049 on public.ls_order_holds;
create policy ls_order_holds_deny_client_049 on public.ls_order_holds
  as restrictive for all to public
  using (false) with check (false);

drop policy if exists ls_acl_previous_deny_client_049 on ls_acl_009.previous;
create policy ls_acl_previous_deny_client_049 on ls_acl_009.previous
  as restrictive for all to public
  using (false) with check (false);

revoke all on function public.guard_017_ls_inventory(),
  public.guard_017_ls_order_holds(),
  public.guard_017_ls_order_items(),
  public.guard_017_ls_orders(),
  public.ls_doc_log_insert(),
  public.ls_publish_ready(),
  public.ls_record_stock(),
  public.ls_shipping_transition_019(),
  public.rls_auto_enable()
  from public, anon, authenticated;

alter function public.ls_touch_updated_at()
  set search_path = pg_catalog, pg_temp;
alter function public.ls_doc_log_insert()
  set search_path = pg_catalog, pg_temp;

commit;
