-- 081: sales chain continuation — CRM link, finance review, sales order, warehouse.
-- Additive only: new columns on ls_preinvoices_078, three new tables, and new
-- RPCs. The 078 save/list/get functions are replaced to carry lead_id and the
-- linked order; their signatures stay unchanged.
-- Rollback: 081_sales_orders_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

alter table public.ls_preinvoices_078
  add column if not exists lead_id uuid references public.ls_crm_leads_060(id) on delete set null,
  add column if not exists review_status text not null default 'pending',
  add column if not exists reviewed_by uuid references public.ls_profiles(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_note text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ls_preinvoices_078_review_status_chk') then
    alter table public.ls_preinvoices_078
      add constraint ls_preinvoices_078_review_status_chk
      check (review_status in ('pending','approved','rejected'));
  end if;
end $$;

create table if not exists public.ls_sales_orders_081 (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  preinvoice_id uuid not null unique references public.ls_preinvoices_078(id) on delete restrict,
  customer_id uuid references public.ls_profiles(id) on delete set null,
  lead_id uuid references public.ls_crm_leads_060(id) on delete set null,
  customer_name text not null,
  customer_phone text,
  customer_company text,
  owner_id uuid references public.ls_profiles(id) on delete set null,
  total numeric(16,0) not null default 0,
  currency text not null default 'IRR',
  status text not null default 'preparing'
    check (status in ('preparing','ready','shipped','delivered','cancelled')),
  location text,
  driver_name text,
  driver_phone text,
  plate text,
  weighbridge_ref text,
  delivery_doc_ref text,
  loading_note text,
  created_by uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  shipped_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz
);
create index if not exists ls_sales_orders_081_status_idx on public.ls_sales_orders_081(status, updated_at desc);

create table if not exists public.ls_sales_order_events_081 (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.ls_sales_orders_081(id) on delete cascade,
  status text,
  note text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists ls_sales_order_events_081_order_idx on public.ls_sales_order_events_081(order_id, created_at);

create table if not exists public.ls_sales_order_counters_081 (
  day date primary key,
  seq integer not null default 0
);

alter table public.ls_sales_orders_081 enable row level security;
alter table public.ls_sales_order_events_081 enable row level security;
alter table public.ls_sales_order_counters_081 enable row level security;

create or replace function public.ls_sales_order_number_081()
returns text language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_day date := (now() at time zone 'Asia/Tehran')::date;
  v_seq integer;
begin
  insert into public.ls_sales_order_counters_081 (day, seq)
  values (v_day, 1)
  on conflict (day) do update set seq = public.ls_sales_order_counters_081.seq + 1
  returning seq into v_seq;
  return 'SO' || public.ls_jalali_078(v_day) || lpad(v_seq::text, 3, '0');
end $$;
revoke all on function public.ls_sales_order_number_081() from public, anon, authenticated;

-- Sales save: same contract as 078, plus an optional CRM lead link.
create or replace function public.ls_preinvoice_save_078(p_id uuid, p_payload jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_action text := case when p_id is null then 'create' else 'edit' end;
  v_row public.ls_preinvoices_078;
  v_name text;
  v_phone text;
  v_company text;
  v_customer uuid;
  v_lead uuid;
  v_owner uuid;
  v_items jsonb := '[]'::jsonb;
  v_item jsonb;
  v_item_name text;
  v_qty numeric;
  v_price numeric;
  v_line numeric;
  v_subtotal numeric := 0;
  v_discount numeric := 0;
  v_valid date;
  v_id uuid;
begin
  if not public.ls_has_permission_053('sales.preinvoice', v_action) then
    raise exception 'اجازهٔ ثبت یا ویرایش پیش‌فاکتور داده نشده است.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_payload) <> 'object' then
    raise exception 'اطلاعات پیش‌فاکتور نامعتبر است.' using errcode = '22023';
  end if;

  if p_id is not null then
    select * into v_row from public.ls_preinvoices_078 where id = p_id for update;
    if not found then raise exception 'پیش‌فاکتور یافت نشد.' using errcode = 'P0002'; end if;
    if v_row.status <> 'draft' then
      raise exception 'فقط پیش‌نویس قابل ویرایش است.' using errcode = '22023';
    end if;
    if v_role in ('marketer','sales_agent') and v_row.owner_id <> v_uid then
      raise exception 'این پیش‌فاکتور به حساب شما تعلق ندارد.' using errcode = '42501';
    end if;
  end if;

  v_name := trim(coalesce(p_payload->>'customer_name', case when p_id is not null then v_row.customer_name else '' end));
  if char_length(v_name) < 2 or char_length(v_name) > 160 then
    raise exception 'نام مشتری باید بین ۲ تا ۱۶۰ نویسه باشد.' using errcode = '22023';
  end if;
  v_phone := regexp_replace(translate(coalesce(p_payload->>'customer_phone', case when p_id is not null then v_row.customer_phone else '' end), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9+]', '', 'g');
  if v_phone !~ '^\+?[0-9]{7,15}$' then
    raise exception 'شمارهٔ تماس مشتری نامعتبر است.' using errcode = '22023';
  end if;
  v_company := nullif(trim(coalesce(p_payload->>'customer_company','')), '');
  v_customer := case when coalesce(p_payload->>'customer_id','') ~* '^[0-9a-f-]{36}$' then (p_payload->>'customer_id')::uuid
                     when p_id is not null and not (p_payload ? 'customer_id') then v_row.customer_id
                     else null end;
  if v_customer is not null and not exists (select 1 from public.ls_profiles p where p.id = v_customer) then
    v_customer := null;
  end if;

  v_lead := case when coalesce(p_payload->>'lead_id','') ~* '^[0-9a-f-]{36}$' then (p_payload->>'lead_id')::uuid
                 when p_id is not null and not (p_payload ? 'lead_id') then v_row.lead_id
                 else null end;
  if v_lead is not null and not exists (select 1 from public.ls_crm_leads_060 l where l.id = v_lead) then
    v_lead := null;
  end if;
  if v_lead is not null and v_customer is null then
    select l.customer_id into v_customer from public.ls_crm_leads_060 l where l.id = v_lead;
  end if;

  v_owner := case when p_id is not null then v_row.owner_id else v_uid end;
  if p_payload ? 'owner_id' and nullif(trim(coalesce(p_payload->>'owner_id','')), '') is not null then
    if v_role not in ('admin','super_admin','sales_manager') then
      raise exception 'تغییر مسئول پیش‌فاکتور فقط برای مدیر فروش مجاز است.' using errcode = '42501';
    end if;
    if coalesce(p_payload->>'owner_id','') !~* '^[0-9a-f-]{36}$' then
      raise exception 'شناسهٔ مسئول نامعتبر است.' using errcode = '22023';
    end if;
    v_owner := (p_payload->>'owner_id')::uuid;
    if not exists (select 1 from public.ls_profiles p where p.id = v_owner and p.role::text in (
      'admin','super_admin','marketer','sales_agent','sales_manager'
    )) then
      raise exception 'مسئول انتخابی باید از تیم فروش باشد.' using errcode = '22023';
    end if;
  end if;

  if jsonb_typeof(p_payload->'items') = 'array' then
    if jsonb_array_length(p_payload->'items') = 0 then
      raise exception 'حداقل یک ردیف کالا لازم است.' using errcode = '22023';
    end if;
    for v_item in select * from jsonb_array_elements(p_payload->'items') loop
      if jsonb_typeof(v_item) <> 'object' then
        raise exception 'ردیف کالا نامعتبر است.' using errcode = '22023';
      end if;
      v_item_name := trim(coalesce(v_item->>'name',''));
      if char_length(v_item_name) < 1 or char_length(v_item_name) > 160 then
        raise exception 'نام کالا در هر ردیف الزامی است.' using errcode = '22023';
      end if;
      if coalesce(v_item->>'qty','') !~ '^[0-9]{1,10}(\.[0-9]{1,3})?$' or (v_item->>'qty')::numeric <= 0 then
        raise exception 'مقدار ردیف «%» نامعتبر است.', v_item_name using errcode = '22023';
      end if;
      v_qty := (v_item->>'qty')::numeric;
      if coalesce(v_item->>'unit_price','') !~ '^[0-9]{1,15}$' then
        raise exception 'قیمت واحد ردیف «%» نامعتبر است.', v_item_name using errcode = '22023';
      end if;
      v_price := (v_item->>'unit_price')::numeric;
      v_line := round(v_qty * v_price);
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'name', v_item_name,
        'unit', left(nullif(trim(coalesce(v_item->>'unit','')), ''), 20),
        'qty', v_qty,
        'unit_price', v_price,
        'line_total', v_line
      ));
      v_subtotal := v_subtotal + v_line;
    end loop;
  elsif p_id is null then
    raise exception 'حداقل یک ردیف کالا لازم است.' using errcode = '22023';
  end if;

  if p_id is not null and jsonb_typeof(p_payload->'items') <> 'array' then
    v_items := v_row.items;
    v_subtotal := v_row.subtotal;
  end if;

  if p_payload ? 'discount' and nullif(trim(coalesce(p_payload->>'discount','')), '') is not null then
    if (p_payload->>'discount') !~ '^[0-9]{1,15}$' then
      raise exception 'مبلغ تخفیف نامعتبر است.' using errcode = '22023';
    end if;
    v_discount := (p_payload->>'discount')::numeric;
  elsif p_id is not null then
    v_discount := v_row.discount;
  end if;
  if v_discount > v_subtotal then
    raise exception 'تخفیف نمی‌تواند از جمع ردیف‌ها بیشتر باشد.' using errcode = '22023';
  end if;

  v_valid := case when coalesce(p_payload->>'price_valid_until','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
                  then (p_payload->>'price_valid_until')::date else null end;

  if p_id is null then
    insert into public.ls_preinvoices_078
      (customer_id, lead_id, customer_name, customer_phone, customer_company, owner_id,
       items, subtotal, discount, total, price_valid_until, notes, created_by)
    values
      (v_customer, v_lead, v_name, v_phone, v_company, v_owner,
       v_items, v_subtotal, v_discount, v_subtotal - v_discount,
       v_valid, left(nullif(trim(coalesce(p_payload->>'notes','')), ''), 4000), v_uid)
    returning id into v_id;
  else
    update public.ls_preinvoices_078 set
      customer_id = v_customer,
      lead_id = v_lead,
      customer_name = v_name,
      customer_phone = v_phone,
      customer_company = v_company,
      owner_id = v_owner,
      items = v_items,
      subtotal = v_subtotal,
      discount = v_discount,
      total = v_subtotal - v_discount,
      price_valid_until = case when p_payload ? 'price_valid_until' then v_valid else price_valid_until end,
      notes = case when p_payload ? 'notes' then left(nullif(trim(coalesce(p_payload->>'notes','')), ''), 4000) else notes end,
      updated_at = now()
    where id = p_id
    returning id into v_id;
  end if;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, case when p_id is null then 'preinvoice.created' else 'preinvoice.updated' end,
          'preinvoice', v_id, jsonb_build_object(
    'total', v_subtotal - v_discount, 'owner_id', v_owner, 'lead_id', v_lead));
  return jsonb_build_object(
    'id', v_id,
    'invoice', (select to_jsonb(i) from public.ls_preinvoices_078 i where i.id = v_id)
  );
end $$;
revoke all on function public.ls_preinvoice_save_078(uuid, jsonb) from public, anon;
grant execute on function public.ls_preinvoice_save_078(uuid, jsonb) to authenticated;

-- Recent CRM leads for the pre-invoice customer picker, scoped like CRM 060.
create or replace function public.ls_sales_lead_options_081(p_q text default null)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_q text := nullif(trim(coalesce(p_q, '')), '');
begin
  return (select coalesce(jsonb_agg(x order by x->>'updated_at' desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', l.id, 'full_name', l.full_name, 'phone', l.phone,
      'customer_id', l.customer_id, 'stage', l.stage, 'city', l.city,
      'updated_at', l.updated_at
    ) as x
    from public.ls_crm_leads_060 l
    where (v_q is null or l.full_name ilike '%' || v_q || '%' or l.phone like '%' || v_q || '%')
      and (v_role not in ('marketer','sales_agent') or l.owner_id = v_uid or l.created_by = v_uid)
    order by l.updated_at desc
    limit 30
  ) t);
end $$;
revoke all on function public.ls_sales_lead_options_081(text) from public, anon;
grant execute on function public.ls_sales_lead_options_081(text) to authenticated;

-- Finance review: approval gates the sales order.
create or replace function public.ls_preinvoice_review_081(p_id uuid, p_decision text, p_note text default null)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_row public.ls_preinvoices_078;
begin
  if v_role not in ('finance_agent','admin','super_admin') then
    raise exception 'بازبینی مالی فقط برای کارشناس مالی و مدیر مجاز است.' using errcode = '42501';
  end if;
  if not public.ls_has_permission_053('sales.preinvoice', 'approve') then
    raise exception 'اجازهٔ بازبینی مالی برای این حساب فعال نیست.' using errcode = '42501';
  end if;
  if p_decision not in ('approved','rejected','pending') then
    raise exception 'تصمیم بازبینی نامعتبر است.' using errcode = '22023';
  end if;
  select * into v_row from public.ls_preinvoices_078 where id = p_id for update;
  if not found then raise exception 'پیش‌فاکتور یافت نشد.' using errcode = 'P0002'; end if;
  if v_row.status not in ('accepted') then
    raise exception 'بازبینی مالی پس از پذیرش مشتری انجام می‌شود.' using errcode = '22023';
  end if;

  update public.ls_preinvoices_078 set
    review_status = p_decision,
    reviewed_by = v_uid,
    reviewed_at = now(),
    review_note = left(nullif(trim(coalesce(p_note, '')), ''), 1000),
    updated_at = now()
  where id = p_id;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'preinvoice.review', 'preinvoice', p_id, jsonb_build_object(
    'from', v_row.review_status, 'to', p_decision, 'note', left(nullif(trim(coalesce(p_note,'')), ''), 300)));
  return jsonb_build_object('id', p_id, 'review_status', p_decision);
end $$;
revoke all on function public.ls_preinvoice_review_081(uuid, text, text) from public, anon;
grant execute on function public.ls_preinvoice_review_081(uuid, text, text) to authenticated;

-- Create the sales order once finance approved and payment is paid.
create or replace function public.ls_preinvoice_create_order_081(p_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_row public.ls_preinvoices_078;
  v_number text;
  v_order uuid;
begin
  if v_role not in ('admin','super_admin','sales_manager','finance_agent') then
    raise exception 'ثبت سفارش از پیش‌فاکتور برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  select * into v_row from public.ls_preinvoices_078 where id = p_id for update;
  if not found then raise exception 'پیش‌فاکتور یافت نشد.' using errcode = 'P0002'; end if;
  if v_row.status <> 'accepted' then
    raise exception 'فقط پیش‌فاکتور پذیرفته‌شده قابل تبدیل به سفارش است.' using errcode = '22023';
  end if;
  if v_row.review_status <> 'approved' then
    raise exception 'پیش از ثبت سفارش، بازبینی مالی باید تأیید شود.' using errcode = '22023';
  end if;
  if v_row.payment_status <> 'paid' then
    raise exception 'تا ثبت پرداخت کامل، سفارش ثبت نمی‌شود.' using errcode = '22023';
  end if;
  if exists (select 1 from public.ls_sales_orders_081 o where o.preinvoice_id = p_id) then
    raise exception 'برای این پیش‌فاکتور قبلاً سفارش ثبت شده است.' using errcode = '23505';
  end if;

  v_number := public.ls_sales_order_number_081();
  begin
    insert into public.ls_sales_orders_081
      (order_number, preinvoice_id, customer_id, lead_id, customer_name, customer_phone,
       customer_company, owner_id, total, currency, status, created_by)
    values
      (v_number, p_id, v_row.customer_id, v_row.lead_id, v_row.customer_name, v_row.customer_phone,
       v_row.customer_company, v_row.owner_id, v_row.total, v_row.currency, 'preparing', v_uid)
    returning id into v_order;
  exception when unique_violation then
    raise exception 'برای این پیش‌فاکتور قبلاً سفارش ثبت شده است.' using errcode = '23505';
  end;

  insert into public.ls_sales_order_events_081 (order_id, status, note, actor_id)
  values (v_order, 'preparing', 'سفارش از پیش‌فاکتور ' || coalesce(v_row.number, 'بدون شماره') || ' ایجاد شد', v_uid);
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'sales_order.created', 'sales_order', v_order,
    jsonb_build_object('preinvoice', p_id, 'number', v_number));
  return jsonb_build_object('id', v_order, 'order_number', v_number, 'status', 'preparing');
end $$;
revoke all on function public.ls_preinvoice_create_order_081(uuid) from public, anon;
grant execute on function public.ls_preinvoice_create_order_081(uuid) to authenticated;

create or replace function public.ls_sales_order_actor_081(p_action text default 'view')
returns text language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    raise exception 'برای این بخش باید وارد حساب شوید.' using errcode = '42501';
  end if;
  select p.role::text into v_role from public.ls_profiles p where p.id = v_uid;
  if v_role is null or v_role not in (
    'admin','super_admin','warehouse_agent','office_agent','sales_manager'
  ) then
    raise exception 'دسترسی سفارش‌ها و انبار برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  if not public.ls_has_permission_053('sales.orders', p_action) then
    raise exception 'دسترسی «%» برای سفارش‌ها فعال نیست.', p_action using errcode = '42501';
  end if;
  return v_role;
end $$;
revoke all on function public.ls_sales_order_actor_081(text) from public, anon, authenticated;

create or replace function public.ls_sales_orders_list_081(p_filters jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_sales_order_actor_081('view');
  v_status text := nullif(trim(coalesce(p_filters->>'status','')), '');
  v_q text := nullif(trim(coalesce(p_filters->>'q','')), '');
  v_limit integer := greatest(1, least(coalesce(nullif(p_filters->>'limit','')::integer, 100), 300));
begin
  return (select coalesce(jsonb_agg(row order by row->>'updated_at' desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', o.id, 'order_number', o.order_number, 'status', o.status,
      'customer_name', o.customer_name, 'customer_phone', o.customer_phone,
      'customer_company', o.customer_company, 'total', o.total, 'currency', o.currency,
      'preinvoice_id', o.preinvoice_id, 'preinvoice_number', i.number,
      'location', o.location, 'plate', o.plate,
      'items_count', jsonb_array_length(i.items),
      'created_at', o.created_at, 'updated_at', o.updated_at,
      'shipped_at', o.shipped_at, 'delivered_at', o.delivered_at
    ) as row
    from public.ls_sales_orders_081 o
    join public.ls_preinvoices_078 i on i.id = o.preinvoice_id
    where (v_status is null or o.status = v_status)
      and (v_q is null or o.order_number ilike '%' || v_q || '%'
           or o.customer_name ilike '%' || v_q || '%'
           or o.customer_phone like '%' || v_q || '%'
           or coalesce(i.number,'') ilike '%' || v_q || '%')
    order by o.updated_at desc
    limit v_limit
  ) t);
end $$;
revoke all on function public.ls_sales_orders_list_081(jsonb) from public, anon;
grant execute on function public.ls_sales_orders_list_081(jsonb) to authenticated;

create or replace function public.ls_sales_order_get_081(p_id uuid)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_sales_order_actor_081('view');
  v_row public.ls_sales_orders_081;
  v_inv public.ls_preinvoices_078;
  v_events jsonb;
begin
  select * into v_row from public.ls_sales_orders_081 where id = p_id;
  if not found then raise exception 'سفارش یافت نشد.' using errcode = 'P0002'; end if;
  select * into v_inv from public.ls_preinvoices_078 where id = v_row.preinvoice_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'status', e.status, 'note', e.note,
    'actor_name', p.full_name, 'created_at', e.created_at
  ) order by e.created_at), '[]'::jsonb) into v_events
  from public.ls_sales_order_events_081 e
  left join public.ls_profiles p on p.id = e.actor_id
  where e.order_id = p_id;
  return jsonb_build_object(
    'order', to_jsonb(v_row) || jsonb_build_object(
      'preinvoice_number', v_inv.number,
      'payment_status', v_inv.payment_status,
      'review_status', v_inv.review_status,
      'moadian_status', v_inv.moadian_status,
      'price_valid_until', v_inv.price_valid_until,
      'items', v_inv.items, 'subtotal', v_inv.subtotal,
      'discount', v_inv.discount, 'notes', v_inv.notes
    ),
    'events', v_events
  );
end $$;
revoke all on function public.ls_sales_order_get_081(uuid) from public, anon;
grant execute on function public.ls_sales_order_get_081(uuid) to authenticated;

create or replace function public.ls_sales_order_update_081(p_id uuid, p_status text default null, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_sales_order_actor_081('edit');
  v_uid uuid := auth.uid();
  v_row public.ls_sales_orders_081;
  v_status text := nullif(trim(coalesce(p_status, '')), '');
  v_note text := left(nullif(trim(coalesce(p_payload->>'loading_note','')), ''), 1000);
  v_location text := left(nullif(trim(coalesce(p_payload->>'location','')), ''), 200);
  v_driver text := left(nullif(trim(coalesce(p_payload->>'driver_name','')), ''), 120);
  v_driver_phone text := regexp_replace(coalesce(p_payload->>'driver_phone',''), '[^0-9+]', '', 'g');
  v_plate text := left(nullif(trim(coalesce(p_payload->>'plate','')), ''), 40);
  v_weighbridge text := left(nullif(trim(coalesce(p_payload->>'weighbridge_ref','')), ''), 80);
  v_delivery_doc text := left(nullif(trim(coalesce(p_payload->>'delivery_doc_ref','')), ''), 80);
  v_prev text;
  v_status_changed boolean := false;
begin
  if jsonb_typeof(p_payload) <> 'object' then
    raise exception 'اطلاعات سفارش نامعتبر است.' using errcode = '22023';
  end if;
  select * into v_row from public.ls_sales_orders_081 where id = p_id for update;
  if not found then raise exception 'سفارش یافت نشد.' using errcode = 'P0002'; end if;
  v_prev := v_row.status;
  if v_row.status in ('delivered','cancelled') then
    raise exception 'سفارش تحویل‌شده یا ابطال‌شده قابل ویرایش نیست.' using errcode = '22023';
  end if;
  if v_driver_phone <> '' and v_driver_phone !~ '^\+?[0-9]{7,15}$' then
    raise exception 'شمارهٔ تماس راننده نامعتبر است.' using errcode = '22023';
  end if;

  if v_status is not null and v_status <> v_prev then
    v_status_changed := true;
    if v_status = 'cancelled' then
      if v_role not in ('admin','super_admin','sales_manager') then
        raise exception 'ابطال سفارش فقط برای مدیر فروش یا مدیر مجاز است.' using errcode = '42501';
      end if;
      if v_row.status in ('shipped') then
        raise exception 'سفارش ارسال‌شده قابل ابطال نیست.' using errcode = '22023';
      end if;
    elsif v_status = 'ready' and v_row.status <> 'preparing' then
      raise exception 'آماده‌سازی فقط از وضعیت در حال آماده‌سازی ممکن است.' using errcode = '22023';
    elsif v_status = 'shipped' and v_row.status <> 'ready' then
      raise exception 'ارسال فقط پس از آماده‌سازی ممکن است.' using errcode = '22023';
    elsif v_status = 'delivered' and v_row.status <> 'shipped' then
      raise exception 'تحویل فقط برای سفارش ارسال‌شده قابل ثبت است.' using errcode = '22023';
    elsif v_status not in ('preparing','ready','shipped','delivered','cancelled') then
      raise exception 'وضعیت سفارش نامعتبر است.' using errcode = '22023';
    end if;
  end if;

  update public.ls_sales_orders_081 set
    status = coalesce(v_status, status),
    location = case when p_payload ? 'location' then v_location else location end,
    driver_name = case when p_payload ? 'driver_name' then v_driver else driver_name end,
    driver_phone = case when p_payload ? 'driver_phone' then nullif(v_driver_phone, '') else driver_phone end,
    plate = case when p_payload ? 'plate' then v_plate else plate end,
    weighbridge_ref = case when p_payload ? 'weighbridge_ref' then v_weighbridge else weighbridge_ref end,
    delivery_doc_ref = case when p_payload ? 'delivery_doc_ref' then v_delivery_doc else delivery_doc_ref end,
    loading_note = case when p_payload ? 'loading_note' then v_note else loading_note end,
    shipped_at = case when v_status = 'shipped' then coalesce(shipped_at, now()) else shipped_at end,
    delivered_at = case when v_status = 'delivered' then coalesce(delivered_at, now()) else delivered_at end,
    cancelled_at = case when v_status = 'cancelled' then coalesce(cancelled_at, now()) else cancelled_at end,
    updated_at = now()
  where id = p_id
  returning * into v_row;

  if v_status_changed then
    insert into public.ls_sales_order_events_081 (order_id, status, note, actor_id)
    values (p_id, v_row.status, v_note, v_uid);
  end if;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'sales_order.updated', 'sales_order', p_id,
    jsonb_build_object('status', v_row.status, 'from', v_prev, 'fields', (p_payload - 'loading_note')));
  return jsonb_build_object('id', p_id, 'status', v_row.status);
end $$;
revoke all on function public.ls_sales_order_update_081(uuid, text, jsonb) from public, anon;
grant execute on function public.ls_sales_order_update_081(uuid, text, jsonb) to authenticated;

-- Pre-invoice reads also expose the review state and the linked order.
create or replace function public.ls_preinvoice_list_078(p_filters jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_status text := nullif(trim(coalesce(p_filters->>'status','')), '');
  v_payment text := nullif(trim(coalesce(p_filters->>'payment_status','')), '');
  v_q text := nullif(trim(coalesce(p_filters->>'q','')), '');
  v_limit integer := greatest(1, least(coalesce(nullif(p_filters->>'limit','')::integer, 100), 300));
begin
  return (select coalesce(jsonb_agg(row order by row->>'updated_at' desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', i.id, 'number', i.number, 'customer_name', i.customer_name,
      'customer_phone', i.customer_phone, 'customer_company', i.customer_company,
      'owner_id', i.owner_id, 'owner_name', p.full_name,
      'status', i.status, 'payment_status', i.payment_status,
      'moadian_status', i.moadian_status, 'review_status', i.review_status,
      'order_id', o.id, 'order_number', o.order_number, 'order_status', o.status,
      'subtotal', i.subtotal, 'discount', i.discount, 'total', i.total,
      'currency', i.currency, 'price_valid_until', i.price_valid_until,
      'items_count', jsonb_array_length(i.items),
      'issued_at', i.issued_at, 'accepted_at', i.accepted_at, 'paid_at', i.paid_at,
      'created_at', i.created_at, 'updated_at', i.updated_at
    ) as row
    from public.ls_preinvoices_078 i
    left join public.ls_profiles p on p.id = i.owner_id
    left join public.ls_sales_orders_081 o on o.preinvoice_id = i.id
    where (v_status is null or i.status = v_status)
      and (v_payment is null or i.payment_status = v_payment)
      and (v_q is null or coalesce(i.number,'') ilike '%' || v_q || '%'
           or i.customer_name ilike '%' || v_q || '%'
           or i.customer_phone like '%' || v_q || '%'
           or coalesce(i.customer_company,'') ilike '%' || v_q || '%')
      and (v_role not in ('marketer','sales_agent') or i.owner_id = v_uid or i.created_by = v_uid)
    order by i.updated_at desc
    limit v_limit
  ) t);
end $$;
revoke all on function public.ls_preinvoice_list_078(jsonb) from public, anon;
grant execute on function public.ls_preinvoice_list_078(jsonb) to authenticated;

create or replace function public.ls_preinvoice_get_078(p_id uuid)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_row public.ls_preinvoices_078;
  v_owner text;
  v_reviewer text;
  v_lead text;
  v_order jsonb;
begin
  select * into v_row from public.ls_preinvoices_078 where id = p_id;
  if not found then raise exception 'پیش‌فاکتور یافت نشد.' using errcode = 'P0002'; end if;
  if v_role in ('marketer','sales_agent') and v_row.owner_id <> v_uid and v_row.created_by <> v_uid then
    raise exception 'این پیش‌فاکتور به حساب شما تعلق ندارد.' using errcode = '42501';
  end if;
  select p.full_name into v_owner from public.ls_profiles p where p.id = v_row.owner_id;
  select p.full_name into v_reviewer from public.ls_profiles p where p.id = v_row.reviewed_by;
  select l.full_name into v_lead from public.ls_crm_leads_060 l where l.id = v_row.lead_id;
  select jsonb_build_object('id', o.id, 'order_number', o.order_number, 'status', o.status)
    into v_order from public.ls_sales_orders_081 o where o.preinvoice_id = v_row.id;
  return jsonb_build_object(
    'invoice', to_jsonb(v_row) || jsonb_build_object(
      'owner_name', v_owner, 'reviewer_name', v_reviewer, 'lead_name', v_lead, 'sales_order', v_order
    )
  );
end $$;
revoke all on function public.ls_preinvoice_get_078(uuid) from public, anon;
grant execute on function public.ls_preinvoice_get_078(uuid) to authenticated;

-- Module + permissions for the warehouse route.
insert into public.ls_module_registry_050
  (key, title, route, permission, flag_key, phase, status, sort_order, icon, parent, description)
values
  ('sales.orders', 'سفارش‌ها و انبار', 'warehouse',
   array['warehouse_agent','office_agent','sales_manager','admin','super_admin'],
   null, 3, 'beta', 104, 'truck', 'sales.preinvoice',
   'تبدیل پیش‌فاکتور تأییدشده به سفارش، آماده‌سازی، بارگیری، باسکول و سند تحویل')
on conflict (key) do update set
  title = excluded.title, route = excluded.route, permission = excluded.permission,
  status = excluded.status, icon = excluded.icon, parent = excluded.parent,
  description = excluded.description, updated_at = clock_timestamp();

insert into public.ls_role_permissions_053 (role, module_key, action, allowed)
values
  ('warehouse_agent','sales.orders','view',true),
  ('warehouse_agent','sales.orders','edit',true),
  ('office_agent','sales.orders','view',true),
  ('office_agent','sales.orders','edit',true),
  ('sales_manager','sales.orders','view',true)
on conflict (role, module_key, action) do nothing;

commit;
