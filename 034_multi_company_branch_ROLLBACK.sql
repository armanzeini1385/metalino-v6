-- Rollback 034: remove multi-company/branch schema only when it is unused.
-- No company, branch, membership, assignment, or feature-flag row is deleted.
-- If 035 is installed, restore a verified pre-035 backup instead: its branch RPC
-- depends on this schema and 035 itself is intentionally fail-closed.
begin;
set local search_path = pg_catalog, public, pg_temp;

lock table public.ls_orders, public.ls_feature_flags, public.ls_companies,
  public.ls_branches, public.ls_branch_members
  in access exclusive mode;

do $preflight$
declare
  v_blockers text;
begin
  -- branch_id is production data even though the column was added by 034.
  if exists (select 1 from public.ls_orders where branch_id is not null) then
    raise exception 'Rollback 034 refused: orders have branch assignments; preserve them and restore manually';
  end if;
  if exists (select 1 from public.ls_companies) then
    raise exception 'Rollback 034 refused: company records exist';
  end if;
  if exists (select 1 from public.ls_branches) then
    raise exception 'Rollback 034 refused: branch records exist';
  end if;
  if exists (select 1 from public.ls_branch_members) then
    raise exception 'Rollback 034 refused: branch membership records exist';
  end if;
  if exists (select 1 from public.ls_feature_flags) then
    raise exception 'Rollback 034 refused: feature-flag configuration exists; it will not be deleted';
  end if;

  if to_regprocedure('public.ls_assign_order_branch(uuid,uuid)') is not null then
    raise exception 'Rollback 034 refused: 035 branch RPC depends on this schema; restore the verified pre-035 backup';
  end if;

  -- Catch custom/downstream functions, including PL/pgSQL bodies that are not
  -- represented reliably in pg_depend. Only 034-owned helpers are excluded.
  select string_agg(n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ' order by n.nspname, p.proname)
    into v_blockers
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname not in ('pg_catalog', 'information_schema')
    and n.nspname !~ '^pg_toast'
    and p.prosrc is not null
    and p.proname not in (
      'ls_add_branch_member', 'ls_can_manage_branch', 'ls_is_branch_member',
      'ls_is_company_owner', 'ls_multi_company_enabled', 'ls_assign_order_branch'
    )
    and (
      strpos(lower(p.prosrc), 'ls_companies') > 0
      or strpos(lower(p.prosrc), 'ls_branches') > 0
      or strpos(lower(p.prosrc), 'ls_branch_members') > 0
      or strpos(lower(p.prosrc), 'ls_feature_flags') > 0
      or strpos(lower(p.prosrc), 'ls_assign_order_branch') > 0
      or strpos(lower(p.prosrc), 'ls_can_manage_branch') > 0
      or strpos(lower(p.prosrc), 'ls_is_company_owner') > 0
      or strpos(lower(p.prosrc), 'ls_is_branch_member') > 0
      or strpos(lower(p.prosrc), 'ls_multi_company_enabled') > 0
      or strpos(lower(p.prosrc), 'branch_id') > 0
    );
  if v_blockers is not null then
    raise exception 'Rollback 034 refused: downstream functions depend on branch schema: %', v_blockers;
  end if;

  if exists (
    select 1
    from pg_catalog.pg_policy pol
    join pg_catalog.pg_class c on c.oid = pol.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('ls_feature_flags', 'ls_companies', 'ls_branches', 'ls_branch_members')
      and pol.polname not in (
        'ls_ff_select', 'ls_ff_admin_update', 'ls_companies_select',
        'ls_companies_insert', 'ls_companies_update', 'ls_branches_select',
        'ls_branches_insert', 'ls_branches_update', 'ls_bm_select',
        'ls_bm_rpc_only_insert', 'ls_bm_rpc_only_update', 'ls_bm_delete'
      )
  ) then
    raise exception 'Rollback 034 refused: later policies exist on branch tables';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_policy pol
    join pg_catalog.pg_class c on c.oid = pol.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'ls_orders'
      and pol.polname <> 'ls orders access'
      and (
        strpos(lower(coalesce(pg_get_expr(pol.polqual, pol.polrelid), '')), 'branch') > 0
        or strpos(lower(coalesce(pg_get_expr(pol.polwithcheck, pol.polrelid), '')), 'branch') > 0
      )
  ) then
    raise exception 'Rollback 034 refused: a later order policy depends on branch access';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('ls_feature_flags', 'ls_companies', 'ls_branches', 'ls_branch_members')
      and not t.tgisinternal
  ) then
    raise exception 'Rollback 034 refused: custom triggers exist on branch tables';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('v', 'm')
      and n.nspname not in ('pg_catalog', 'information_schema')
      and (
        strpos(lower(pg_get_viewdef(c.oid)), 'ls_companies') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_branches') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_branch_members') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_feature_flags') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_assign_order_branch') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_can_manage_branch') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_is_company_owner') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_is_branch_member') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_multi_company_enabled') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'branch_id') > 0
      )
  ) then
    raise exception 'Rollback 034 refused: a dependent branch view exists';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_constraint con
    where con.contype = 'f'
      and con.confrelid in (
        'public.ls_companies'::regclass, 'public.ls_branches'::regclass,
        'public.ls_branch_members'::regclass, 'public.ls_feature_flags'::regclass
      )
      and con.conrelid not in (
        'public.ls_companies'::regclass, 'public.ls_branches'::regclass,
        'public.ls_branch_members'::regclass, 'public.ls_feature_flags'::regclass
      )
  ) then
    raise exception 'Rollback 034 refused: an external foreign key depends on branch tables';
  end if;
end
$preflight$;

-- Checks passed. Restore the pre-034 order read policy without granting PUBLIC.
drop policy if exists "ls orders access" on public.ls_orders;
create policy "ls orders access" on public.ls_orders
for select to authenticated using (
  customer_id = auth.uid() or public.ls_is_admin() or public.ls_is_vendor_member(vendor_id)
);

drop policy if exists ls_ff_select on public.ls_feature_flags;
drop policy if exists ls_ff_admin_update on public.ls_feature_flags;
drop policy if exists ls_companies_select on public.ls_companies;
drop policy if exists ls_companies_insert on public.ls_companies;
drop policy if exists ls_companies_update on public.ls_companies;
drop policy if exists ls_branches_select on public.ls_branches;
drop policy if exists ls_branches_insert on public.ls_branches;
drop policy if exists ls_branches_update on public.ls_branches;
drop policy if exists ls_bm_select on public.ls_branch_members;
drop policy if exists ls_bm_rpc_only_insert on public.ls_branch_members;
drop policy if exists ls_bm_rpc_only_update on public.ls_branch_members;
drop policy if exists ls_bm_delete on public.ls_branch_members;

drop function if exists public.ls_add_branch_member(uuid,text,boolean);
drop function if exists public.ls_can_manage_branch(uuid);
drop function if exists public.ls_is_branch_member(uuid);
drop function if exists public.ls_is_company_owner(uuid);
drop function if exists public.ls_multi_company_enabled();

drop index if exists public.ls_orders_branch_idx;
alter table public.ls_orders drop constraint if exists ls_orders_branch_id_fkey;
alter table public.ls_orders drop column if exists branch_id;
drop table public.ls_branch_members;
drop table public.ls_branches;
drop table public.ls_companies;
drop table public.ls_feature_flags;

commit;
