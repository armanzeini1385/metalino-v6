-- 055: wire notification producers to business events.
-- Impact: additive only. No table, column, policy or grant on business tables
-- changes. Adds 3 helper functions, 1 label mapper, 8 AFTER-row trigger
-- functions and 8 triggers on ls_orders, ls_payments, ls_documents,
-- ls_quotes and ls_quote_offers. Each trigger body catches its own errors and
-- downgrades them to WARNING, so a notification problem can never roll back a
-- business write. If the 054 inbox table is absent (rolled back), triggers
-- become no-ops through ls_notify_users_055's to_regclass guard.
-- Rollback: 055_notification_producers_ROLLBACK.sql
begin;
set local search_path = pg_catalog, public, pg_temp;

-- ---------------------------------------------------------------- helpers --

create or replace function public.ls_order_status_fa_055(p public.ls_order_status)
returns text
language sql
immutable
set search_path = pg_catalog, public, pg_temp
as $$
  select case p
    when 'pending' then 'در انتظار تأیید'
    when 'confirmed' then 'تأیید شد'
    when 'quality_check' then 'کنترل کیفیت'
    when 'loading' then 'بارگیری'
    when 'shipped' then 'ارسال شد'
    when 'delivered' then 'تحویل شد'
    when 'cancelled' then 'لغو شد'
  end;
$$;
revoke all on function public.ls_order_status_fa_055(public.ls_order_status) from public, anon;
grant execute on function public.ls_order_status_fa_055(public.ls_order_status) to authenticated, service_role;

create or replace function public.ls_vendor_recipients_055(p_vendor uuid)
returns uuid[]
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select coalesce(array_agg(distinct u), '{}'::uuid[])
  from (
    select owner_id as u from public.ls_vendors where id = p_vendor
    union all
    select user_id from public.ls_vendor_users where vendor_id = p_vendor
  ) t
  where u is not null;
$$;
revoke all on function public.ls_vendor_recipients_055(uuid) from public, anon, authenticated;
grant execute on function public.ls_vendor_recipients_055(uuid) to service_role;

create or replace function public.ls_admin_recipients_055()
returns uuid[]
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
  select coalesce(array_agg(id), '{}'::uuid[])
  from public.ls_profiles
  where role in ('admin', 'super_admin');
$$;
revoke all on function public.ls_admin_recipients_055() from public, anon, authenticated;
grant execute on function public.ls_admin_recipients_055() to service_role;

create or replace function public.ls_notify_users_055(
  p_recipients uuid[],
  p_kind text,
  p_title text,
  p_body text,
  p_link text,
  p_metadata jsonb
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_uid uuid;
  v_count integer := 0;
begin
  if to_regclass('public.ls_notifications_054') is null then
    return 0;
  end if;
  if p_recipients is null then
    return 0;
  end if;
  for v_uid in select distinct x from unnest(p_recipients) x where x is not null loop
    if exists (select 1 from public.ls_profiles where id = v_uid) then
      perform public.ls_emit_notification_054(
        v_uid, p_kind, p_title, p_body, p_link, coalesce(p_metadata, '{}'::jsonb));
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.ls_notify_users_055(uuid[], text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.ls_notify_users_055(uuid[], text, text, text, text, jsonb) to service_role;

-- ------------------------------------------------------ trigger functions --

create or replace function public.ls_notify_order_insert_055()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  begin
    perform public.ls_notify_users_055(
      public.ls_vendor_recipients_055(new.vendor_id),
      'order',
      'سفارش جدید ثبت شد',
      'سفارش ' || coalesce(new.order_number, '') || ' برای فروشگاه شما ثبت شد.',
      '#/orders',
      jsonb_build_object('order_id', new.id, 'order_number', new.order_number));
  exception when others then
    raise warning 'ls_notify_order_insert_055 skipped: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.ls_notify_order_insert_055() from public, anon, authenticated;

create or replace function public.ls_notify_order_status_055()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  begin
    perform public.ls_notify_users_055(
      array[new.customer_id],
      'order',
      'وضعیت سفارش به‌روزرسانی شد',
      'سفارش ' || coalesce(new.order_number, '') || ': ' || public.ls_order_status_fa_055(new.status),
      '#/orders',
      jsonb_build_object(
        'order_id', new.id,
        'order_number', new.order_number,
        'from_status', old.status::text,
        'to_status', new.status::text));
  exception when others then
    raise warning 'ls_notify_order_status_055 skipped: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.ls_notify_order_status_055() from public, anon, authenticated;

create or replace function public.ls_notify_payment_insert_055()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  begin
    perform public.ls_notify_users_055(
      public.ls_admin_recipients_055(),
      'payment',
      'پرداخت جدید در انتظار تأیید',
      'مبلغ ' || new.amount::text || ' ' || coalesce(new.currency, ''),
      '#/finance',
      jsonb_build_object('payment_id', new.id, 'order_id', new.order_id));
  exception when others then
    raise warning 'ls_notify_payment_insert_055 skipped: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.ls_notify_payment_insert_055() from public, anon, authenticated;

create or replace function public.ls_notify_payment_status_055()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_vendor uuid;
begin
  begin
    if new.status = 'confirmed' then
      perform public.ls_notify_users_055(
        array[new.customer_id],
        'payment',
        'پرداخت شما تأیید شد',
        'مبلغ ' || new.amount::text || ' ' || coalesce(new.currency, '') || ' تأیید شد.',
        '#/orders',
        jsonb_build_object('payment_id', new.id, 'order_id', new.order_id));
      select vendor_id into v_vendor from public.ls_orders where id = new.order_id;
      perform public.ls_notify_users_055(
        public.ls_vendor_recipients_055(v_vendor),
        'payment',
        'پرداخت سفارش تأیید شد',
        'مبلغ ' || new.amount::text || ' ' || coalesce(new.currency, '') || ' برای سفارش شما تأیید شد.',
        '#/orders',
        jsonb_build_object('payment_id', new.id, 'order_id', new.order_id));
    elsif new.status = 'rejected' then
      perform public.ls_notify_users_055(
        array[new.customer_id],
        'payment',
        'پرداخت شما رد شد',
        nullif(coalesce(new.rejected_reason, ''), ''),
        '#/orders',
        jsonb_build_object('payment_id', new.id, 'order_id', new.order_id));
    end if;
  exception when others then
    raise warning 'ls_notify_payment_status_055 skipped: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.ls_notify_payment_status_055() from public, anon, authenticated;

create or replace function public.ls_notify_document_insert_055()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  begin
    if new.status = 'submitted' then
      perform public.ls_notify_users_055(
        public.ls_admin_recipients_055(),
        'document',
        'مدرک جدید در انتظار بررسی',
        'فایل ' || left(new.file_name, 120),
        '#/documents',
        jsonb_build_object('document_id', new.id, 'order_id', new.order_id));
    end if;
  exception when others then
    raise warning 'ls_notify_document_insert_055 skipped: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.ls_notify_document_insert_055() from public, anon, authenticated;

create or replace function public.ls_notify_document_status_055()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
begin
  begin
    if new.status = 'approved' then
      perform public.ls_notify_users_055(
        array[new.owner_id],
        'document',
        'مدرک شما تأیید شد',
        'فایل ' || left(new.file_name, 120),
        '#/documents',
        jsonb_build_object('document_id', new.id, 'status', 'approved'));
    elsif new.status = 'rejected' then
      perform public.ls_notify_users_055(
        array[new.owner_id],
        'document',
        'مدرک شما رد شد',
        coalesce(nullif(new.review_note, ''), 'فایل ' || left(new.file_name, 120)),
        '#/documents',
        jsonb_build_object('document_id', new.id, 'status', 'rejected'));
    end if;
  exception when others then
    raise warning 'ls_notify_document_status_055 skipped: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.ls_notify_document_status_055() from public, anon, authenticated;

create or replace function public.ls_notify_quote_insert_055()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_recipients uuid[] := '{}'::uuid[];
  v_vendor uuid;
begin
  begin
    if new.vendor_id is not null then
      v_recipients := public.ls_vendor_recipients_055(new.vendor_id);
    end if;
    for v_vendor in
      select vendor_id from public.ls_quote_vendor_assignments where quote_id = new.id
    loop
      v_recipients := v_recipients || public.ls_vendor_recipients_055(v_vendor);
    end loop;
    perform public.ls_notify_users_055(
      v_recipients,
      'rfq',
      'استعلام قیمت جدید',
      'یک درخواست قیمت جدید برای شما ثبت شد.',
      '#/rfq',
      jsonb_build_object('quote_id', new.id));
  exception when others then
    raise warning 'ls_notify_quote_insert_055 skipped: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.ls_notify_quote_insert_055() from public, anon, authenticated;

create or replace function public.ls_notify_offer_insert_055()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off
as $$
declare
  v_customer uuid;
begin
  begin
    select customer_id into v_customer from public.ls_quotes where id = new.quote_id;
    perform public.ls_notify_users_055(
      array[v_customer],
      'rfq',
      'پیشنهاد قیمت جدید دریافت شد',
      'برای استعلام شما پیشنهاد جدیدی ثبت شد.',
      '#/rfq',
      jsonb_build_object('quote_id', new.quote_id, 'offer_id', new.id));
  exception when others then
    raise warning 'ls_notify_offer_insert_055 skipped: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.ls_notify_offer_insert_055() from public, anon, authenticated;

-- ------------------------------------------------------------- triggers ---

drop trigger if exists ls_notify_order_insert_055 on public.ls_orders;
create trigger ls_notify_order_insert_055
  after insert on public.ls_orders
  for each row execute function public.ls_notify_order_insert_055();

drop trigger if exists ls_notify_order_status_055 on public.ls_orders;
create trigger ls_notify_order_status_055
  after update of status on public.ls_orders
  for each row
  when (old.status is distinct from new.status)
  execute function public.ls_notify_order_status_055();

drop trigger if exists ls_notify_payment_insert_055 on public.ls_payments;
create trigger ls_notify_payment_insert_055
  after insert on public.ls_payments
  for each row
  when (new.status = 'pending')
  execute function public.ls_notify_payment_insert_055();

drop trigger if exists ls_notify_payment_status_055 on public.ls_payments;
create trigger ls_notify_payment_status_055
  after update of status on public.ls_payments
  for each row
  when (old.status is distinct from new.status)
  execute function public.ls_notify_payment_status_055();

drop trigger if exists ls_notify_document_insert_055 on public.ls_documents;
create trigger ls_notify_document_insert_055
  after insert on public.ls_documents
  for each row
  execute function public.ls_notify_document_insert_055();

drop trigger if exists ls_notify_document_status_055 on public.ls_documents;
create trigger ls_notify_document_status_055
  after update of status on public.ls_documents
  for each row
  when (old.status is distinct from new.status)
  execute function public.ls_notify_document_status_055();

drop trigger if exists ls_notify_quote_insert_055 on public.ls_quotes;
create trigger ls_notify_quote_insert_055
  after insert on public.ls_quotes
  for each row execute function public.ls_notify_quote_insert_055();

drop trigger if exists ls_notify_offer_insert_055 on public.ls_quote_offers;
create trigger ls_notify_offer_insert_055
  after insert on public.ls_quote_offers
  for each row execute function public.ls_notify_offer_insert_055();

commit;
