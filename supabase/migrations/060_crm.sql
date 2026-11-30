-- 060_crm.sql — بخش ۹ مستر: CRM و مدیریت هوشمند مشتریان
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_crm_leads_060 (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.ls_profiles(id) on delete set null,
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  phone text not null check (phone ~ '^\+?[0-9]{7,15}$'),
  email text check (email is null or email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  country text not null default 'ایران',
  city text,
  activity_type text,
  business_type text,
  project_type text,
  purchase_volume text,
  needed_products text[] not null default '{}',
  tonnage numeric(14,3) check (tonnage >= 0),
  purchase_timing text not null default 'unknown' check (purchase_timing in ('immediate','1_month','3_months','6_months','unknown')),
  delivery_location text,
  budget numeric(16,0) check (budget >= 0),
  cooperation_type text,
  preferred_contact text check (preferred_contact is null or preferred_contact in ('phone','whatsapp','email','sms','in_person')),
  source text not null default 'signup_form' check (source in ('signup_form','manual','call','website','referral','campaign')),
  stage text not null default 'new' check (stage in ('new','contacted','qualified','proposal','negotiation','won','lost','archived')),
  score smallint not null default 0 check (score between 0 and 100),
  lost_reason text,
  notes text check (notes is null or char_length(notes) <= 4000),
  owner_id uuid references public.ls_profiles(id) on delete set null,
  next_followup_at timestamptz,
  last_contact_at timestamptz,
  created_by uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ls_crm_leads_060_stage_idx on public.ls_crm_leads_060 (stage, updated_at desc);
create index if not exists ls_crm_leads_060_owner_idx on public.ls_crm_leads_060 (owner_id);
create index if not exists ls_crm_leads_060_customer_idx on public.ls_crm_leads_060 (customer_id);
create index if not exists ls_crm_leads_060_followup_idx on public.ls_crm_leads_060 (next_followup_at) where stage not in ('won','lost','archived');

create table if not exists public.ls_crm_activities_060 (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.ls_crm_leads_060(id) on delete cascade,
  kind text not null check (kind in ('call_in','call_out','meeting','email','note','task')),
  outcome text not null default 'open' check (outcome in ('answered','no_answer','left_message','wrong_number','callback','interested','not_interested','done','open')),
  note text check (note is null or char_length(note) <= 2000),
  next_action_at timestamptz,
  occurred_at timestamptz not null default now(),
  actor_id uuid not null references public.ls_profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists ls_crm_activities_060_lead_idx on public.ls_crm_activities_060 (lead_id, occurred_at desc);

create table if not exists public.ls_crm_custom_fields_060 (
  id uuid primary key default gen_random_uuid(),
  field_key text not null unique check (field_key ~ '^[a-z][a-z0-9_]{1,40}$'),
  label text not null check (char_length(trim(label)) between 2 and 80),
  field_type text not null check (field_type in ('text','number','select','date','boolean')),
  options text[] not null default '{}',
  required boolean not null default false,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (field_type <> 'select' or cardinality(options) > 0)
);

create table if not exists public.ls_crm_lead_values_060 (
  lead_id uuid not null references public.ls_crm_leads_060(id) on delete cascade,
  field_id uuid not null references public.ls_crm_custom_fields_060(id) on delete cascade,
  value text check (value is null or char_length(value) <= 500),
  updated_by uuid references public.ls_profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (lead_id, field_id)
);

create table if not exists public.ls_crm_segments_060 (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 2 and 80),
  description text,
  rule jsonb not null default '{}'::jsonb,
  created_by uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ls_crm_leads_060 enable row level security;
alter table public.ls_crm_activities_060 enable row level security;
alter table public.ls_crm_custom_fields_060 enable row level security;
alter table public.ls_crm_lead_values_060 enable row level security;
alter table public.ls_crm_segments_060 enable row level security;

revoke all on table public.ls_crm_leads_060 from public, anon, authenticated;
revoke all on table public.ls_crm_activities_060 from public, anon, authenticated;
revoke all on table public.ls_crm_custom_fields_060 from public, anon, authenticated;
revoke all on table public.ls_crm_lead_values_060 from public, anon, authenticated;
revoke all on table public.ls_crm_segments_060 from public, anon, authenticated;

-- نقش‌های مجاز به مشاهدهٔ اطلاعات حساس مشتریان
create or replace function public.ls_crm_actor_060()
returns text language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    raise exception 'برای این عملیات باید وارد حساب شوید.' using errcode = '42501';
  end if;
  select p.role::text into v_role from public.ls_profiles p where p.id = v_uid;
  if v_role is null or v_role not in ('admin','super_admin','operations','support') then
    raise exception 'دسترسی مدیریت مشتریان برای این حساب مجاز نیست.' using errcode = '42501';
  end if;
  return v_role;
end $$;

revoke all on function public.ls_crm_actor_060() from public, anon, authenticated;

-- امتیازدهی سرنخ؛ قاعده‌محور و قابل بازبینی، نه ادعای هوش مصنوعی
create or replace function public.ls_crm_score_060(p_payload jsonb)
returns smallint language plpgsql immutable
set search_path = pg_catalog, public, pg_temp as $$
declare
  v_score integer := 10;
  v_budget numeric := case when coalesce(p_payload->>'budget','') ~ '^[0-9]{1,15}$' then (p_payload->>'budget')::numeric else 0 end;
  v_tonnage numeric := case when coalesce(p_payload->>'tonnage','') ~ '^[0-9]{1,12}(\.[0-9]{1,3})?$' then (p_payload->>'tonnage')::numeric else 0 end;
  v_products integer := case when coalesce(jsonb_typeof(p_payload->'needed_products'),'null') = 'array' then jsonb_array_length(p_payload->'needed_products') else 0 end;
  v_timing text := coalesce(p_payload->>'purchase_timing','unknown');
begin
  if v_budget >= 1000000000 then v_score := v_score + 30;
  elsif v_budget >= 500000000 then v_score := v_score + 20;
  elsif v_budget > 0 then v_score := v_score + 5;
  end if;
  if v_tonnage >= 100 then v_score := v_score + 20;
  elsif v_tonnage >= 20 then v_score := v_score + 10;
  elsif v_tonnage > 0 then v_score := v_score + 5;
  end if;
  if v_timing = 'immediate' then v_score := v_score + 20;
  elsif v_timing = '1_month' then v_score := v_score + 15;
  elsif v_timing = '3_months' then v_score := v_score + 10;
  elsif v_timing = '6_months' then v_score := v_score + 5;
  end if;
  if v_products >= 3 then v_score := v_score + 10;
  elsif v_products > 0 then v_score := v_score + 5;
  end if;
  if nullif(trim(coalesce(p_payload->>'cooperation_type','')),'') is not null then v_score := v_score + 5; end if;
  if nullif(trim(coalesce(p_payload->>'preferred_contact','')),'') is not null then v_score := v_score + 5; end if;
  if nullif(trim(coalesce(p_payload->>'email','')),'') is not null then v_score := v_score + 5; end if;
  return least(v_score, 100)::smallint;
end $$;

revoke all on function public.ls_crm_score_060(jsonb) from public, anon, authenticated;

-- تطبیق یک سرنخ با قاعدهٔ بخش‌بندی
create or replace function public.ls_crm_rule_matches_060(
  p_rule jsonb, p_stage text, p_budget numeric, p_tonnage numeric,
  p_city text, p_activity text, p_score integer, p_timing text
) returns boolean language plpgsql immutable
set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_rule is null or jsonb_typeof(p_rule) <> 'object' then return true; end if;
  if jsonb_typeof(p_rule->'stages') = 'array' and jsonb_array_length(p_rule->'stages') > 0 then
    if not ((p_rule->'stages') ? p_stage) then return false; end if;
  end if;
  if jsonb_typeof(p_rule->'cities') = 'array' and jsonb_array_length(p_rule->'cities') > 0 then
    if p_city is null or not ((p_rule->'cities') ? p_city) then return false; end if;
  end if;
  if jsonb_typeof(p_rule->'activity_types') = 'array' and jsonb_array_length(p_rule->'activity_types') > 0 then
    if p_activity is null or not ((p_rule->'activity_types') ? p_activity) then return false; end if;
  end if;
  if coalesce(p_rule->>'min_budget','') ~ '^[0-9]{1,15}$' and coalesce(p_budget,0) < (p_rule->>'min_budget')::numeric then return false; end if;
  if coalesce(p_rule->>'min_tonnage','') ~ '^[0-9]{1,12}(\.[0-9]{1,3})?$' and coalesce(p_tonnage,0) < (p_rule->>'min_tonnage')::numeric then return false; end if;
  if coalesce(p_rule->>'min_score','') ~ '^[0-9]{1,3}$' and coalesce(p_score,0) < (p_rule->>'min_score')::integer then return false; end if;
  if nullif(p_rule->>'purchase_timing','') is not null and p_timing is distinct from (p_rule->>'purchase_timing') then return false; end if;
  return true;
end $$;

revoke all on function public.ls_crm_rule_matches_060(jsonb,text,numeric,numeric,text,text,integer,text) from public, anon, authenticated;

-- ثبت/به‌روزرسانی فرم چندمرحله‌ای مشتری توسط خود او
create or replace function public.ls_crm_lead_submit_060(p_payload jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_uid uuid := auth.uid();
  v_lead uuid;
  v_updated boolean := false;
  v_phone text;
  v_email text;
  v_name text;
  v_timing text;
  v_contact text;
  v_products text[];
  v_timing_allowed constant text[] := array['immediate','1_month','3_months','6_months','unknown'];
  v_contact_allowed constant text[] := array['phone','whatsapp','email','sms','in_person'];
begin
  if v_uid is null then
    raise exception 'برای ثبت فرم باید وارد حساب شوید.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.ls_profiles p where p.id = v_uid) then
    raise exception 'پروفایل کاربری یافت نشد؛ ابتدا پروفایل را تکمیل کنید.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_payload) <> 'object' then
    raise exception 'اطلاعات فرم نامعتبر است.' using errcode = '22023';
  end if;
  v_name := trim(coalesce(p_payload->>'full_name',''));
  if char_length(v_name) < 2 then
    raise exception 'نام و نام خانوادگی الزامی است.' using errcode = '22023';
  end if;
  v_phone := regexp_replace(translate(coalesce(p_payload->>'phone',''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9+]', '', 'g');
  if v_phone !~ '^\+?[0-9]{7,15}$' then
    raise exception 'شماره تماس نامعتبر است.' using errcode = '22023';
  end if;
  v_email := nullif(lower(trim(coalesce(p_payload->>'email',''))), '');
  if v_email is not null and v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'ایمیل نامعتبر است.' using errcode = '22023';
  end if;
  v_timing := coalesce(p_payload->>'purchase_timing','unknown');
  if not (v_timing = any(v_timing_allowed)) then v_timing := 'unknown'; end if;
  v_contact := nullif(trim(coalesce(p_payload->>'preferred_contact','')), '');
  if v_contact is not null and not (v_contact = any(v_contact_allowed)) then
    raise exception 'روش ارتباط انتخابی نامعتبر است.' using errcode = '22023';
  end if;
  select coalesce(array_agg(x), '{}')
    into v_products
    from jsonb_array_elements_text(case when jsonb_typeof(p_payload->'needed_products') = 'array' then p_payload->'needed_products' else '[]'::jsonb end) t(x)
    where char_length(trim(x)) between 1 and 80;

  select id into v_lead from public.ls_crm_leads_060
   where customer_id = v_uid and stage in ('new','contacted','qualified')
   order by created_at desc limit 1;

  if v_lead is null then
    insert into public.ls_crm_leads_060
      (customer_id, full_name, phone, email, country, city, activity_type, business_type, project_type,
       purchase_volume, needed_products, tonnage, purchase_timing, delivery_location, budget,
       cooperation_type, preferred_contact, source, score, notes, created_by)
    values
      (v_uid, v_name, v_phone, v_email,
       coalesce(nullif(trim(coalesce(p_payload->>'country','')), ''), 'ایران'),
       nullif(trim(coalesce(p_payload->>'city','')), ''),
       nullif(trim(coalesce(p_payload->>'activity_type','')), ''),
       nullif(trim(coalesce(p_payload->>'business_type','')), ''),
       nullif(trim(coalesce(p_payload->>'project_type','')), ''),
       nullif(trim(coalesce(p_payload->>'purchase_volume','')), ''),
       v_products,
       case when coalesce(p_payload->>'tonnage','') ~ '^[0-9]{1,12}(\.[0-9]{1,3})?$' then (p_payload->>'tonnage')::numeric else null end,
       v_timing,
       nullif(trim(coalesce(p_payload->>'delivery_location','')), ''),
       case when coalesce(p_payload->>'budget','') ~ '^[0-9]{1,15}$' then (p_payload->>'budget')::numeric else null end,
       nullif(trim(coalesce(p_payload->>'cooperation_type','')), ''),
       v_contact, 'signup_form',
       public.ls_crm_score_060(p_payload),
       left(nullif(trim(coalesce(p_payload->>'notes','')), ''), 4000),
       v_uid)
    returning id into v_lead;
  else
    v_updated := true;
    update public.ls_crm_leads_060 set
      full_name = v_name, phone = v_phone,
      email = v_email,
      country = coalesce(nullif(trim(coalesce(p_payload->>'country','')), ''), country),
      city = nullif(trim(coalesce(p_payload->>'city','')), ''),
      activity_type = nullif(trim(coalesce(p_payload->>'activity_type','')), ''),
      business_type = nullif(trim(coalesce(p_payload->>'business_type','')), ''),
      project_type = nullif(trim(coalesce(p_payload->>'project_type','')), ''),
      purchase_volume = nullif(trim(coalesce(p_payload->>'purchase_volume','')), ''),
      needed_products = v_products,
      tonnage = case when coalesce(p_payload->>'tonnage','') ~ '^[0-9]{1,12}(\.[0-9]{1,3})?$' then (p_payload->>'tonnage')::numeric else null end,
      purchase_timing = v_timing,
      delivery_location = nullif(trim(coalesce(p_payload->>'delivery_location','')), ''),
      budget = case when coalesce(p_payload->>'budget','') ~ '^[0-9]{1,15}$' then (p_payload->>'budget')::numeric else null end,
      cooperation_type = nullif(trim(coalesce(p_payload->>'cooperation_type','')), ''),
      preferred_contact = v_contact,
      score = public.ls_crm_score_060(p_payload),
      notes = left(nullif(trim(coalesce(p_payload->>'notes','')), ''), 4000),
      updated_at = now()
    where id = v_lead;
  end if;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'crm.lead.submitted', 'crm_lead', v_lead,
          jsonb_build_object('updated', v_updated, 'score', public.ls_crm_score_060(p_payload)));
  return jsonb_build_object('id', v_lead, 'updated', v_updated);
end $$;

revoke all on function public.ls_crm_lead_submit_060(jsonb) from public, anon;
grant execute on function public.ls_crm_lead_submit_060(jsonb) to authenticated;

-- سرنخ خود مشتری + تعریف فیلدهای سفارشی فعال برای فرم
create or replace function public.ls_crm_my_lead_060()
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_uid uuid := auth.uid();
  v_lead jsonb;
begin
  if v_uid is null then
    raise exception 'برای دریافت پروفایل خرید باید وارد حساب شوید.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.ls_profiles p where p.id = v_uid) then
    raise exception 'پروفایل کاربری یافت نشد؛ ابتدا پروفایل را تکمیل کنید.' using errcode = '42501';
  end if;
  select to_jsonb(t) into v_lead from (
    select l.id, l.full_name, l.phone, l.email, l.country, l.city, l.activity_type, l.business_type,
           l.project_type, l.purchase_volume, to_jsonb(l.needed_products) as needed_products,
           l.tonnage, l.purchase_timing, l.delivery_location, l.budget, l.cooperation_type,
           l.preferred_contact, l.stage, l.score, l.notes, l.updated_at
      from public.ls_crm_leads_060 l
     where l.customer_id = v_uid
     order by l.created_at desc limit 1
  ) t;
  return jsonb_build_object(
    'lead', v_lead,
    'custom_fields', coalesce((
      select jsonb_agg(jsonb_build_object('key', f.field_key, 'label', f.label, 'type', f.field_type,
             'options', to_jsonb(f.options), 'required', f.required, 'sort_order', f.sort_order) order by f.sort_order, f.label)
        from public.ls_crm_custom_fields_060 f where f.active
    ), '[]'::jsonb),
    'custom_values', coalesce((
      select jsonb_object_agg(f.field_key, v.value)
        from public.ls_crm_lead_values_060 v
        join public.ls_crm_custom_fields_060 f on f.id = v.field_id
       where v.lead_id = (select l.id from public.ls_crm_leads_060 l where l.customer_id = v_uid order by l.created_at desc limit 1)
    ), '{}'::jsonb)
  );
end $$;

revoke all on function public.ls_crm_my_lead_060() from public, anon;
grant execute on function public.ls_crm_my_lead_060() to authenticated;

create or replace function public.ls_crm_staff_list_060()
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_rows jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'role', p.role::text) order by p.full_name), '[]'::jsonb)
    into v_rows
    from public.ls_profiles p
   where p.role::text in ('admin','super_admin','operations','support');
  return v_rows;
end $$;

revoke all on function public.ls_crm_staff_list_060() from public, anon;
grant execute on function public.ls_crm_staff_list_060() to authenticated;

create or replace function public.ls_crm_leads_list_060(p_filters jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_uid uuid := auth.uid();
  v_stage text := nullif(trim(coalesce(p_filters->>'stage','')), '');
  v_q text := nullif(trim(coalesce(p_filters->>'q','')), '');
  v_owner boolean := coalesce(p_filters->>'owner','') = 'me';
  v_segment uuid := case when coalesce(p_filters->>'segment_id','') ~* '^[0-9a-f-]{36}$' then (p_filters->>'segment_id')::uuid else null end;
  v_limit integer := greatest(1, least(coalesce(nullif(p_filters->>'limit','')::integer, 100), 200));
  v_rule jsonb;
  v_rows jsonb;
begin
  if v_segment is not null then
    select s.rule into v_rule from public.ls_crm_segments_060 s where s.id = v_segment;
  end if;
  select jsonb_agg(row order by row->>'updated_at' desc) into v_rows from (
    select jsonb_build_object(
      'id', l.id, 'customer_id', l.customer_id, 'full_name', l.full_name, 'phone', l.phone, 'email', l.email,
      'country', l.country, 'city', l.city, 'activity_type', l.activity_type, 'business_type', l.business_type,
      'project_type', l.project_type, 'purchase_volume', l.purchase_volume,
      'needed_products', to_jsonb(l.needed_products), 'tonnage', l.tonnage, 'purchase_timing', l.purchase_timing,
      'delivery_location', l.delivery_location, 'budget', l.budget, 'cooperation_type', l.cooperation_type,
      'preferred_contact', l.preferred_contact, 'source', l.source, 'stage', l.stage, 'score', l.score,
      'owner_id', l.owner_id, 'owner_name', p.full_name, 'next_followup_at', l.next_followup_at,
      'last_contact_at', l.last_contact_at, 'created_at', l.created_at, 'updated_at', l.updated_at,
      'activity_count', (select count(*) from public.ls_crm_activities_060 a where a.lead_id = l.id),
      'last_activity_at', (select max(a.occurred_at) from public.ls_crm_activities_060 a where a.lead_id = l.id)
    ) as row
    from public.ls_crm_leads_060 l
    left join public.ls_profiles p on p.id = l.owner_id
    where (v_stage is null or l.stage = v_stage)
      and (v_q is null or l.full_name ilike '%' || v_q || '%' or l.phone like '%' || v_q || '%' or coalesce(l.city,'') ilike '%' || v_q || '%')
      and (not v_owner or l.owner_id = v_uid)
      and (v_segment is null or public.ls_crm_rule_matches_060(v_rule, l.stage, l.budget, l.tonnage, l.city, l.activity_type, l.score::integer, l.purchase_timing))
    order by l.updated_at desc
    limit v_limit
  ) t;
  return coalesce(v_rows, '[]'::jsonb);
end $$;

revoke all on function public.ls_crm_leads_list_060(jsonb) from public, anon;
grant execute on function public.ls_crm_leads_list_060(jsonb) to authenticated;

-- جزئیات سرنخ: فعالیت‌ها، مقادیر سفارشی، تاریخچهٔ خرید واقعی
create or replace function public.ls_crm_lead_detail_060(p_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_lead public.ls_crm_leads_060;
begin
  select * into v_lead from public.ls_crm_leads_060 where id = p_id;
  if not found then
    raise exception 'سرنخ یافت نشد.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'lead', to_jsonb(v_lead),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'outcome', a.outcome, 'note', a.note,
             'next_action_at', a.next_action_at, 'occurred_at', a.occurred_at, 'actor_name', pr.full_name) order by a.occurred_at desc)
        from (select * from public.ls_crm_activities_060 where lead_id = p_id order by occurred_at desc limit 50) a
        left join public.ls_profiles pr on pr.id = a.actor_id
    ), '[]'::jsonb),
    'custom_fields', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'key', f.field_key, 'label', f.label, 'type', f.field_type,
             'options', to_jsonb(f.options), 'required', f.required, 'active', f.active, 'sort_order', f.sort_order,
             'value', (select v.value from public.ls_crm_lead_values_060 v where v.lead_id = p_id and v.field_id = f.id))
             order by f.sort_order, f.label)
        from public.ls_crm_custom_fields_060 f
    ), '[]'::jsonb),
    'orders', case when v_lead.customer_id is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'order_number', o.order_number, 'status', o.status::text,
             'total_amount', o.total_amount, 'currency', o.currency, 'created_at', o.created_at) order by o.created_at desc)
        from (select * from public.ls_orders where customer_id = v_lead.customer_id order by created_at desc limit 20) o
    ), '[]'::jsonb) end,
    'customer_stats', case when v_lead.customer_id is null then null else (
      select jsonb_build_object(
        'order_count', (select count(*) from public.ls_orders o where o.customer_id = v_lead.customer_id),
        'lifetime_value', coalesce((select sum(o.total_amount) from public.ls_orders o where o.customer_id = v_lead.customer_id and o.status::text <> 'cancelled'), 0),
        'last_order_at', (select max(o.created_at) from public.ls_orders o where o.customer_id = v_lead.customer_id),
        'open_tickets', (select count(*) from public.ls_tickets t where t.customer_id = v_lead.customer_id and t.status not in ('resolved','closed'))
      )
    ) end
  );
end $$;

revoke all on function public.ls_crm_lead_detail_060(uuid) from public, anon;
grant execute on function public.ls_crm_lead_detail_060(uuid) to authenticated;

create or replace function public.ls_crm_lead_save_060(p_id uuid, p_payload jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_uid uuid := auth.uid();
  v_stage text := nullif(trim(coalesce(p_payload->>'stage','')), '');
  v_owner uuid := case when coalesce(p_payload->>'owner_id','') ~* '^[0-9a-f-]{36}$' then (p_payload->>'owner_id')::uuid else null end;
  v_lead public.ls_crm_leads_060;
  v_after jsonb;
  v_old_stage text;
  v_phone text;
begin
  if jsonb_typeof(p_payload) <> 'object' then
    raise exception 'اطلاعات ویرایش نامعتبر است.' using errcode = '22023';
  end if;
  select * into v_lead from public.ls_crm_leads_060 where id = p_id for update;
  if not found then
    raise exception 'سرنخ یافت نشد.' using errcode = 'P0002';
  end if;
  v_old_stage := v_lead.stage;
  if v_stage is not null and v_stage not in ('new','contacted','qualified','proposal','negotiation','won','lost','archived') then
    raise exception 'مرحلهٔ قیف فروش نامعتبر است.' using errcode = '22023';
  end if;
  if v_role = 'support' and (v_stage is not null or v_owner is not null or p_payload ? 'lost_reason') then
    raise exception 'تغییر مرحله و مسئول سرنخ فقط برای مدیر یا عملیات مجاز است.' using errcode = '42501';
  end if;
  if v_owner is not null then
    if not exists (select 1 from public.ls_profiles p where p.id = v_owner and p.role::text in ('admin','super_admin','operations','support')) then
      raise exception 'مسئول انتخابی باید از کارشناسان مجاز باشد.' using errcode = '22023';
    end if;
  end if;
  if v_stage = 'lost' and nullif(trim(coalesce(p_payload->>'lost_reason', v_lead.lost_reason, '')), '') is null then
    raise exception 'برای ثبت سرنخ از دست رفته، دلیل الزامی است.' using errcode = '22023';
  end if;
  v_phone := null;
  if p_payload ? 'phone' then
    v_phone := regexp_replace(translate(coalesce(p_payload->>'phone',''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9+]', '', 'g');
    if v_phone !~ '^\+?[0-9]{7,15}$' then
      raise exception 'شماره تماس نامعتبر است.' using errcode = '22023';
    end if;
  end if;
  if p_payload ? 'email' and nullif(trim(coalesce(p_payload->>'email','')), '') is not null
     and (p_payload->>'email') !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'ایمیل نامعتبر است.' using errcode = '22023';
  end if;

  update public.ls_crm_leads_060 set
    full_name = coalesce(nullif(trim(coalesce(p_payload->>'full_name','')), ''), full_name),
    phone = coalesce(v_phone, phone),
    email = case when p_payload ? 'email' then nullif(lower(trim(coalesce(p_payload->>'email',''))), '') else email end,
    country = coalesce(nullif(trim(coalesce(p_payload->>'country','')), ''), country),
    city = case when p_payload ? 'city' then nullif(trim(coalesce(p_payload->>'city','')), '') else city end,
    activity_type = case when p_payload ? 'activity_type' then nullif(trim(coalesce(p_payload->>'activity_type','')), '') else activity_type end,
    business_type = case when p_payload ? 'business_type' then nullif(trim(coalesce(p_payload->>'business_type','')), '') else business_type end,
    project_type = case when p_payload ? 'project_type' then nullif(trim(coalesce(p_payload->>'project_type','')), '') else project_type end,
    purchase_volume = case when p_payload ? 'purchase_volume' then nullif(trim(coalesce(p_payload->>'purchase_volume','')), '') else purchase_volume end,
    needed_products = case when p_payload ? 'needed_products' then (
      select coalesce(array_agg(x), '{}'::text[])
        from jsonb_array_elements_text(case when jsonb_typeof(p_payload->'needed_products') = 'array' then p_payload->'needed_products' else '[]'::jsonb end) t(x)
       where char_length(trim(x)) between 1 and 80
    ) else needed_products end,
    tonnage = case when p_payload ? 'tonnage' then (
      case when coalesce(p_payload->>'tonnage','') ~ '^[0-9]{1,12}(\.[0-9]{1,3})?$' then (p_payload->>'tonnage')::numeric else null end
    ) else tonnage end,
    purchase_timing = case when p_payload ? 'purchase_timing' and (p_payload->>'purchase_timing') in ('immediate','1_month','3_months','6_months','unknown') then p_payload->>'purchase_timing' else purchase_timing end,
    delivery_location = case when p_payload ? 'delivery_location' then nullif(trim(coalesce(p_payload->>'delivery_location','')), '') else delivery_location end,
    budget = case when p_payload ? 'budget' then (
      case when coalesce(p_payload->>'budget','') ~ '^[0-9]{1,15}$' then (p_payload->>'budget')::numeric else null end
    ) else budget end,
    cooperation_type = case when p_payload ? 'cooperation_type' then nullif(trim(coalesce(p_payload->>'cooperation_type','')), '') else cooperation_type end,
    preferred_contact = case when p_payload ? 'preferred_contact' then (
      case when (p_payload->>'preferred_contact') in ('phone','whatsapp','email','sms','in_person') then p_payload->>'preferred_contact' else null end
    ) else preferred_contact end,
    stage = coalesce(v_stage, stage),
    owner_id = coalesce(v_owner, owner_id),
    lost_reason = case when p_payload ? 'lost_reason' then nullif(trim(coalesce(p_payload->>'lost_reason','')), '') else lost_reason end,
    notes = case when p_payload ? 'notes' then left(nullif(trim(coalesce(p_payload->>'notes','')), ''), 4000) else notes end,
    next_followup_at = case when p_payload ? 'next_followup_at' then (
      case when nullif(trim(coalesce(p_payload->>'next_followup_at','')), '') is null then null else (p_payload->>'next_followup_at')::timestamptz end
    ) else next_followup_at end,
    updated_at = now()
  where id = p_id;

  select to_jsonb(l) into v_after from public.ls_crm_leads_060 l where l.id = p_id;
  update public.ls_crm_leads_060 set score = public.ls_crm_score_060(v_after) where id = p_id;

  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'crm.lead.updated', 'crm_lead', p_id,
          jsonb_build_object('changed', (select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_object_keys(p_payload) k),
                             'stage_from', v_old_stage,
                             'stage_to', coalesce(v_stage, v_old_stage)));
  select to_jsonb(l) into v_after from public.ls_crm_leads_060 l where l.id = p_id;
  return jsonb_build_object('lead', v_after, 'score', (v_after->>'score')::smallint);
end $$;

revoke all on function public.ls_crm_lead_save_060(uuid,jsonb) from public, anon;
grant execute on function public.ls_crm_lead_save_060(uuid,jsonb) to authenticated;

create or replace function public.ls_crm_lead_activity_add_060(
  p_lead uuid, p_kind text, p_outcome text default 'open', p_note text default null,
  p_next_action_at timestamptz default null, p_occurred_at timestamptz default null
) returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_uid uuid := auth.uid();
  v_id uuid;
  v_occurred timestamptz := coalesce(p_occurred_at, now());
begin
  if p_kind is null or p_kind not in ('call_in','call_out','meeting','email','note','task') then
    raise exception 'نوع فعالیت نامعتبر است.' using errcode = '22023';
  end if;
  if p_outcome is null or p_outcome not in ('answered','no_answer','left_message','wrong_number','callback','interested','not_interested','done','open') then
    raise exception 'نتیجهٔ فعالیت نامعتبر است.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_note,'')) > 2000 then
    raise exception 'متن یادداشت بیش از حد طولانی است.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.ls_crm_leads_060 where id = p_lead) then
    raise exception 'سرنخ یافت نشد.' using errcode = 'P0002';
  end if;
  insert into public.ls_crm_activities_060 (lead_id, kind, outcome, note, next_action_at, occurred_at, actor_id)
  values (p_lead, p_kind, coalesce(p_outcome,'open'), nullif(trim(coalesce(p_note,'')), ''), p_next_action_at, v_occurred, v_uid)
  returning id into v_id;
  update public.ls_crm_leads_060 set
    last_contact_at = case when p_kind in ('call_in','call_out','meeting','email') then v_occurred else last_contact_at end,
    next_followup_at = coalesce(p_next_action_at, next_followup_at),
    updated_at = now()
  where id = p_lead;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'crm.activity.added', 'crm_lead', p_lead,
          jsonb_build_object('activity_id', v_id, 'kind', p_kind, 'outcome', p_outcome));
  return jsonb_build_object('id', v_id);
end $$;

revoke all on function public.ls_crm_lead_activity_add_060(uuid,text,text,text,timestamptz,timestamptz) from public, anon;
grant execute on function public.ls_crm_lead_activity_add_060(uuid,text,text,text,timestamptz,timestamptz) to authenticated;

create or replace function public.ls_crm_custom_field_save_060(p_id uuid, p_payload jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_uid uuid := auth.uid();
  v_id uuid := p_id;
  v_key text;
  v_label text;
  v_type text;
  v_options text[];
begin
  if v_role not in ('admin','super_admin') then
    raise exception 'تعریف فیلد سفارشی فقط برای مدیر مجاز است.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_payload) <> 'object' then
    raise exception 'اطلاعات فیلد نامعتبر است.' using errcode = '22023';
  end if;
  v_key := lower(trim(coalesce(p_payload->>'field_key','')));
  v_label := trim(coalesce(p_payload->>'label',''));
  v_type := coalesce(p_payload->>'field_type','text');
  if v_key !~ '^[a-z][a-z0-9_]{1,40}$' then
    raise exception 'کلید فیلد باید با حروف لاتین کوچک باشد.' using errcode = '22023';
  end if;
  if char_length(v_label) < 2 then
    raise exception 'برچسب فیلد الزامی است.' using errcode = '22023';
  end if;
  if v_type not in ('text','number','select','date','boolean') then
    raise exception 'نوع فیلد نامعتبر است.' using errcode = '22023';
  end if;
  select coalesce(array_agg(trim(x)), '{}') into v_options
    from jsonb_array_elements_text(case when jsonb_typeof(p_payload->'options') = 'array' then p_payload->'options' else '[]'::jsonb end) t(x)
   where char_length(trim(x)) between 1 and 80;
  if v_type = 'select' and cardinality(v_options) = 0 then
    raise exception 'فیلد انتخابی باید حداقل یک گزینه داشته باشد.' using errcode = '22023';
  end if;
  if v_id is null then
    insert into public.ls_crm_custom_fields_060 (field_key, label, field_type, options, required, active, sort_order, created_by)
    values (v_key, v_label, v_type, v_options,
            coalesce((p_payload->>'required')::boolean, false),
            coalesce((p_payload->>'active')::boolean, true),
            coalesce(nullif(p_payload->>'sort_order','')::integer, 0), v_uid)
    returning id into v_id;
  else
    update public.ls_crm_custom_fields_060 set
      label = v_label, field_type = v_type, options = v_options,
      required = coalesce((p_payload->>'required')::boolean, required),
      active = coalesce((p_payload->>'active')::boolean, active),
      sort_order = coalesce(nullif(p_payload->>'sort_order','')::integer, sort_order)
    where id = v_id;
    if not found then
      raise exception 'فیلد سفارشی یافت نشد.' using errcode = 'P0002';
    end if;
  end if;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'crm.field.saved', 'crm_custom_field', v_id,
          jsonb_build_object('field_key', v_key, 'field_type', v_type, 'created', p_id is null));
  return jsonb_build_object('id', v_id);
end $$;

revoke all on function public.ls_crm_custom_field_save_060(uuid,jsonb) from public, anon;
grant execute on function public.ls_crm_custom_field_save_060(uuid,jsonb) to authenticated;

create or replace function public.ls_crm_custom_fields_list_060()
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_rows jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'key', f.field_key, 'label', f.label, 'type', f.field_type,
         'options', to_jsonb(f.options), 'required', f.required, 'active', f.active, 'sort_order', f.sort_order) order by f.sort_order, f.label), '[]'::jsonb)
    into v_rows
    from public.ls_crm_custom_fields_060 f;
  return v_rows;
end $$;

revoke all on function public.ls_crm_custom_fields_list_060() from public, anon;
grant execute on function public.ls_crm_custom_fields_list_060() to authenticated;

create or replace function public.ls_crm_lead_values_save_060(p_lead uuid, p_values jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_uid uuid := auth.uid();
  v_key text;
  v_val text;
  v_field public.ls_crm_custom_fields_060;
  v_saved integer := 0;
begin
  if jsonb_typeof(p_values) <> 'object' then
    raise exception 'اطلاعات فیلدهای سفارشی نامعتبر است.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.ls_crm_leads_060 where id = p_lead) then
    raise exception 'سرنخ یافت نشد.' using errcode = 'P0002';
  end if;
  for v_key, v_val in select key, value from jsonb_each_text(p_values) loop
    select * into v_field from public.ls_crm_custom_fields_060 where field_key = v_key and active;
    if not found then continue; end if;
    if char_length(coalesce(v_val,'')) > 500 then
      raise exception 'مقدار فیلد «%» بیش از حد طولانی است.', v_field.label using errcode = '22023';
    end if;
    if v_field.field_type = 'number' and nullif(trim(v_val),'') is not null and v_val !~ '^-?[0-9]{1,12}(\.[0-9]{1,4})?$' then
      raise exception 'مقدار فیلد «%» باید عدد باشد.', v_field.label using errcode = '22023';
    end if;
    if v_field.field_type = 'date' and nullif(trim(v_val),'') is not null and v_val !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'تاریخ فیلد «%» باید به شکل YYYY-MM-DD باشد.', v_field.label using errcode = '22023';
    end if;
    insert into public.ls_crm_lead_values_060 (lead_id, field_id, value, updated_by, updated_at)
    values (p_lead, v_field.id, nullif(trim(v_val),''), v_uid, now())
    on conflict (lead_id, field_id) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
    v_saved := v_saved + 1;
  end loop;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'crm.values.saved', 'crm_lead', p_lead, jsonb_build_object('fields', v_saved));
  return jsonb_build_object('saved', v_saved);
end $$;

revoke all on function public.ls_crm_lead_values_save_060(uuid,jsonb) from public, anon;
grant execute on function public.ls_crm_lead_values_save_060(uuid,jsonb) to authenticated;

create or replace function public.ls_crm_segment_save_060(p_id uuid, p_payload jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_uid uuid := auth.uid();
  v_id uuid := p_id;
  v_name text;
  v_rule jsonb;
begin
  if v_role not in ('admin','super_admin','operations') then
    raise exception 'تعریف بخش‌بندی مشتریان فقط برای مدیر یا عملیات مجاز است.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_payload) <> 'object' then
    raise exception 'اطلاعات بخش‌بندی نامعتبر است.' using errcode = '22023';
  end if;
  v_name := trim(coalesce(p_payload->>'name',''));
  if char_length(v_name) < 2 then
    raise exception 'نام بخش‌بندی الزامی است.' using errcode = '22023';
  end if;
  v_rule := case when jsonb_typeof(p_payload->'rule') = 'object' then p_payload->'rule' else '{}'::jsonb end;
  if exists (select 1 from jsonb_object_keys(v_rule) k where k not in ('stages','cities','activity_types','min_budget','min_tonnage','min_score','purchase_timing')) then
    raise exception 'قاعدهٔ بخش‌بندی شامل کلید ناشناخته است.' using errcode = '22023';
  end if;
  if v_id is null then
    insert into public.ls_crm_segments_060 (name, description, rule, created_by)
    values (v_name, nullif(trim(coalesce(p_payload->>'description','')), ''), v_rule, v_uid)
    returning id into v_id;
  else
    update public.ls_crm_segments_060 set
      name = v_name,
      description = case when p_payload ? 'description' then nullif(trim(coalesce(p_payload->>'description','')), '') else description end,
      rule = v_rule, updated_at = now()
    where id = v_id;
    if not found then
      raise exception 'بخش‌بندی یافت نشد.' using errcode = 'P0002';
    end if;
  end if;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'crm.segment.saved', 'crm_segment', v_id, jsonb_build_object('name', v_name, 'created', p_id is null));
  return jsonb_build_object('id', v_id);
end $$;

revoke all on function public.ls_crm_segment_save_060(uuid,jsonb) from public, anon;
grant execute on function public.ls_crm_segment_save_060(uuid,jsonb) to authenticated;

create or replace function public.ls_crm_segments_list_060()
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_rows jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'name', s.name, 'description', s.description, 'rule', s.rule,
           'member_count', (select count(*) from public.ls_crm_leads_060 l
                             where public.ls_crm_rule_matches_060(s.rule, l.stage, l.budget, l.tonnage, l.city, l.activity_type, l.score::integer, l.purchase_timing)),
           'updated_at', s.updated_at) order by s.name), '[]'::jsonb)
    into v_rows from public.ls_crm_segments_060 s;
  return v_rows;
end $$;

revoke all on function public.ls_crm_segments_list_060() from public, anon;
grant execute on function public.ls_crm_segments_list_060() to authenticated;

create or replace function public.ls_crm_segment_delete_060(p_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_uid uuid := auth.uid();
begin
  if v_role not in ('admin','super_admin') then
    raise exception 'حذف بخش‌بندی فقط برای مدیر مجاز است.' using errcode = '42501';
  end if;
  delete from public.ls_crm_segments_060 where id = p_id;
  if not found then
    raise exception 'بخش‌بندی یافت نشد.' using errcode = 'P0002';
  end if;
  insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_uid, 'crm.segment.deleted', 'crm_segment', p_id, jsonb_build_object('deleted', true));
  return jsonb_build_object('deleted', true);
end $$;

revoke all on function public.ls_crm_segment_delete_060(uuid) from public, anon;
grant execute on function public.ls_crm_segment_delete_060(uuid) to authenticated;

-- تحلیل چرخهٔ عمر و قیف فروش بر پایهٔ دادهٔ واقعی
create or replace function public.ls_crm_stats_060()
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
set row_security = off as $$
declare
  v_role text := public.ls_crm_actor_060();
  v_result jsonb;
begin
  select jsonb_build_object(
    'total', count(*),
    'won', count(*) filter (where stage = 'won'),
    'lost', count(*) filter (where stage = 'lost'),
    'conversion_rate', case when count(*) filter (where stage in ('won','lost')) = 0 then null
       else round(100.0 * count(*) filter (where stage = 'won') / count(*) filter (where stage in ('won','lost')), 1) end,
    'avg_score', coalesce(round(avg(score)::numeric, 1), 0),
    'new_30d', count(*) filter (where created_at > now() - interval '30 days'),
    'followups_due', count(*) filter (where next_followup_at is not null and next_followup_at < now() + interval '1 day' and stage not in ('won','lost','archived')),
    'open_value', coalesce(sum(budget) filter (where stage in ('new','contacted','qualified','proposal','negotiation')), 0),
    'won_value', coalesce(sum(budget) filter (where stage = 'won'), 0),
    'by_stage', coalesce((select jsonb_object_agg(s.stage, s.c) from (select stage, count(*) c from public.ls_crm_leads_060 group by stage) s), '{}'::jsonb),
    'orders_linked', (select count(distinct o.id) from public.ls_orders o
                       join public.ls_crm_leads_060 l on l.customer_id = o.customer_id),
    'orders_value', coalesce((select sum(o.total_amount) from public.ls_orders o
                       join public.ls_crm_leads_060 l on l.customer_id = o.customer_id
                      where o.status::text <> 'cancelled'), 0)
  ) into v_result
  from public.ls_crm_leads_060;
  return v_result;
end $$;

revoke all on function public.ls_crm_stats_060() from public, anon;
grant execute on function public.ls_crm_stats_060() to authenticated;

update public.ls_module_registry_050 set status = 'live'
 where key = 'sales.crm' and status <> 'live';

commit;
