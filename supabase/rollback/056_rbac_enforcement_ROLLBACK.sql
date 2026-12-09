-- Rollback for 056: drop wrappers, restore original function names and grants,
-- remove guard and the untouched baseline override seeds.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_submit_quote(text, uuid[]);
drop function if exists public.ls_submit_itemized_offer(uuid, uuid, integer, text, jsonb);
drop function if exists public.ls_create_stocked_product(uuid, text, text, text, numeric, numeric);
drop function if exists public.ls_manage_product_value(uuid, text, numeric);
drop function if exists public.ls_adjust_free(uuid, numeric, text, uuid);
drop function if exists public.ls_update_order_status(uuid, public.ls_order_status, text);
drop function if exists public.ls_operations_transition_037(uuid, public.ls_order_status, text);
drop function if exists public.ls_operations_dispatch_037(uuid, text, text, text, text, text, numeric, text, text);
drop function if exists public.ls_finance_record_payment(uuid, numeric, text, text, text, timestamptz, text);
drop function if exists public.ls_finance_confirm_payment(uuid);
drop function if exists public.ls_finance_record_refund(uuid, numeric, text, text);
drop function if exists public.ls_finance_request_settlement(uuid, numeric, text);
drop function if exists public.ls_finance_decide_settlement(uuid, boolean, numeric, text);
drop function if exists public.ls_finance_pay_settlement(uuid, text);
drop function if exists public.ls_document_finalize(uuid, text, text, text, text, bigint);
drop function if exists public.ls_doc_review(uuid, text, text);

alter function public.ls_submit_quote_pre056(text, uuid[]) rename to ls_submit_quote;
alter function public.ls_submit_itemized_offer_pre056(uuid, uuid, integer, text, jsonb) rename to ls_submit_itemized_offer;
alter function public.ls_create_stocked_product_pre056(uuid, text, text, text, numeric, numeric) rename to ls_create_stocked_product;
alter function public.ls_manage_product_value_pre056(uuid, text, numeric) rename to ls_manage_product_value;
alter function public.ls_adjust_free_pre056(uuid, numeric, text, uuid) rename to ls_adjust_free;
alter function public.ls_update_order_status_pre056(uuid, ls_order_status, text) rename to ls_update_order_status;
alter function public.ls_operations_transition_037_pre056(uuid, ls_order_status, text) rename to ls_operations_transition_037;
alter function public.ls_operations_dispatch_037_pre056(uuid, text, text, text, text, text, numeric, text, text) rename to ls_operations_dispatch_037;
alter function public.ls_finance_record_payment_pre056(uuid, numeric, text, text, text, timestamptz, text) rename to ls_finance_record_payment;
alter function public.ls_finance_confirm_payment_pre056(uuid) rename to ls_finance_confirm_payment;
alter function public.ls_finance_record_refund_pre056(uuid, numeric, text, text) rename to ls_finance_record_refund;
alter function public.ls_finance_request_settlement_pre056(uuid, numeric, text) rename to ls_finance_request_settlement;
alter function public.ls_finance_decide_settlement_pre056(uuid, boolean, numeric, text) rename to ls_finance_decide_settlement;
alter function public.ls_finance_pay_settlement_pre056(uuid, text) rename to ls_finance_pay_settlement;
alter function public.ls_document_finalize_pre056(uuid, text, text, text, text, bigint) rename to ls_document_finalize;
alter function public.ls_doc_review_pre056(uuid, text, text) rename to ls_doc_review;

grant execute on function public.ls_submit_quote(text, uuid[]) to authenticated, service_role;
grant execute on function public.ls_submit_itemized_offer(uuid, uuid, integer, text, jsonb) to authenticated, service_role;
grant execute on function public.ls_create_stocked_product(uuid, text, text, text, numeric, numeric) to authenticated, service_role;
grant execute on function public.ls_manage_product_value(uuid, text, numeric) to authenticated, service_role;
grant execute on function public.ls_adjust_free(uuid, numeric, text, uuid) to authenticated, service_role;
grant execute on function public.ls_update_order_status(uuid, ls_order_status, text) to authenticated, service_role;
grant execute on function public.ls_operations_transition_037(uuid, ls_order_status, text) to authenticated, service_role;
grant execute on function public.ls_operations_dispatch_037(uuid, text, text, text, text, text, numeric, text, text) to authenticated, service_role;
grant execute on function public.ls_finance_record_payment(uuid, numeric, text, text, text, timestamptz, text) to authenticated, service_role;
grant execute on function public.ls_finance_confirm_payment(uuid) to authenticated, service_role;
grant execute on function public.ls_finance_record_refund(uuid, numeric, text, text) to authenticated, service_role;
grant execute on function public.ls_finance_request_settlement(uuid, numeric, text) to authenticated, service_role;
grant execute on function public.ls_finance_decide_settlement(uuid, boolean, numeric, text) to authenticated, service_role;
grant execute on function public.ls_finance_pay_settlement(uuid, text) to authenticated, service_role;
grant execute on function public.ls_document_finalize(uuid, text, text, text, text, bigint) to authenticated, service_role;
grant execute on function public.ls_doc_review(uuid, text, text) to authenticated, service_role;

drop function if exists public.ls_permission_guard_056(text, text);

delete from public.ls_role_permissions_053
where updated_by is null
  and allowed = true
  and (role, module_key, action) in (values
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
  );

commit;
