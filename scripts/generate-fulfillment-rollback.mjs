import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const snapshotPath = process.argv[2] || path.join(root, 'artifacts/live-fulfillment-prestate-2026-11-28.json')
const outputPath = process.argv[3] || path.join(root, 'artifacts/live-fulfillment-rollback-2026-11-28.sql')
const expectedProjectId = 'rdbutldpcxrdjhderowv'
const expectedCandidateMigration = 'supabase/migrations/20261128123840_fulfillment_live_remediation.sql'
const restoreOrder = [
  'ls_update_order_status',
  'ls_dispatch_019',
  'ls_operations_transition_037',
  'ls_operations_dispatch_037',
  'ls_customer_confirm_delivery_037'
]
const dropOrder = [
  'ls_dispatch_internal_038',
  'ls_update_order_status_internal_038'
]
const expectedSignatures = new Map([
  ['ls_update_order_status', 'public.ls_update_order_status(uuid,public.ls_order_status,text)'],
  ['ls_dispatch_019', 'public.ls_dispatch_019(uuid,text,text,text,text,text,numeric,text,text)'],
  ['ls_operations_transition_037', 'public.ls_operations_transition_037(uuid,public.ls_order_status,text)'],
  ['ls_operations_dispatch_037', 'public.ls_operations_dispatch_037(uuid,text,text,text,text,text,numeric,text,text)'],
  ['ls_customer_confirm_delivery_037', 'public.ls_customer_confirm_delivery_037(uuid,text,uuid)'],
  ['ls_update_order_status_internal_038', 'public.ls_update_order_status_internal_038(uuid,public.ls_order_status,text)'],
  ['ls_dispatch_internal_038', 'public.ls_dispatch_internal_038(uuid,text,text,text,text,text,numeric,text,text)']
])
const helperSignatures = [
  'auth.uid()',
  'public.ls_is_admin()',
  'public.ls_is_vendor_member(uuid)',
  'public.ls_order_transition_context_037(uuid,public.ls_order_status)'
]
const requiredRelations = [
  'public.ls_profiles',
  'public.ls_orders',
  'public.ls_order_holds',
  'public.ls_inventory',
  'public.ls_order_status_history',
  'public.ls_shipments',
  'public.ls_documents',
  'public.ls_delivery_confirmations_037',
  'public.ls_reservation_issues_017',
  'public.ls_payments',
  'public.ls_refunds'
]

const rawSnapshot = fs.readFileSync(snapshotPath, 'utf8')
const snapshot = JSON.parse(rawSnapshot)
const data = snapshot.query_results
const snapshotSha256 = crypto.createHash('sha256').update(rawSnapshot).digest('hex')
const ident = value => `"${String(value).replaceAll('"', '""')}"`
const roleName = value => String(value).toLowerCase() === 'public' ? 'public' : ident(value)
const sqlLiteral = value => `'${String(value).replaceAll("'", "''")}'`
const lines = []

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function add(sql = '') {
  lines.push(sql)
}

function functionByName(name) {
  return data.functions.find(item => item.name === name)
}

function restoreAcl(signature, expandedAcl) {
  const targets = new Set(['public', 'anon', 'authenticated', 'service_role'])
  const owner = expandedAcl.find(item => item.grantee === 'postgres')
  assert(owner, `Missing owner ACL for ${signature}`)

  for (const item of expandedAcl) {
    assert(item.grantor && item.privilege_type, `Incomplete ACL entry for ${signature}`)
    if (item.grantee !== 'postgres') targets.add(item.grantee)
  }
  add(`revoke all on function ${signature} from ${[...targets].map(roleName).join(', ')};`)

  const grouped = new Map()
  for (const item of expandedAcl) {
    if (item.grantee === 'postgres') continue
    const key = JSON.stringify([item.grantee, item.grantor, item.is_grantable])
    const privileges = grouped.get(key) || []
    privileges.push(item.privilege_type)
    grouped.set(key, privileges)
  }
  for (const [key, privileges] of grouped) {
    const [grantee, grantor, grantable] = JSON.parse(key)
    const names = [...new Set(privileges)].join(', ')
    const grantOption = grantable ? ' with grant option' : ''
    add(`grant ${names} on function ${signature} to ${roleName(grantee)}${grantOption} granted by ${roleName(grantor)};`)
  }
}

function aclMismatchSql(signature, expandedAcl) {
  const values = expandedAcl.map(item =>
    `(${sqlLiteral(item.grantee.toLowerCase() === 'public' ? 'public' : item.grantee)}, ${sqlLiteral(item.grantor)}, ${sqlLiteral(item.privilege_type)}, ${item.is_grantable})`
  ).join(',\n      ')
  const actual = `select
        case when a.grantee = 0 then 'public' else pg_get_userbyid(a.grantee) end as grantee,
        pg_get_userbyid(a.grantor) as grantor,
        a.privilege_type,
        a.is_grantable
      from pg_catalog.pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.oid = to_regprocedure(${sqlLiteral(signature)})`
  return `(
    select count(*) from (
      (${actual})
      except
      select * from (values
      ${values}
      ) as expected(grantee, grantor, privilege_type, is_grantable)
    ) as actual_only
  ) <> 0 or (
    select count(*) from (
      select * from (values
      ${values}
      ) as expected(grantee, grantor, privilege_type, is_grantable)
      except
      (${actual})
    ) as expected_only
  ) <> 0`
}

assert(snapshot.capture?.mode === 'read_only', 'Snapshot capture mode must be read_only')
assert(snapshot.capture?.credentials_captured === false, 'Snapshot must not contain credentials')
assert(snapshot.capture?.table_row_data_captured === false, 'Snapshot must not contain table row data')
assert(snapshot.project_id === expectedProjectId, `Snapshot project_id must be ${expectedProjectId}`)
assert(snapshot.database_name === 'postgres', 'Snapshot database_name must be postgres')
assert(snapshot.scope?.candidate_migration === expectedCandidateMigration, 'Unexpected candidate migration scope')
assert(snapshot.scope?.table_policies_acls_triggers_restored === false, 'Table policies, ACLs, and triggers are out of rollback scope')
assert(snapshot.scope?.business_rows_deleted === false, 'Rollback must not delete business rows')
assert(Array.isArray(data?.functions), 'Snapshot functions are missing')
assert(data.functions.length === 7, 'Snapshot must contain exactly seven scoped functions')
assert(new Set(data.functions.map(item => item.name)).size === 7, 'Snapshot contains duplicate scoped functions')
assert(Date.parse(snapshot.captured_at) > 0, 'Snapshot captured_at is invalid')
assert(Object.values(data.row_counts || {}).every(count => Number.isSafeInteger(count) && count >= 0), 'Snapshot row counts are invalid')

const expectedNames = new Set([...restoreOrder, ...dropOrder])
assert(data.functions.every(item => expectedNames.has(item.name)), 'Snapshot contains an out-of-scope function')

for (const name of restoreOrder) {
  const fn = functionByName(name)
  assert(fn.present === true, `${name} must be present in the prestate`)
  assert(fn.candidate_created === false, `${name} must not be marked candidate-created`)
  assert(fn.schema === 'public', `${name} schema must be public`)
  assert(fn.signature === expectedSignatures.get(name), `${name} signature does not match candidate scope`)
  assert(/^\d+$/.test(String(fn.oid)), `${name} OID must be numeric`)
  assert(fn.identity_args === fn.expected_identity_args, `${name} identity arguments are inconsistent`)
  assert(fn.language === 'plpgsql', `${name} language must be plpgsql`)
  assert(fn.owner === 'postgres', `${name} owner must be postgres`)
  assert(fn.security_definer === true, `${name} must be SECURITY DEFINER in the captured prestate`)
  assert(Array.isArray(fn.search_path) && fn.search_path.length === 1, `${name} search_path is missing`)
  assert(Array.isArray(fn.row_security) && fn.row_security.length === 1, `${name} row_security is missing`)
  assert(fn.acl_is_null === false, `${name} raw-null ACL cannot be restored exactly by GRANT/REVOKE`)
  assert(typeof fn.raw_acl === 'string' && fn.raw_acl.length > 0, `${name} raw ACL is missing`)
  assert(Array.isArray(fn.expanded_acl) && fn.expanded_acl.length > 0, `${name} expanded ACL is missing`)
  assert(typeof fn.definition === 'string' && fn.definition.startsWith(`CREATE OR REPLACE FUNCTION public.${name}(`), `${name} definition is invalid`)
  const actualMd5 = crypto.createHash('md5').update(fn.definition, 'utf8').digest('hex')
  assert(actualMd5 === fn.definition_md5, `${name} definition_md5 does not match the exact definition`)
}

for (const name of dropOrder) {
  const fn = functionByName(name)
  assert(fn.present === false, `${name} must be absent in the prestate`)
  assert(fn.candidate_created === true, `${name} must be marked candidate-created`)
  assert(fn.signature === expectedSignatures.get(name), `${name} signature does not match candidate scope`)
  assert(fn.definition === null && fn.identity_args === null, `${name} prestate must have no definition or identity arguments`)
}

add(`-- Functional rollback to the read-only live fulfillment prestate captured at ${snapshot.captured_at}.`)
add(`-- Project ID: ${expectedProjectId}`)
add(`-- Snapshot SHA-256: ${snapshotSha256}`)
add('-- REQUIRES EXPLICIT AUTHORIZATION. This empty, function-only remediation needs no full data backup; use the captured snapshot and fresh prechecks.')
add('-- No business rows are deleted. No tables, policies, triggers, helpers, or other live-only objects are modified or dropped.')
add('-- Deliberately restores the known-broken/security-weak prestate: vendor fulfillment access returns, and ls_update_order_status')
add('-- again calls public.ls_update_order_status_internal_038, which is dropped by this rollback and therefore remains missing.')
add('-- Only the two candidate-created internal functions are dropped, after all five wrapper definitions and ACLs are restored.')
add('-- DROP FUNCTION deliberately omits CASCADE: any dependency that blocks a drop aborts the entire transaction.')
add('begin;')
add('set local search_path = pg_catalog, public, pg_temp;')
add("set local statement_timeout = '10min';")
add("set local lock_timeout = '30s';")
add()

add('do $rollback_preflight$')
add('declare')
add('  v_relation text;')
add('begin')
add("  if current_user <> 'postgres' then")
add("    raise exception 'Fulfillment rollback preflight failed: current_user must be postgres';")
add('  end if;')
add("  if current_database() <> 'postgres' then")
add("    raise exception 'Fulfillment rollback preflight failed: current database must be postgres';")
add('  end if;')
add('  foreach v_relation in array array[')
for (const relation of requiredRelations) add(`    ${sqlLiteral(relation)}${requiredRelations.at(-1) === relation ? '' : ','}`)
add('  ] loop')
add('    if to_regclass(v_relation) is null then')
add("      raise exception 'Fulfillment rollback preflight failed: % is missing', v_relation;")
add('    end if;')
add('  end loop;')
add("  if to_regtype('public.ls_order_status') is null then")
add("    raise exception 'Fulfillment rollback preflight failed: public.ls_order_status is missing';")
add('  end if;')
for (const signature of helperSignatures) {
  add(`  if to_regprocedure(${sqlLiteral(signature)}) is null then`)
  add(`    raise exception 'Fulfillment rollback preflight failed: ${signature} is missing';`)
  add('  end if;')
}
for (const name of restoreOrder) {
  const fn = functionByName(name)
  const internalName = ['ls_dispatch_019', 'ls_operations_dispatch_037'].includes(name)
    ? 'ls_dispatch_internal_038'
    : 'ls_update_order_status_internal_038'
  add(`  if not exists (`)
  add('    select 1 from pg_catalog.pg_proc p')
  add(`    where p.oid = to_regprocedure(${sqlLiteral(fn.signature)})`)
  add("      and pg_get_userbyid(p.proowner) = 'postgres'")
  add(`      and position('${internalName}' in pg_get_functiondef(p.oid)) > 0`)
  add('  ) then')
  add(`    raise exception 'Fulfillment rollback preflight failed: ${name} identity, owner, or candidate body changed';`)
  add('  end if;')
}
for (const name of dropOrder) {
  const fn = functionByName(name)
  add(`  if to_regprocedure(${sqlLiteral(fn.signature)}) is null then`)
  add(`    raise exception 'Fulfillment rollback preflight failed: candidate-created ${name} is missing';`)
  add('  end if;')
}
add('end $rollback_preflight$;')
add()

add('-- Restore the five exact prestate wrapper definitions. pg_get_functiondef output receives a terminating semicolon here.')
for (const name of restoreOrder) {
  const fn = functionByName(name)
  add(`-- ${name} (prestate OID ${fn.oid}, definition MD5 ${fn.definition_md5})`)
  add(`${fn.definition.trimEnd()};`)
  add()
}

add('-- Restore exact prestate function ACLs. PUBLIC is emitted as the unquoted role public when present.')
for (const name of restoreOrder) {
  const fn = functionByName(name)
  add(`-- ACL ${name}`)
  restoreAcl(fn.signature, fn.expanded_acl)
  add()
}

add('-- Drop only the candidate-created internal functions, dispatch first. No CASCADE and no IF EXISTS.')
for (const name of dropOrder) {
  const fn = functionByName(name)
  add(`drop function ${fn.signature};`)
}
add()

add('do $rollback_verify$')
add('begin')
for (const name of restoreOrder) {
  const fn = functionByName(name)
  add(`  if md5(pg_get_functiondef(to_regprocedure(${sqlLiteral(fn.signature)}))) <> ${sqlLiteral(fn.definition_md5)} then`)
  add(`    raise exception 'Fulfillment rollback verification failed: ${name} definition differs from prestate';`)
  add('  end if;')
  add(`  if ${aclMismatchSql(fn.signature, fn.expanded_acl)} then`)
  add(`    raise exception 'Fulfillment rollback verification failed: ${name} ACL differs from prestate';`)
  add('  end if;')
}
for (const name of dropOrder) {
  const fn = functionByName(name)
  add(`  if to_regprocedure(${sqlLiteral(fn.signature)}) is not null then`)
  add(`    raise exception 'Fulfillment rollback verification failed: ${name} was not dropped';`)
  add('  end if;')
}
add('end $rollback_verify$;')
add()
add('commit;')
add()
add('-- Verification above runs before COMMIT. Any failed check or blocked DROP rolls back all changes.')

fs.writeFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8')
console.log(`Generated ${outputPath}`)
console.log(`Snapshot SHA-256 ${snapshotSha256}`)
