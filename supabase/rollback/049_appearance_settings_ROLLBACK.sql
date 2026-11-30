-- Rollback 049: remove only the appearance singleton and its update RPC.
-- Audit records are retained. No commerce, finance, fulfillment, Auth or Storage object is changed.
begin;
set local search_path = pg_catalog, public, pg_temp;

revoke all on function public.ls_save_appearance_049(text, text, text, timestamptz) from public, anon, authenticated;
drop function if exists public.ls_save_appearance_049(text, text, text, timestamptz);
drop policy if exists ls_appearance_public_read_049 on public.ls_appearance_settings_049;
revoke all on public.ls_appearance_settings_049 from public, anon, authenticated;
drop table if exists public.ls_appearance_settings_049;

commit;
