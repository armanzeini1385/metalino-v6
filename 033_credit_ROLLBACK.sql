-- Rollback 033: remove advisory credit scores only when no score evidence or
-- downstream consumer exists. Source orders/documents/payments are never changed.
begin;
set local search_path = pg_catalog, public, pg_temp;

lock table public.ls_credit_scores in access exclusive mode;

do $preflight$
declare
  v_blockers text;
begin
  if exists (select 1 from public.ls_credit_scores) then
    raise exception 'Rollback 033 refused: credit score records exist; preserve the evidence and restore manually';
  end if;

  select string_agg(n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ' order by n.nspname, p.proname)
    into v_blockers
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname not in ('pg_catalog', 'information_schema')
    and n.nspname !~ '^pg_toast'
    and p.prosrc is not null
    and p.proname <> 'ls_credit_compute'
    and (
      strpos(lower(p.prosrc), 'ls_credit_scores') > 0
      or strpos(lower(p.prosrc), 'ls_credit_compute') > 0
    );
  if v_blockers is not null then
    raise exception 'Rollback 033 refused: downstream functions depend on credit scores: %', v_blockers;
  end if;

  if exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('v', 'm')
      and n.nspname not in ('pg_catalog', 'information_schema')
      and (
        strpos(lower(pg_get_viewdef(c.oid)), 'ls_credit_scores') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_credit_compute') > 0
      )
  ) then
    raise exception 'Rollback 033 refused: a dependent credit view exists';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_constraint con
    where con.contype = 'f'
      and con.confrelid = 'public.ls_credit_scores'::regclass
      and con.conrelid <> 'public.ls_credit_scores'::regclass
  ) then
    raise exception 'Rollback 033 refused: an external foreign key depends on ls_credit_scores';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_trigger t
    where t.tgrelid = 'public.ls_credit_scores'::regclass
      and not t.tgisinternal
  ) then
    raise exception 'Rollback 033 refused: a custom trigger depends on ls_credit_scores';
  end if;
end
$preflight$;

-- Checks passed; no score rows are deleted.
drop policy if exists ls_credit_scores_select on public.ls_credit_scores;
drop policy if exists ls_credit_scores_no_client_insert on public.ls_credit_scores;
drop policy if exists ls_credit_scores_no_client_update on public.ls_credit_scores;
drop policy if exists ls_credit_scores_no_client_delete on public.ls_credit_scores;

drop function if exists public.ls_credit_compute(uuid);
drop table public.ls_credit_scores;

commit;
