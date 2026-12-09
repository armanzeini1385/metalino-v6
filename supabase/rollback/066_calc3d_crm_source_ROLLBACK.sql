-- Rollback for 066: restore the original CRM source check.
begin;
set local search_path = pg_catalog, public, pg_temp;

do $guard$
begin
  if exists (select 1 from public.ls_crm_leads_060 where source = 'calculator3d') then
    raise exception 'Some CRM leads still use source calculator3d; archive or re-source them before restoring the original constraint.';
  end if;
end
$guard$;

alter table public.ls_crm_leads_060 drop constraint if exists ls_crm_leads_060_source_check;
alter table public.ls_crm_leads_060 add constraint ls_crm_leads_060_source_check
  check (source = any (array['signup_form', 'manual', 'call', 'website', 'referral', 'campaign']));

commit;
