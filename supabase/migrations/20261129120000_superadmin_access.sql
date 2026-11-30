-- 20261129120000: recognize the existing super_admin role wherever admin access is required.
-- Impact: super_admin gains the existing administrator capabilities and the
-- support-note read policy; no table, row, financial, or Operations/QC rule changes.
-- The enum value is added only where absent and cannot safely be removed on rollback.
-- Rollback: restore the nine function definitions and one policy from the pre-change snapshot.
begin;
set local search_path = pg_catalog, public, pg_temp;

alter type public.ls_role add value if not exists 'super_admin';

create or replace function public.ls_is_admin()
returns boolean
language sql
stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select exists (
    select 1 from public.ls_profiles
    where id = auth.uid() and role::text in ('admin', 'super_admin')
  );
$$;

create or replace function public.ls_order_record_access_037(p_order uuid)
returns boolean
language sql
stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and (
    exists (
      select 1 from public.ls_orders o
      where o.id = p_order and o.customer_id = auth.uid()
    )
    or exists (
      select 1 from public.ls_profiles p
      where p.id = auth.uid()
        and p.role::text in ('operations', 'support', 'qc', 'admin', 'super_admin')
    )
  );
$$;

create or replace function public.ls_order_support_note_037(p_order_id uuid, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_note text := btrim(coalesce(p_note, ''));
  v_id uuid;
  v_role text;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null or v_role not in ('support', 'admin', 'super_admin') then
    raise exception 'افزودن یادداشت پشتیبانی فقط برای پشتیبانی یا مدیر مجاز است';
  end if;
  if length(v_note) not between 3 and 2000 or v_note !~ '[A-Za-zآأإؤئابتثجحخدذرزسشصضطظعغفقكلمنهويىةپچژگکگیء]' then
    raise exception 'یادداشت پشتیبانی باید بین ۳ تا ۲۰۰۰ نویسه و دارای متن معتبر باشد';
  end if;
  perform 1 from public.ls_orders where id = p_order_id for share;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  insert into public.ls_order_support_notes_037(order_id, author_id, note)
  values (p_order_id, auth.uid(), v_note)
  returning id into v_id;
  return jsonb_build_object(
    'id', v_id,
    'order_id', p_order_id,
    'note', v_note,
    'created_at', clock_timestamp()
  );
end;
$$;

drop policy if exists ls_order_support_notes_select_037 on public.ls_order_support_notes_037;
create policy ls_order_support_notes_select_037
  on public.ls_order_support_notes_037 for select to authenticated
  using (
    public.ls_order_record_access_037(order_id)
    and exists (
      select 1 from public.ls_profiles p
      where p.id = auth.uid() and p.role::text in ('support', 'admin', 'super_admin')
    )
  );

create or replace function public.ls_operations_dispatch_037(
  p_order uuid,
  p_city text,
  p_address text,
  p_recipient text,
  p_contact text,
  p_method text,
  p_cost numeric,
  p_carrier text,
  p_tracking text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_order public.ls_orders%rowtype;
  v_role text;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null or v_role not in ('operations', 'admin', 'super_admin') then
    raise exception 'ثبت ارسال فقط برای عملیات یا مدیر مجاز است';
  end if;
  select * into v_order from public.ls_orders where id = p_order for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if v_order.status <> 'loading' then raise exception 'Already dispatched or not ready'; end if;
  perform public.ls_dispatch_internal_038(
    p_order, p_city, p_address, p_recipient, p_contact, p_method, p_cost,
    p_carrier, p_tracking
  );
end;
$$;

do $migration$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'ls_order_transition_context_037'
      and pg_get_function_identity_arguments(p.oid) = 'p_order uuid, p_status ls_order_status'
  ) then
    execute $create$
      create or replace function public.ls_order_transition_context_037(p_order uuid, p_status ls_order_status)
      returns boolean
      language plpgsql
      stable security definer
      set search_path = pg_catalog, pg_temp
      set row_security = off
      as $function$
      declare
        v_context jsonb;
        v_role text;
      begin
        if auth.uid() is null then return false; end if;
        v_context := nullif(current_setting('sazeyar.order_transition_037', true), '')::jsonb;
        if v_context is null then return false; end if;
        select role::text into v_role from public.ls_profiles where id = auth.uid();
        return coalesce(v_context->>'actor' = auth.uid()::text, false)
          and coalesce(v_context->>'order_id' = p_order::text, false)
          and coalesce(v_context->>'status' = p_status::text, false)
          and coalesce(case v_context->>'scope'
            when 'customer_delivery_037' then v_role = 'customer'
            when 'operations_transition_037' then v_role = 'operations'
            when 'qc_transition_037' then v_role = 'qc'
            when 'dispatch_037' then v_role in ('operations', 'admin', 'super_admin')
            else false
          end, false);
      end;
      $function$
    $create$;
  end if;
end;
$migration$;

create or replace function public.ls_operations_workspace_037(p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_role text;
  v_orders jsonb;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null or v_role not in ('operations', 'support', 'qc', 'admin', 'super_admin') then
    raise exception 'این فضای کاری فقط برای عملیات، پشتیبانی، کنترل کیفیت و مدیر مجاز است';
  end if;

  select coalesce(
    jsonb_agg(to_jsonb(workspace_order) order by workspace_order.created_at desc, workspace_order.id),
    '[]'::jsonb
  ) into v_orders
  from (
    select
      o.id,
      o.order_number,
      o.status::text as status,
      o.total_amount,
      o.currency,
      o.delivery_city,
      o.eta,
      o.created_at,
      o.updated_at,
      o.vendor_id,
      o.quote_id,
      o.branch_id,
      v.name as vendor_name,
      v.city as vendor_city,
      buyer.full_name as customer_name,
      case when v_role in ('operations', 'support', 'admin', 'super_admin') then buyer.phone else null end as customer_phone,
      q.notes as request_notes,
      b.name as branch_name,
      c.name as company_name,
      (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', i.id,
          'product_id', i.product_id,
          'product_name', p.name,
          'specification', p.specification,
          'quantity', i.quantity,
          'unit_price', i.unit_price,
          'unit', i.unit
        ) order by i.id), '[]'::jsonb)
        from public.ls_order_items i
        left join public.ls_products p on p.id = i.product_id
        where i.order_id = o.id
      ) as items,
      (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', h.id,
          'status', h.status::text,
          'note', h.note,
          'created_by', h.created_by,
          'created_at', h.created_at
        ) order by h.created_at desc, h.id desc), '[]'::jsonb)
        from public.ls_order_status_history h
        where h.order_id = o.id
      ) as history,
      (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', s.id,
          'status', s.status,
          'carrier', s.carrier,
          'tracking_code', s.tracking_code,
          'destination_city', s.destination_city,
          'eta', s.eta,
          'created_at', s.created_at
        ) order by s.created_at desc, s.id desc), '[]'::jsonb)
        from public.ls_shipments s
        where s.order_id = o.id
      ) as shipments,
      (
        select to_jsonb(dc)
        from public.ls_delivery_confirmations_037 dc
        where dc.order_id = o.id
      ) as delivery_confirmation,
      case when v_role in ('support', 'admin', 'super_admin') then (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', sn.id,
          'note', sn.note,
          'author_id', sn.author_id,
          'author_name', author.full_name,
          'created_at', sn.created_at
        ) order by sn.created_at desc, sn.id desc), '[]'::jsonb)
        from public.ls_order_support_notes_037 sn
        left join public.ls_profiles author on author.id = sn.author_id
        where sn.order_id = o.id
      ) else '[]'::jsonb end as support_notes
    from public.ls_orders o
    left join public.ls_vendors v on v.id = o.vendor_id
    left join public.ls_profiles buyer on buyer.id = o.customer_id
    left join public.ls_quotes q on q.id = o.quote_id
    left join public.ls_branches b on b.id = o.branch_id
    left join public.ls_companies c on c.id = b.company_id
    order by o.created_at desc, o.id desc
    limit least(greatest(coalesce(p_limit, 100), 1), 200)
  ) workspace_order;

  return jsonb_build_object(
    'role', v_role,
    'orders', v_orders,
    'generated_at', clock_timestamp()
  );
end;
$$;

do $migration$
begin
  if to_regprocedure('public.ls_ai_agent_allowed_047(uuid,text)') is not null
    and to_regclass('public.ls_ai_agents_047') is not null
    and to_regclass('public.ls_ai_models_047') is not null
    and to_regclass('public.ls_vendor_users') is not null
    and to_regclass('public.ls_vendors') is not null
    and to_regprocedure('public.ls_workspace_can_046(uuid,text,text)') is not null
  then
    execute $create$
      create or replace function public.ls_ai_agent_allowed_047(p_user uuid, p_agent text)
      returns boolean
      language sql stable security definer
      set search_path = pg_catalog, pg_temp
      set row_security = off
      as $function$
        select exists (
          select 1
          from public.ls_ai_agents_047 a
          join public.ls_profiles p on p.id = p_user
          join public.ls_ai_models_047 m on m.name = a.model_name and m.enabled
          where a.code = p_agent and a.active
            and (
              p.role::text in ('admin', 'super_admin')
              or (a.access = 'authenticated')
              or (a.access = 'vendor' and exists (
                select 1 from public.ls_vendor_users vu
                join public.ls_vendors v on v.id = vu.vendor_id
                where vu.user_id = p_user and v.status = 'active' and v.verified
              ))
              or (a.access = 'workspace' and public.ls_workspace_can_046(p_user, a.workspace, 'view'))
              or (a.access = 'qc' and p.role = 'qc')
            )
        );
      $function$
    $create$;
  end if;
end;
$migration$;

do $migration$
begin
  if to_regprocedure('public.ls_ai_is_admin_for_047(uuid)') is not null then
    execute $create$
      create or replace function public.ls_ai_is_admin_for_047(p_user uuid)
      returns boolean
      language sql stable security definer
      set search_path = pg_catalog, pg_temp
      set row_security = off
      as $function$
        select exists (
          select 1 from public.ls_profiles
          where id = p_user and role::text in ('admin', 'super_admin')
        );
      $function$
    $create$;
  end if;
end;
$migration$;

do $migration$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'ls_workspace_can_046'
      and pg_get_function_identity_arguments(p.oid) = 'p_user uuid, p_workspace text, p_capability text'
  ) then
    execute $create$
      create or replace function public.ls_workspace_can_046(
        p_user uuid,
        p_workspace text,
        p_capability text
      )
      returns boolean
      language sql stable security definer
      set search_path = pg_catalog, pg_temp
      set row_security = off
      as $function$
        select p_user is not null
          and p_capability in ('view','operate','approve')
          and (
            exists (
              select 1 from public.ls_profiles p
              where p.id = p_user and p.role::text in ('admin', 'super_admin')
            )
            or exists (
              select 1
              from public.ls_workspace_grants_046 g
              where g.user_id = p_user
                and g.workspace = p_workspace
                and g.revoked_at is null
                and (g.expires_at is null or g.expires_at > clock_timestamp())
                and case g.capability
                  when 'view' then 1
                  when 'operate' then 2
                  when 'approve' then 3
                  else 0
                end >= case p_capability
                  when 'view' then 1
                  when 'operate' then 2
                  when 'approve' then 3
                  else 0
                end
            )
          );
      $function$
    $create$;
  end if;
end;
$migration$;

commit;
