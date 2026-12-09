-- 073: answers built from successful read-tool results may report grounding "supported".
-- Before this change the validator required a document citation for every supported answer,
-- so a real price read through catalog.search was rejected and the run failed as invalid_contract.

create or replace function public.ls_ai_output_valid_047(
  p_user uuid, p_agent text, p_locale text, p_output jsonb, p_citations jsonb, p_tool_calls jsonb default '[]'::jsonb
)
returns boolean
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
set row_security = off
as $$
begin
  if p_output is null or jsonb_typeof(p_output) <> 'object' then return false; end if;
  if jsonb_typeof(p_citations) <> 'array' then return false; end if;
  if p_tool_calls is not null and jsonb_typeof(p_tool_calls) <> 'array' then return false; end if;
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
    or jsonb_array_length(p_citations) > 20
    or (select count(*) from jsonb_array_elements(p_citations)) <> (select count(distinct value->>'chunk_id') from jsonb_array_elements(p_citations))
    or exists (
      select 1 from jsonb_array_elements(p_citations) c
      left join public.ls_ai_chunks_047 ch on ch.id = nullif(c->>'chunk_id','')::uuid
      left join public.ls_ai_documents_047 d on d.id = ch.document_id
      where (select count(*) from jsonb_object_keys(c)) <> 1
        or ch.id is null or not (d.owner_id = p_user or d.visibility = 'authenticated')
    )
    or ((p_output->>'grounding') = 'supported' and jsonb_array_length(p_citations) = 0
      and not exists (
        select 1 from jsonb_array_elements(coalesce(p_tool_calls, '[]'::jsonb)) t
        where lower(coalesce(t->>'ok', 'false')) = 'true'
      ))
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
revoke all on function public.ls_ai_output_valid_047(uuid, text, text, jsonb, jsonb, jsonb) from public, anon, authenticated;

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
    if not public.ls_ai_output_valid_047(v_run.user_id, v_run.agent_code, v_run.locale, p_output, p_citations, p_tool_calls) then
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

drop function if exists public.ls_ai_output_valid_047(uuid, text, text, jsonb, jsonb);
