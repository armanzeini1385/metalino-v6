-- Rollback for 055: drop the 8 triggers and their functions plus helpers.
-- Notification rows already written to ls_notifications_054 are NOT deleted
-- (they are user-visible history; delete separately only with approval).
begin;
set local search_path = pg_catalog, public, pg_temp;

drop trigger if exists ls_notify_order_insert_055 on public.ls_orders;
drop trigger if exists ls_notify_order_status_055 on public.ls_orders;
drop trigger if exists ls_notify_payment_insert_055 on public.ls_payments;
drop trigger if exists ls_notify_payment_status_055 on public.ls_payments;
drop trigger if exists ls_notify_document_insert_055 on public.ls_documents;
drop trigger if exists ls_notify_document_status_055 on public.ls_documents;
drop trigger if exists ls_notify_quote_insert_055 on public.ls_quotes;
drop trigger if exists ls_notify_offer_insert_055 on public.ls_quote_offers;

drop function if exists public.ls_notify_order_insert_055();
drop function if exists public.ls_notify_order_status_055();
drop function if exists public.ls_notify_payment_insert_055();
drop function if exists public.ls_notify_payment_status_055();
drop function if exists public.ls_notify_document_insert_055();
drop function if exists public.ls_notify_document_status_055();
drop function if exists public.ls_notify_quote_insert_055();
drop function if exists public.ls_notify_offer_insert_055();

drop function if exists public.ls_notify_users_055(uuid[], text, text, text, text, jsonb);
drop function if exists public.ls_admin_recipients_055();
drop function if exists public.ls_vendor_recipients_055(uuid);
drop function if exists public.ls_order_status_fa_055(public.ls_order_status);

commit;
