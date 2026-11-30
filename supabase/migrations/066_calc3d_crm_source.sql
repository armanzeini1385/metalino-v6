-- 066: allow the 3D calculator as a real CRM lead source.
-- Impact: widens one existing CHECK constraint on public.ls_crm_leads_060 (source) to add
--   'calculator3d'. No column, row, policy, index or function changes; existing rows stay valid.
-- Rollback: 066_calc3d_crm_source_ROLLBACK.sql (restores the original six-source check; it refuses
--   to run while leads with source 'calculator3d' still exist, so widen again instead of losing data).
begin;
set local search_path = pg_catalog, public, pg_temp;

alter table public.ls_crm_leads_060 drop constraint if exists ls_crm_leads_060_source_check;
alter table public.ls_crm_leads_060 add constraint ls_crm_leads_060_source_check
  check (source = any (array['signup_form', 'manual', 'call', 'website', 'referral', 'campaign', 'calculator3d']));

commit;
