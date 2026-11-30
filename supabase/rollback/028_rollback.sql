-- Rollback 028: remove added settings rows only. Table and existing rows kept.
begin;
delete from public.ls_finance_settings where key in (
  'settlement_min_amount',
  'settlement_min_days',
  'platform_pricing_enabled',
  'platform_pricing_default_markup'
);
commit;
