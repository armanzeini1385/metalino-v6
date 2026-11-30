-- Rollback 002b: remove the offer foundation only when it is unused.
-- Later migrations (003 onward) depend on these tables and helpers. Roll those
-- migrations back first, or restore a verified backup; this script never cascades.
-- The pre-existing ls_my_vendor_application() helper is deliberately retained in
-- its hardened 002b form rather than restoring its older, weaker search_path.
begin;
set local search_path = pg_catalog, public, pg_temp;

lock table public.ls_quote_offers, public.ls_quote_offer_items,
  public.ls_quote_vendor_assignments, public.ls_quotes, public.ls_quote_items
  in access exclusive mode;

do $preflight$
declare
  v_blockers text;
begin
  -- Refuse to destroy offer/assignment records or expose quote records by
  -- removing the restrictive 002b policies.
  if exists (select 1 from public.ls_quote_offers) then
    raise exception 'Rollback 002b refused: quote offers exist; preserve them and restore manually';
  end if;
  if exists (select 1 from public.ls_quote_offer_items) then
    raise exception 'Rollback 002b refused: quote offer items exist; preserve them and restore manually';
  end if;
  if exists (select 1 from public.ls_quote_vendor_assignments) then
    raise exception 'Rollback 002b refused: quote vendor assignments exist; preserve them and restore manually';
  end if;
  if exists (select 1 from public.ls_quotes) then
    raise exception 'Rollback 002b refused: quotes exist; removing their restrictive policies would weaken access controls';
  end if;
  if exists (select 1 from public.ls_quote_items) then
    raise exception 'Rollback 002b refused: quote items exist; removing their restrictive policies would weaken access controls';
  end if;

  -- 035 is fail-closed and cannot be safely reversed by this script.
  if to_regprocedure('public.ls_assign_order_branch(uuid,uuid)') is not null then
    raise exception 'Rollback 002b refused: 035 is installed; restore the verified pre-035 backup instead';
  end if;

  -- Do not orphan the ACL snapshot maintained by 009.
  if to_regclass('ls_acl_009.previous') is not null
    and exists (
      select 1 from ls_acl_009.previous
      where sig like '%ls_quote_has_vendor_assignment%'
    ) then
    raise exception 'Rollback 002b refused: 009 ACL snapshot rows depend on ls_quote_has_vendor_assignment';
  end if;

  -- PL/pgSQL bodies do not reliably appear in pg_depend. Inspect source text
  -- conservatively so a later RPC cannot be left pointing at removed tables.
  select string_agg(n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ' order by n.nspname, p.proname)
    into v_blockers
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname not in ('pg_catalog', 'information_schema')
    and n.nspname !~ '^pg_toast'
    and p.prosrc is not null
    and p.proname not in (
      'ls_quote_has_vendor_assignment', 'ls_quote_direct_write_guard_002b',
      'ls_quote_offer_write_guard_002b', 'ls_quote_offer_accept_guard_002b',
      'ls_quote_accept_guard_002b', 'ls_quote_offer_item_guard_002b',
      'ls_my_vendor_application'
    )
    and (
      strpos(lower(p.prosrc), 'ls_quote_offers') > 0
      or strpos(lower(p.prosrc), 'ls_quote_offer_items') > 0
      or strpos(lower(p.prosrc), 'ls_quote_vendor_assignments') > 0
      or strpos(lower(p.prosrc), 'ls_quote_has_vendor_assignment') > 0
    );
  if v_blockers is not null then
    raise exception 'Rollback 002b refused: downstream functions depend on the foundation: %', v_blockers;
  end if;

  if exists (
    select 1
    from pg_catalog.pg_policy pol
    join pg_catalog.pg_class c on c.oid = pol.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('ls_quote_offers', 'ls_quote_offer_items', 'ls_quote_vendor_assignments')
      and pol.polname not in ('ls_offers_select_related_002b', 'ls_offer_items_select_related_002b', 'ls_quote_assignments_select_002b')
  ) then
    raise exception 'Rollback 002b refused: later policies exist on the offer foundation';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('ls_quote_offers', 'ls_quote_offer_items', 'ls_quote_vendor_assignments')
      and not t.tgisinternal
      and t.tgname not in ('trg_ls_quote_offer_write_002b', 'trg_ls_quote_offer_accept_002b', 'trg_ls_quote_offers_updated_002b', 'trg_ls_quote_offer_item_002b')
  ) then
    raise exception 'Rollback 002b refused: later triggers exist on the offer foundation';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('v', 'm')
      and n.nspname not in ('pg_catalog', 'information_schema')
      and (
        strpos(lower(pg_get_viewdef(c.oid)), 'ls_quote_offers') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_quote_offer_items') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_quote_vendor_assignments') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_quote_has_vendor_assignment') > 0
      )
  ) then
    raise exception 'Rollback 002b refused: a dependent view exists';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_constraint con
    where con.contype = 'f'
      and con.confrelid in (
        'public.ls_quote_offers'::regclass,
        'public.ls_quote_offer_items'::regclass,
        'public.ls_quote_vendor_assignments'::regclass
      )
      and con.conrelid not in (
        'public.ls_quote_offers'::regclass,
        'public.ls_quote_offer_items'::regclass,
        'public.ls_quote_vendor_assignments'::regclass
      )
  ) then
    raise exception 'Rollback 002b refused: an external foreign key depends on the offer foundation';
  end if;
end
$preflight$;

-- All row and dependency checks have passed. Remove only 002b-owned objects.
drop policy if exists ls_quotes_select_related_002b on public.ls_quotes;
drop policy if exists ls_quotes_insert_draft_002b on public.ls_quotes;
drop policy if exists ls_quotes_update_draft_002b on public.ls_quotes;
drop policy if exists ls_quotes_delete_draft_002b on public.ls_quotes;
drop policy if exists ls_quote_items_select_related_002b on public.ls_quote_items;
drop policy if exists ls_quote_items_write_draft_002b on public.ls_quote_items;
drop policy if exists ls_quote_items_update_draft_002b on public.ls_quote_items;
drop policy if exists ls_quote_items_delete_draft_002b on public.ls_quote_items;
drop policy if exists ls_offers_select_related_002b on public.ls_quote_offers;
drop policy if exists ls_offer_items_select_related_002b on public.ls_quote_offer_items;
drop policy if exists ls_quote_assignments_select_002b on public.ls_quote_vendor_assignments;

drop trigger if exists trg_ls_quote_direct_write_002b on public.ls_quotes;
drop trigger if exists trg_ls_quote_offer_write_002b on public.ls_quote_offers;
drop trigger if exists trg_ls_quote_offer_accept_002b on public.ls_quote_offers;
drop trigger if exists trg_ls_quote_offer_item_002b on public.ls_quote_offer_items;
drop trigger if exists trg_ls_quote_offers_updated_002b on public.ls_quote_offers;

drop function if exists public.ls_quote_direct_write_guard_002b();
drop function if exists public.ls_quote_offer_write_guard_002b();
drop function if exists public.ls_quote_offer_accept_guard_002b();
drop function if exists public.ls_quote_accept_guard_002b();
drop function if exists public.ls_quote_offer_item_guard_002b();
drop function if exists public.ls_quote_has_vendor_assignment(uuid);

drop table public.ls_quote_offer_items;
drop table public.ls_quote_offers;
drop table public.ls_quote_vendor_assignments;

commit;
