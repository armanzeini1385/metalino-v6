-- 050a: ensure the super_admin role value exists before the control-center
-- migrations that compare the ls_role enum against it (starting with 055).
-- On the live project the value already exists, so this file is a no-op there.
-- On a fresh rebuild it restores the prerequisite that the live database had
-- out of band, so supabase/migrations replays in order without failing.
-- Rollback: 050a_super_admin_enum_bootstrap_ROLLBACK.sql (no-op; Postgres
-- cannot remove an enum value, and profiles may already use it).
begin;
set local search_path = pg_catalog, public, pg_temp;

alter type public.ls_role add value if not exists 'super_admin';

commit;
