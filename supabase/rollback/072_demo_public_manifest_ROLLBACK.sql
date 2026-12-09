-- Rollback for 072: removes only the public demo manifest function.
-- Demo rows and the 070 bookkeeping tables are untouched.
drop function if exists public.ls_demo_public_072();
