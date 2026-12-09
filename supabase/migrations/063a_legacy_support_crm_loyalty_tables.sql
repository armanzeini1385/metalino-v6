-- 063a: record the legacy support, CRM and loyalty tables used by 060/064/070.
-- Impact: additive and idempotent. These tables already exist on the live
-- project, created outside the repository history. This migration records the
-- live structure (columns, constraints, indexes, RLS policies, grants and the
-- ticket audit trigger) so a fresh database can be rebuilt from
-- supabase/migrations alone. It never reads, rewrites or deletes rows and
-- leaves existing objects untouched on the live project.
-- Rollback: 063a_legacy_support_crm_loyalty_tables_ROLLBACK.sql (fail-closed
-- while any of these tables still contains rows).
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text not null,
  customer_id uuid not null references public.ls_profiles(id) on delete restrict,
  order_id uuid references public.ls_orders(id) on delete set null,
  assigned_to uuid references public.ls_profiles(id) on delete set null,
  subject text not null,
  category text not null default 'general',
  priority smallint not null default 2,
  status text not null default 'open',
  first_response_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ls_tickets_ticket_number_key unique (ticket_number),
  constraint ls_tickets_subject_check check (length(btrim(subject)) between 3 and 200),
  constraint ls_tickets_category_check check (category in ('general','order','shipping','payment','quality','account')),
  constraint ls_tickets_priority_check check (priority between 1 and 3),
  constraint ls_tickets_status_check check (status in ('open','in_progress','waiting_customer','resolved','closed'))
);

create table if not exists public.ls_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.ls_tickets(id) on delete cascade,
  author_id uuid references public.ls_profiles(id) on delete set null,
  body text not null,
  is_internal boolean not null default false,
  created_at timestamptz not null default now(),
  constraint ls_ticket_messages_body_check check (length(btrim(body)) between 1 and 8000)
);

create table if not exists public.ls_crm_tags (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text not null default 'forest',
  created_at timestamptz not null default now(),
  constraint ls_crm_tags_name_key unique (name),
  constraint ls_crm_tags_name_check check (length(btrim(name)) between 1 and 40),
  constraint ls_crm_tags_color_check check (color in ('forest','rust','steel','amber','red'))
);

create table if not exists public.ls_crm_customer_tags (
  customer_id uuid not null references public.ls_profiles(id) on delete cascade,
  tag_id uuid not null references public.ls_crm_tags(id) on delete cascade,
  tagged_by uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (customer_id, tag_id)
);

create table if not exists public.ls_crm_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.ls_profiles(id) on delete cascade,
  vendor_id uuid references public.ls_vendors(id) on delete cascade,
  author_id uuid references public.ls_profiles(id) on delete set null,
  body text not null,
  visibility text not null default 'internal',
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  constraint ls_crm_notes_body_check check (length(btrim(body)) between 1 and 4000),
  constraint ls_crm_notes_visibility_check check (visibility in ('internal','shared'))
);

create table if not exists public.ls_crm_tasks (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.ls_profiles(id) on delete cascade,
  lead_id uuid references public.ls_vendor_leads(id) on delete cascade,
  vendor_id uuid references public.ls_vendors(id) on delete cascade,
  assigned_to uuid references public.ls_profiles(id) on delete set null,
  title text not null,
  due_at timestamptz,
  priority smallint not null default 2,
  status text not null default 'open',
  completed_at timestamptz,
  created_by uuid references public.ls_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint ls_crm_tasks_check check (customer_id is not null or lead_id is not null),
  constraint ls_crm_tasks_title_check check (length(btrim(title)) between 2 and 200),
  constraint ls_crm_tasks_priority_check check (priority between 1 and 3),
  constraint ls_crm_tasks_status_check check (status in ('open','done','cancelled'))
);

create table if not exists public.ls_commission_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  vendor_id uuid references public.ls_vendors(id) on delete cascade,
  category_id uuid references public.ls_categories(id) on delete cascade,
  rate_percent numeric(6,3),
  fixed_amount numeric(20,2),
  min_fee numeric(20,2) not null default 0,
  max_fee numeric(20,2),
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint ls_commission_rules_check check (max_fee >= min_fee),
  constraint ls_commission_rules_check1 check (rate_percent is not null or fixed_amount is not null),
  constraint ls_commission_rules_check2 check (effective_to is null or effective_to > effective_from),
  constraint ls_commission_rules_min_fee_check check (min_fee >= 0),
  constraint ls_commission_rules_fixed_amount_check check (fixed_amount >= 0),
  constraint ls_commission_rules_rate_percent_check check (rate_percent >= 0 and rate_percent <= 100)
);

create table if not exists public.ls_credit_score_rules (
  key text primary key,
  weight numeric not null,
  label text not null,
  constraint ls_credit_score_rules_weight_check check (weight >= 0 and weight <= 100)
);

create table if not exists public.ls_loyalty_settings (
  key text primary key,
  value numeric not null,
  updated_at timestamptz not null default now(),
  constraint ls_loyalty_settings_value_check check (value >= 0)
);

create table if not exists public.ls_loyalty_tiers (
  name text primary key,
  min_points integer not null,
  sort_order integer not null,
  constraint ls_loyalty_tiers_min_points_check check (min_points >= 0)
);

create table if not exists public.ls_loyalty_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  delta integer not null,
  reason text not null,
  order_id uuid references public.ls_orders(id),
  note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint ls_loyalty_ledger_delta_check check (delta <> 0),
  constraint ls_loyalty_ledger_reason_check check (reason in ('order','manual'))
);

create table if not exists public.ls_product_specs (
  product_id uuid primary key references public.ls_products(id),
  size_value numeric,
  size_unit text,
  size_label text,
  technical_number text,
  warehouse_city text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ls_vendor_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.ls_profiles(id) on delete cascade,
  business_name text not null,
  contact_name text,
  phone text,
  city text,
  registration_number text,
  notes text,
  status text not null default 'pending',
  reviewed_by uuid references public.ls_profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ls_vendor_applications_status_check check (status in ('pending','approved','rejected','needs_info'))
);

create index if not exists ls_commission_rules_lookup_idx on public.ls_commission_rules (active, effective_from desc, vendor_id, category_id);
create index if not exists ls_crm_notes_customer_idx on public.ls_crm_notes (customer_id, created_at desc);
create index if not exists ls_crm_tasks_open_idx on public.ls_crm_tasks (status, due_at);
create index if not exists ls_ticket_messages_ticket_idx on public.ls_ticket_messages (ticket_id, created_at);
create index if not exists ls_tickets_customer_idx on public.ls_tickets (customer_id, created_at desc);
create index if not exists ls_tickets_status_idx on public.ls_tickets (status, created_at desc);
create index if not exists idx_ls_vendor_apps_user on public.ls_vendor_applications (user_id, created_at desc);
create unique index if not exists ls_loyalty_one_per_order on public.ls_loyalty_ledger (order_id) where reason = 'order';

alter table public.ls_tickets enable row level security;
alter table public.ls_ticket_messages enable row level security;
alter table public.ls_crm_tags enable row level security;
alter table public.ls_crm_customer_tags enable row level security;
alter table public.ls_crm_notes enable row level security;
alter table public.ls_crm_tasks enable row level security;
alter table public.ls_commission_rules enable row level security;
alter table public.ls_credit_score_rules enable row level security;
alter table public.ls_loyalty_settings enable row level security;
alter table public.ls_loyalty_tiers enable row level security;
alter table public.ls_loyalty_ledger enable row level security;
alter table public.ls_product_specs enable row level security;
alter table public.ls_vendor_applications enable row level security;

drop policy if exists read_own_ls_tickets on public.ls_tickets;
create policy read_own_ls_tickets on public.ls_tickets
  for select to authenticated using (customer_id = auth.uid() or ls_is_admin() or assigned_to = auth.uid());
drop policy if exists admin_write_ls_tickets on public.ls_tickets;
create policy admin_write_ls_tickets on public.ls_tickets
  for all to authenticated using (ls_is_admin()) with check (ls_is_admin());

drop policy if exists read_ls_ticket_messages on public.ls_ticket_messages;
create policy read_ls_ticket_messages on public.ls_ticket_messages
  for select to authenticated using (
    exists (
      select 1 from public.ls_tickets t
      where t.id = ls_ticket_messages.ticket_id
        and (t.customer_id = auth.uid() or ls_is_admin() or t.assigned_to = auth.uid())
        and (not ls_ticket_messages.is_internal or ls_is_admin() or t.assigned_to = auth.uid())
    )
  );
drop policy if exists admin_write_ls_ticket_messages on public.ls_ticket_messages;
create policy admin_write_ls_ticket_messages on public.ls_ticket_messages
  for all to authenticated using (ls_is_admin()) with check (ls_is_admin());

drop policy if exists read_ls_crm_tags on public.ls_crm_tags;
create policy read_ls_crm_tags on public.ls_crm_tags
  for select to authenticated using (true);
drop policy if exists admin_write_ls_crm_tags on public.ls_crm_tags;
create policy admin_write_ls_crm_tags on public.ls_crm_tags
  for all to authenticated using (ls_is_admin()) with check (ls_is_admin());

drop policy if exists read_own_ls_crm_customer_tags on public.ls_crm_customer_tags;
create policy read_own_ls_crm_customer_tags on public.ls_crm_customer_tags
  for select to authenticated using (customer_id = auth.uid());
drop policy if exists admin_all_ls_crm_customer_tags on public.ls_crm_customer_tags;
create policy admin_all_ls_crm_customer_tags on public.ls_crm_customer_tags
  for all to authenticated using (ls_is_admin()) with check (ls_is_admin());

drop policy if exists staff_read_ls_crm_notes on public.ls_crm_notes;
create policy staff_read_ls_crm_notes on public.ls_crm_notes
  for select to authenticated using (vendor_id is not null and ls_is_vendor_member(vendor_id));
drop policy if exists admin_all_ls_crm_notes on public.ls_crm_notes;
create policy admin_all_ls_crm_notes on public.ls_crm_notes
  for all to authenticated using (ls_is_admin()) with check (ls_is_admin());

drop policy if exists staff_own_ls_crm_tasks on public.ls_crm_tasks;
create policy staff_own_ls_crm_tasks on public.ls_crm_tasks
  for select to authenticated using (assigned_to = auth.uid() or (vendor_id is not null and ls_is_vendor_member(vendor_id)));
drop policy if exists admin_all_ls_crm_tasks on public.ls_crm_tasks;
create policy admin_all_ls_crm_tasks on public.ls_crm_tasks
  for all to authenticated using (ls_is_admin()) with check (ls_is_admin());

drop policy if exists read_ls_commission_rules on public.ls_commission_rules;
create policy read_ls_commission_rules on public.ls_commission_rules
  for select to authenticated using (ls_is_admin() or vendor_id is null or ls_is_vendor_member(vendor_id));
drop policy if exists admin_write_ls_commission_rules on public.ls_commission_rules;
create policy admin_write_ls_commission_rules on public.ls_commission_rules
  for all to authenticated using (ls_is_admin()) with check (ls_is_admin());

drop policy if exists ls_csr_select on public.ls_credit_score_rules;
create policy ls_csr_select on public.ls_credit_score_rules
  for select to public using (auth.uid() is not null);
drop policy if exists ls_csr_write on public.ls_credit_score_rules;
create policy ls_csr_write on public.ls_credit_score_rules
  for all to public using (ls_is_admin()) with check (ls_is_admin());

drop policy if exists ls_lset_select on public.ls_loyalty_settings;
create policy ls_lset_select on public.ls_loyalty_settings
  for select to authenticated using (true);
drop policy if exists ls_lset_admin on public.ls_loyalty_settings;
create policy ls_lset_admin on public.ls_loyalty_settings
  for all to authenticated using (ls_is_admin()) with check (ls_is_admin());

drop policy if exists ls_ltier_select on public.ls_loyalty_tiers;
create policy ls_ltier_select on public.ls_loyalty_tiers
  for select to authenticated using (true);
drop policy if exists ls_ltier_admin on public.ls_loyalty_tiers;
create policy ls_ltier_admin on public.ls_loyalty_tiers
  for all to authenticated using (ls_is_admin()) with check (ls_is_admin());

drop policy if exists ls_lledger_select on public.ls_loyalty_ledger;
create policy ls_lledger_select on public.ls_loyalty_ledger
  for select to authenticated using (user_id = auth.uid() or ls_is_admin());

drop policy if exists ls_product_specs_select on public.ls_product_specs;
create policy ls_product_specs_select on public.ls_product_specs
  for select to public using (true);
drop policy if exists ls_product_specs_write on public.ls_product_specs;
create policy ls_product_specs_write on public.ls_product_specs
  for all to public using (
    ls_is_admin() or exists (
      select 1 from public.ls_products p
      join public.ls_vendors v on v.id = p.vendor_id
      where p.id = ls_product_specs.product_id
        and (v.owner_id = auth.uid() or exists (
          select 1 from public.ls_vendor_users vu
          where vu.vendor_id = v.id and vu.user_id = auth.uid()
        ))
    )
  ) with check (
    ls_is_admin() or exists (
      select 1 from public.ls_products p
      join public.ls_vendors v on v.id = p.vendor_id
      where p.id = ls_product_specs.product_id
        and (v.owner_id = auth.uid() or exists (
          select 1 from public.ls_vendor_users vu
          where vu.vendor_id = v.id and vu.user_id = auth.uid()
        ))
    )
  );

drop policy if exists "admin all ls_vendor_applications" on public.ls_vendor_applications;
create policy "admin all ls_vendor_applications" on public.ls_vendor_applications
  for all to authenticated using (ls_is_admin()) with check (ls_is_admin());
drop policy if exists "ls vendor applications read own" on public.ls_vendor_applications;
create policy "ls vendor applications read own" on public.ls_vendor_applications
  for select to authenticated using (user_id = auth.uid() or ls_is_admin());
drop policy if exists "ls vendor applications insert own" on public.ls_vendor_applications;
create policy "ls vendor applications insert own" on public.ls_vendor_applications
  for insert to authenticated with check (
    user_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null
  );

revoke all on public.ls_tickets from anon, authenticated;
revoke all on public.ls_ticket_messages from anon, authenticated;
revoke all on public.ls_crm_tags from anon, authenticated;
revoke all on public.ls_crm_customer_tags from anon, authenticated;
revoke all on public.ls_crm_notes from anon, authenticated;
revoke all on public.ls_crm_tasks from anon, authenticated;
revoke all on public.ls_commission_rules from anon, authenticated;
revoke all on public.ls_credit_score_rules from anon, authenticated;
revoke all on public.ls_loyalty_settings from anon, authenticated;
revoke all on public.ls_loyalty_tiers from anon, authenticated;
revoke all on public.ls_loyalty_ledger from anon, authenticated;
revoke all on public.ls_product_specs from anon, authenticated;
revoke all on public.ls_vendor_applications from anon, authenticated;

grant select, insert, update, delete on public.ls_tickets to authenticated;
grant select, insert, update, delete on public.ls_ticket_messages to authenticated;
grant select, insert, update, delete on public.ls_crm_tags to authenticated;
grant select, insert, update, delete on public.ls_crm_customer_tags to authenticated;
grant select, insert, update, delete on public.ls_crm_notes to authenticated;
grant select, insert, update, delete on public.ls_crm_tasks to authenticated;
grant select, insert, update, delete on public.ls_commission_rules to authenticated;
grant select, insert, update, delete on public.ls_vendor_applications to authenticated;
grant all on public.ls_credit_score_rules to authenticated;
grant all on public.ls_loyalty_settings to authenticated;
grant all on public.ls_loyalty_tiers to authenticated;
grant all on public.ls_loyalty_ledger to authenticated;
grant all on public.ls_product_specs to authenticated;
grant select on public.ls_product_specs to anon;

grant all on public.ls_tickets to service_role;
grant all on public.ls_ticket_messages to service_role;
grant all on public.ls_crm_tags to service_role;
grant all on public.ls_crm_customer_tags to service_role;
grant all on public.ls_crm_notes to service_role;
grant all on public.ls_crm_tasks to service_role;
grant all on public.ls_commission_rules to service_role;
grant all on public.ls_credit_score_rules to service_role;
grant all on public.ls_loyalty_settings to service_role;
grant all on public.ls_loyalty_tiers to service_role;
grant all on public.ls_loyalty_ledger to service_role;
grant all on public.ls_product_specs to service_role;
grant all on public.ls_vendor_applications to service_role;

-- the live ticket audit trigger predates the repository history; recreate it
-- only when the generic audit function is present and the trigger is missing.
do $$
begin
  if to_regprocedure('public.ls_audit_rpc()') is null then
    execute $fn$
      create function public.ls_audit_rpc()
      returns trigger
      language plpgsql
      security definer
      set search_path = pg_catalog, public, pg_temp
      as $body$
      begin
        insert into public.ls_audit_logs (actor_id, action, entity_type, entity_id, metadata)
        values (auth.uid(), tg_table_name || ':' || lower(tg_op), tg_table_name, null,
                jsonb_build_object('schema', tg_table_schema));
        return null;
      end
      $body$;
    $fn$;
  end if;
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_audit_ls_tickets' and tgrelid = 'public.ls_tickets'::regclass
  ) then
    create trigger trg_audit_ls_tickets
      after insert or update on public.ls_tickets
      for each row execute function public.ls_audit_rpc();
  end if;
end $$;

revoke all on function public.ls_audit_rpc() from public, anon, authenticated;

commit;
