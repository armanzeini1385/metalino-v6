begin;
-- 037: dedicated order operations/support/QC workspace and buyer delivery confirmation.
-- Additive data objects; the two existing transition entry points receive only a
-- transaction-local guard so the new scoped RPCs can reuse the canonical workflow.
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_delivery_confirmations_037 (
  order_id uuid primary key references public.ls_orders(id) on delete cascade,
  confirmed_by uuid not null references public.ls_profiles(id) on delete restrict,
  note text not null check (
    char_length(btrim(note)) between 5 and 2000
    and note ~ '[A-Za-zآأإؤئابتثجحخدذرزسشصضطظعغفقكلمنهويىةپچژگکگیء]'
  ),
  document_id uuid references public.ls_documents(id) on delete set null,
  confirmed_at timestamptz not null default clock_timestamp()
);

create table if not exists public.ls_order_support_notes_037 (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.ls_orders(id) on delete cascade,
  author_id uuid not null references public.ls_profiles(id) on delete restrict,
  note text not null check (
    char_length(btrim(note)) between 3 and 2000
    and note ~ '[A-Za-zآأإؤئابتثجحخدذرزسشصضطظعغفقكلمنهويىةپچژگکگیء]'
  ),
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists ls_order_support_notes_order_037
  on public.ls_order_support_notes_037(order_id, created_at desc, id desc);
create index if not exists ls_delivery_confirmations_time_037
  on public.ls_delivery_confirmations_037(confirmed_at desc);

alter table public.ls_delivery_confirmations_037 enable row level security;
alter table public.ls_order_support_notes_037 enable row level security;
revoke all on public.ls_delivery_confirmations_037, public.ls_order_support_notes_037
  from public, anon, authenticated;
grant select on public.ls_delivery_confirmations_037, public.ls_order_support_notes_037
  to authenticated;

-- RLS-safe access check for the new audit tables. Workspace roles are global
-- operational roles; no customer or vendor receives access through this helper.
create or replace function public.ls_order_record_access_037(p_order uuid)
returns boolean
language sql stable security definer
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
        and p.role::text in ('operations','support','qc','admin')
    )
  )
$$;
revoke all on function public.ls_order_record_access_037(uuid) from public, anon, authenticated;
grant execute on function public.ls_order_record_access_037(uuid) to authenticated;

drop policy if exists ls_delivery_confirmations_select_037 on public.ls_delivery_confirmations_037;
create policy ls_delivery_confirmations_select_037
  on public.ls_delivery_confirmations_037 for select to authenticated
  using (public.ls_order_record_access_037(order_id));
drop policy if exists ls_delivery_confirmations_no_insert_037 on public.ls_delivery_confirmations_037;
create policy ls_delivery_confirmations_no_insert_037
  on public.ls_delivery_confirmations_037 as restrictive for insert to authenticated
  with check (false);
drop policy if exists ls_delivery_confirmations_no_update_037 on public.ls_delivery_confirmations_037;
create policy ls_delivery_confirmations_no_update_037
  on public.ls_delivery_confirmations_037 as restrictive for update to authenticated
  using (false) with check (false);
drop policy if exists ls_delivery_confirmations_no_delete_037 on public.ls_delivery_confirmations_037;
create policy ls_delivery_confirmations_no_delete_037
  on public.ls_delivery_confirmations_037 as restrictive for delete to authenticated
  using (false);

drop policy if exists ls_order_support_notes_select_037 on public.ls_order_support_notes_037;
create policy ls_order_support_notes_select_037
  on public.ls_order_support_notes_037 for select to authenticated
  using (
    public.ls_order_record_access_037(order_id)
    and exists (
      select 1 from public.ls_profiles p
      where p.id = auth.uid() and p.role::text in ('support','admin')
    )
  );
drop policy if exists ls_order_support_notes_no_insert_037 on public.ls_order_support_notes_037;
create policy ls_order_support_notes_no_insert_037
  on public.ls_order_support_notes_037 as restrictive for insert to authenticated
  with check (false);
drop policy if exists ls_order_support_notes_no_update_037 on public.ls_order_support_notes_037;
create policy ls_order_support_notes_no_update_037
  on public.ls_order_support_notes_037 as restrictive for update to authenticated
  using (false) with check (false);
drop policy if exists ls_order_support_notes_no_delete_037 on public.ls_order_support_notes_037;
create policy ls_order_support_notes_no_delete_037
  on public.ls_order_support_notes_037 as restrictive for delete to authenticated
  using (false);

-- This helper is intentionally not executable by clients. Only the guarded
-- SECURITY DEFINER workflow functions can establish the transaction-local
-- context, and the canonical transition checks actor, order, target and scope.
create or replace function public.ls_order_transition_context_037(
  p_order uuid,
  p_status public.ls_order_status
)
returns boolean
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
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
      when 'dispatch_037' then v_role in ('operations','admin')
      else false
    end, false);
end
$$;
revoke all on function public.ls_order_transition_context_037(uuid, public.ls_order_status)
  from public, anon, authenticated;

-- Preserve the final 017 canonical transition, reservation checks, inventory
-- reconciliation, history and shipping triggers. The only authorization change
-- is acceptance of the exact transaction-local scoped grant above.
create or replace function public.ls_update_order_status(
  p_order_id uuid,
  p_status public.ls_order_status,
  p_note text default null
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_order public.ls_orders%rowtype;
  h record;
  v_allowed boolean := false;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select * into v_order from public.ls_orders where id = p_order_id for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if not coalesce(public.ls_is_admin(), false)
    and not (
      coalesce(public.ls_is_vendor_member(v_order.vendor_id), false)
      and exists (
        select 1 from public.ls_profiles
        where id = auth.uid() and role::text in ('vendor_staff','vendor_owner')
      )
    )
    and not public.ls_order_transition_context_037(p_order_id, p_status) then
    raise exception 'شما مجاز به تغییر وضعیت این سفارش نیستید';
  end if;
  if v_order.status = p_status then return true; end if;
  if v_order.status in ('delivered','cancelled')
    or (v_order.status = 'shipped' and p_status <> 'delivered') then
    raise exception 'Terminal or dispatched order';
  end if;

  v_allowed := (v_order.status = 'pending' and p_status in ('confirmed','cancelled'))
    or (v_order.status = 'confirmed' and p_status in ('quality_check','cancelled'))
    or (v_order.status = 'quality_check' and p_status in ('loading','cancelled'))
    or (v_order.status = 'loading' and p_status = 'shipped')
    or (v_order.status = 'shipped' and p_status = 'delivered');
  if v_allowed is not true then raise exception 'تغییر وضعیت انتخاب‌شده مجاز نیست'; end if;
  if exists (
    select 1 from public.ls_reservation_issues_017 where order_id = p_order_id
  ) then raise exception 'Reconcile order reservations first'; end if;
  if p_status in ('cancelled','shipped') then
    for h in
      select * from public.ls_order_holds
      where order_id = p_order_id order by product_id for update
    loop
      perform set_config(
        'sazeyar.stock_context',
        jsonb_build_object(
          'kind', case when p_status = 'cancelled' then 'release' else 'dispatch' end,
          'reason', p_status,
          'product', h.product_id,
          'order', p_order_id
        )::text,
        true
      );
      update public.ls_inventory
      set reserved_qty = reserved_qty - h.qty,
          available_qty = available_qty + case when p_status = 'cancelled' then h.qty else 0 end,
          updated_at = now()
      where product_id = h.product_id
        and reserved_qty >= h.qty
        and reserved_qty < 'Infinity'::numeric
        and available_qty >= 0
        and available_qty < 'Infinity'::numeric;
      if not found then raise exception 'Inventory reconciliation required'; end if;
      delete from public.ls_order_holds
      where order_id = h.order_id and product_id = h.product_id;
    end loop;
  end if;
  update public.ls_orders set status = p_status, updated_at = now() where id = p_order_id;
  insert into public.ls_order_status_history(order_id, status, note, created_by)
  values (p_order_id, p_status, nullif(btrim(coalesce(p_note, '')), ''), auth.uid());
  return true;
end
$$;
revoke all on function public.ls_update_order_status(uuid, public.ls_order_status, text)
  from public, anon, authenticated;
grant execute on function public.ls_update_order_status(uuid, public.ls_order_status, text)
  to authenticated;

-- Preserve the existing dispatch workflow and add only the scoped operations
-- grant to its authorization check. Inventory/shipping invariants stay in the
-- canonical functions and triggers.
create or replace function public.ls_dispatch_019(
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
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  o public.ls_orders%rowtype;
begin
  select * into o from public.ls_orders where id = p_order for update;
  if auth.uid() is null or not found
    or not (
      coalesce(public.ls_is_admin(), false)
      or (
        coalesce(public.ls_is_vendor_member(o.vendor_id), false)
        and exists (
          select 1 from public.ls_profiles
          where id = auth.uid() and role::text in ('vendor_owner','vendor_staff')
        )
      )
      or public.ls_order_transition_context_037(p_order, 'shipped'::public.ls_order_status)
    ) then raise exception 'Dispatch not permitted'; end if;
  if o.status <> 'loading' or exists (
    select 1 from public.ls_shipments where order_id = o.id
  ) then raise exception 'Already dispatched or not ready'; end if;
  if nullif(btrim(o.delivery_city), '') is not null
    and btrim(o.delivery_city) <> btrim(p_city) then
    raise exception 'Order destination differs';
  end if;
  insert into public.ls_shipments(
    order_id, status, eta, managed_019, destination_city, destination_address,
    recipient, contact, method, freight, freight_currency, carrier, tracking_code
  ) values (
    o.id, 'shipped', o.eta, true, btrim(p_city), btrim(p_address), btrim(p_recipient),
    btrim(p_contact), btrim(p_method), p_cost, o.currency,
    nullif(btrim(p_carrier), ''), nullif(btrim(p_tracking), '')
  );
  perform public.ls_update_order_status(o.id, 'shipped', null);
end
$$;
revoke all on function public.ls_dispatch_019(
  uuid, text, text, text, text, text, numeric, text, text
) from public, anon, authenticated;
grant execute on function public.ls_dispatch_019(
  uuid, text, text, text, text, text, numeric, text, text
) to authenticated;

-- Role-scoped non-dispatch transitions. Admin and vendor clients continue to
-- call the canonical RPC directly with their existing rights.
create or replace function public.ls_operations_transition_037(
  p_order_id uuid,
  p_status public.ls_order_status,
  p_note text default null
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_order public.ls_orders%rowtype;
  v_role text;
  v_scope text;
  v_allowed boolean := false;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null or v_role not in ('operations','qc') then
    raise exception 'این تغییر وضعیت فقط برای عملیات یا کنترل کیفیت مجاز است';
  end if;
  if coalesce(length(p_note), 0) > 1000 then
    raise exception 'یادداشت تغییر وضعیت نمی‌تواند بیش از ۱۰۰۰ نویسه باشد';
  end if;
  select * into v_order from public.ls_orders where id = p_order_id for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;

  if v_role = 'operations' then
    v_scope := 'operations_transition_037';
    v_allowed := (v_order.status = 'pending' and p_status = 'confirmed')
      or (v_order.status = 'confirmed' and p_status = 'confirmed');
  else
    v_scope := 'qc_transition_037';
    v_allowed := (v_order.status = 'confirmed' and p_status = 'quality_check')
      or (v_order.status = 'quality_check' and p_status = 'quality_check')
      or (v_order.status = 'quality_check' and p_status = 'loading')
      or (v_order.status = 'loading' and p_status = 'loading');
  end if;
  if not v_allowed then raise exception 'تغییر وضعیت انتخاب‌شده برای این نقش مجاز نیست'; end if;
  if v_order.status = p_status then return true; end if;

  perform set_config(
    'sazeyar.order_transition_037',
    jsonb_build_object(
      'actor', auth.uid(),
      'order_id', p_order_id,
      'status', p_status::text,
      'scope', v_scope
    )::text,
    true
  );
  begin
    perform public.ls_update_order_status(p_order_id, p_status, p_note);
  exception when others then
    perform set_config('sazeyar.order_transition_037', '', true);
    raise;
  end;
  perform set_config('sazeyar.order_transition_037', '', true);
  return true;
end
$$;
revoke all on function public.ls_operations_transition_037(uuid, public.ls_order_status, text)
  from public, anon, authenticated;
grant execute on function public.ls_operations_transition_037(uuid, public.ls_order_status, text)
  to authenticated;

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
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_order public.ls_orders%rowtype;
  v_role text;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null or v_role not in ('operations','admin') then
    raise exception 'ثبت ارسال فقط برای عملیات یا مدیر مجاز است';
  end if;
  select * into v_order from public.ls_orders where id = p_order for update;
  if not found then raise exception 'سفارش پیدا نشد'; end if;
  if v_order.status <> 'loading' then raise exception 'Already dispatched or not ready'; end if;

  perform set_config(
    'sazeyar.order_transition_037',
    jsonb_build_object(
      'actor', auth.uid(),
      'order_id', p_order,
      'status', 'shipped',
      'scope', 'dispatch_037'
    )::text,
    true
  );
  begin
    perform public.ls_dispatch_019(
      p_order, p_city, p_address, p_recipient, p_contact, p_method, p_cost,
      p_carrier, p_tracking
    );
  exception when others then
    perform set_config('sazeyar.order_transition_037', '', true);
    raise;
  end;
  perform set_config('sazeyar.order_transition_037', '', true);
end
$$;
revoke all on function public.ls_operations_dispatch_037(
  uuid, text, text, text, text, text, numeric, text, text
) from public, anon, authenticated;
grant execute on function public.ls_operations_dispatch_037(
  uuid, text, text, text, text, text, numeric, text, text
) to authenticated;

create or replace function public.ls_order_support_note_037(
  p_order_id uuid,
  p_note text
)
returns jsonb
language plpgsql security definer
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
  if v_role is null or v_role not in ('support','admin') then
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
end
$$;
revoke all on function public.ls_order_support_note_037(uuid, text)
  from public, anon, authenticated;
grant execute on function public.ls_order_support_note_037(uuid, text) to authenticated;

-- Read model for the standalone workspace. Authorization is checked before any
-- order is read; related records are assembled under row_security=off.
create or replace function public.ls_operations_workspace_037(p_limit integer default 100)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_role text;
  v_orders jsonb;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  select role::text into v_role from public.ls_profiles where id = auth.uid();
  if v_role is null or v_role not in ('operations','support','qc','admin') then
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
      case when v_role in ('operations','support','admin') then buyer.phone else null end as customer_phone,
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
      case when v_role in ('support','admin') then (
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
end
$$;
revoke all on function public.ls_operations_workspace_037(integer) from public, anon, authenticated;
grant execute on function public.ls_operations_workspace_037(integer) to authenticated;

-- Buyer-owned read model for the confirmation dialog. It never returns another
-- customer's documents or order details.
create or replace function public.ls_customer_delivery_context_037(p_order_id uuid)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_order public.ls_orders%rowtype;
  v_confirmation jsonb;
  v_documents jsonb;
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  if not exists (
    select 1 from public.ls_profiles
    where id = auth.uid() and role::text = 'customer'
  ) then raise exception 'فقط حساب خریدار می‌تواند تحویل سفارش را تأیید کند'; end if;
  select * into v_order from public.ls_orders where id = p_order_id for share;
  if not found or v_order.customer_id <> auth.uid() then
    raise exception 'این سفارش متعلق به حساب شما نیست';
  end if;
  select to_jsonb(dc) into v_confirmation
  from public.ls_delivery_confirmations_037 dc where dc.order_id = p_order_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'file_name', d.file_name,
    'doc_type', d.doc_type,
    'status', d.status,
    'created_at', d.created_at
  ) order by d.created_at desc, d.id desc), '[]'::jsonb)
  into v_documents
  from public.ls_documents d
  where d.owner_id = auth.uid()
    and d.order_id = p_order_id
    and d.status <> 'rejected';
  return jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'status', v_order.status::text,
    'can_confirm', v_order.status = 'shipped' and v_confirmation is null,
    'confirmation', v_confirmation,
    'documents', v_documents
  );
end
$$;
revoke all on function public.ls_customer_delivery_context_037(uuid)
  from public, anon, authenticated;
grant execute on function public.ls_customer_delivery_context_037(uuid) to authenticated;

-- Idempotent buyer receipt confirmation. The canonical transition is called
-- exactly once for a customer-owned shipped order, after all payload checks.
create or replace function public.ls_customer_confirm_delivery_037(
  p_order_id uuid,
  p_note text,
  p_document_id uuid default null
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_order public.ls_orders%rowtype;
  v_existing public.ls_delivery_confirmations_037%rowtype;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if auth.uid() is null then raise exception 'ورود به حساب کاربری الزامی است'; end if;
  if length(v_note) not between 5 and 2000 or v_note !~ '[A-Za-zآأإؤئابتثجحخدذرزسشصضطظعغفقكلمنهويىةپچژگکگیء]' then
    raise exception 'یادداشت تحویل باید بین ۵ تا ۲۰۰۰ نویسه و دارای متن معتبر باشد';
  end if;
  if v_note ~* '^(test|testing|sample|example|تست|آزمایشی|نمونه)([[:space:].!_-]*)$' then
    raise exception 'یادداشت تحویل باید شرح واقعی دریافت محموله باشد';
  end if;
  if not exists (
    select 1 from public.ls_profiles
    where id = auth.uid() and role::text = 'customer'
  ) then raise exception 'فقط حساب خریدار می‌تواند تحویل سفارش را تأیید کند'; end if;

  select * into v_order from public.ls_orders where id = p_order_id for update;
  if not found or v_order.customer_id <> auth.uid() then
    raise exception 'این سفارش متعلق به حساب شما نیست';
  end if;
  select * into v_existing
  from public.ls_delivery_confirmations_037 where order_id = p_order_id for update;
  if found then
    if v_existing.note <> v_note or v_existing.document_id is distinct from p_document_id then
      raise exception 'این سفارش قبلاً با یادداشت یا مدرک متفاوت تأیید شده است';
    end if;
    return jsonb_build_object(
      'order_id', v_existing.order_id,
      'confirmation_id', v_existing.order_id,
      'status', 'delivered',
      'already_confirmed', true,
      'confirmed_at', v_existing.confirmed_at
    );
  end if;
  if v_order.status <> 'shipped' then
    raise exception 'تأیید تحویل فقط برای سفارش ارسال‌شده مجاز است';
  end if;
  if p_document_id is not null then
    perform 1 from public.ls_documents d
    where d.id = p_document_id
      and d.owner_id = auth.uid()
      and d.order_id = p_order_id
      and d.status <> 'rejected'
    for share;
    if not found then
      raise exception 'مدرک انتخاب‌شده متعلق به شما و همین سفارش نیست';
    end if;
  end if;

  perform set_config(
    'sazeyar.order_transition_037',
    jsonb_build_object(
      'actor', auth.uid(),
      'order_id', p_order_id,
      'status', 'delivered',
      'scope', 'customer_delivery_037'
    )::text,
    true
  );
  begin
    perform public.ls_update_order_status(p_order_id, 'delivered', v_note);
  exception when others then
    perform set_config('sazeyar.order_transition_037', '', true);
    raise;
  end;
  perform set_config('sazeyar.order_transition_037', '', true);
  insert into public.ls_delivery_confirmations_037(
    order_id, confirmed_by, note, document_id
  ) values (
    p_order_id, auth.uid(), v_note, p_document_id
  );
  return jsonb_build_object(
    'order_id', p_order_id,
    'confirmation_id', p_order_id,
    'status', 'delivered',
    'already_confirmed', false,
    'confirmed_at', clock_timestamp()
  );
end
$$;
revoke all on function public.ls_customer_confirm_delivery_037(uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.ls_customer_confirm_delivery_037(uuid, text, uuid)
  to authenticated;

commit;
