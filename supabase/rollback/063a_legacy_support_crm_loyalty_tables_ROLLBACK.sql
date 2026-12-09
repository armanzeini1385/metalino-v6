-- Rollback for 063a: legacy support, CRM and loyalty tables.
-- Fail-closed: refuses to run while any of the thirteen tables contains rows,
-- so real tickets, CRM notes, loyalty ledger entries or vendor applications
-- cannot be destroyed by a rollback. The shared ls_audit_rpc() function is
-- left in place; dropping ls_tickets removes its trigger.
begin;
set local search_path = pg_catalog, public, pg_temp;

do $$
declare
  v_total bigint;
begin
  select
    (select count(*) from public.ls_tickets)
    + (select count(*) from public.ls_ticket_messages)
    + (select count(*) from public.ls_crm_tags)
    + (select count(*) from public.ls_crm_customer_tags)
    + (select count(*) from public.ls_crm_notes)
    + (select count(*) from public.ls_crm_tasks)
    + (select count(*) from public.ls_commission_rules)
    + (select count(*) from public.ls_credit_score_rules)
    + (select count(*) from public.ls_loyalty_settings)
    + (select count(*) from public.ls_loyalty_tiers)
    + (select count(*) from public.ls_loyalty_ledger)
    + (select count(*) from public.ls_product_specs)
    + (select count(*) from public.ls_vendor_applications)
  into v_total;
  if v_total > 0 then
    raise exception 'Refusing to drop legacy support/CRM/loyalty tables: % rows still exist', v_total;
  end if;
end $$;

drop table if exists public.ls_ticket_messages;
drop table if exists public.ls_crm_customer_tags;
drop table if exists public.ls_crm_tasks;
drop table if exists public.ls_crm_notes;
drop table if exists public.ls_crm_tags;
drop table if exists public.ls_tickets;
drop table if exists public.ls_commission_rules;
drop table if exists public.ls_credit_score_rules;
drop table if exists public.ls_loyalty_ledger;
drop table if exists public.ls_loyalty_settings;
drop table if exists public.ls_loyalty_tiers;
drop table if exists public.ls_product_specs;
drop table if exists public.ls_vendor_applications;

commit;
