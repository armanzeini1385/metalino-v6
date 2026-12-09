-- Rollback for migration 070.
--
-- IMPORTANT: if demo data is currently loaded, first run
--   select public.ls_demo_purge_070('پاک کن');
-- as a signed-in super administrator (or press the purge button in the app),
-- so the tracked demo rows and demo accounts are removed. Dropping the
-- bookkeeping tables without purging leaves demo rows in place and loses the
-- manifest that identifies them.
--
-- Effects:
--   * removes the two bookkeeping tables and all five functions;
--   * does not touch any row of real data.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_demo_purge_070(text);
drop function if exists public.ls_demo_seed_070();
drop function if exists public.ls_demo_status_070();
drop function if exists public.ls_demo_mode_070();
drop function if exists public.ls_demo_track_070(text, uuid);

drop table if exists public.ls_demo_objects_070;
drop table if exists public.ls_demo_runs_070;

commit;
