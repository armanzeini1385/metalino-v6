-- 078: pre-invoice module (ثبت، شماره‌گذاری، ارسال و وضعیت پرداخت).
-- Depends on 076/077 (roles and sales.preinvoice permission rows).
-- New tables only; no existing row is modified. Payment status is stored
-- separately from invoice status and from Moadian status (manual entry).
-- Rollback: 078_preinvoices_ROLLBACK.sql (drops only the objects created here).
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_preinvoices_078 (
  id uuid primary key default gen_random_uuid(),
  number text unique check (number is null or number ~ '^MT[0-9]{8}[0-9]{4}[0-9]{1,4}$'),
  customer_id uuid references public.ls_profiles(id) on delete set null,
  customer_name text not null check (char_length(trim(customer_name)) between 2 and 160),
  customer_phone text not null check (customer_phone ~ '^\+?[0-9]{7,15}$'),
  customer_company text,
  owner_id uuid not null references public.ls_profiles(id),
  status text not null default 'draft' check (status in ('draft','issued','sent','accepted','cancelled')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','partial','paid')),
  payment_note text check (payment_note is null or char_length(payment_note) <= 1000),
  moadian_status text not null default 'not_sent' check (moadian_status in ('not_sent','pending','registered','failed')),
  moadian_ref text check (moadian_ref is null or char_length(moadian_ref) <= 80),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  subtotal numeric(16,0) not null default 0 check (subtotal >= 0),
  discount numeric(16,0) not null default 0 check (discount >= 0),
  total numeric(16,0) not null default 0 check (total >= 0),
  currency text not null default 'IRR',
  price_valid_until date,
  notes text check (notes is null or char_length(notes) <= 4000),
  issued_at timestamptz,
  sent_at timestamptz,
  accepted_at timestamptz,
  paid_at timestamptz,
  cancelled_at timestamptz,
  created_by uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ls_preinvoices_078_owner_idx on public.ls_preinvoices_078 (owner_id, updated_at desc);
create index if not exists ls_preinvoices_078_status_idx on public.ls_preinvoices_078 (status, updated_at desc);
create index if not exists ls_preinvoices_078_payment_idx on public.ls_preinvoices_078 (payment_status, updated_at desc);

create table if not exists public.ls_preinvoice_counters_078 (
  day date primary key,
  seq integer not null default 0 check (seq >= 0)
);

alter table public.ls_preinvoices_078 enable row level security;
alter table public.ls_preinvoice_counters_078 enable row level security;
revoke all on table public.ls_preinvoices_078 from public, anon, authenticated;
revoke all on table public.ls_preinvoice_counters_078 from public, anon, authenticated;

-- Gregorian date to Jalali YYYYMMDD (standard algorithm, Asia/Tehran input).
create or replace function public.ls_jalali_078(p_date date)
returns text language plpgsql immutable
set search_path = pg_catalog, public, pg_temp as $$
declare
  gy integer := extract(year from p_date);
  gm integer := extract(month from p_date);
  gd integer := extract(day from p_date);
  g_d_m integer[] := array[0,31,59,90,120,151,181,212,243,273,304,334];
  jy integer;
  jm integer;
  jd integer;
  gy2 integer;
  days integer;
begin
  jy := case when gy <= 1600 then 0 else 979 end;
  gy := gy - (case when gy <= 1600 then 621 else 1600 end);
  gy2 := case when gm > 2 then gy + 1 else gy end;
  days := (365 * gy)
        + ((gy2 + 3) / 4)
        - ((gy2 + 99) / 100)
        + ((gy2 + 399) / 400)
        - 80 + gd + g_d_m[gm];
  jy := jy + 33 * (days / 12053);
  days := days % 12053;
  jy := jy + 4 * (days / 1461);
  days := days % 1461;
  jy := jy + ((days - 1) / 365);
  if days > 365 then days := (days - 1) % 365; end if;
  jm := case when days < 186 then 1 + (days / 31) else 7 + ((days - 186) / 30) end;
  jd := 1 + (case when days < 186 then days % 31 else (days - 186) % 30 end);
  return to_char(jy, 'FM0000') || to_char(jm, 'FM00') || to_char(jd, 'FM00');
end $$;

revoke all on function public.ls_jalali_078(date) from public, anon, authenticated;

-- MT + Jalali day + 4-digit salesperson code + daily sequence.
create or replace function public.ls_preinvoice_number_078(p_uid uuid)
returns text language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_day date := (now() at time zone 'Asia/Tehran')::date;
  v_seq integer;
  v_code text;
begin
  select lpad(coalesce(nullif(p.staff_code, ''), right(regexp_replace(coalesce(p.phone, ''), '[^0-9]', '', 'g'), 4), '0'), 4, '0')
    into v_code
    from public.ls_profiles p where p.id = p_uid;
  if v_code is null or v_code !~ '^[0-9]{4}$' then v_code := '0000'; end if;
  insert into public.ls_preinvoice_counters_078 (day, seq)
  values (v_day, 1)
  on conflict (day) do update set seq = public.ls_preinvoice_counters_078.seq + 1
  returning seq into v_seq;
  return 'MT' || public.ls_jalali_078(v_day) || v_code || v_seq::text;
end $$;

revoke all on function public.ls_preinvoice_number_078(uuid) from public, anon, authenticated;

create or replace function public.ls_preinvoice_actor_078()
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
    'admin','super_admin','marketer','sales_agent','sales_manager',
    'finance_agent','office_agent'
  ) then
    raise exception 'دسترسی پیش‌فاکتور برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  if not public.ls_has_permission_053('sales.preinvoice', 'view') then
    raise exception 'دسترسی مشاهدهٔ پیش‌فاکتور غیرفعال است.' using errcode = '42501';
  end if;
  return v_role;
end $$;

revoke all on function public.ls_preinvoice_actor_078() from public, anon, authenticated;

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
      (customer_id, customer_name, customer_phone, customer_company, owner_id,
       items, subtotal, discount, total, price_valid_until, notes, created_by)
    values
      (v_customer, v_name, v_phone, v_company, v_owner,
       v_items, v_subtotal, v_discount, v_subtotal - v_discount,
       v_valid, left(nullif(trim(coalesce(p_payload->>'notes','')), ''), 4000), v_uid)
    returning id into v_id;
  else
    update public.ls_preinvoices_078 set
      customer_id = v_customer,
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
          'preinvoice', v_id, jsonb_build_object('total', v_subtotal - v_discount, 'owner_id', v_owner));

  return jsonb_build_object(
    'id', v_id,
    'invoice', (select to_jsonb(i) from public.ls_preinvoices_078 i where i.id = v_id)
  );
end $$;

revoke all on function public.ls_preinvoice_save_078(uuid, jsonb) from public, anon;
grant execute on function public.ls_preinvoice_save_078(uuid, jsonb) to authenticated;

create or replace function public.ls_preinvoice_issue_078(p_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_row public.ls_preinvoices_078;
  v_number text;
begin
  if not public.ls_has_permission_053('sales.preinvoice', 'edit') then
    raise exception 'صدور پیش‌فاکتور برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  select * into v_row from public.ls_preinvoices_078 where id = p_id for update;
  if not found then raise exception 'پیش‌فاکتور یافت نشد.' using errcode = 'P0002'; end if;
  if v_role in ('marketer','sales_agent') and v_row.owner_id <> v_uid then
    raise exception 'این پیش‌فاکتور به حساب شما تعلق ندارد.' using errcode = '42501';
  end if;
  if v_row.status <> 'draft' then
    raise exception 'تنها پیش‌نویس قابل صدور است.' using errcode = '22023';
  end if;
  if jsonb_array_length(v_row.items) = 0 then
    raise exception 'پیش‌فاکتور بدون ردیف کالا قابل صدور نیست.' using errcode = '22023';
  end if;
  v_number := public.ls_preinvoice_number_078(v_row.owner_id);
  update public.ls_preinvoices_078 set
    number = v_number, status = 'issued', issued_at = now(), updated_at = now()
  where id = p_id;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'preinvoice.issued', 'preinvoice', p_id, jsonb_build_object('number', v_number));
  return jsonb_build_object('id', p_id, 'number', v_number, 'status', 'issued');
end $$;

revoke all on function public.ls_preinvoice_issue_078(uuid) from public, anon;
grant execute on function public.ls_preinvoice_issue_078(uuid) to authenticated;

create or replace function public.ls_preinvoice_set_status_078(p_id uuid, p_status text)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_row public.ls_preinvoices_078;
begin
  if p_status not in ('sent','accepted','cancelled') then
    raise exception 'وضعیت انتخابی نامعتبر است.' using errcode = '22023';
  end if;
  select * into v_row from public.ls_preinvoices_078 where id = p_id for update;
  if not found then raise exception 'پیش‌فاکتور یافت نشد.' using errcode = 'P0002'; end if;
  if v_role in ('marketer','sales_agent') and v_row.owner_id <> v_uid then
    raise exception 'این پیش‌فاکتور به حساب شما تعلق ندارد.' using errcode = '42501';
  end if;
  if v_role in ('finance_agent','office_agent') then
    raise exception 'تغییر وضعیت پیش‌فاکتور برای نقش مالی و اداری مجاز نیست.' using errcode = '42501';
  end if;
  if p_status = 'cancelled' then
    if v_role not in ('admin','super_admin','sales_manager') then
      raise exception 'ابطال پیش‌فاکتور فقط برای مدیر مجاز است.' using errcode = '42501';
    end if;
  else
    if not public.ls_has_permission_053('sales.preinvoice', 'edit') then
      raise exception 'تغییر وضعیت پیش‌فاکتور برای این حساب مجاز نیست.' using errcode = '42501';
    end if;
  end if;
  if v_row.status in ('cancelled') then
    raise exception 'پیش‌فاکتور ابطال‌شده قابل تغییر نیست.' using errcode = '22023';
  end if;
  if p_status = 'sent' and v_row.status <> 'issued' then
    raise exception 'فقط پیش‌فاکتور صادرشده قابل ارسال است.' using errcode = '22023';
  end if;
  if p_status = 'accepted' and v_row.status not in ('issued','sent') then
    raise exception 'پذیرش فقط برای پیش‌فاکتور صادرشده یا ارسال‌شده ممکن است.' using errcode = '22023';
  end if;

  update public.ls_preinvoices_078 set
    status = p_status,
    sent_at = case when p_status = 'sent' then now() else sent_at end,
    accepted_at = case when p_status = 'accepted' then now() else accepted_at end,
    cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
    updated_at = now()
  where id = p_id;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'preinvoice.status', 'preinvoice', p_id, jsonb_build_object('from', v_row.status, 'to', p_status));
  return jsonb_build_object('id', p_id, 'status', p_status);
end $$;

revoke all on function public.ls_preinvoice_set_status_078(uuid, text) from public, anon;
grant execute on function public.ls_preinvoice_set_status_078(uuid, text) to authenticated;

-- Payment status is owned by finance; Moadian is entered manually and kept separate.
create or replace function public.ls_preinvoice_set_payment_078(
  p_id uuid,
  p_payment_status text,
  p_moadian_status text default null,
  p_payment_note text default null,
  p_moadian_ref text default null
)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_row public.ls_preinvoices_078;
begin
  if not public.ls_has_permission_053('sales.preinvoice', 'approve') then
    raise exception 'ثبت وضعیت پرداخت برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  if p_payment_status not in ('unpaid','partial','paid') then
    raise exception 'وضعیت پرداخت نامعتبر است.' using errcode = '22023';
  end if;
  if p_moadian_status is not null and p_moadian_status not in ('not_sent','pending','registered','failed') then
    raise exception 'وضعیت مؤدیان نامعتبر است.' using errcode = '22023';
  end if;
  select * into v_row from public.ls_preinvoices_078 where id = p_id for update;
  if not found then raise exception 'پیش‌فاکتور یافت نشد.' using errcode = 'P0002'; end if;
  if v_row.status not in ('issued','sent','accepted') then
    raise exception 'ثبت پرداخت فقط برای پیش‌فاکتور صادرشده ممکن است.' using errcode = '22023';
  end if;

  update public.ls_preinvoices_078 set
    payment_status = p_payment_status,
    paid_at = case when p_payment_status = 'paid' then coalesce(paid_at, now()) else null end,
    payment_note = case when p_payment_note is null then payment_note else left(nullif(trim(p_payment_note), ''), 1000) end,
    moadian_status = coalesce(p_moadian_status, moadian_status),
    moadian_ref = case when p_moadian_ref is null then moadian_ref else left(nullif(trim(p_moadian_ref), ''), 80) end,
    updated_at = now()
  where id = p_id;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'preinvoice.payment', 'preinvoice', p_id, jsonb_build_object(
    'from', v_row.payment_status, 'to', p_payment_status,
    'moadian_from', v_row.moadian_status, 'moadian_to', coalesce(p_moadian_status, v_row.moadian_status)
  ));
  return jsonb_build_object('id', p_id, 'payment_status', p_payment_status, 'moadian_status', coalesce(p_moadian_status, v_row.moadian_status));
end $$;

revoke all on function public.ls_preinvoice_set_payment_078(uuid, text, text, text, text) from public, anon;
grant execute on function public.ls_preinvoice_set_payment_078(uuid, text, text, text, text) to authenticated;

create or replace function public.ls_preinvoice_list_078(p_filters jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_status text := nullif(trim(coalesce(p_filters->>'status','')), '');
  v_payment text := nullif(trim(coalesce(p_filters->>'payment_status','')), '');
  v_q text := nullif(trim(coalesce(p_filters->>'q','')), '');
  v_limit integer := greatest(1, least(coalesce(nullif(p_filters->>'limit','')::integer, 100), 300));
  v_rows jsonb;
begin
  select coalesce(jsonb_agg(row order by row->>'updated_at' desc), '[]'::jsonb) into v_rows from (
    select jsonb_build_object(
      'id', i.id, 'number', i.number, 'customer_name', i.customer_name,
      'customer_phone', i.customer_phone, 'customer_company', i.customer_company,
      'owner_id', i.owner_id, 'owner_name', p.full_name,
      'status', i.status, 'payment_status', i.payment_status,
      'moadian_status', i.moadian_status,
      'subtotal', i.subtotal, 'discount', i.discount, 'total', i.total,
      'currency', i.currency, 'price_valid_until', i.price_valid_until,
      'items_count', jsonb_array_length(i.items),
      'issued_at', i.issued_at, 'accepted_at', i.accepted_at, 'paid_at', i.paid_at,
      'created_at', i.created_at, 'updated_at', i.updated_at
    ) as row
    from public.ls_preinvoices_078 i
    left join public.ls_profiles p on p.id = i.owner_id
    where (v_status is null or i.status = v_status)
      and (v_payment is null or i.payment_status = v_payment)
      and (v_q is null or coalesce(i.number,'') ilike '%' || v_q || '%'
           or i.customer_name ilike '%' || v_q || '%'
           or i.customer_phone like '%' || v_q || '%'
           or coalesce(i.customer_company,'') ilike '%' || v_q || '%')
      and (v_role not in ('marketer','sales_agent') or i.owner_id = v_uid or i.created_by = v_uid)
    order by i.updated_at desc
    limit v_limit
  ) t;
  return v_rows;
end $$;

revoke all on function public.ls_preinvoice_list_078(jsonb) from public, anon;
grant execute on function public.ls_preinvoice_list_078(jsonb) to authenticated;

create or replace function public.ls_preinvoice_get_078(p_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_row public.ls_preinvoices_078;
  v_owner text;
begin
  select * into v_row from public.ls_preinvoices_078 where id = p_id;
  if not found then raise exception 'پیش‌فاکتور یافت نشد.' using errcode = 'P0002'; end if;
  if v_role in ('marketer','sales_agent') and v_row.owner_id <> v_uid and v_row.created_by <> v_uid then
    raise exception 'این پیش‌فاکتور به حساب شما تعلق ندارد.' using errcode = '42501';
  end if;
  select p.full_name into v_owner from public.ls_profiles p where p.id = v_row.owner_id;
  return jsonb_build_object(
    'invoice', to_jsonb(v_row) || jsonb_build_object('owner_name', v_owner)
  );
end $$;

revoke all on function public.ls_preinvoice_get_078(uuid) from public, anon;
grant execute on function public.ls_preinvoice_get_078(uuid) to authenticated;

commit;
