-- 075: a catalog token must match a catalog word, not a run of letters inside one.
--
-- 074 split the query into tokens so spacing and digit shape stopped hiding real products, but each token
-- still matched anywhere inside a word. A buyer asking about "Product a1" was then shown rows whose code
-- merely contained the letters a1 (an identifier, a uuid, a size written inside a longer number), and the
-- assistant quoted the wrong product. Words are now cut on every non-letter: a short token, which is a
-- size or a grade such as "16" or "a3", has to be a whole word, while a longer one may be typed as a
-- prefix, so "میلگر" still finds "میلگرد" and "a1" no longer finds "3fa1c".

create or replace function public.ls_ai_catalog_words_047(p_text text)
returns text[]
language sql immutable
set search_path = pg_catalog, pg_temp
as $$
  select case
    when p_text is null then '{}'::text[]
    else string_to_array(trim(regexp_replace(
      translate(lower(p_text), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'),
      '[^[:alpha:][:digit:]]+', ' ', 'g'
    )), ' ')
  end;
$$;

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
  v_tokens := public.ls_ai_catalog_words_047(p_query);
  if coalesce(array_length(v_tokens, 1), 0) = 0 then raise exception 'Catalog query is invalid'; end if;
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
          select 1 from unnest(v_tokens) as wanted(word)
          where wanted.word <> ''
            and not exists (
              select 1 from unnest(public.ls_ai_catalog_words_047(
                coalesce(product.name, '') || ' ' || coalesce(product.specification, '')
              )) as found(word)
              where found.word = wanted.word or (char_length(wanted.word) >= 3 and found.word like wanted.word || '%')
            )
        )
      order by product.name, product.id
      limit least(greatest(coalesce(p_limit, 10), 1), 20)
    ) p
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.ls_ai_catalog_words_047(text) from public, anon, authenticated;
grant execute on function public.ls_ai_catalog_words_047(text) to service_role;
revoke all on function public.ls_ai_catalog_search_047(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.ls_ai_catalog_search_047(uuid, text, integer) to service_role;
