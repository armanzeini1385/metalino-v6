-- Read-only schema metadata only: no table rows, user records, credentials or storage objects are selected.

with tables as (
  select
    c.oid,
    n.nspname as schema_name,
    c.relname as table_name,
    c.relkind,
    c.relowner,
    c.relacl,
    c.relrowsecurity as rls_enabled,
    c.relforcerowsecurity as rls_forced,
    obj_description(c.oid, 'pg_class') as table_comment
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
),
columns_data as (
  select
    t.schema_name,
    t.table_name,
    a.attnum as ordinal_position,
    a.attname as column_name,
    pg_catalog.format_type(a.atttypid, a.atttypmod) as formatted_type,
    a.attnotnull as not_null,
    a.attidentity as identity_kind,
    a.attgenerated as generated_kind,
    pg_catalog.pg_get_expr(ad.adbin, ad.adrelid) as default_expression,
    coll_info.collname as collation
  from tables t
  join pg_catalog.pg_attribute a
    on a.attrelid = t.oid
   and a.attnum > 0
   and not a.attisdropped
  left join pg_catalog.pg_attrdef ad
    on ad.adrelid = a.attrelid
   and ad.adnum = a.attnum
  left join lateral (
    select coll.collname
    from pg_catalog.pg_collation coll
    where coll.oid = a.attcollation
  ) coll_info on true
),
constraints_data as (
  select
    n.nspname as schema_name,
    t.relname as table_name,
    con.conname as constraint_name,
    con.contype as constraint_type,
    con.convalidated as validated,
    pg_catalog.pg_get_constraintdef(con.oid, true) as definition,
    case when con.confrelid <> 0 then con.confrelid::regclass::text end as referenced_table
  from pg_catalog.pg_constraint con
  join pg_catalog.pg_class t on t.oid = con.conrelid
  join pg_catalog.pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public'
),
indexes_data as (
  select
    schemaname as schema_name,
    tablename as table_name,
    indexname as index_name,
    indexdef as definition
  from pg_catalog.pg_indexes
  where schemaname = 'public'
),
policies_data as (
  select
    n.nspname as schema_name,
    t.relname as table_name,
    pol.polname as policy_name,
    case pol.polcmd
      when 'r' then 'SELECT'
      when 'a' then 'INSERT'
      when 'w' then 'UPDATE'
      when 'd' then 'DELETE'
      when '*' then 'ALL'
    end as command,
    pol.polpermissive as permissive,
    coalesce((
      select jsonb_agg(role_name.rolname order by role_name.rolname)
      from pg_catalog.pg_roles role_name
      where role_name.oid = any(pol.polroles)
    ), '[]'::jsonb) as roles,
    pg_catalog.pg_get_expr(pol.polqual, pol.polrelid) as using_expression,
    pg_catalog.pg_get_expr(pol.polwithcheck, pol.polrelid) as check_expression
  from pg_catalog.pg_policy pol
  join pg_catalog.pg_class t on t.oid = pol.polrelid
  join pg_catalog.pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public'
),
routines as (
  select
    p.oid,
    p.proname as function_name,
    p.oid::regprocedure::text as signature,
    pg_catalog.pg_get_function_identity_arguments(p.oid) as arguments,
    pg_catalog.pg_get_function_result(p.oid) as result_type,
    lang.lanname as language,
    p.prokind as function_kind,
    p.prosecdef as security_definer,
    p.provolatile as volatility,
    p.proparallel as parallel_safety,
    p.proconfig as configuration,
    p.proowner,
    p.proacl,
    obj_description(p.oid, 'pg_proc') as function_comment
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  join pg_catalog.pg_language lang on lang.oid = p.prolang
  where n.nspname = 'public'
    and p.prokind in ('f', 'p', 'w')
),
function_grants as (
  select
    r.signature,
    case when acl.grantee = 0 then 'PUBLIC' else grantee_role.rolname end as grantee,
    acl.privilege_type,
    acl.is_grantable
  from routines r
  cross join lateral pg_catalog.aclexplode(
    coalesce(r.proacl, pg_catalog.acldefault('f', r.proowner))
  ) acl
  left join pg_catalog.pg_roles grantee_role on grantee_role.oid = acl.grantee
  where acl.grantee = 0
     or grantee_role.rolname in ('anon', 'authenticated', 'service_role')
),
triggers_data as (
  select
    n.nspname as schema_name,
    t.relname as table_name,
    trg.tgname as trigger_name,
    trg.tgenabled as enabled_state,
    pg_catalog.pg_get_triggerdef(trg.oid, true) as definition,
    trg.tgfoid::regprocedure::text as function_signature
  from pg_catalog.pg_trigger trg
  join pg_catalog.pg_class t on t.oid = trg.tgrelid
  join pg_catalog.pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public'
    and not trg.tgisinternal
),
table_grants as (
  select
    t.table_name,
    case when acl.grantee = 0 then 'PUBLIC' else grantee_role.rolname end as grantee,
    acl.privilege_type,
    acl.is_grantable
  from tables t
  cross join lateral pg_catalog.aclexplode(
    coalesce(t.relacl, pg_catalog.acldefault('r', t.relowner))
  ) acl
  left join pg_catalog.pg_roles grantee_role on grantee_role.oid = acl.grantee
  where acl.grantee = 0
     or grantee_role.rolname in ('anon', 'authenticated', 'service_role')
),
views_data as (
  select
    n.nspname as schema_name,
    c.relname as view_name,
    pg_catalog.pg_get_viewdef(c.oid, true) as definition
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('v', 'm')
),
enum_values as (
  select
    n.nspname as schema_name,
    typ.typname as enum_name,
    enum.enumlabel as enum_value,
    enum.enumsortorder as sort_order
  from pg_catalog.pg_type typ
  join pg_catalog.pg_namespace n on n.oid = typ.typnamespace
  join pg_catalog.pg_enum enum on enum.enumtypid = typ.oid
  where n.nspname = 'public'
),
extensions as (
  select
    ext.extname as extension_name,
    ext.extversion as extension_version,
    n.nspname as schema_name
  from pg_catalog.pg_extension ext
  join pg_catalog.pg_namespace n on n.oid = ext.extnamespace
)
select jsonb_pretty(jsonb_build_object(
  'generated_at', clock_timestamp(),
  'database_name', current_database(),
  'postgres_version', current_setting('server_version'),
  'table_count', (select count(*) from tables),
  'rls_disabled_tables', coalesce((
    select jsonb_agg(table_name order by table_name)
    from tables
    where not rls_enabled
  ), '[]'::jsonb),
  'rls_tables_without_policies', coalesce((
    select jsonb_agg(table_name order by table_name)
    from tables t
    where t.rls_enabled
      and not exists (
        select 1 from policies_data p
        where p.table_name = t.table_name
      )
  ), '[]'::jsonb),
  'tables', coalesce((
    select jsonb_agg(to_jsonb(t) order by t.table_name)
    from (
      select
        base.schema_name,
        base.table_name,
        base.relkind,
        base.rls_enabled,
        base.rls_forced,
        base.table_comment,
        (select count(*) from policies_data p where p.table_name = base.table_name) as policy_count
      from tables base
    ) t
  ), '[]'::jsonb),
  'columns', coalesce((
    select jsonb_agg(to_jsonb(c) order by c.table_name, c.ordinal_position)
    from columns_data c
  ), '[]'::jsonb),
  'constraints', coalesce((
    select jsonb_agg(to_jsonb(c) order by c.table_name, c.constraint_name)
    from constraints_data c
  ), '[]'::jsonb),
  'indexes', coalesce((
    select jsonb_agg(to_jsonb(i) order by i.table_name, i.index_name)
    from indexes_data i
  ), '[]'::jsonb),
  'rls_policies', coalesce((
    select jsonb_agg(to_jsonb(p) order by p.table_name, p.policy_name)
    from policies_data p
  ), '[]'::jsonb),
  'functions', coalesce((
    select jsonb_agg(to_jsonb(r) order by r.signature)
    from (
      select
        function_name,
        signature,
        arguments,
        result_type,
        language,
        function_kind,
        security_definer,
        volatility,
        parallel_safety,
        configuration,
        function_comment
      from routines
    ) r
  ), '[]'::jsonb),
  'function_grants', coalesce((
    select jsonb_agg(to_jsonb(g) order by g.signature, g.grantee, g.privilege_type)
    from function_grants g
  ), '[]'::jsonb),
  'triggers', coalesce((
    select jsonb_agg(to_jsonb(t) order by t.table_name, t.trigger_name)
    from triggers_data t
  ), '[]'::jsonb),
  'table_grants', coalesce((
    select jsonb_agg(to_jsonb(g) order by g.table_name, g.grantee, g.privilege_type)
    from table_grants g
  ), '[]'::jsonb),
  'views', coalesce((
    select jsonb_agg(to_jsonb(v) order by v.view_name)
    from views_data v
  ), '[]'::jsonb),
  'enum_values', coalesce((
    select jsonb_agg(to_jsonb(e) order by e.enum_name, e.sort_order)
    from enum_values e
  ), '[]'::jsonb),
  'extensions', coalesce((
    select jsonb_agg(to_jsonb(e) order by e.extension_name)
    from extensions e
  ), '[]'::jsonb)
)) as audit;
