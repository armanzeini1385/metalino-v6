-- 074: the catalog read tool must find a product whatever digit shape the buyer types.
--
-- ls_ai_catalog_search_047 matched the whole query as one substring, so "میلگرد آجدار A3 سایز 16"
-- returned nothing while "… سایز ۱۶" returned the row. Buyers copy sizes from the storefront, so the
-- tool looked broken and the assistant reported missing data that the database actually holds.
-- The query is now folded to ASCII digits and lowercase, then every token must appear in the name or
-- specification, which keeps precision (no single-word fishing) without depending on exact spacing.

create or replace function public.ls_ai_catalog_search_047(p_user uuid, p_query text, p_limit integer default 10)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_tokens text[];
begin
  perform public.ls_ai_server_only_047();
  if not public.ls_ai_agent_allowed_047(p_user, 'buyer') and not public.ls_ai_agent_allowed_047(p_user, 'seller') then
    raise exception 'Catalog tool access denied';
  end if;
  if p_query is null or char_length(p_query) not between 2 and 120 then raise exception 'Catalog query is invalid'; end if;
  v_tokens := string_to_array(trim(regexp_replace(lower(translate(p_query, '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789')), '[[:space:]]+', ' ', 'g')), ' ');
  if coalesce(array_length(v_tokens, 1), 0) = 0 or not exists (select 1 from unnest(v_tokens) as word(value) where word.value <> '') then
    raise exception 'Catalog query is invalid';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(p) order by p.name, p.id)
    from (
      select product.id, product.name, product.specification, product.unit, product.vendor_id,
        inventory.available_qty as stock, price.price, vendor.name as vendor_name
      from public.ls_products product
      join public.ls_vendors vendor on vendor.id = product.vendor_id
      left join public.ls_inventory inventory on inventory.product_id = product.id
      left join lateral (
        select pp.price from public.ls_product_prices pp
        where pp.product_id = product.id and pp.valid_from <= clock_timestamp()
          and (pp.valid_to is null or pp.valid_to > clock_timestamp())
        order by pp.valid_from desc, pp.id desc limit 1
      ) price on true
      where product.status = 'active' and vendor.status = 'active' and vendor.verified
        and not exists (
          select 1 from unnest(v_tokens) as token(word)
          where token.word <> ''
            and translate(lower(coalesce(product.name, '') || ' ' || coalesce(product.specification, '')),
              '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789') not like '%' || token.word || '%'
        )
      order by product.name, product.id
      limit least(greatest(coalesce(p_limit, 10), 1), 20)
    ) p
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.ls_ai_catalog_search_047(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.ls_ai_catalog_search_047(uuid, text, integer) to service_role;
