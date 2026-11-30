import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const snapshotPath = process.argv[2] || path.join(root, 'artifacts/live-security-prestate-2026-11-28.json')
const outputPath = process.argv[3] || path.join(root, 'artifacts/live-security-rollback-2026-11-28.sql')
const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'))
const ident = value => `"${String(value).replaceAll('"', '""')}"`
const roleName = value => String(value).toLowerCase() === 'public' ? 'public' : ident(value)
const lines = []
const add = (sql = '') => lines.push(sql)

function restoreAcl(kind, name, expandedAcl) {
  add(`revoke all on ${kind} ${name} from public, anon, authenticated, service_role;`)
  const grouped = new Map()
  for (const item of expandedAcl) {
    if (item.grantee === 'postgres') continue
    const privileges = grouped.get(item.grantee) || []
    privileges.push(item)
    grouped.set(item.grantee, privileges)
  }
  for (const [grantee, privileges] of grouped) {
    const names = [...new Set(privileges.map(item => item.privilege))].join(', ')
    const grantable = privileges.some(item => item.grantable) ? ' with grant option' : ''
    add(`grant ${names} on ${kind} ${name} to ${roleName(grantee)}${grantable};`)
  }
}

add('-- Functional rollback to the live security prestate captured at 2026-11-28T13:26:39Z.')
add('-- Restores the previous known privilege drift and security-definer view. No business rows are changed.')
add('begin;')
add('set local search_path = pg_catalog, public, pg_temp;')
add("set local statement_timeout = '10min';")
add()
add('do $$')
add('begin')
add("  if to_regclass('public.ls_reservation_issues_017') is null")
add("    or to_regclass('public.ls_order_holds') is null")
add("    or to_regclass('ls_acl_009.previous') is null then")
add("    raise exception 'Security rollback preflight failed: required relations are missing';")
add('  end if;')
add('end $$;')
add()

add(`create or replace view public.ls_reservation_issues_017 as`)
add(`${snapshot.view.definition.trim()};`)
restoreAcl('table', 'public.ls_reservation_issues_017', snapshot.view.acl)
add()

add('drop policy if exists ls_order_holds_deny_client_049 on public.ls_order_holds;')
restoreAcl('table', 'public.ls_order_holds', snapshot.holds.acl)
add('drop policy if exists ls_acl_previous_deny_client_049 on ls_acl_009.previous;')
add()

for (const fn of snapshot.trigger_acl) {
  add(`${fn.definition.trimEnd()};`)
}
add()
for (const fn of snapshot.trigger_acl) {
  restoreAcl('function', `public.${ident(fn.name)}()`, fn.acl)
}
add('commit;')
add()
add('-- Post-rollback checks: verify legacy ACLs, mutable search paths and security-definer view behavior.')

fs.writeFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8')
console.log(`Generated ${outputPath}`)
