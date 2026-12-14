-- 090: remove the two leftover test shops (owner-approved 2026-12-12).
--
-- Vendors:
--   5a47d8bb-365a-4427-957b-c0b4a95a46ee «امیر» (test1@gmail.com, 1 product «میلگرد»)
--   271ea0a3-364c-4371-891a-39096541c8b8 «غرفه تست فروشنده» (sellertest@gmail.com, 0 products)
--
-- Also removes their memberships, the single test product with its test price
-- and inventory rows, the two quote records created against these test shops,
-- and the two test auth logins. The price-row delete disables ls_price_keep
-- only for the duration of this transaction, exactly like ls_demo_purge_070.
-- Irreversible data cleanup: deleted auth logins cannot be restored by SQL.
begin;

set local search_path = pg_catalog, public, pg_temp;

delete from public.ls_quote_offer_items
 where offer_id in (
        select id from public.ls_quote_offers
         where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8'))
    or quote_item_id in (
        select id from public.ls_quote_items
         where quote_id in (
               select id from public.ls_quotes
                where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8')));

delete from public.ls_quote_items
 where quote_id in (
       select id from public.ls_quotes
        where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8'));

delete from public.ls_quote_offers
 where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8');

delete from public.ls_quotes
 where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8');

alter table public.ls_product_prices disable trigger ls_price_keep;

delete from public.ls_stock_journal
 where product_id = '5f0e140f-0db0-4691-b735-2847d7ed0ec1';
delete from public.ls_order_holds
 where product_id = '5f0e140f-0db0-4691-b735-2847d7ed0ec1';
delete from public.ls_inventory
 where product_id = '5f0e140f-0db0-4691-b735-2847d7ed0ec1';
delete from public.ls_product_prices
 where product_id = '5f0e140f-0db0-4691-b735-2847d7ed0ec1';

alter table public.ls_product_prices enable trigger ls_price_keep;

delete from public.ls_product_specs
 where product_id = '5f0e140f-0db0-4691-b735-2847d7ed0ec1';
delete from public.ls_products
 where id = '5f0e140f-0db0-4691-b735-2847d7ed0ec1';

delete from public.ls_vendor_users
 where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8');
delete from public.ls_quote_vendor_assignments
 where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8');
delete from public.ls_vendor_daily_metrics
 where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8');
delete from public.ls_crm_tasks
 where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8');
delete from public.ls_crm_notes
 where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8');
delete from public.ls_ad_campaigns
 where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8');
delete from public.ls_commission_rules
 where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8');
delete from public.ls_vendor_leads
 where vendor_id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8');

delete from public.ls_vendors
 where id in ('5a47d8bb-365a-4427-957b-c0b4a95a46ee','271ea0a3-364c-4371-891a-39096541c8b8');

delete from public.ls_profiles
 where id in ('387ee3e1-9056-418b-9329-632e61aac900','c72cbd9d-76b2-49c0-a7f0-746321e59475');

delete from auth.users
 where id in ('387ee3e1-9056-418b-9329-632e61aac900','c72cbd9d-76b2-49c0-a7f0-746321e59475');

commit;
