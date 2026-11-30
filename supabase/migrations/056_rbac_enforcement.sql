-- 056: enforce ls_has_permission_053 inside the existing business RPCs.
-- Impact: behavior-preserving for current roles. Each protected RPC is renamed
-- to <name>_pre056 (body untouched, exactly as deployed) and a thin
-- SECURITY DEFINER wrapper under the original name calls a guard, then the
-- original. Execute on *_pre056 is revoked from anon/authenticated so the
-- guard cannot be bypassed by calling the renamed function directly.
-- The guard allows: no-JWT contexts (service_role / automation), super_admin,
-- and any role with allowed=true for (module, action). Otherwise it raises.
-- Baseline override rows are seeded ONLY to match the live role checks that
-- already exist inside each function (see seeds). Explicit admin denials in
-- the RBAC UI therefore now take effect, and no current flow is restricted
-- unless a super_admin sets allowed=false.
-- Rollback: 056_rbac_enforcement_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

-- ------------------------------------------------------------------ guard --

create or replace function public.ls_permission_guard_056(p_module text, p_action text)
returns void
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  if auth.uid() is null then
    return; -- server-side / service_role context
  end if;
  if public.ls_has_permission_053(p_module, p_action) then
    return;
  end if;
  raise warning 'rbac denied % for actor %', p_module || '.' || p_action, auth.uid();
  raise exception 'Permission denied for %.%', p_module, p_action;
end;
$$;
revoke all on function public.ls_permission_guard_056(text, text) from public, anon;
grant execute on function public.ls_permission_guard_056(text, text) to authenticated, service_role;

-- ------------------------------------------------------- baseline overrides --
-- Rows mirror the role checks already implemented in the live function bodies.
-- updated_by stays null so the rollback can remove exactly these seeds.

insert into public.ls_role_permissions_053(role, module_key, action, allowed, updated_by)
select v.role, v.module_key, v.action, true, null
from (values
  ('customer',     'core.rfq',       'create'),
  ('vendor_owner', 'core.rfq',       'create'),
  ('vendor_staff', 'core.rfq',       'create'),
  ('admin',        'core.rfq',       'create'),
  ('vendor_owner', 'core.market',    'create'),
  ('vendor_staff', 'core.market',    'create'),
  ('admin',        'core.market',    'create'),
  ('vendor_owner', 'core.market',    'edit'),
  ('vendor_staff', 'core.market',    'edit'),
  ('admin',        'core.market',    'edit'),
  ('admin',        'core.orders',    'edit'),
  ('operations',   'core.operations','edit'),
  ('qc',           'core.operations','edit'),
  ('admin',        'core.operations','edit'),
  ('customer',     'core.finance',   'create'),
  ('vendor_owner', 'core.finance',   'create'),
  ('vendor_staff', 'core.finance',   'create'),
  ('admin',        'core.finance',   'create'),
  ('admin',        'core.finance',   'approve'),
  ('customer',     'core.documents', 'create'),
  ('vendor_owner', 'core.documents', 'create'),
  ('vendor_staff', 'core.documents', 'create'),
  ('admin',        'core.documents', 'approve')
) v(role, module_key, action)
on conflict (role, module_key, action) do nothing;

-- ------------------------------------------------------- rename originals --

do $$
begin
  if to_regprocedure('public.ls_submit_quote(text,uuid[])') is not null
     and to_regprocedure('public.ls_submit_quote_pre056(text,uuid[])') is null then
    alter function public.ls_submit_quote(text, uuid[]) rename to ls_submit_quote_pre056;
  end if;
  if to_regprocedure('public.ls_submit_itemized_offer(uuid,uuid,integer,text,jsonb)') is not null
     and to_regprocedure('public.ls_submit_itemized_offer_pre056(uuid,uuid,integer,text,jsonb)') is null then
    alter function public.ls_submit_itemized_offer(uuid, uuid, integer, text, jsonb)
      rename to ls_submit_itemized_offer_pre056;
  end if;
  if to_regprocedure('public.ls_create_stocked_product(uuid,text,text,text,numeric,numeric)') is not null
     and to_regprocedure('public.ls_create_stocked_product_pre056(uuid,text,text,text,numeric,numeric)') is null then
    alter function public.ls_create_stocked_product(uuid, text, text, text, numeric, numeric)
      rename to ls_create_stocked_product_pre056;
  end if;
  if to_regprocedure('public.ls_manage_product_value(uuid,text,numeric)') is not null
     and to_regprocedure('public.ls_manage_product_value_pre056(uuid,text,numeric)') is null then
    alter function public.ls_manage_product_value(uuid, text, numeric)
      rename to ls_manage_product_value_pre056;
  end if;
  if to_regprocedure('public.ls_adjust_free(uuid,numeric,text,uuid)') is not null
     and to_regprocedure('public.ls_adjust_free_pre056(uuid,numeric,text,uuid)') is null then
    alter function public.ls_adjust_free(uuid, numeric, text, uuid)
      rename to ls_adjust_free_pre056;
  end if;
  if to_regprocedure('public.ls_update_order_status(uuid,ls_order_status,text)') is not null
     and to_regprocedure('public.ls_update_order_status_pre056(uuid,ls_order_status,text)') is null then
    alter function public.ls_update_order_status(uuid, ls_order_status, text)
      rename to ls_update_order_status_pre056;
  end if;
  if to_regprocedure('public.ls_operations_transition_037(uuid,ls_order_status,text)') is not null
     and to_regprocedure('public.ls_operations_transition_037_pre056(uuid,ls_order_status,text)') is null then
    alter function public.ls_operations_transition_037(uuid, ls_order_status, text)
      rename to ls_operations_transition_037_pre056;
  end if;
  if to_regprocedure('public.ls_operations_dispatch_037(uuid,text,text,text,text,text,numeric,text,text)') is not null
     and to_regprocedure('public.ls_operations_dispatch_037_pre056(uuid,text,text,text,text,text,numeric,text,text)') is null then
    alter function public.ls_operations_dispatch_037(uuid, text, text, text, text, text, numeric, text, text)
      rename to ls_operations_dispatch_037_pre056;
  end if;
  if to_regprocedure('public.ls_finance_record_payment(uuid,numeric,text,text,text,timestamptz,text)') is not null
     and to_regprocedure('public.ls_finance_record_payment_pre056(uuid,numeric,text,text,text,timestamptz,text)') is null then
    alter function public.ls_finance_record_payment(uuid, numeric, text, text, text, timestamptz, text)
      rename to ls_finance_record_payment_pre056;
  end if;
  if to_regprocedure('public.ls_finance_confirm_payment(uuid)') is not null
     and to_regprocedure('public.ls_finance_confirm_payment_pre056(uuid)') is null then
    alter function public.ls_finance_confirm_payment(uuid) rename to ls_finance_confirm_payment_pre056;
  end if;
  if to_regprocedure('public.ls_finance_record_refund(uuid,numeric,text,text)') is not null
     and to_regprocedure('public.ls_finance_record_refund_pre056(uuid,numeric,text,text)') is null then
    alter function public.ls_finance_record_refund(uuid, numeric, text, text)
      rename to ls_finance_record_refund_pre056;
  end if;
  if to_regprocedure('public.ls_finance_request_settlement(uuid,numeric,text)') is not null
     and to_regprocedure('public.ls_finance_request_settlement_pre056(uuid,numeric,text)') is null then
    alter function public.ls_finance_request_settlement(uuid, numeric, text)
      rename to ls_finance_request_settlement_pre056;
  end if;
  if to_regprocedure('public.ls_finance_decide_settlement(uuid,boolean,numeric,text)') is not null
     and to_regprocedure('public.ls_finance_decide_settlement_pre056(uuid,boolean,numeric,text)') is null then
    alter function public.ls_finance_decide_settlement(uuid, boolean, numeric, text)
      rename to ls_finance_decide_settlement_pre056;
  end if;
  if to_regprocedure('public.ls_finance_pay_settlement(uuid,text)') is not null
     and to_regprocedure('public.ls_finance_pay_settlement_pre056(uuid,text)') is null then
    alter function public.ls_finance_pay_settlement(uuid, text)
      rename to ls_finance_pay_settlement_pre056;
  end if;
  if to_regprocedure('public.ls_document_finalize(uuid,text,text,text,text,bigint)') is not null
     and to_regprocedure('public.ls_document_finalize_pre056(uuid,text,text,text,text,bigint)') is null then
    alter function public.ls_document_finalize(uuid, text, text, text, text, bigint)
      rename to ls_document_finalize_pre056;
  end if;
  if to_regprocedure('public.ls_doc_review(uuid,text,text)') is not null
     and to_regprocedure('public.ls_doc_review_pre056(uuid,text,text)') is null then
    alter function public.ls_doc_review(uuid, text, text)
      rename to ls_doc_review_pre056;
  end if;
end
$$;

-- internal bodies are no longer directly callable by browser roles
revoke all on function public.ls_submit_quote_pre056(text, uuid[]) from public, anon, authenticated;
revoke all on function public.ls_submit_itemized_offer_pre056(uuid, uuid, integer, text, jsonb) from public, anon, authenticated;
revoke all on function public.ls_create_stocked_product_pre056(uuid, text, text, text, numeric, numeric) from public, anon, authenticated;
revoke all on function public.ls_manage_product_value_pre056(uuid, text, numeric) from public, anon, authenticated;
revoke all on function public.ls_adjust_free_pre056(uuid, numeric, text, uuid) from public, anon, authenticated;
revoke all on function public.ls_update_order_status_pre056(uuid, ls_order_status, text) from public, anon, authenticated;
revoke all on function public.ls_operations_transition_037_pre056(uuid, ls_order_status, text) from public, anon, authenticated;
revoke all on function public.ls_operations_dispatch_037_pre056(uuid, text, text, text, text, text, numeric, text, text) from public, anon, authenticated;
revoke all on function public.ls_finance_record_payment_pre056(uuid, numeric, text, text, text, timestamptz, text) from public, anon, authenticated;
revoke all on function public.ls_finance_confirm_payment_pre056(uuid) from public, anon, authenticated;
revoke all on function public.ls_finance_record_refund_pre056(uuid, numeric, text, text) from public, anon, authenticated;
revoke all on function public.ls_finance_request_settlement_pre056(uuid, numeric, text) from public, anon, authenticated;
revoke all on function public.ls_finance_decide_settlement_pre056(uuid, boolean, numeric, text) from public, anon, authenticated;
revoke all on function public.ls_finance_pay_settlement_pre056(uuid, text) from public, anon, authenticated;
revoke all on function public.ls_document_finalize_pre056(uuid, text, text, text, text, bigint) from public, anon, authenticated;
revoke all on function public.ls_doc_review_pre056(uuid, text, text) from public, anon, authenticated;

grant execute on function public.ls_submit_quote_pre056(text, uuid[]) to service_role;
grant execute on function public.ls_submit_itemized_offer_pre056(uuid, uuid, integer, text, jsonb) to service_role;
grant execute on function public.ls_create_stocked_product_pre056(uuid, text, text, text, numeric, numeric) to service_role;
grant execute on function public.ls_manage_product_value_pre056(uuid, text, numeric) to service_role;
grant execute on function public.ls_adjust_free_pre056(uuid, numeric, text, uuid) to service_role;
grant execute on function public.ls_update_order_status_pre056(uuid, ls_order_status, text) to service_role;
grant execute on function public.ls_operations_transition_037_pre056(uuid, ls_order_status, text) to service_role;
grant execute on function public.ls_operations_dispatch_037_pre056(uuid, text, text, text, text, text, numeric, text, text) to service_role;
grant execute on function public.ls_finance_record_payment_pre056(uuid, numeric, text, text, text, timestamptz, text) to service_role;
grant execute on function public.ls_finance_confirm_payment_pre056(uuid) to service_role;
grant execute on function public.ls_finance_record_refund_pre056(uuid, numeric, text, text) to service_role;
grant execute on function public.ls_finance_request_settlement_pre056(uuid, numeric, text) to service_role;
grant execute on function public.ls_finance_decide_settlement_pre056(uuid, boolean, numeric, text) to service_role;
grant execute on function public.ls_finance_pay_settlement_pre056(uuid, text) to service_role;
grant execute on function public.ls_document_finalize_pre056(uuid, text, text, text, text, bigint) to service_role;
grant execute on function public.ls_doc_review_pre056(uuid, text, text) to service_role;

-- -------------------------------------------------------------- wrappers ---

create or replace function public.ls_submit_quote(p_notes text, p_vendor_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.rfq', 'create');
  return public.ls_submit_quote_pre056(p_notes, p_vendor_ids);
end;
$$;
revoke all on function public.ls_submit_quote(text, uuid[]) from public, anon;
grant execute on function public.ls_submit_quote(text, uuid[]) to authenticated, service_role;

create or replace function public.ls_submit_itemized_offer(
  p_quote uuid, p_vendor uuid, p_days integer, p_note text, p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.rfq', 'create');
  return public.ls_submit_itemized_offer_pre056(p_quote, p_vendor, p_days, p_note, p_lines);
end;
$$;
revoke all on function public.ls_submit_itemized_offer(uuid, uuid, integer, text, jsonb) from public, anon;
grant execute on function public.ls_submit_itemized_offer(uuid, uuid, integer, text, jsonb) to authenticated, service_role;

create or replace function public.ls_create_stocked_product(
  p_vendor uuid, p_name text, p_spec text, p_unit text, p_price numeric, p_stock numeric)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.market', 'create');
  return public.ls_create_stocked_product_pre056(p_vendor, p_name, p_spec, p_unit, p_price, p_stock);
end;
$$;
revoke all on function public.ls_create_stocked_product(uuid, text, text, text, numeric, numeric) from public, anon;
grant execute on function public.ls_create_stocked_product(uuid, text, text, text, numeric, numeric) to authenticated, service_role;

create or replace function public.ls_manage_product_value(
  p_product uuid, p_action text, p_value numeric)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.market', 'edit');
  perform public.ls_manage_product_value_pre056(p_product, p_action, p_value);
end;
$$;
revoke all on function public.ls_manage_product_value(uuid, text, numeric) from public, anon;
grant execute on function public.ls_manage_product_value(uuid, text, numeric) to authenticated, service_role;

create or replace function public.ls_adjust_free(
  p_product uuid, p_value numeric, p_reason text, p_request uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.market', 'edit');
  return public.ls_adjust_free_pre056(p_product, p_value, p_reason, p_request);
end;
$$;
revoke all on function public.ls_adjust_free(uuid, numeric, text, uuid) from public, anon;
grant execute on function public.ls_adjust_free(uuid, numeric, text, uuid) to authenticated, service_role;

create or replace function public.ls_update_order_status(
  p_order_id uuid, p_status public.ls_order_status, p_note text default null)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.orders', 'edit');
  return public.ls_update_order_status_pre056(p_order_id, p_status, p_note);
end;
$$;
revoke all on function public.ls_update_order_status(uuid, public.ls_order_status, text) from public, anon;
grant execute on function public.ls_update_order_status(uuid, public.ls_order_status, text) to authenticated, service_role;

create or replace function public.ls_operations_transition_037(
  p_order_id uuid, p_status public.ls_order_status, p_note text default null)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.operations', 'edit');
  return public.ls_operations_transition_037_pre056(p_order_id, p_status, p_note);
end;
$$;
revoke all on function public.ls_operations_transition_037(uuid, public.ls_order_status, text) from public, anon;
grant execute on function public.ls_operations_transition_037(uuid, public.ls_order_status, text) to authenticated, service_role;

create or replace function public.ls_operations_dispatch_037(
  p_order uuid, p_city text, p_address text, p_recipient text, p_contact text,
  p_method text, p_cost numeric, p_carrier text, p_tracking text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.operations', 'edit');
  perform public.ls_operations_dispatch_037_pre056(
    p_order, p_city, p_address, p_recipient, p_contact, p_method, p_cost, p_carrier, p_tracking);
end;
$$;
revoke all on function public.ls_operations_dispatch_037(uuid, text, text, text, text, text, numeric, text, text) from public, anon;
grant execute on function public.ls_operations_dispatch_037(uuid, text, text, text, text, text, numeric, text, text) to authenticated, service_role;

create or replace function public.ls_finance_record_payment(
  p_order uuid, p_amount numeric, p_method text, p_bank_reference text,
  p_tracking text, p_paid_at timestamptz, p_idempotency text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.finance', 'create');
  return public.ls_finance_record_payment_pre056(
    p_order, p_amount, p_method, p_bank_reference, p_tracking, p_paid_at, p_idempotency);
end;
$$;
revoke all on function public.ls_finance_record_payment(uuid, numeric, text, text, text, timestamptz, text) from public, anon;
grant execute on function public.ls_finance_record_payment(uuid, numeric, text, text, text, timestamptz, text) to authenticated, service_role;

create or replace function public.ls_finance_confirm_payment(p_payment uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.finance', 'approve');
  perform public.ls_finance_confirm_payment_pre056(p_payment);
end;
$$;
revoke all on function public.ls_finance_confirm_payment(uuid) from public, anon;
grant execute on function public.ls_finance_confirm_payment(uuid) to authenticated, service_role;

create or replace function public.ls_finance_record_refund(
  p_payment uuid, p_amount numeric, p_reason text, p_idempotency text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.finance', 'approve');
  return public.ls_finance_record_refund_pre056(p_payment, p_amount, p_reason, p_idempotency);
end;
$$;
revoke all on function public.ls_finance_record_refund(uuid, numeric, text, text) from public, anon;
grant execute on function public.ls_finance_record_refund(uuid, numeric, text, text) to authenticated, service_role;

create or replace function public.ls_finance_request_settlement(
  p_vendor uuid, p_amount numeric, p_idempotency text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.finance', 'create');
  return public.ls_finance_request_settlement_pre056(p_vendor, p_amount, p_idempotency);
end;
$$;
revoke all on function public.ls_finance_request_settlement(uuid, numeric, text) from public, anon;
grant execute on function public.ls_finance_request_settlement(uuid, numeric, text) to authenticated, service_role;

create or replace function public.ls_finance_decide_settlement(
  p_settlement uuid, p_approve boolean, p_amount numeric, p_reference text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.finance', 'approve');
  perform public.ls_finance_decide_settlement_pre056(p_settlement, p_approve, p_amount, p_reference);
end;
$$;
revoke all on function public.ls_finance_decide_settlement(uuid, boolean, numeric, text) from public, anon;
grant execute on function public.ls_finance_decide_settlement(uuid, boolean, numeric, text) to authenticated, service_role;

create or replace function public.ls_finance_pay_settlement(
  p_settlement uuid, p_bank_reference text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.finance', 'approve');
  perform public.ls_finance_pay_settlement_pre056(p_settlement, p_bank_reference);
end;
$$;
revoke all on function public.ls_finance_pay_settlement(uuid, text) from public, anon;
grant execute on function public.ls_finance_pay_settlement(uuid, text) to authenticated, service_role;

create or replace function public.ls_document_finalize(
  p_order_id uuid, p_doc_type text, p_file_name text, p_storage_path text,
  p_mime_type text, p_size_bytes bigint)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.documents', 'create');
  return public.ls_document_finalize_pre056(
    p_order_id, p_doc_type, p_file_name, p_storage_path, p_mime_type, p_size_bytes);
end;
$$;
revoke all on function public.ls_document_finalize(uuid, text, text, text, text, bigint) from public, anon;
grant execute on function public.ls_document_finalize(uuid, text, text, text, text, bigint) to authenticated, service_role;

create or replace function public.ls_doc_review(
  p_doc uuid, p_status text, p_note text default null)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  perform public.ls_permission_guard_056('core.documents', 'approve');
  return public.ls_doc_review_pre056(p_doc, p_status, p_note);
end;
$$;
revoke all on function public.ls_doc_review(uuid, text, text) from public, anon;
grant execute on function public.ls_doc_review(uuid, text, text) to authenticated, service_role;

commit;
