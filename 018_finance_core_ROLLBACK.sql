-- Rollback 018: remove finance core only when every finance table is empty.
-- Configuration rows are data too: the seeded ls_finance_settings rows make a
-- normal installed database refuse this rollback. Preserve/export them and use
-- a verified backup for a full down migration; never delete ledger evidence.
begin;
set local search_path = pg_catalog, public, pg_temp;

lock table public.ls_payments, public.ls_refunds, public.ls_settlements,
  public.ls_finance_events, public.ls_finance_settings
  in access exclusive mode;

do $preflight$
declare
  v_blockers text;
begin
  if exists (select 1 from public.ls_payments) then
    raise exception 'Rollback 018 refused: payment records exist';
  end if;
  if exists (select 1 from public.ls_refunds) then
    raise exception 'Rollback 018 refused: refund records exist';
  end if;
  if exists (select 1 from public.ls_settlements) then
    raise exception 'Rollback 018 refused: settlement records exist';
  end if;
  if exists (select 1 from public.ls_finance_events) then
    raise exception 'Rollback 018 refused: immutable finance ledger events exist';
  end if;
  if exists (select 1 from public.ls_finance_settings) then
    raise exception 'Rollback 018 refused: finance configuration rows exist; export them and restore from a verified backup';
  end if;

  -- Includes 033 credit computation and any custom RPC that consumes finance
  -- tables, enums, views, or helper functions. Later replacements of 018-owned
  -- function names are intentionally excluded because they are dropped below.
  select string_agg(n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ' order by n.nspname, p.proname)
    into v_blockers
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname not in ('pg_catalog', 'information_schema')
    and n.nspname !~ '^pg_toast'
    and p.prosrc is not null
    and p.proname not in (
      'ls_finance_settings_touch_018', 'ls_finance_setting_number_018',
      'ls_finance_vendor_balance', 'ls_finance_confirm_payment',
      'ls_finance_record_payment', 'ls_finance_decide_settlement',
      'ls_finance_request_settlement', 'ls_finance_pay_settlement',
      'ls_finance_record_refund', 'ls_finance_events_immutable_018'
    )
    and (
      strpos(lower(p.prosrc), 'ls_payments') > 0
      or strpos(lower(p.prosrc), 'ls_refunds') > 0
      or strpos(lower(p.prosrc), 'ls_settlements') > 0
      or strpos(lower(p.prosrc), 'ls_finance_events') > 0
      or strpos(lower(p.prosrc), 'ls_finance_settings') > 0
      or strpos(lower(p.prosrc), 'ls_finance_') > 0
      or strpos(lower(p.prosrc), 'ls_payment_status') > 0
      or strpos(lower(p.prosrc), 'ls_refund_status') > 0
      or strpos(lower(p.prosrc), 'ls_settlement_status') > 0
      or strpos(lower(p.prosrc), 'ls_finance_order_summary') > 0
      or strpos(lower(p.prosrc), 'ls_crm_customer_360') > 0
    );
  if v_blockers is not null then
    raise exception 'Rollback 018 refused: downstream functions depend on finance core: %', v_blockers;
  end if;

  if exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('v', 'm')
      and n.nspname not in ('pg_catalog', 'information_schema')
      and not (n.nspname = 'public' and c.relname in ('ls_finance_order_summary', 'ls_crm_customer_360'))
      and (
        strpos(lower(pg_get_viewdef(c.oid)), 'ls_payments') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_refunds') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_settlements') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_finance_events') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_finance_settings') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_finance_order_summary') > 0
        or strpos(lower(pg_get_viewdef(c.oid)), 'ls_crm_customer_360') > 0
      )
  ) then
    raise exception 'Rollback 018 refused: an external finance view exists';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_constraint con
    where con.contype = 'f'
      and con.confrelid in (
        'public.ls_payments'::regclass, 'public.ls_refunds'::regclass,
        'public.ls_settlements'::regclass, 'public.ls_finance_events'::regclass,
        'public.ls_finance_settings'::regclass
      )
      and con.conrelid not in (
        'public.ls_payments'::regclass, 'public.ls_refunds'::regclass,
        'public.ls_settlements'::regclass, 'public.ls_finance_events'::regclass,
        'public.ls_finance_settings'::regclass
      )
  ) then
    raise exception 'Rollback 018 refused: an external foreign key depends on finance core';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_policy pol
    join pg_catalog.pg_class c on c.oid = pol.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('ls_payments', 'ls_refunds', 'ls_settlements', 'ls_finance_events', 'ls_finance_settings')
      and pol.polname not in (
        'ls_payments_read_018', 'ls_refunds_read_018', 'ls_settlements_read_018',
        'ls_finance_events_read_018', 'ls_finance_settings_admin_018',
        'admin_all_ls_finance_settings'
      )
  ) then
    raise exception 'Rollback 018 refused: later policies exist on finance tables';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('ls_payments', 'ls_refunds', 'ls_settlements', 'ls_finance_events', 'ls_finance_settings')
      and not t.tgisinternal
      and t.tgname not in ('trg_ls_finance_events_immutable_018', 'trg_ls_finance_events_truncate_018', 'trg_ls_finance_settings_touch_018')
  ) then
    raise exception 'Rollback 018 refused: later triggers exist on finance tables';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_depend d
    join pg_catalog.pg_class c on c.oid = d.objid and d.classid = 'pg_class'::regclass
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where d.refclassid = 'pg_type'::regclass
      and d.refobjid in (
        'public.ls_payment_status'::regtype,
        'public.ls_refund_status'::regtype,
        'public.ls_settlement_status'::regtype
      )
      and not (
        n.nspname = 'public'
        and c.relname in ('ls_payments', 'ls_refunds', 'ls_settlements', 'ls_finance_events', 'ls_finance_settings')
      )
  ) then
    raise exception 'Rollback 018 refused: an external relation uses a finance enum';
  end if;
end
$preflight$;

-- Checks passed; no finance or configuration records are deleted.
drop view public.ls_finance_order_summary;
drop view public.ls_crm_customer_360;

drop trigger if exists trg_ls_finance_events_immutable_018 on public.ls_finance_events;
drop trigger if exists trg_ls_finance_events_truncate_018 on public.ls_finance_events;
drop trigger if exists trg_ls_finance_settings_touch_018 on public.ls_finance_settings;

drop policy if exists ls_payments_read_018 on public.ls_payments;
drop policy if exists ls_refunds_read_018 on public.ls_refunds;
drop policy if exists ls_settlements_read_018 on public.ls_settlements;
drop policy if exists ls_finance_events_read_018 on public.ls_finance_events;
drop policy if exists ls_finance_settings_admin_018 on public.ls_finance_settings;
drop policy if exists admin_all_ls_finance_settings on public.ls_finance_settings;

drop function if exists public.ls_finance_settings_touch_018();
drop function if exists public.ls_finance_setting_number_018(text,numeric);
drop function if exists public.ls_finance_vendor_balance(uuid);
drop function if exists public.ls_finance_confirm_payment(uuid);
drop function if exists public.ls_finance_record_payment(uuid,numeric,text,text,text,timestamptz,text);
drop function if exists public.ls_finance_decide_settlement(uuid,boolean,numeric,text);
drop function if exists public.ls_finance_request_settlement(uuid,numeric,text);
drop function if exists public.ls_finance_pay_settlement(uuid,text);
drop function if exists public.ls_finance_record_refund(uuid,numeric,text,text);
drop function if exists public.ls_finance_events_immutable_018();

drop table public.ls_finance_events;
drop table public.ls_refunds;
drop table public.ls_settlements;
drop table public.ls_payments;
drop table public.ls_finance_settings;

drop type public.ls_payment_status;
drop type public.ls_refund_status;
drop type public.ls_settlement_status;

commit;
