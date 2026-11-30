import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const snapshotPath = process.argv[2] || path.join(root, 'artifacts/live-finance-prestate-2026-11-28.json')
const outputPath = process.argv[3] || path.join(root, 'artifacts/live-finance-rollback-2026-11-28.sql')
const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'))
const data = snapshot.query_results
const financeTables = ['ls_payments', 'ls_refunds', 'ls_settlements', 'ls_finance_events', 'ls_finance_settings']
const restoredFunctions = new Set([
  'ls_audit_rpc', 'ls_finance_confirm_payment', 'ls_finance_decide_settlement',
  'ls_finance_no_mutation', 'ls_finance_pay_settlement', 'ls_finance_record_payment',
  'ls_finance_record_refund', 'ls_finance_request_settlement', 'ls_finance_setting_number_018',
  'ls_finance_vendor_balance', 'ls_is_admin', 'ls_is_vendor_member', 'ls_post_settlement_order_036'
])
const candidatePolicies = [
  'ls_payments_read_048', 'ls_refunds_read_048', 'ls_settlements_read_048',
  'ls_finance_events_read_048', 'ls_finance_settings_admin_048'
]
const candidateTriggers = [
  'trg_ls_finance_events_immutable_048', 'trg_ls_finance_events_truncate_048',
  'trg_ls_finance_settings_touch_018', 'trg_ls_settlements_legacy_sync_048'
]
const ident = value => `"${String(value).replaceAll('"', '""')}"`
const relation = name => `public.${ident(name)}`
const signature = fn => `${relation(fn.name)}(${fn.identity_args})`
const command = value => ({ '*': 'all', r: 'select', a: 'insert', w: 'update', d: 'delete' })[value] || value
const roleName = value => String(value).toLowerCase() === 'public' ? 'public' : ident(value)
const lines = []

function add(sql = '') {
  lines.push(sql)
}

function restoreAcl(kind, name, expandedAcl) {
  const targets = ['public', 'anon', 'authenticated', 'service_role']
  add(`revoke all on ${kind} ${name} from ${targets.map(roleName).join(', ')};`)
  const grouped = new Map()
  for (const item of expandedAcl) {
    if (item.grantee === 'postgres') continue
    const privileges = grouped.get(item.grantee) || []
    privileges.push(item)
    grouped.set(item.grantee, privileges)
  }
  for (const [grantee, privileges] of grouped) {
    const names = [...new Set(privileges.map(item => item.privilege_type))].join(', ')
    const grantable = privileges.some(item => item.is_grantable) ? ' with grant option' : ''
    add(`grant ${names} on ${kind} ${name} to ${roleName(grantee)}${grantable};`)
  }
}

add('-- Functional rollback to the read-only live finance prestate captured at 2026-11-28T12:19:47Z.')
add('-- Requires a fresh restorable backup and explicit authorization. Never run against production automatically.')
add('-- No financial rows are deleted. Additive columns and the failed/refunded enum labels are retained.')
add('-- Rollback deliberately restores the previous known risks and broken finance functions.')
add('begin;')
add('set local search_path = pg_catalog, public, pg_temp;')
add("set local statement_timeout = '10min';")
add()

add('do $$')
add('begin')
add("  if to_regclass('public.ls_payments') is null or to_regclass('public.ls_finance_events') is null then")
add("    raise exception 'Finance rollback preflight failed: required relations are missing';")
add('  end if;')
add('end $$;')
add()

add('alter table public.ls_payments alter column created_by drop not null;')
add('alter table public.ls_refunds alter column created_by drop not null;')
add('alter table public.ls_settlements alter column requested_by drop not null;')
add('alter table public.ls_finance_events alter column created_by drop not null;')
add()

for (const trigger of candidateTriggers) {
  for (const table of financeTables) {
    add(`drop trigger if exists ${ident(trigger)} on ${relation(table)};`)
  }
}
add()

for (const policy of candidatePolicies) {
  for (const table of financeTables) {
    add(`drop policy if exists ${ident(policy)} on ${relation(table)};`)
  }
}
add()

for (const table of financeTables) {
  add(`do $$`)
  add('declare')
  add('  v_constraint text;')
  add('begin')
  add(`  for v_constraint in select conname from pg_catalog.pg_constraint`)
  add(`    where conrelid=${literalRelation(table)} and contype='c'`)
  add('  loop')
  add(`    execute format('alter table public.%I drop constraint %I', ${literalSql(table)}, v_constraint);`)
  add('  end loop;')
  add('end $$;')
  for (const constraint of data.constraints.filter(item => item.table_name === table && item.constraint_type === 'c')) {
    add(`alter table ${relation(table)} add constraint ${ident(constraint.constraint_name)} ${constraint.definition};`)
  }
  add()
}

add('alter table public.ls_finance_events drop constraint if exists ls_finance_events_payment_fkey_048;')
add('alter table public.ls_finance_events drop constraint if exists ls_finance_events_refund_fkey_048;')
add('alter table public.ls_finance_events drop constraint if exists ls_finance_events_settlement_fkey_048;')
add()

for (const trigger of data.triggers.filter(item => financeTables.includes(item.table_name))) {
  add(`drop trigger if exists ${ident(trigger.trigger_name)} on ${relation(trigger.table_name)};`)
}
for (const trigger of data.triggers.filter(item => financeTables.includes(item.table_name))) {
  add(`${trigger.definition};`)
}
add()

add('drop function if exists public.ls_finance_settings_touch_018();')
add('drop function if exists public.ls_finance_settlement_legacy_sync_048();')
add()

for (const fn of data.functions.filter(item => restoredFunctions.has(item.name))) {
  add(`${fn.definition.trimEnd()};`)
  add()
}

for (const table of financeTables) {
  const acl = data.relation_acls.find(item => item.relation === table)
  if (acl) restoreAcl('table', relation(table), acl.expanded_acl)
}
add()

for (const policy of data.policies.filter(item => financeTables.includes(item.table_name))) {
  add(`drop policy if exists ${ident(policy.policy_name)} on ${relation(policy.table_name)};`)
}
for (const policy of data.policies.filter(item => financeTables.includes(item.table_name))) {
  const roles = policy.roles.map(roleName).join(', ')
  const permissive = policy.permissive ? '' : ' as restrictive'
  const using = policy.using_expression ? ` using (${policy.using_expression})` : ''
  const check = policy.with_check_expression ? ` with check (${policy.with_check_expression})` : ''
  add(`create policy ${ident(policy.policy_name)} on ${relation(policy.table_name)} for ${command(policy.command)}${permissive} to ${roles}${using}${check};`)
}
add()

for (const fn of data.functions.filter(item => restoredFunctions.has(item.name))) {
  restoreAcl('function', signature(fn), fn.expanded_acl)
}
add()

const view = data.finance_order_summary_view
add(`create or replace view ${relation(view.name)} as`)
add(`${view.definition.trim()};`)
add(`alter view ${relation(view.name)} set (security_invoker = true);`)
restoreAcl('table', relation(view.name), view.expanded_acl)
add()

add('commit;')
add()
add('-- Post-rollback checks: compare row counts, verify legacy ACLs/functions/view, and record the retained enum labels.')

function literalSql(value) {
  return `'${String(value).replaceAll("'", "''")}'`
}

function literalRelation(value) {
  return `to_regclass(${literalSql(`public.${value}`)})`
}

fs.writeFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8')
console.log(`Generated ${outputPath}`)
