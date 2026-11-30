-- Rollback for 064_support_tickets.
-- Drops only the functions added by that migration and restores the exact
-- pre-migration registry row. No ticket, message or audit row is touched.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_my_ticket_reply_064(uuid, text);
drop function if exists public.ls_my_ticket_detail_064(uuid);
drop function if exists public.ls_my_tickets_064();
drop function if exists public.ls_ticket_create_064(text, text, text, uuid);
drop function if exists public.ls_tickets_triage_064(uuid, smallint, text);
drop function if exists public.ls_tickets_status_064(uuid, text);
drop function if exists public.ls_tickets_assign_064(uuid, uuid);
drop function if exists public.ls_tickets_reply_064(uuid, text, boolean);
drop function if exists public.ls_tickets_detail_064(uuid);
drop function if exists public.ls_tickets_overview_064(text, text, smallint, text, text, int);
drop function if exists public.ls_ticket_sla_064(smallint, timestamptz, timestamptz, timestamptz, timestamptz);
drop function if exists public.ls_ticket_user_064();
drop function if exists public.ls_ticket_actor_064();

update public.ls_module_registry_050 set
  title = 'تیکت پشتیبانی',
  route = null,
  permission = array['customer', 'support', 'admin', 'super_admin'],
  flag_key = null,
  phase = 2,
  status = 'planned',
  sort_order = 160,
  icon = null,
  parent = null,
  description = 'تیکت و SLA',
  updated_at = now()
where key = 'support.ticketing';

commit;
