-- 047: server-only AI orchestration, grounded retrieval, budgets and human approvals.
-- Provider credentials remain outside the database; no financial or fulfillment tool is registered.
begin;
set local search_path = pg_catalog, public, pg_temp;

create table if not exists public.ls_ai_models_047 (
  name text primary key check (char_length(name) between 1 and 120),
  provider text not null check (provider in ('local','openai-compatible')),
  enabled boolean not null default false,
  input_cost_per_million numeric(12,6) not null default 0 check (input_cost_per_million >= 0),
  output_cost_per_million numeric(12,6) not null default 0 check (output_cost_per_million >= 0),
  max_output_tokens integer not null default 2000 check (max_output_tokens between 256 and 8000),
  created_at timestamptz not null default clock_timestamp()
);

create table if not exists public.ls_ai_agents_047 (
  code text primary key,
  title text not null,
  purpose text not null,
  access text not null check (access in ('authenticated','vendor','workspace','qc')),
  workspace text references public.ls_workspaces_046(code),
  tools jsonb not null default '[]'::jsonb,
  model_name text not null references public.ls_ai_models_047(name),
  max_output_tokens integer not null default 2000 check (max_output_tokens between 256 and 8000),
  approval_ttl_minutes integer not null default 30 check (approval_ttl_minutes between 5 and 1440),
  active boolean not null default true,
  check (access <> 'workspace' or workspace is not null),
  check (access = 'workspace' or workspace is null)
);

create table if not exists public.ls_ai_conversations_047 (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.ls_profiles(id) on delete cascade,
  agent_code text not null references public.ls_ai_agents_047(code),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists ls_ai_conversations_owner_047
  on public.ls_ai_conversations_047(user_id, updated_at desc, id desc);

create table if not exists public.ls_ai_messages_047 (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ls_ai_conversations_047(id) on delete cascade,
  run_id uuid,
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) between 1 and 12000),
  output jsonb,
  citations jsonb not null default '[]'::jsonb check (jsonb_typeof(citations) = 'array'),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists ls_ai_messages_conversation_047
  on public.ls_ai_messages_047(conversation_id, created_at, id);

create table if not exists public.ls_ai_runs_047 (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.ls_profiles(id) on delete cascade,
  conversation_id uuid not null references public.ls_ai_conversations_047(id) on delete cascade,
  agent_code text not null references public.ls_ai_agents_047(code),
  locale text not null check (locale in ('fa','ar','tr')),
  input_message text not null check (char_length(input_message) between 2 and 12000),
  request_hash text not null,
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9_-]{16,100}$'),
  status text not null default 'queued' check (status in ('queued','running','completed','needs_approval','failed','denied')),
  model_name text not null references public.ls_ai_models_047(name),
  output jsonb,
  citations jsonb not null default '[]'::jsonb check (jsonb_typeof(citations) = 'array'),
  tool_calls jsonb not null default '[]'::jsonb check (jsonb_typeof(tool_calls) = 'array'),
  input_tokens integer not null default 0 check (input_tokens between 0 and 1000000),
  output_tokens integer not null default 0 check (output_tokens between 0 and 1000000),
  cost numeric(18,8) not null default 0 check (cost >= 0),
  latency_ms integer check (latency_ms >= 0),
  error_code text,
  worker text,
  lease_until timestamptz,
  attempts integer not null default 0 check (attempts between 0 and 8),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique (user_id, idempotency_key)
);
create index if not exists ls_ai_runs_queue_047 on public.ls_ai_runs_047(status, created_at, id);
create index if not exists ls_ai_runs_owner_047 on public.ls_ai_runs_047(user_id, created_at desc, id desc);
create index if not exists ls_ai_runs_conversation_047 on public.ls_ai_runs_047(conversation_id, created_at desc, id desc);
alter table public.ls_ai_messages_047
  drop constraint if exists ls_ai_messages_run_047;
alter table public.ls_ai_messages_047
  add constraint ls_ai_messages_run_047 foreign key (run_id) references public.ls_ai_runs_047(id) on delete set null;

create table if not exists public.ls_ai_approvals_047 (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.ls_ai_runs_047(id) on delete cascade,
  user_id uuid not null references public.ls_profiles(id) on delete cascade,
  action_index smallint not null check (action_index between 0 and 4),
  tool text not null check (tool in ('rfq.create','task.create','content.publish')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  payload_hash text not null,
  summary text not null check (char_length(summary) between 3 and 500),
  status text not null default 'pending' check (status in ('pending','approved','rejected','executing','executed','failed','expired')),
  decision_note text check (decision_note is null or char_length(btrim(decision_note)) between 5 and 1000),
  decided_at timestamptz,
  expires_at timestamptz not null,
  worker text,
  lease_until timestamptz,
  attempts integer not null default 0 check (attempts between 0 and 8),
  result jsonb,
  created_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  unique (run_id, action_index),
  constraint ls_ai_approvals_decision_047 check (
    (status = 'pending' and decision_note is null and decided_at is null)
    or (status in ('approved','rejected','executing','executed','failed') and decision_note is not null and decided_at is not null)
    or (status = 'expired')
  )
);
create index if not exists ls_ai_approvals_owner_047
  on public.ls_ai_approvals_047(user_id, created_at desc, id desc);

create table if not exists public.ls_ai_documents_047 (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.ls_profiles(id) on delete cascade,
  created_by uuid not null references public.ls_profiles(id) on delete restrict,
  source_type text not null check (source_type in ('manual','product','page','policy')),
  source_id text not null check (char_length(source_id) between 1 and 100),
  title text not null check (char_length(btrim(title)) between 3 and 200),
  content text not null check (char_length(content) between 100 and 40000),
  content_hash text not null,
  locale text not null check (locale in ('fa','ar','tr')),
  visibility text not null default 'private' check (visibility in ('private','authenticated')),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (owner_id, source_type, source_id, locale),
  constraint ls_ai_documents_actor_047 check (owner_id = created_by)
);
create index if not exists ls_ai_documents_owner_047
  on public.ls_ai_documents_047(owner_id, updated_at desc, id desc);

create table if not exists public.ls_ai_chunks_047 (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.ls_ai_documents_047(id) on delete cascade,
  chunk_index smallint not null check (chunk_index between 0 and 39),
  content text not null check (char_length(content) between 1 and 1800),
  embedding vector(1536),
  search_vector tsvector generated always as (to_tsvector('simple', content)) stored,
  created_at timestamptz not null default clock_timestamp(),
  unique (document_id, chunk_index)
);
create index if not exists ls_ai_chunks_search_047 on public.ls_ai_chunks_047 using gin(search_vector);
do $$
begin
  if exists (
    select 1 from pg_attribute a
    join pg_type t on t.oid = a.atttypid
    where a.attrelid = 'public.ls_ai_chunks_047'::regclass
      and a.attname = 'embedding' and t.typname = 'vector'
  ) then
    execute 'create index if not exists ls_ai_chunks_embedding_047 on public.ls_ai_chunks_047 using hnsw (embedding vector_cosine_ops)';
  end if;
end;
$$;

create table if not exists public.ls_ai_budgets_047 (
  user_id uuid not null references public.ls_profiles(id) on delete cascade,
  budget_date date not null default current_date,
  max_runs integer not null default 20 check (max_runs between 1 and 1000),
  max_tokens integer not null default 250000 check (max_tokens between 1000 and 10000000),
  max_cost numeric(12,6) not null default 2 check (max_cost >= 0),
  used_runs integer not null default 0 check (used_runs >= 0),
  used_tokens integer not null default 0 check (used_tokens >= 0),
  used_cost numeric(18,8) not null default 0 check (used_cost >= 0),
  primary key (user_id, budget_date),
  constraint ls_ai_budgets_runs_047 check (used_runs <= max_runs),
  constraint ls_ai_budgets_tokens_047 check (used_tokens <= max_tokens),
  constraint ls_ai_budgets_cost_047 check (used_cost <= max_cost)
);

insert into public.ls_ai_models_047(name,provider,enabled,input_cost_per_million,output_cost_per_million,max_output_tokens)
values ('local-contract-v1','local',true,0,0,2000)
on conflict (name) do nothing;

insert into public.ls_ai_agents_047(code,title,purpose,access,workspace,tools,model_name,max_output_tokens,approval_ttl_minutes,active) values
  ('orchestrator','هماهنگ‌کننده','درخواست را تشخیص می‌دهد و در صورت نیاز به کارشناس مناسب ارجاع می‌دهد.','authenticated',null,'["catalog.search","price.history","workspace.dashboard","order.summary","vendor.summary"]','local-contract-v1',2000,30,true),
  ('buyer','مشاور خرید','کاتالوگ و قیمت واقعی را بررسی و پیش‌نویس استعلام را با تأیید انسانی ثبت می‌کند.','authenticated',null,'["catalog.search","price.history","rfq.create"]','local-contract-v1',2000,30,true),
  ('procurement','تدارکات','استعلام‌ها و صف تدارکات را تحلیل و کار پیگیری را با تأیید انسانی ثبت می‌کند.','workspace','procurement','["catalog.search","workspace.dashboard","task.create"]','local-contract-v1',2000,30,true),
  ('market_intelligence','هوش بازار','تنها بر پایهٔ محصول، فروشنده و تاریخچهٔ قیمت ثبت‌شده تحلیل بازار ارائه می‌کند.','authenticated',null,'["catalog.search","price.history"]','local-contract-v1',2000,30,true),
  ('seller','مشاور فروشنده','نمای فروشندهٔ مجاز و کاتالوگ واقعی را برای تصمیم‌های فروش خلاصه می‌کند.','vendor',null,'["catalog.search","price.history","vendor.summary"]','local-contract-v1',2000,30,true),
  ('finance','تحلیل مالی','رکوردهای محدود حسابداری را تحلیل می‌کند و هیچ پرداخت، بازگشت وجه یا تسویه‌ای را تأیید نمی‌کند.','workspace','accounting','["workspace.dashboard"]','local-contract-v1',2000,30,true),
  ('logistics','لجستیک','محموله‌های مجاز را بررسی می‌کند و وضعیت سفارش یا ارسال را تغییر نمی‌دهد.','workspace','logistics','["workspace.dashboard","order.summary"]','local-contract-v1',2000,30,true),
  ('support','پشتیبانی','یادداشت‌های داخلی مجاز را خلاصه و مسیر پیگیری را پیشنهاد می‌کند.','workspace','support','["workspace.dashboard","order.summary"]','local-contract-v1',2000,30,true),
  ('seo_content','محتوا و سئو','محتوا و سئو را با منابع مجاز پیش‌نویس می‌کند؛ انتشار نیازمند تأیید انسانی و بازبینی ترجمه است.','workspace','content_seo','["workspace.dashboard","content.publish"]','local-contract-v1',2000,30,true),
  ('business_intelligence','هوش کسب‌وکار','شاخص‌های محدود کسب‌وکار را گزارش می‌دهد و داده‌ای خارج از دسترسی کاربر نمی‌خواند.','workspace','business','["workspace.dashboard"]','local-contract-v1',2000,30,true),
  ('quality_compliance','کیفیت و انطباق','نقاط بررسی کیفیت و انطباق را از سفارش و کاتالوگ مجاز استخراج می‌کند.','qc',null,'["catalog.search","order.summary"]','local-contract-v1',2000,30,true)
on conflict (code) do update set
  title = excluded.title, purpose = excluded.purpose, access = excluded.access,
  workspace = excluded.workspace, tools = excluded.tools,
  max_output_tokens = excluded.max_output_tokens, approval_ttl_minutes = excluded.approval_ttl_minutes;

alter table public.ls_ai_models_047 enable row level security;
alter table public.ls_ai_agents_047 enable row level security;
alter table public.ls_ai_conversations_047 enable row level security;
alter table public.ls_ai_messages_047 enable row level security;
alter table public.ls_ai_runs_047 enable row level security;
alter table public.ls_ai_approvals_047 enable row level security;
alter table public.ls_ai_documents_047 enable row level security;
alter table public.ls_ai_chunks_047 enable row level security;
alter table public.ls_ai_budgets_047 enable row level security;
revoke all on public.ls_ai_models_047, public.ls_ai_agents_047,
  public.ls_ai_conversations_047, public.ls_ai_messages_047, public.ls_ai_runs_047,
  public.ls_ai_approvals_047, public.ls_ai_documents_047, public.ls_ai_chunks_047,
  public.ls_ai_budgets_047 from public, anon, authenticated;
grant select on public.ls_ai_models_047, public.ls_ai_agents_047 to authenticated;
grant all on public.ls_ai_models_047, public.ls_ai_agents_047,
  public.ls_ai_conversations_047, public.ls_ai_messages_047, public.ls_ai_runs_047,
  public.ls_ai_approvals_047, public.ls_ai_documents_047, public.ls_ai_chunks_047,
  public.ls_ai_budgets_047 to service_role;

drop policy if exists ls_ai_models_read_047 on public.ls_ai_models_047;
create policy ls_ai_models_read_047 on public.ls_ai_models_047
for select to authenticated using (enabled);
drop policy if exists ls_ai_agents_read_047 on public.ls_ai_agents_047;
create policy ls_ai_agents_read_047 on public.ls_ai_agents_047
for select to authenticated using (active);
drop policy if exists ls_ai_conversations_own_047 on public.ls_ai_conversations_047;
create policy ls_ai_conversations_own_047 on public.ls_ai_conversations_047
for select to authenticated using (user_id = auth.uid());
drop policy if exists ls_ai_messages_own_047 on public.ls_ai_messages_047;
create policy ls_ai_messages_own_047 on public.ls_ai_messages_047
for select to authenticated using (
  exists (select 1 from public.ls_ai_conversations_047 c where c.id = conversation_id and c.user_id = auth.uid())
);
drop policy if exists ls_ai_runs_own_047 on public.ls_ai_runs_047;
create policy ls_ai_runs_own_047 on public.ls_ai_runs_047
for select to authenticated using (user_id = auth.uid());
drop policy if exists ls_ai_approvals_own_047 on public.ls_ai_approvals_047;
create policy ls_ai_approvals_own_047 on public.ls_ai_approvals_047
for select to authenticated using (user_id = auth.uid());
drop policy if exists ls_ai_documents_own_047 on public.ls_ai_documents_047;
create policy ls_ai_documents_own_047 on public.ls_ai_documents_047
for select to authenticated using (owner_id = auth.uid() or visibility = 'authenticated');
drop policy if exists ls_ai_chunks_read_047 on public.ls_ai_chunks_047;
create policy ls_ai_chunks_read_047 on public.ls_ai_chunks_047
for select to authenticated using (
  exists (
    select 1 from public.ls_ai_documents_047 d
    where d.id = document_id and (d.owner_id = auth.uid() or d.visibility = 'authenticated')
  )
);
drop policy if exists ls_ai_budgets_own_047 on public.ls_ai_budgets_047;
create policy ls_ai_budgets_own_047 on public.ls_ai_budgets_047
for select to authenticated using (user_id = auth.uid());

create or replace function public.ls_ai_server_only_047()
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
begin
  if current_user <> 'postgres' and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'AI RPC requires the server service role';
  end if;
end;
$$;
revoke all on function public.ls_ai_server_only_047() from public, anon, authenticated;

create or replace function public.ls_ai_agent_allowed_047(p_user uuid, p_agent text)
returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select exists (
    select 1
    from public.ls_ai_agents_047 a
    join public.ls_profiles p on p.id = p_user
    join public.ls_ai_models_047 m on m.name = a.model_name and m.enabled
    where a.code = p_agent and a.active
      and (
        p.role = 'admin'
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
$$;
revoke all on function public.ls_ai_agent_allowed_047(uuid, text) from public, anon, authenticated;

create or replace function public.ls_ai_action_allowed_047(p_agent text, p_tool text)
returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select p_tool in ('rfq.create','task.create','content.publish')
    and exists (
      select 1 from public.ls_ai_agents_047 a
      where a.code = p_agent and a.active and a.tools ? p_tool
    );
$$;
revoke all on function public.ls_ai_action_allowed_047(text, text) from public, anon, authenticated;

create or replace function public.ls_ai_run_payload_047(p_run uuid)
returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select jsonb_build_object(
    'id', r.id, 'user_id', r.user_id, 'conversation_id', r.conversation_id,
    'agent_code', r.agent_code, 'locale', r.locale, 'input_message', r.input_message,
    'status', r.status, 'idempotency_key', r.idempotency_key, 'output', r.output, 'citations', r.citations, 'tool_calls', r.tool_calls,
    'input_tokens', r.input_tokens, 'output_tokens', r.output_tokens,
    'usage', jsonb_build_object('input_tokens', r.input_tokens, 'output_tokens', r.output_tokens),
    'cost', r.cost, 'latency_ms', r.latency_ms, 'error_code', r.error_code,
    'attempts', r.attempts, 'worker', r.worker, 'lease_until', r.lease_until,
    'created_at', r.created_at, 'started_at', r.started_at,
    'completed_at', r.completed_at, 'approval_ttl_minutes', a.approval_ttl_minutes,
    'max_output_tokens', least(a.max_output_tokens, m.max_output_tokens),
    'model', jsonb_build_object(
      'name', m.name, 'provider', m.provider,
      'input_cost_per_million', m.input_cost_per_million,
      'output_cost_per_million', m.output_cost_per_million
    )
  )
  from public.ls_ai_runs_047 r
  join public.ls_ai_agents_047 a on a.code = r.agent_code
  join public.ls_ai_models_047 m on m.name = r.model_name
  where r.id = p_run;
$$;
revoke all on function public.ls_ai_run_payload_047(uuid) from public, anon, authenticated;

create or replace function public.ls_ai_catalog_047(p_user uuid)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
begin
  perform public.ls_ai_server_only_047();
  if not exists (select 1 from public.ls_profiles where id = p_user) then raise exception 'User profile not found'; end if;
  return jsonb_build_object(
    'agents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', a.code, 'title', a.title, 'purpose', a.purpose, 'tools', a.tools,
        'model', a.model_name, 'approval_ttl_minutes', a.approval_ttl_minutes
      ) order by a.code)
      from public.ls_ai_agents_047 a
      where public.ls_ai_agent_allowed_047(p_user, a.code)
    ), '[]'::jsonb),
    'policy', jsonb_build_object(
      'daily_runs', 20, 'daily_tokens', 250000, 'daily_cost_usd', 2,
      'approval_required', '["rfq.create","task.create","content.publish"]'::jsonb,
      'financial_actions', false, 'fulfillment_actions', false
    )
  );
end;
$$;
revoke all on function public.ls_ai_catalog_047(uuid) from public, anon, authenticated;
grant execute on function public.ls_ai_catalog_047(uuid) to service_role;

create or replace function public.ls_ai_conversation_create_047(p_user uuid, p_agent text, p_title text default null)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_id uuid;
  v_title text;
begin
  perform public.ls_ai_server_only_047();
  if not public.ls_ai_agent_allowed_047(p_user, p_agent) then raise exception 'Agent access denied'; end if;
  v_title := left(coalesce(nullif(btrim(p_title), ''), 'گفت‌وگوی جدید'), 120);
  insert into public.ls_ai_conversations_047(user_id, agent_code, title)
  values (p_user, p_agent, v_title) returning id into v_id;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (p_user, 'ai.conversation_created', 'ai_conversation', v_id, jsonb_build_object('agent', p_agent));
  return (select row_to_json(c) from public.ls_ai_conversations_047 c where id = v_id);
end;
$$;
revoke all on function public.ls_ai_conversation_create_047(uuid, text, text) from public, anon, authenticated;
grant execute on function public.ls_ai_conversation_create_047(uuid, text, text) to service_role;

create or replace function public.ls_ai_conversations_047(p_user uuid, p_limit integer default 20, p_offset integer default 0)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
begin
  perform public.ls_ai_server_only_047();
  if not exists (select 1 from public.ls_profiles where id = p_user) then raise exception 'User profile not found'; end if;
  return jsonb_build_object(
    'conversations', coalesce((
      select jsonb_agg(row_to_json(c) order by c.updated_at desc, c.id desc)
      from (
        select * from public.ls_ai_conversations_047
        where user_id = p_user
        order by updated_at desc, id desc
        limit least(greatest(coalesce(p_limit, 20), 1), 50)
        offset greatest(coalesce(p_offset, 0), 0)
      ) c
    ), '[]'::jsonb),
    'total', (select count(*) from public.ls_ai_conversations_047 where user_id = p_user)
  );
end;
$$;
revoke all on function public.ls_ai_conversations_047(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.ls_ai_conversations_047(uuid, integer, integer) to service_role;

create or replace function public.ls_ai_conversation_detail_047(p_user uuid, p_conversation uuid)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_conversation public.ls_ai_conversations_047%rowtype;
begin
  perform public.ls_ai_server_only_047();
  select * into v_conversation from public.ls_ai_conversations_047 where id = p_conversation and user_id = p_user;
  if not found then raise exception 'Conversation not found'; end if;
  return jsonb_build_object(
    'conversation', row_to_json(v_conversation),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'run_id', run_id, 'role', role, 'content', content,
        'output', output, 'citations', citations, 'created_at', created_at
      ) order by created_at, id)
      from public.ls_ai_messages_047 where conversation_id = p_conversation
    ), '[]'::jsonb),
    'runs', coalesce((
      select jsonb_agg(public.ls_ai_run_payload_047(id) order by created_at desc, id desc)
      from public.ls_ai_runs_047 where conversation_id = p_conversation
    ), '[]'::jsonb),
    'approvals', coalesce((
      select jsonb_agg(row_to_json(a) order by a.created_at desc, a.id desc)
      from public.ls_ai_approvals_047 a
      join public.ls_ai_runs_047 r on r.id = a.run_id
      where r.conversation_id = p_conversation
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.ls_ai_conversation_detail_047(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ls_ai_conversation_detail_047(uuid, uuid) to service_role;

create or replace function public.ls_ai_run_create_047(
  p_user uuid, p_conversation uuid, p_agent text, p_message text,
  p_idempotency_key text, p_locale text default 'fa'
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_existing public.ls_ai_runs_047%rowtype;
  v_conversation public.ls_ai_conversations_047%rowtype;
  v_agent public.ls_ai_agents_047%rowtype;
  v_model public.ls_ai_models_047%rowtype;
  v_budget public.ls_ai_budgets_047%rowtype;
  v_hash text;
  v_id uuid;
begin
  perform public.ls_ai_server_only_047();
  if p_message is null or char_length(p_message) not between 2 and 12000 then raise exception 'Message length is invalid'; end if;
  if p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9_-]{16,100}$' then raise exception 'Idempotency key is invalid'; end if;
  if p_locale not in ('fa','ar','tr') then raise exception 'Locale is invalid'; end if;
  select * into v_existing from public.ls_ai_runs_047 where user_id = p_user and idempotency_key = p_idempotency_key;
  v_hash := md5(p_conversation::text || ':' || p_agent || ':' || p_locale || ':' || p_message);
  if found then
    if v_existing.request_hash <> v_hash then raise exception 'Idempotency payload conflict'; end if;
    return jsonb_build_object('run', public.ls_ai_run_payload_047(v_existing.id), 'replay', true);
  end if;
  if not public.ls_ai_agent_allowed_047(p_user, p_agent) then raise exception 'Agent access denied'; end if;
  select * into v_conversation from public.ls_ai_conversations_047 where id = p_conversation and user_id = p_user and agent_code = p_agent for update;
  if not found then raise exception 'Conversation not found'; end if;
  select * into v_agent from public.ls_ai_agents_047 where code = p_agent and active;
  select * into v_model from public.ls_ai_models_047 where name = v_agent.model_name and enabled;
  insert into public.ls_ai_budgets_047(user_id, budget_date) values (p_user, current_date)
  on conflict (user_id, budget_date) do nothing;
  select * into v_budget from public.ls_ai_budgets_047 where user_id = p_user and budget_date = current_date for update;
  if v_budget.used_runs >= v_budget.max_runs then raise exception 'Daily AI run budget exceeded'; end if;
  update public.ls_ai_budgets_047 set used_runs = used_runs + 1
  where user_id = p_user and budget_date = current_date;
  insert into public.ls_ai_runs_047(
    user_id, conversation_id, agent_code, locale, input_message, request_hash,
    idempotency_key, model_name
  ) values (
    p_user, p_conversation, p_agent, p_locale, p_message, v_hash,
    p_idempotency_key, v_model.name
  ) returning id into v_id;
  insert into public.ls_ai_messages_047(conversation_id, run_id, role, content)
  values (p_conversation, v_id, 'user', p_message);
  update public.ls_ai_conversations_047 set updated_at = clock_timestamp() where id = p_conversation;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (p_user, 'ai.run_created', 'ai_run', v_id, jsonb_build_object('agent', p_agent, 'model', v_model.name, 'locale', p_locale));
  return jsonb_build_object('run', public.ls_ai_run_payload_047(v_id), 'replay', false);
end;
$$;
revoke all on function public.ls_ai_run_create_047(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.ls_ai_run_create_047(uuid, uuid, text, text, text, text) to service_role;

create or replace function public.ls_ai_run_get_047(p_user uuid, p_run uuid)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_payload jsonb;
begin
  perform public.ls_ai_server_only_047();
  if not exists (select 1 from public.ls_ai_runs_047 where id = p_run and user_id = p_user) then raise exception 'Run not found'; end if;
  v_payload := public.ls_ai_run_payload_047(p_run);
  return jsonb_build_object('run', v_payload, 'approvals', coalesce((
    select jsonb_agg(row_to_json(a) order by action_index)
    from public.ls_ai_approvals_047 a where a.run_id = p_run
  ), '[]'::jsonb));
end;
$$;
revoke all on function public.ls_ai_run_get_047(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ls_ai_run_get_047(uuid, uuid) to service_role;

create or replace function public.ls_ai_run_claim_047(p_run uuid, p_worker text, p_lease_seconds integer default 120)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_run public.ls_ai_runs_047%rowtype;
  v_seconds integer := least(greatest(coalesce(p_lease_seconds, 120), 30), 900);
begin
  perform public.ls_ai_server_only_047();
  if p_worker is null or char_length(p_worker) not between 1 and 120 then raise exception 'Worker identity is invalid'; end if;
  select * into v_run from public.ls_ai_runs_047 where id = p_run for update;
  if not found then return null; end if;
  if v_run.status = 'queued' or (v_run.status = 'running' and (v_run.lease_until is null or v_run.lease_until <= clock_timestamp())) then
    if v_run.attempts >= 8 then
      update public.ls_ai_runs_047 set status = 'failed', error_code = 'worker_attempt_limit', completed_at = clock_timestamp(), worker = null, lease_until = null where id = p_run;
      insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
      values (v_run.user_id, 'ai.run_failed', 'ai_run', p_run, jsonb_build_object('error_code', 'worker_attempt_limit'));
      return jsonb_build_object('run', public.ls_ai_run_payload_047(p_run), 'replay', true);
    end if;
    update public.ls_ai_runs_047
    set status = 'running', worker = p_worker, lease_until = clock_timestamp() + make_interval(secs => v_seconds),
        attempts = attempts + 1, started_at = coalesce(started_at, clock_timestamp()), error_code = null
    where id = p_run;
    insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (v_run.user_id, 'ai.run_claimed', 'ai_run', p_run, jsonb_build_object('worker', p_worker, 'attempt', v_run.attempts + 1));
    return jsonb_build_object('run', public.ls_ai_run_payload_047(p_run));
  end if;
  return null;
end;
$$;
revoke all on function public.ls_ai_run_claim_047(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.ls_ai_run_claim_047(uuid, text, integer) to service_role;

create or replace function public.ls_ai_output_valid_047(
  p_user uuid, p_agent text, p_locale text, p_output jsonb, p_citations jsonb
)
returns boolean
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
begin
  if p_output is null or jsonb_typeof(p_output) <> 'object' then return false; end if;
  if (select count(*) from jsonb_object_keys(p_output)) <> 10
    or not p_output ?& array['schema_version','agent','locale','grounding','summary','answer','confidence','citations','actions','handoff']
    or (p_output->>'schema_version') is distinct from '1.0'
    or (p_output->>'agent') is distinct from p_agent
    or (p_output->>'locale') is distinct from p_locale
    or (p_output->>'grounding') not in ('supported','insufficient_context','general')
    or jsonb_typeof(p_output->'summary') <> 'string'
    or char_length(p_output->>'summary') not between 3 and 500
    or jsonb_typeof(p_output->'answer') <> 'string'
    or char_length(p_output->>'answer') not between 1 and 12000
    or jsonb_typeof(p_output->'confidence') <> 'number'
    or (p_output->>'confidence')::numeric not between 0 and 1
    or jsonb_typeof(p_output->'citations') <> 'array'
    or jsonb_typeof(p_output->'actions') <> 'array'
    or jsonb_array_length(p_output->'actions') > 5
    or p_citations is distinct from p_output->'citations'
    or jsonb_typeof(p_citations) <> 'array'
    or jsonb_array_length(p_citations) > 20
    or (select count(*) from jsonb_array_elements(p_citations)) <> (select count(distinct value->>'chunk_id') from jsonb_array_elements(p_citations))
    or exists (
      select 1 from jsonb_array_elements(p_citations) c
      left join public.ls_ai_chunks_047 ch on ch.id = nullif(c->>'chunk_id','')::uuid
      left join public.ls_ai_documents_047 d on d.id = ch.document_id
      where (select count(*) from jsonb_object_keys(c)) <> 1
        or ch.id is null or not (d.owner_id = p_user or d.visibility = 'authenticated')
    )
    or ((p_output->>'grounding') = 'supported' and jsonb_array_length(p_citations) = 0)
    or exists (
      select 1 from jsonb_array_elements(p_output->'actions') action
      where (select count(*) from jsonb_object_keys(action)) <> 3
        or not action ?& array['tool','summary','payload']
        or jsonb_typeof(action->'payload') <> 'object'
        or octet_length((action->'payload')::text) > 16384
        or jsonb_typeof(action->'summary') <> 'string'
        or char_length(action->>'summary') not between 3 and 500
        or not public.ls_ai_action_allowed_047(p_agent, action->>'tool')
    )
  then return false; end if;
  if p_output->'handoff' <> 'null'::jsonb then
    if jsonb_typeof(p_output->'handoff') <> 'object'
      or (select count(*) from jsonb_object_keys(p_output->'handoff')) <> 2
      or not p_output->'handoff' ?& array['agent','reason']
      or (p_output->'handoff'->>'agent') is null
      or (p_output->'handoff'->>'agent') = p_agent
      or not public.ls_ai_agent_allowed_047(p_user, p_output->'handoff'->>'agent')
      or jsonb_typeof(p_output->'handoff'->'reason') <> 'string'
      or char_length(p_output->'handoff'->>'reason') not between 3 and 500
    then return false; end if;
  end if;
  return true;
end;
$$;
revoke all on function public.ls_ai_output_valid_047(uuid, text, text, jsonb, jsonb) from public, anon, authenticated;

create or replace function public.ls_ai_run_complete_047(
  p_run uuid, p_worker text, p_status text, p_output jsonb default null,
  p_citations jsonb default '[]'::jsonb, p_tool_calls jsonb default '[]'::jsonb,
  p_input_tokens integer default 0, p_output_tokens integer default 0,
  p_cost numeric default 0, p_latency_ms integer default null, p_error text default null
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_run public.ls_ai_runs_047%rowtype;
  v_budget public.ls_ai_budgets_047%rowtype;
  v_tokens integer;
  v_status text;
begin
  perform public.ls_ai_server_only_047();
  if p_status not in ('completed','failed','needs_approval') then raise exception 'Run completion status is invalid'; end if;
  if p_input_tokens < 0 or p_output_tokens < 0 or p_input_tokens > 1000000 or p_output_tokens > 1000000 then raise exception 'Token usage is invalid'; end if;
  if p_cost < 0 or p_cost > 1000000 then raise exception 'Run cost is invalid'; end if;
  if jsonb_typeof(p_citations) <> 'array' or jsonb_typeof(p_tool_calls) <> 'array' then raise exception 'Run evidence must be arrays'; end if;
  if jsonb_array_length(p_citations) > 20 or jsonb_array_length(p_tool_calls) > 100 then raise exception 'Run evidence is too large'; end if;
  select * into v_run from public.ls_ai_runs_047 where id = p_run for update;
  if not found then raise exception 'Run not found'; end if;
  if v_run.status <> 'running' then
    return jsonb_build_object('run', public.ls_ai_run_payload_047(p_run), 'replay', true);
  end if;
  if v_run.worker is distinct from p_worker or v_run.lease_until is null or v_run.lease_until <= clock_timestamp() then
    raise exception 'Run worker lease is invalid';
  end if;
  v_tokens := p_input_tokens + p_output_tokens;
  if v_tokens > 250000 then raise exception 'Per-run AI token budget exceeded'; end if;
  if p_status in ('completed','needs_approval') then
    if not public.ls_ai_output_valid_047(v_run.user_id, v_run.agent_code, v_run.locale, p_output, p_citations) then
      raise exception 'Structured output or grounding is invalid';
    end if;
    if p_status = 'needs_approval' and not exists (
      select 1 from public.ls_ai_approvals_047 where run_id = p_run
    ) then raise exception 'Approval records are required'; end if;
  else
    p_output := null;
    p_citations := '[]'::jsonb;
  end if;
  v_status := p_status;
  insert into public.ls_ai_budgets_047(user_id, budget_date) values (v_run.user_id, current_date)
  on conflict (user_id, budget_date) do nothing;
  select * into v_budget from public.ls_ai_budgets_047 where user_id = v_run.user_id and budget_date = current_date for update;
  if v_budget.used_tokens + v_tokens > v_budget.max_tokens then raise exception 'Daily AI token budget exceeded'; end if;
  if v_budget.used_cost + p_cost > v_budget.max_cost then raise exception 'Daily AI cost budget exceeded'; end if;
  update public.ls_ai_budgets_047
  set used_tokens = used_tokens + v_tokens, used_cost = used_cost + p_cost
  where user_id = v_run.user_id and budget_date = current_date;
  update public.ls_ai_runs_047 set
    status = v_status, output = p_output, citations = p_citations, tool_calls = p_tool_calls,
    input_tokens = p_input_tokens, output_tokens = p_output_tokens, cost = p_cost,
    latency_ms = p_latency_ms, error_code = p_error, completed_at = clock_timestamp(),
    worker = null, lease_until = null
  where id = p_run;
  if v_status in ('completed','needs_approval') then
    insert into public.ls_ai_messages_047(conversation_id, run_id, role, content, output, citations)
    values (v_run.conversation_id, p_run, 'assistant', p_output->>'answer', p_output, p_citations);
    update public.ls_ai_conversations_047 set updated_at = clock_timestamp() where id = v_run.conversation_id;
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_run.user_id, 'ai.run_' || v_status, 'ai_run', p_run,
    jsonb_build_object('agent', v_run.agent_code, 'input_tokens', p_input_tokens,
      'output_tokens', p_output_tokens, 'cost', p_cost, 'latency_ms', p_latency_ms,
      'error_code', p_error, 'citations', jsonb_array_length(p_citations),
      'tool_calls', jsonb_array_length(p_tool_calls)));
  return jsonb_build_object('run', public.ls_ai_run_payload_047(p_run));
end;
$$;
revoke all on function public.ls_ai_run_complete_047(uuid, text, text, jsonb, jsonb, jsonb, integer, integer, numeric, integer, text)
  from public, anon, authenticated;
grant execute on function public.ls_ai_run_complete_047(uuid, text, text, jsonb, jsonb, jsonb, integer, integer, numeric, integer, text)
  to service_role;

create or replace function public.ls_ai_retrieve_047(p_user uuid, p_query text, p_limit integer default 6, p_embedding jsonb default null)
returns table (
  chunk_id uuid, document_id uuid, title text, source_type text, source_id text,
  locale text, content text, score double precision, match_type text
)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_query tsquery;
  v_vector_type text;
  v_sql text;
begin
  perform public.ls_ai_server_only_047();
  if not exists (select 1 from public.ls_profiles where id = p_user) then raise exception 'User profile not found'; end if;
  if p_query is null or char_length(p_query) not between 2 and 1200 then raise exception 'Retrieval query is invalid'; end if;
  v_query := plainto_tsquery('simple', p_query);
  if v_query is null then return; end if;
  select t.typname into v_vector_type
  from pg_attribute a join pg_type t on t.oid = a.atttypid
  where a.attrelid = 'public.ls_ai_chunks_047'::regclass and a.attname = 'embedding';
  if p_embedding is not null and v_vector_type = 'vector' then
    if jsonb_typeof(p_embedding) <> 'array' or jsonb_array_length(p_embedding) <> 1536
      or exists (select 1 from jsonb_array_elements(p_embedding) e where jsonb_typeof(e) <> 'number')
    then raise exception 'Embedding must contain 1536 finite numbers'; end if;
    v_sql := $sql$
      select ch.id, d.id, d.title, d.source_type, d.source_id, d.locale, ch.content,
        (1 - (ch.embedding <=> $1::text::vector(1536)))::double precision, 'semantic'
      from public.ls_ai_chunks_047 ch
      join public.ls_ai_documents_047 d on d.id = ch.document_id
      where ch.embedding is not null and (d.owner_id = $2 or d.visibility = 'authenticated')
      order by ch.embedding <=> $1::text::vector(1536)
      limit least(greatest(coalesce($3, 6), 1), 12)
    $sql$;
    return query execute v_sql using p_embedding::text, p_user, p_limit;
    return;
  end if;
  return query
    select ch.id, d.id, d.title, d.source_type, d.source_id, d.locale, ch.content,
      ts_rank_cd(ch.search_vector, v_query, 32)::double precision, 'lexical'
    from public.ls_ai_chunks_047 ch
    join public.ls_ai_documents_047 d on d.id = ch.document_id
    where ch.search_vector @@ v_query and (d.owner_id = p_user or d.visibility = 'authenticated')
    order by ts_rank_cd(ch.search_vector, v_query, 32) desc, ch.id
    limit least(greatest(coalesce(p_limit, 6), 1), 12);
end;
$$;
revoke all on function public.ls_ai_retrieve_047(uuid, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.ls_ai_retrieve_047(uuid, text, integer, jsonb) to service_role;

create or replace function public.ls_ai_ingest_document_047(
  p_user uuid, p_source_type text, p_source_id text, p_title text, p_content text,
  p_chunks jsonb, p_locale text default 'fa', p_visibility text default 'private'
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_document uuid;
  v_vector_type text;
  v_embedding_expression text;
  v_sql text;
  v_index integer := 0;
  v_chunk jsonb;
  v_count integer;
begin
  perform public.ls_ai_server_only_047();
  if not exists (select 1 from public.ls_profiles where id = p_user) then raise exception 'User profile not found'; end if;
  if p_source_type not in ('manual','product','page','policy') then raise exception 'Document source type is invalid'; end if;
  if p_source_id is null or char_length(p_source_id) not between 1 and 100 then raise exception 'Document source id is invalid'; end if;
  if p_title is null or char_length(btrim(p_title)) not between 3 and 200 then raise exception 'Document title is invalid'; end if;
  if p_content is null or char_length(p_content) not between 100 and 40000 then raise exception 'Document content is invalid'; end if;
  if p_locale not in ('fa','ar','tr') or p_visibility not in ('private','authenticated') then raise exception 'Document locale or visibility is invalid'; end if;
  if jsonb_typeof(p_chunks) <> 'array' or jsonb_array_length(p_chunks) not between 1 and 40 then raise exception 'Document chunks are invalid'; end if;
  if p_visibility = 'authenticated' and not (
    public.ls_ai_is_admin_for_047(p_user) or public.ls_workspace_can_046(p_user, 'content_seo', 'approve')
  ) then raise exception 'Authenticated document ingestion requires content approval permission'; end if;
  if p_source_type <> 'manual' and not (
    public.ls_ai_is_admin_for_047(p_user) or public.ls_workspace_can_046(p_user, 'content_seo', 'operate')
  ) then raise exception 'This document source requires content permission'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_chunks) c
    where jsonb_typeof(c->'text') <> 'string' or char_length(c->>'text') not between 1 and 1800
      or (c->>'embedding') is not null and (
        jsonb_typeof(c->'embedding') <> 'array' or jsonb_array_length(c->'embedding') <> 1536
        or exists (select 1 from jsonb_array_elements(c->'embedding') e where jsonb_typeof(e) <> 'number')
      )
  ) then raise exception 'Document chunk content or embedding is invalid'; end if;
  insert into public.ls_ai_documents_047(owner_id, created_by, source_type, source_id, title, content, content_hash, locale, visibility)
  values (p_user, p_user, p_source_type, p_source_id, btrim(p_title), p_content, md5(p_content), p_locale, p_visibility)
  on conflict (owner_id, source_type, source_id, locale) do update set
    title = excluded.title, content = excluded.content, content_hash = excluded.content_hash,
    visibility = excluded.visibility, updated_at = clock_timestamp()
  returning id into v_document;
  delete from public.ls_ai_chunks_047 where document_id = v_document;
  select t.typname into v_vector_type
  from pg_attribute a join pg_type t on t.oid = a.atttypid
  where a.attrelid = 'public.ls_ai_chunks_047'::regclass and a.attname = 'embedding';
  if v_vector_type = 'vector' then
    v_embedding_expression := 'case when $4 is null then null else $4::text::vector(1536) end';
  else
    v_embedding_expression := '$4::jsonb::text';
  end if;
  v_sql := format(
    'insert into public.ls_ai_chunks_047(document_id,chunk_index,content,embedding) values ($1,$2,$3,%s)',
    v_embedding_expression
  );
  for v_chunk in select value from jsonb_array_elements(p_chunks) loop
    execute v_sql using v_document, v_index, v_chunk->>'text', v_chunk->'embedding';
    v_index := v_index + 1;
  end loop;
  select count(*) into v_count from public.ls_ai_chunks_047 where document_id = v_document;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (p_user, 'ai.document_ingested', 'ai_document', v_document,
    jsonb_build_object('source_type', p_source_type, 'locale', p_locale,
      'visibility', p_visibility, 'chunks', v_count, 'content_hash', md5(p_content)));
  return (select row_to_json(d) from public.ls_ai_documents_047 d where id = v_document);
end;
$$;
revoke all on function public.ls_ai_ingest_document_047(uuid, text, text, text, text, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.ls_ai_ingest_document_047(uuid, text, text, text, text, jsonb, text, text) to service_role;

create or replace function public.ls_ai_documents_047(p_user uuid, p_limit integer default 20, p_offset integer default 0)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
begin
  perform public.ls_ai_server_only_047();
  if not exists (select 1 from public.ls_profiles where id = p_user) then raise exception 'User profile not found'; end if;
  return jsonb_build_object(
    'documents', coalesce((
      select jsonb_agg(row_to_json(d) order by d.updated_at desc, d.id desc)
      from (
        select id, owner_id, source_type, source_id, title, locale, visibility, created_at, updated_at,
          (select count(*) from public.ls_ai_chunks_047 c where c.document_id = public.ls_ai_documents_047.id) as chunk_count
        from public.ls_ai_documents_047
        where owner_id = p_user or visibility = 'authenticated'
        order by updated_at desc, id desc
        limit least(greatest(coalesce(p_limit, 20), 1), 50)
        offset greatest(coalesce(p_offset, 0), 0)
      ) d
    ), '[]'::jsonb),
    'total', (select count(*) from public.ls_ai_documents_047 where owner_id = p_user or visibility = 'authenticated')
  );
end;
$$;
revoke all on function public.ls_ai_documents_047(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.ls_ai_documents_047(uuid, integer, integer) to service_role;

create or replace function public.ls_ai_approval_create_047(
  p_run uuid, p_action_index smallint, p_tool text, p_payload jsonb,
  p_summary text, p_expires_at timestamptz
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_run public.ls_ai_runs_047%rowtype;
  v_existing public.ls_ai_approvals_047%rowtype;
  v_id uuid;
begin
  perform public.ls_ai_server_only_047();
  select * into v_run from public.ls_ai_runs_047 where id = p_run for update;
  if not found or v_run.status <> 'running' then raise exception 'Run is not awaiting approval'; end if;
  if p_action_index < 0 or p_action_index > 4 or not public.ls_ai_action_allowed_047(v_run.agent_code, p_tool) then
    raise exception 'Approval action is not allowed for this agent';
  end if;
  if jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text) > 16384 then raise exception 'Approval payload is invalid'; end if;
  if p_summary is null or char_length(p_summary) not between 3 and 500 then raise exception 'Approval summary is invalid'; end if;
  if p_expires_at is null or p_expires_at <= clock_timestamp() or p_expires_at > clock_timestamp() + interval '24 hours' then
    raise exception 'Approval expiry is invalid';
  end if;
  select * into v_existing from public.ls_ai_approvals_047 where run_id = p_run and action_index = p_action_index;
  if found then
    if v_existing.tool is distinct from p_tool or v_existing.payload_hash is distinct from md5(p_payload::text)
      or v_existing.summary is distinct from p_summary or v_existing.status <> 'pending'
    then raise exception 'Approval action conflict'; end if;
    return jsonb_build_object('approval', row_to_json(v_existing), 'replay', true);
  end if;
  insert into public.ls_ai_approvals_047(run_id, user_id, action_index, tool, payload, payload_hash, summary, expires_at)
  values (p_run, v_run.user_id, p_action_index, p_tool, p_payload, md5(p_payload::text), p_summary, p_expires_at)
  returning id into v_id;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_run.user_id, 'ai.approval_created', 'ai_approval', v_id,
    jsonb_build_object('run_id', p_run, 'tool', p_tool, 'action_index', p_action_index));
  return jsonb_build_object('approval', (select row_to_json(a) from public.ls_ai_approvals_047 a where id = v_id), 'replay', false);
end;
$$;
revoke all on function public.ls_ai_approval_create_047(uuid, smallint, text, jsonb, text, timestamptz) from public, anon, authenticated;
grant execute on function public.ls_ai_approval_create_047(uuid, smallint, text, jsonb, text, timestamptz) to service_role;

create or replace function public.ls_ai_approval_decide_047(p_user uuid, p_approval uuid, p_decision text, p_note text default null)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_approval public.ls_ai_approvals_047%rowtype;
begin
  perform public.ls_ai_server_only_047();
  if p_decision not in ('approve','reject') then raise exception 'Approval decision is invalid'; end if;
  if p_note is null or char_length(btrim(p_note)) not between 5 and 1000 then raise exception 'Approval decision note is invalid'; end if;
  select * into v_approval from public.ls_ai_approvals_047 where id = p_approval for update;
  if not found or v_approval.user_id <> p_user then raise exception 'Approval not found'; end if;
  if v_approval.status <> 'pending' then raise exception 'Approval has already been decided'; end if;
  if v_approval.expires_at <= clock_timestamp() then
    update public.ls_ai_approvals_047 set status = 'expired', completed_at = clock_timestamp() where id = p_approval;
    raise exception 'Approval has expired';
  end if;
  update public.ls_ai_approvals_047 set
    status = case p_decision when 'approve' then 'approved' else 'rejected' end,
    decision_note = btrim(p_note), decided_at = clock_timestamp()
  where id = p_approval;
  if p_decision = 'reject' then
    update public.ls_ai_runs_047 set status = 'denied', completed_at = clock_timestamp(), worker = null, lease_until = null
    where id = v_approval.run_id and status in ('running','needs_approval');
    update public.ls_ai_approvals_047 set status = 'rejected', decision_note = btrim(p_note),
      decided_at = clock_timestamp(), completed_at = clock_timestamp()
    where run_id = v_approval.run_id and status = 'pending';
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (p_user, 'ai.approval_' || p_decision, 'ai_approval', p_approval,
    jsonb_build_object('run_id', v_approval.run_id, 'tool', v_approval.tool));
  return (select row_to_json(a) from public.ls_ai_approvals_047 a where id = p_approval);
end;
$$;
revoke all on function public.ls_ai_approval_decide_047(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.ls_ai_approval_decide_047(uuid, uuid, text, text) to service_role;

create or replace function public.ls_ai_approval_claim_047(p_user uuid, p_approval uuid, p_worker text)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_approval public.ls_ai_approvals_047%rowtype;
  v_run public.ls_ai_runs_047%rowtype;
begin
  perform public.ls_ai_server_only_047();
  if p_worker is null or char_length(p_worker) not between 1 and 120 then raise exception 'Worker identity is invalid'; end if;
  select * into v_approval from public.ls_ai_approvals_047 where id = p_approval for update;
  if not found then return null; end if;
  select * into v_run from public.ls_ai_runs_047 where id = v_approval.run_id;
  if not found or v_run.user_id <> p_user then return null; end if;
  if v_approval.status = 'approved' and v_run.status = 'needs_approval'
    and v_approval.expires_at > clock_timestamp()
    and public.ls_ai_agent_allowed_047(v_run.user_id, v_run.agent_code)
    and v_approval.attempts < 8
  then
    update public.ls_ai_approvals_047
    set status = 'executing', worker = p_worker, lease_until = clock_timestamp() + interval '2 minutes', attempts = attempts + 1
    where id = p_approval;
    insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (v_run.user_id, 'ai.approval_claimed', 'ai_approval', p_approval,
      jsonb_build_object('worker', p_worker, 'tool', v_approval.tool, 'attempt', v_approval.attempts + 1));
    return jsonb_build_object(
      'approval', (select row_to_json(a) from public.ls_ai_approvals_047 a where id = p_approval),
      'action', jsonb_build_object('tool', v_approval.tool, 'payload', v_approval.payload, 'summary', v_approval.summary)
    );
  end if;
  return null;
end;
$$;
revoke all on function public.ls_ai_approval_claim_047(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.ls_ai_approval_claim_047(uuid, uuid, text) to service_role;

create or replace function public.ls_ai_approval_complete_047(p_approval uuid, p_worker text, p_status text, p_result jsonb default null)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_approval public.ls_ai_approvals_047%rowtype;
begin
  perform public.ls_ai_server_only_047();
  if p_status not in ('executed','failed') then raise exception 'Approval completion status is invalid'; end if;
  if p_result is not null and octet_length(p_result::text) > 24000 then raise exception 'Approval result is too large'; end if;
  select * into v_approval from public.ls_ai_approvals_047 where id = p_approval for update;
  if not found then raise exception 'Approval not found'; end if;
  if v_approval.status <> 'executing' then
    return jsonb_build_object('approval', row_to_json(v_approval), 'replay', true);
  end if;
  if v_approval.worker is distinct from p_worker or v_approval.lease_until is null or v_approval.lease_until <= clock_timestamp() then
    raise exception 'Approval worker lease is invalid';
  end if;
  update public.ls_ai_approvals_047 set
    status = p_status, result = p_result, completed_at = clock_timestamp(), worker = null, lease_until = null
  where id = p_approval;
  if p_status = 'executed' and not exists (
    select 1 from public.ls_ai_approvals_047 where run_id = v_approval.run_id and status <> 'executed'
  ) then
    update public.ls_ai_runs_047 set status = 'completed', completed_at = clock_timestamp() where id = v_approval.run_id;
  end if;
  insert into public.ls_audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (v_approval.user_id, 'ai.approval_' || p_status, 'ai_approval', p_approval,
    jsonb_build_object('run_id', v_approval.run_id, 'tool', v_approval.tool));
  return jsonb_build_object('approval', (select row_to_json(a) from public.ls_ai_approvals_047 a where id = p_approval));
end;
$$;
revoke all on function public.ls_ai_approval_complete_047(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.ls_ai_approval_complete_047(uuid, text, text, jsonb) to service_role;

create or replace function public.ls_ai_catalog_search_047(p_user uuid, p_query text, p_limit integer default 10)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
begin
  perform public.ls_ai_server_only_047();
  if not public.ls_ai_agent_allowed_047(p_user, 'buyer') and not public.ls_ai_agent_allowed_047(p_user, 'seller') then
    raise exception 'Catalog tool access denied';
  end if;
  if p_query is null or char_length(p_query) not between 2 and 120 then raise exception 'Catalog query is invalid'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(p) order by p.name, p.id)
    from (
      select product.id, product.name, product.specification, product.unit, product.vendor_id,
        inventory.available_qty as stock, price.price, vendor.name as vendor_name
      from public.ls_products product
      join public.ls_vendors vendor on vendor.id = product.vendor_id
      left join public.ls_inventory inventory on inventory.product_id = product.id
      left join lateral (
        select pp.price from public.ls_product_prices pp
        where pp.product_id = product.id and pp.valid_from <= clock_timestamp()
          and (pp.valid_to is null or pp.valid_to > clock_timestamp())
        order by pp.valid_from desc, pp.id desc limit 1
      ) price on true
      where product.status = 'active' and vendor.status = 'active' and vendor.verified
        and (product.name ilike '%' || p_query || '%' or product.specification ilike '%' || p_query || '%')
      order by product.name, product.id
      limit least(greatest(coalesce(p_limit, 10), 1), 20)
    ) p
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.ls_ai_catalog_search_047(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.ls_ai_catalog_search_047(uuid, text, integer) to service_role;

create or replace function public.ls_ai_order_summary_047(p_user uuid, p_order uuid)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_order public.ls_orders%rowtype;
  v_allowed boolean;
begin
  perform public.ls_ai_server_only_047();
  select * into v_order from public.ls_orders where id = p_order;
  if not found then raise exception 'Order not found'; end if;
  v_allowed := v_order.customer_id = p_user or public.ls_ai_is_admin_for_047(p_user)
    or exists (
      select 1 from public.ls_vendor_users vu
      join public.ls_vendors v on v.id = vu.vendor_id
      where vu.user_id = p_user and v.id = v_order.vendor_id and v.status = 'active' and v.verified
    )
    or exists (
      select 1 from public.ls_profiles p where p.id = p_user and p.role in ('operations','qc')
    )
    or public.ls_workspace_can_046(p_user, 'logistics', 'view')
    or public.ls_workspace_can_046(p_user, 'support', 'view')
    or (public.ls_multi_company_enabled() and v_order.branch_id is not null and (
      public.ls_is_branch_member(v_order.branch_id) or public.ls_can_manage_branch(v_order.branch_id)
    ));
  if not v_allowed then raise exception 'Order access denied'; end if;
  return jsonb_build_object(
    'id', v_order.id, 'order_number', v_order.order_number, 'status', v_order.status,
    'vendor_id', v_order.vendor_id, 'customer_id', v_order.customer_id,
    'total', v_order.total_amount, 'currency', v_order.currency, 'created_at', v_order.created_at,
    'items', coalesce((
      select jsonb_agg(row_to_json(i) order by i.id)
      from public.ls_order_items i where i.order_id = p_order
    ), '[]'::jsonb),
    'shipments', coalesce((
      select jsonb_agg(row_to_json(s) order by s.created_at, s.id)
      from public.ls_shipments s where s.order_id = p_order
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.ls_ai_order_summary_047(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ls_ai_order_summary_047(uuid, uuid) to service_role;

create or replace function public.ls_ai_vendor_summary_047(p_user uuid)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_vendor uuid;
begin
  perform public.ls_ai_server_only_047();
  select vu.vendor_id into v_vendor
  from public.ls_vendor_users vu
  join public.ls_vendors v on v.id = vu.vendor_id
  where vu.user_id = p_user and v.status = 'active' and v.verified
  order by vu.is_manager desc, vu.vendor_id limit 1;
  if v_vendor is null and not public.ls_ai_is_admin_for_047(p_user) then raise exception 'Vendor access denied'; end if;
  return jsonb_build_object(
    'vendor_id', v_vendor,
    'orders', case when v_vendor is null then (
      select count(*) from public.ls_orders
    ) else (
      select count(*) from public.ls_orders where vendor_id = v_vendor
    ) end,
    'active_products', case when v_vendor is null then (
      select count(*) from public.ls_products where status = 'active'
    ) else (
      select count(*) from public.ls_products where vendor_id = v_vendor and status = 'active'
    ) end
  );
end;
$$;
revoke all on function public.ls_ai_vendor_summary_047(uuid) from public, anon, authenticated;
grant execute on function public.ls_ai_vendor_summary_047(uuid) to service_role;

create or replace function public.ls_ai_metrics_047(p_user uuid, p_days integer default 30)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 365);
begin
  perform public.ls_ai_server_only_047();
  if not public.ls_ai_is_admin_for_047(p_user) then raise exception 'Administrator access required'; end if;
  return jsonb_build_object(
    'days', v_days,
    'runs', (select count(*) from public.ls_ai_runs_047 where created_at >= clock_timestamp() - make_interval(days => v_days)),
    'completed', (select count(*) from public.ls_ai_runs_047 where created_at >= clock_timestamp() - make_interval(days => v_days) and status = 'completed'),
    'failed', (select count(*) from public.ls_ai_runs_047 where created_at >= clock_timestamp() - make_interval(days => v_days) and status = 'failed'),
    'needs_approval', (select count(*) from public.ls_ai_runs_047 where created_at >= clock_timestamp() - make_interval(days => v_days) and status = 'needs_approval'),
    'input_tokens', (select coalesce(sum(input_tokens), 0) from public.ls_ai_runs_047 where created_at >= clock_timestamp() - make_interval(days => v_days)),
    'output_tokens', (select coalesce(sum(output_tokens), 0) from public.ls_ai_runs_047 where created_at >= clock_timestamp() - make_interval(days => v_days)),
    'cost_usd', (select coalesce(sum(cost), 0) from public.ls_ai_runs_047 where created_at >= clock_timestamp() - make_interval(days => v_days)),
    'average_latency_ms', (select coalesce(round(avg(latency_ms)), 0) from public.ls_ai_runs_047 where created_at >= clock_timestamp() - make_interval(days => v_days) and latency_ms is not null),
    'approvals', (select count(*) from public.ls_ai_approvals_047 where created_at >= clock_timestamp() - make_interval(days => v_days)),
    'approvals_executed', (select count(*) from public.ls_ai_approvals_047 where created_at >= clock_timestamp() - make_interval(days => v_days) and status = 'executed'),
    'by_agent', coalesce((
      select jsonb_agg(row_to_json(x) order by x.agent_code)
      from (
        select agent_code, count(*) as runs,
          count(*) filter (where status = 'completed') as completed,
          count(*) filter (where status = 'failed') as failed,
          coalesce(sum(input_tokens + output_tokens), 0) as tokens,
          coalesce(sum(cost), 0) as cost
        from public.ls_ai_runs_047
        where created_at >= clock_timestamp() - make_interval(days => v_days)
        group by agent_code
      ) x
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.ls_ai_metrics_047(uuid, integer) from public, anon, authenticated;
grant execute on function public.ls_ai_metrics_047(uuid, integer) to service_role;

create or replace function public.ls_ai_is_admin_for_047(p_user uuid)
returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
  select exists (select 1 from public.ls_profiles where id = p_user and role = 'admin');
$$;
revoke all on function public.ls_ai_is_admin_for_047(uuid) from public, anon, authenticated;

commit;
