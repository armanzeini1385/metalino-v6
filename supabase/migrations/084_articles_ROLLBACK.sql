-- Rollback for 084: removes the article system and its seeded rows.
begin;
set local search_path = pg_catalog, public, pg_temp;

drop function if exists public.ls_article_get_084(text);
drop function if exists public.ls_articles_list_084(jsonb);

drop table if exists public.ls_article_products_084;
drop table if exists public.ls_articles_084;

commit;
