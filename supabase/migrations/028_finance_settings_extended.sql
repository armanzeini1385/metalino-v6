-- 028: Extended finance settings for settlement timing, minimum amounts, platform pricing.
begin;

insert into public.ls_finance_settings (key, value, description) values
  ('settlement_min_amount', '100000', 'Minimum vendor balance required to request settlement (Rials)'),
  ('settlement_min_days', '7', 'Minimum days since last settlement before requesting new one'),
  ('platform_pricing_enabled', 'false', 'true = admin can set custom selling price (difference = platform share); false = price equals vendor price + commission only'),
  ('platform_pricing_default_markup', '0', 'Default markup percentage when platform pricing enabled (0-100)')
on conflict (key) do nothing;

comment on table public.ls_finance_settings is 'Admin-configurable finance parameters. UI: admin panel > Finance > Settings.';

commit;
