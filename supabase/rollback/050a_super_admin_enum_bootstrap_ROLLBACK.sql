-- Rollback for 050a: intentionally empty.
-- PostgreSQL cannot remove a value from an enum type, and rows may already
-- use 'super_admin'. The value is harmless on its own; role checks still
-- decide access. Restore behavior with a forward migration if ever needed.
begin;
set local search_path = pg_catalog, public, pg_temp;
-- no-op
commit;
