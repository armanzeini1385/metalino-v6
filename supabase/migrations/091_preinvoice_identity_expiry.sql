-- 091: pre-invoice party identity (کد ملی، شناسهٔ ملی حقوقی، کد اقتصادی) and the
-- two-hour validity from issuance (server-enforced expiry + reissue).
-- Replaces the mutation functions of 078 with stricter bodies (same signatures);
-- adds ls_preinvoice_expiry_091 and ls_preinvoice_reissue_091.
-- Rollback: re-run 078_preinvoices.sql to restore the old bodies, then drop the
-- 091 functions and the four columns added below.
begin;
set local search_path = pg_catalog, public, pg_temp;

alter table public.ls_preinvoices_078
  add column if not exists lead_id uuid references public.ls_crm_leads_060(id) on delete set null,
  add column if not exists customer_kind text not null default 'person',
  add column if not exists customer_national_id text,
  add column if not exists customer_legal_id text,
  add column if not exists customer_economic_code text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.ls_preinvoices_078'::regclass
      and conname = 'ls_preinvoices_078_kind_chk'
  ) then
    alter table public.ls_preinvoices_078
      add constraint ls_preinvoices_078_kind_chk
      check (customer_kind in ('person','company'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.ls_preinvoices_078'::regclass
      and conname = 'ls_preinvoices_078_national_chk'
  ) then
    alter table public.ls_preinvoices_078
      add constraint ls_preinvoices_078_national_chk
      check (customer_national_id is null or customer_national_id ~ '^[0-9]{10}$');
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.ls_preinvoices_078'::regclass
      and conname = 'ls_preinvoices_078_legal_chk'
  ) then
    alter table public.ls_preinvoices_078
      add constraint ls_preinvoices_078_legal_chk
      check (customer_legal_id is null or customer_legal_id ~ '^[0-9]{11}$');
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.ls_preinvoices_078'::regclass
      and conname = 'ls_preinvoices_078_economic_chk'
  ) then
    alter table public.ls_preinvoices_078
      add constraint ls_preinvoices_078_economic_chk
      check (customer_economic_code is null or customer_economic_code ~ '^[0-9]{14}$');
  end if;
end $$;

-- Natural person national code: 10 digits with the mod-11 check digit.
create or replace function public.ls_preinvoice_valid_national_code_091(p_value text)
returns boolean language plpgsql immutable
set search_path = pg_catalog, public, pg_temp as $$
declare
  v text := regexp_replace(translate(coalesce(p_value,''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9]', '', 'g');
  v_sum integer := 0;
  v_remainder integer;
  v_expected integer;
  i integer;
begin
  if v !~ '^[0-9]{10}$' then return false; end if;
  if v = repeat(substr(v, 1, 1), 10) then return false; end if;
  for i in 1..9 loop
    v_sum := v_sum + substr(v, i, 1)::integer * (11 - i);
  end loop;
  v_remainder := v_sum % 11;
  v_expected := case when v_remainder < 2 then v_remainder else 11 - v_remainder end;
  return substr(v, 10, 1)::integer = v_expected;
end $$;

revoke all on function public.ls_preinvoice_valid_national_code_091(text) from public, anon, authenticated;

-- Legal person national id: 11 digits; the 11th digit is the check digit.
create or replace function public.ls_preinvoice_valid_legal_id_091(p_value text)
returns boolean language plpgsql immutable
set search_path = pg_catalog, public, pg_temp as $$
declare
  v text := regexp_replace(translate(coalesce(p_value,''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9]', '', 'g');
  v_tens integer;
  v_sum integer := 0;
  v_remainder integer;
  v_weights integer[] := array[29,27,23,19,17,29,27,23,19,17];
  i integer;
begin
  if v !~ '^[0-9]{11}$' then return false; end if;
  v_tens := substr(v, 10, 1)::integer;
  for i in 1..10 loop
    v_sum := v_sum + (substr(v, i, 1)::integer + v_tens + 2) * v_weights[i];
  end loop;
  v_remainder := v_sum % 11;
  if v_remainder = 10 then v_remainder := 0; end if;
  return substr(v, 11, 1)::integer = v_remainder;
end $$;

revoke all on function public.ls_preinvoice_valid_legal_id_091(text) from public, anon, authenticated;

-- Economic code: the mandate fixes 14 digits; no authoritative public
-- check-digit algorithm exists, so only the length/format is enforced here.
create or replace function public.ls_preinvoice_valid_economic_code_091(p_value text)
returns boolean language plpgsql immutable
set search_path = pg_catalog, public, pg_temp as $$
declare
  v text := regexp_replace(translate(coalesce(p_value,''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9]', '', 'g');
begin
  return v ~ '^[0-9]{14}$';
end $$;

revoke all on function public.ls_preinvoice_valid_economic_code_091(text) from public, anon, authenticated;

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
  v_kind text;
  v_national text;
  v_legal text;
  v_economic text;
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

  v_kind := trim(coalesce(p_payload->>'customer_kind', case when p_id is not null then v_row.customer_kind else 'person' end));
  if v_kind not in ('person','company') then
    raise exception 'نوع مشتری نامعتبر است.' using errcode = '22023';
  end if;
  v_national := nullif(regexp_replace(translate(
    case when p_payload ? 'customer_national_id' then coalesce(p_payload->>'customer_national_id','')
         when p_id is not null then coalesce(v_row.customer_national_id,'') else '' end,
    '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9]', '', 'g'), '');
  v_legal := nullif(regexp_replace(translate(
    case when p_payload ? 'customer_legal_id' then coalesce(p_payload->>'customer_legal_id','')
         when p_id is not null then coalesce(v_row.customer_legal_id,'') else '' end,
    '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9]', '', 'g'), '');
  v_economic := nullif(regexp_replace(translate(
    case when p_payload ? 'customer_economic_code' then coalesce(p_payload->>'customer_economic_code','')
         when p_id is not null then coalesce(v_row.customer_economic_code,'') else '' end,
    '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9]', '', 'g'), '');
  if v_kind = 'person' then
    v_legal := null;
    v_economic := null;
    if v_national is not null and not public.ls_preinvoice_valid_national_code_091(v_national) then
      raise exception 'کد ملی باید ۱۰ رقم و با رقم کنترلی درست باشد.' using errcode = '22023';
    end if;
  else
    v_national := null;
    if v_legal is not null and not public.ls_preinvoice_valid_legal_id_091(v_legal) then
      raise exception 'شناسهٔ ملی حقوقی باید ۱۱ رقم و با رقم کنترلی درست باشد.' using errcode = '22023';
    end if;
    if v_economic is not null and not public.ls_preinvoice_valid_economic_code_091(v_economic) then
      raise exception 'کد اقتصادی باید ۱۴ رقم باشد.' using errcode = '22023';
    end if;
  end if;

  v_customer := case when coalesce(p_payload->>'customer_id','') ~* '^[0-9a-f-]{36}$' then (p_payload->>'customer_id')::uuid
                     when p_id is not null and not (p_payload ? 'customer_id') then v_row.customer_id
                     else null end;
  if v_customer is not null and not exists (select 1 from public.ls_profiles p where p.id = v_customer) then
    v_customer := null;
  end if;

  -- Keep the 081 CRM link contract: an optional lead copies its customer link.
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
      (customer_id, lead_id, customer_name, customer_phone, customer_company,
       customer_kind, customer_national_id, customer_legal_id, customer_economic_code,
       owner_id, items, subtotal, discount, total, price_valid_until, notes, created_by)
    values
      (v_customer, v_lead, v_name, v_phone, v_company,
       v_kind, v_national, v_legal, v_economic,
       v_owner, v_items, v_subtotal, v_discount, v_subtotal - v_discount,
       v_valid, left(nullif(trim(coalesce(p_payload->>'notes','')), ''), 4000), v_uid)
    returning id into v_id;
  else
    update public.ls_preinvoices_078 set
      customer_id = v_customer,
      lead_id = v_lead,
      customer_name = v_name,
      customer_phone = v_phone,
      customer_company = v_company,
      customer_kind = v_kind,
      customer_national_id = v_national,
      customer_legal_id = v_legal,
      customer_economic_code = v_economic,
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
          'preinvoice', v_id, jsonb_build_object('total', v_subtotal - v_discount, 'owner_id', v_owner,
          'customer_kind', v_kind));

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
  if v_row.customer_kind = 'company' then
    if not public.ls_preinvoice_valid_legal_id_091(v_row.customer_legal_id) then
      raise exception 'برای صدور، شناسهٔ ملی حقوقی معتبر مشتری لازم است.' using errcode = '22023';
    end if;
    if not public.ls_preinvoice_valid_economic_code_091(v_row.customer_economic_code) then
      raise exception 'برای صدور، کد اقتصادی ۱۴ رقمی مشتری لازم است.' using errcode = '22023';
    end if;
  elsif not public.ls_preinvoice_valid_national_code_091(v_row.customer_national_id) then
    raise exception 'برای صدور، کد ملی معتبر مشتری لازم است.' using errcode = '22023';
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
    if v_row.issued_at is not null and now() >= v_row.issued_at + interval '2 hours' then
      raise exception 'اعتبار دو ساعتهٔ این پیش‌فاکتور تمام شده است؛ ابتدا صدور مجدد کنید.' using errcode = '22023';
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

-- Server-side validity snapshot so the client timer is anchored to server time.
create or replace function public.ls_preinvoice_expiry_091(p_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_row public.ls_preinvoices_078;
  v_active boolean;
begin
  select * into v_row from public.ls_preinvoices_078 where id = p_id;
  if not found then raise exception 'پیش‌فاکتور یافت نشد.' using errcode = 'P0002'; end if;
  if v_role in ('marketer','sales_agent') and v_row.owner_id <> v_uid and v_row.created_by <> v_uid then
    raise exception 'این پیش‌فاکتور به حساب شما تعلق ندارد.' using errcode = '42501';
  end if;
  v_active := v_row.status in ('issued','sent');
  return jsonb_build_object(
    'status', v_row.status,
    'issued_at', v_row.issued_at,
    'expires_at', case when v_row.issued_at is null then null else v_row.issued_at + interval '2 hours' end,
    'active', v_active,
    'expired', v_active and v_row.issued_at is not null and now() >= v_row.issued_at + interval '2 hours',
    'remaining_seconds', case
      when not v_active or v_row.issued_at is null then null
      else greatest(0, floor(extract(epoch from (v_row.issued_at + interval '2 hours' - now())))::integer)
    end
  );
end $$;

revoke all on function public.ls_preinvoice_expiry_091(uuid) from public, anon;
grant execute on function public.ls_preinvoice_expiry_091(uuid) to authenticated;

-- Reissue an expired issued/sent pre-invoice as a new, freshly numbered document.
create or replace function public.ls_preinvoice_reissue_091(p_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_preinvoice_actor_078();
  v_uid uuid := auth.uid();
  v_row public.ls_preinvoices_078;
  v_number text;
  v_new uuid;
begin
  if not public.ls_has_permission_053('sales.preinvoice', 'edit') then
    raise exception 'صدور مجدد پیش‌فاکتور برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  select * into v_row from public.ls_preinvoices_078 where id = p_id for update;
  if not found then raise exception 'پیش‌فاکتور یافت نشد.' using errcode = 'P0002'; end if;
  if v_role in ('marketer','sales_agent') and v_row.owner_id <> v_uid then
    raise exception 'این پیش‌فاکتور به حساب شما تعلق ندارد.' using errcode = '42501';
  end if;
  if v_row.status not in ('issued','sent') then
    raise exception 'صدور مجدد فقط برای پیش‌فاکتور صادرشده یا ارسال‌شدهٔ منقضی ممکن است.' using errcode = '22023';
  end if;
  if v_row.issued_at is null or now() < v_row.issued_at + interval '2 hours' then
    raise exception 'این پیش‌فاکتور هنوز معتبر است؛ صدور مجدد فقط پس از پایان اعتبار دو ساعته ممکن است.' using errcode = '22023';
  end if;
  if v_row.customer_kind = 'company' then
    if not public.ls_preinvoice_valid_legal_id_091(v_row.customer_legal_id) then
      raise exception 'برای صدور مجدد، شناسهٔ ملی حقوقی معتبر مشتری لازم است.' using errcode = '22023';
    end if;
    if not public.ls_preinvoice_valid_economic_code_091(v_row.customer_economic_code) then
      raise exception 'برای صدور مجدد، کد اقتصادی ۱۴ رقمی مشتری لازم است.' using errcode = '22023';
    end if;
  elsif not public.ls_preinvoice_valid_national_code_091(v_row.customer_national_id) then
    raise exception 'برای صدور مجدد، کد ملی معتبر مشتری لازم است.' using errcode = '22023';
  end if;

  v_number := public.ls_preinvoice_number_078(v_row.owner_id);
  insert into public.ls_preinvoices_078 (
    number, customer_id, customer_name, customer_phone, customer_company,
    customer_kind, customer_national_id, customer_legal_id, customer_economic_code,
    owner_id, status, items, subtotal, discount, total, currency,
    price_valid_until, notes, issued_at, created_by
  ) values (
    v_number, v_row.customer_id, v_row.customer_name, v_row.customer_phone, v_row.customer_company,
    v_row.customer_kind, v_row.customer_national_id, v_row.customer_legal_id, v_row.customer_economic_code,
    v_row.owner_id, 'issued', v_row.items, v_row.subtotal, v_row.discount, v_row.total, v_row.currency,
    v_row.price_valid_until, v_row.notes, now(), v_uid
  )
  returning id into v_new;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'preinvoice.reissued', 'preinvoice', v_new,
          jsonb_build_object('source_id', p_id, 'previous_number', v_row.number, 'number', v_number));
  return jsonb_build_object('id', v_new, 'number', v_number, 'status', 'issued', 'source_id', p_id);
end $$;

revoke all on function public.ls_preinvoice_reissue_091(uuid) from public, anon;
grant execute on function public.ls_preinvoice_reissue_091(uuid) to authenticated;

commit;
