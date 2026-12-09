// Isolated PGlite coverage: inquiry recalculates editable inputs, records its result and uses
// coefficients and prices at inquiry time, which can differ from those at save. Unpriced leads
// clear old budgets; prices outside CRM capacity abort atomically. Rollback keeps rows,
// recalculates legacy-compatible inputs and blocks new project fields, including buildings;
// owner-edited-away fields cannot be recovered. No live database or access policy is changed.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import { BASE, ADMIN, CUSTOMER, OTHER } from './calc3dBase.mjs'

const ROOT = dirname(fileURLToPath(import.meta.url))
const MIGRATIONS = join(ROOT, '..', 'supabase', 'migrations')
const ROLLBACKS = join(ROOT, '..', 'supabase', 'rollback')
const read = name => readFileSync(join(name.endsWith('_ROLLBACK.sql') ? ROLLBACKS : MIGRATIONS, name), 'utf8')

const M065 = read('065_calc3d.sql')
const M067 = read('067_calc3d_projects.sql')
const R067 = read('067_calc3d_projects_ROLLBACK.sql')

async function as(db, uuid, sql, params = []) {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uuid])
  return db.query(sql, params)
}

async function clearActor(db) {
  await db.query(`select set_config('request.jwt.claim.sub', '', false)`)
}

async function rejects(db, uuid, sql, params, pattern) {
  await as(db, uuid, 'select 1')
  await assert.rejects(() => db.query(sql, params), pattern)
  await clearActor(db)
}

const LEGACY = `'{"floors":5,"structure":"steel","project":"residential","mode":"dims","length":20,"width":15}'::jsonb`
const VILLA = '{"floors":2,"structure":"steel","project":"residential","project_type":"villa","buildings":1,"floor_height":3.2,"facade":"stone","environment":"forest","mode":"dims","length":18,"width":12}'
const TOWER = '{"floors":18,"structure":"steel","project":"residential","project_type":"tower","buildings":3,"units":54,"floor_height":3.6,"facade":"glass_concrete","environment":"downtown","mode":"dims","length":24,"width":18}'
// Neutral synthetic fixture only, not a recommendation or a migration of real coefficients.
const PROJECT_TYPES = Object.fromEntries(['villa', 'tower', 'complex', 'lowrise', 'commercial', 'factory', 'warehouse', 'civil'].map(type => [type, 1]))
const CONTACT = JSON.stringify({ full_name: 'مشتری نمونه', phone: '۰۹۱۲۰۰۰۰۰۰۳' })

test('067 3D project experience: project types, façades, environments, buildings multiplier and rollback', async (t) => {
  const db = new PGlite()
  await db.exec(BASE)
  await db.exec(M065)
  const legacy = (await as(db, OTHER, `select public.ls_calc3d_save_065(${LEGACY}, 'پروژه قدیمی') as s`)).rows[0].s
  const legacyRow = (await db.query(`select * from public.ls_project_estimates where id = $1`, [legacy.id])).rows[0]
  const initialCoeffs = (await db.query(`select * from public.ls_calc3d_coeffs_065 order by version`)).rows
  const initialRegistry = (await db.query(`select * from public.ls_module_registry_050 where key = 'tools.calculator3d'`)).rows
  await db.exec(M067)

  await t.test('migration preserves coefficients, registry and historical saved estimates', async () => {
    assert.deepEqual((await db.query(`select * from public.ls_calc3d_coeffs_065 order by version`)).rows, initialCoeffs)
    assert.deepEqual((await db.query(`select * from public.ls_module_registry_050 where key = 'tools.calculator3d'`)).rows, initialRegistry)
    assert.deepEqual((await db.query(`select * from public.ls_project_estimates where id = $1`, [legacy.id])).rows[0], legacyRow)
    const tables = await db.query(`select table_name from information_schema.tables where table_schema = 'public' and table_name like '%\\_067'`)
    assert.equal(tables.rows.length, 0)
    const r = (await db.query(`select public.ls_calc3d_estimate_065('${VILLA}'::jsonb) as e`)).rows[0].e
    assert.equal(r.tonnage, 32.54) // no map: retain the administrator's legacy project factor
    assert.equal(r.coefficients_version, 1)
  })

  await t.test('admin explicitly enables project-type factors through the audited RPC', async () => {
    const view = (await as(db, ADMIN, `select public.ls_calc3d_coeffs_view_065() as v`)).rows[0].v
    const next = { ...view.coefficients, project_types: PROJECT_TYPES }
    const saved = (await as(db, ADMIN, `select public.ls_calc3d_set_coeffs_065($1::jsonb, 'ضرایب انواع پروژه') as s`, [JSON.stringify(next)])).rows[0].s
    assert.equal(saved.version, 2)
    assert.deepEqual(saved.coefficients.project_types, PROJECT_TYPES)
    assert.equal((await db.query(`select count(*)::int as n from public.ls_audit_logs where action = 'calc.coeffs_saved'`)).rows[0].n, 1)
  })

  await t.test('legacy input keeps the exact 065 tonnage', async () => {
    const r = (await db.query(`select public.ls_calc3d_estimate_065(${LEGACY}) as e`)).rows[0].e
    assert.equal(r.tonnage, 113.03)
    assert.equal(r.area.total, 1500)
    assert.equal(r.coefficients_version, 2)
  })

  await t.test('historical calc3d/1 inputs are preserved and recalculated at inquiry', async () => {
    const out = (await as(db, OTHER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb) as r`, [legacy.id, CONTACT])).rows[0].r
    assert.ok(out.lead_id)
    const after = (await db.query(`select input_data from public.ls_project_estimates where id = $1`, [legacy.id])).rows[0].input_data
    assert.equal(after.schema, 'calc3d/1')
    assert.deepEqual(after.inputs, legacyRow.input_data.inputs)
    assert.equal(after.result.coefficients_version, 2)
    assert.notDeepEqual(after.result, legacyRow.input_data.result)
    const lead = (await db.query(`select project_type, tonnage from public.ls_crm_leads_060 where id = $1`, [out.lead_id])).rows[0]
    assert.equal(lead.project_type, 'مسکونی')
    assert.equal(Number(lead.tonnage), 113.03)
  })

  await t.test('villa estimate uses the project-type factor and echoes façade and environment', async () => {
    const r = (await db.query(`select public.ls_calc3d_estimate_065('${VILLA}'::jsonb) as e`)).rows[0].e
    assert.equal(r.project_type, 'villa')
    assert.equal(r.buildings, 1)
    assert.equal(r.area.per_floor, 216)
    assert.equal(r.area.total, 432)
    assert.equal(r.facade, 'stone')
    assert.equal(r.environment, 'forest')
    assert.equal(r.inputs.floor_height, 3.2)
    assert.equal(r.tonnage, 32.54)
    assert.match(r.finish_note, /نما و محیط فقط تجربهٔ بصری/)
  })

  await t.test('building count multiplies the total area and tonnage; units are echoed', async () => {
    const r = (await db.query(`select public.ls_calc3d_estimate_065('${TOWER}'::jsonb) as e`)).rows[0].e
    assert.equal(r.area.per_building, 7776)
    assert.equal(r.area.total, 23328)
    assert.equal(r.area.buildings, 3)
    assert.equal(r.area.units, 54)
    assert.equal(r.inputs.floor_height, 3.6)
    assert.equal(r.tonnage, 1757.71)
    const fa = (await db.query(`select public.ls_calc3d_estimate_065('{"floors":"۲","project_type":"villa","buildings":"۳","mode":"dims","length":18,"width":12}'::jsonb) as e`)).rows[0].e
    assert.equal(fa.area.total, 1296)
    assert.equal(fa.buildings, 3)
  })

  await t.test('invalid project fields are refused with Persian errors', async () => {
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"project_type":"bridge","mode":"dims","length":18,"width":12}'::jsonb)`), /نوع پروژهٔ ساختمانی/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"buildings":0,"mode":"dims","length":18,"width":12}'::jsonb)`), /تعداد ساختمان‌ها/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"buildings":21,"mode":"dims","length":18,"width":12}'::jsonb)`), /تعداد ساختمان‌ها/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"units":5001,"mode":"dims","length":18,"width":12}'::jsonb)`), /تعداد واحدها/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"floor_height":2,"mode":"dims","length":18,"width":12}'::jsonb)`), /ارتفاع هر طبقه/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"floor_height":9,"mode":"dims","length":18,"width":12}'::jsonb)`), /ارتفاع هر طبقه/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"floor_height":"بلند","mode":"dims","length":18,"width":12}'::jsonb)`), /ارتفاع هر طبقه/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"facade":"marble","mode":"dims","length":18,"width":12}'::jsonb)`), /نمای ساختمان/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"facade":"custom","mode":"dims","length":18,"width":12}'::jsonb)`), /ترکیب نمای سفارشی/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"facade":"custom","facade_mix":["stone","wood"],"mode":"dims","length":18,"width":12}'::jsonb)`), /ترکیب نمای سفارشی/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"facade":"custom","facade_mix":["stone","wood","marble"],"mode":"dims","length":18,"width":12}'::jsonb)`), /متریال ترکیب نما/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"facade":"custom","facade_mix":["stone","wood",null],"mode":"dims","length":18,"width":12}'::jsonb)`), /متریال ترکیب نما/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"facade":"custom","facade_mix":{},"mode":"dims","length":18,"width":12}'::jsonb)`), /ترکیب نمای سفارشی/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065(null::jsonb)`), /ورودی محاسبه نامعتبر/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":2,"environment":"sea","mode":"dims","length":18,"width":12}'::jsonb)`), /محیط پروژه/)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('{"floors":40,"buildings":20,"mode":"area","area":50000}'::jsonb)`), /زیربنای کل/)
  })

  await t.test('custom façade mix is accepted and does not change the material estimate', async () => {
    const custom = '{"floors":2,"structure":"steel","project":"residential","project_type":"villa","facade":"custom","facade_mix":["stone","wood","glass_concrete"],"environment":"coast","mode":"dims","length":18,"width":12}'
    const r = (await db.query(`select public.ls_calc3d_estimate_065('${custom}'::jsonb) as e`)).rows[0].e
    assert.equal(r.facade, 'custom')
    assert.deepEqual(r.inputs.facade_mix, ['stone', 'wood', 'glass_concrete'])
    assert.equal(r.tonnage, 32.54)
    assert.equal(r.environment, 'coast')
  })

  await t.test('RPC privileges, save authentication and plan ownership are enforced', async () => {
    const acl = (await db.query(`select
      has_function_privilege('anon', 'public.ls_calc3d_estimate_065(jsonb)', 'execute') as anon_estimate,
      has_function_privilege('anon', 'public.ls_calc3d_save_065(jsonb,text,text)', 'execute') as anon_save,
      has_function_privilege('anon', 'public.ls_calc3d_inquiry_065(uuid,jsonb)', 'execute') as anon_inquiry,
      has_function_privilege('authenticated', 'public.ls_calc3d_save_065(jsonb,text,text)', 'execute') as auth_save,
      has_function_privilege('authenticated', 'public.ls_calc3d_valid_coeffs_065(jsonb)', 'execute') as auth_helper,
      has_table_privilege('authenticated', 'public.ls_calc3d_coeffs_065', 'select') as auth_table`)).rows[0]
    assert.deepEqual(acl, { anon_estimate: true, anon_save: false, anon_inquiry: false, auth_save: true, auth_helper: false, auth_table: false })
    await clearActor(db)
    try {
      await db.exec(`set role anon`)
      assert.equal((await db.query(`select public.ls_calc3d_estimate_065('${VILLA}'::jsonb) as e`)).rows[0].e.ok, true)
      await assert.rejects(() => db.query(`select public.ls_calc3d_save_065('${VILLA}'::jsonb)`), /permission denied/)
      await db.exec(`reset role; set role authenticated`)
      await assert.rejects(() => db.query(`select * from public.ls_calc3d_coeffs_065`), /permission denied/)
    } finally {
      await db.exec(`reset role`)
    }
    await assert.rejects(() => db.query(`select public.ls_calc3d_save_065('${VILLA}'::jsonb)`), /وارد حساب شوید/)
    await rejects(db, '55555555-5555-4555-8555-555555555555', `select public.ls_calc3d_save_065('${VILLA}'::jsonb)`, [], /پروفایل کاربری/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_save_065('${VILLA}'::jsonb, 'نام پروژه', $1)`, [`${OTHER}/calc-plan-1234abcd.pdf`], /مسیر فایل پلان/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_save_065('${VILLA}'::jsonb, 'نام پروژه', $1)`, [`${CUSTOMER}/calc-plan-unknown99.pdf`], /یافت نشد/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_save_065('${VILLA}'::jsonb, $1)`, ['x'.repeat(121)], /۱۲۰ نویسه/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_coeffs_view_065()`, [], /دسترسی مدیریت/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_set_coeffs_065('{}'::jsonb)`, [], /دسترسی مدیریت/)
  })

  await t.test('save stores schema calc3d/2 and enriches the audit entry', async () => {
    const saved = (await as(db, CUSTOMER, `select public.ls_calc3d_save_065('${VILLA}'::jsonb, 'ویلای جنگلی') as s`)).rows[0].s
    assert.ok(saved.id)
    assert.equal(saved.estimate.tonnage, 32.54)
    const row = (await db.query(`select input_data->>'schema' as schema, input_data->'result'->>'project_type' as pt, total_estimated_weight from public.ls_project_estimates where id = $1`, [saved.id])).rows[0]
    assert.equal(row.schema, 'calc3d/2')
    assert.equal(row.pt, 'villa')
    assert.equal(Number(row.total_estimated_weight), 32.54)
    const audit = (await db.query(`select metadata from public.ls_audit_logs where action = 'calc.saved' and entity_id = $1`, [saved.id])).rows[0]
    assert.equal(audit.metadata.project_type, 'villa')
    assert.equal(audit.metadata.buildings, 1)
    assert.equal(typeof audit.metadata.buildings, 'number')
    assert.equal(audit.metadata.floors, '2') // the existing 065 audit field remains text
    assert.equal(audit.metadata.facade, 'stone')
    assert.equal(audit.metadata.environment, 'forest')
  })

  await t.test('inquiry lead carries the Persian project type, façade, environment and budget', async () => {
    const est = (await db.query(`select id from public.ls_project_estimates where customer_id = $1 order by created_at desc limit 1`, [CUSTOMER])).rows[0]
    await rejects(db, OTHER, `select public.ls_calc3d_inquiry_065('${est.id}'::uuid, '{"full_name":"ب","phone":"09120000004"}'::jsonb)`, [], /متعلق به شما نیست/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, null::jsonb)`, [est.id], /اطلاعات تماس نامعتبر/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, '{"full_name":"مشتری","phone":"123"}'::jsonb)`, [est.id], /شماره تماس/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, '{"full_name":{},"phone":"09120000003"}'::jsonb)`, [est.id], /نام و نام خانوادگی/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, '{"full_name":"مشتری","phone":{},"note":"ok"}'::jsonb)`, [est.id], /شماره تماس/)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, '{"full_name":"مشتری","phone":"09120000003","note":[]}'::jsonb)`, [est.id], /یادداشت نامعتبر/)
    // A malformed stored result must be ignored, not used or treated as proof of validity.
    await db.query(`update public.ls_project_estimates set input_data = jsonb_set(input_data, '{result}', 'null'::jsonb) where id = $1`, [est.id])
    const out = (await as(db, CUSTOMER, `select public.ls_calc3d_inquiry_065('${est.id}'::uuid, '{"full_name":"مشتری الف","phone":"09120000003","city":"تهران"}'::jsonb) as r`)).rows[0].r
    assert.ok(out.lead_id)
    const lead = (await db.query(`select project_type, tonnage, budget, notes, needed_products from public.ls_crm_leads_060 where id = $1`, [out.lead_id])).rows[0]
    assert.equal(lead.project_type, 'ویلای شخصی و لوکس')
    assert.equal(Number(lead.tonnage), 32.54)
    assert.equal(Number(lead.budget), 21768000000)
    assert.match(lead.notes, /نما: سنگی/)
    assert.match(lead.notes, /محیط: جنگل/)
    assert.deepEqual(lead.needed_products, ['تیرآهن و مقاطع فولادی', 'میلگرد و آرماتور', 'ورق و پوشش فلزی'])
    await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb)`, [est.id, CONTACT], /قبلاً استعلام/)
  })

  await t.test('coefficient validation rejects missing, null, malformed and out-of-range values atomically', async () => {
    const view = (await as(db, ADMIN, `select public.ls_calc3d_coeffs_view_065() as v`)).rows[0].v
    const c = view.coefficients
    const invalid = [
      null, {}, { ...c, steel: undefined }, { ...c, steel: { ...c.steel, rebar_kg_m2: undefined } },
      { ...c, steel: { ...c.steel, rebar_kg_m2: null } },
      { ...c, project_factors: {} }, { ...c, waste_percent: undefined },
      { ...c, waste_percent: 21 }, { ...c, project_types: null },
      { ...c, project_types: {} }, { ...c, project_types: { ...PROJECT_TYPES, villa: null } },
      { ...c, project_types: { ...PROJECT_TYPES, villa: 2.1 } },
      { ...c, project_types: { ...PROJECT_TYPES, villa: '1' } }
    ]
    const before = (await db.query(`select * from public.ls_calc3d_coeffs_065 order by version`)).rows
    const audits = (await db.query(`select * from public.ls_audit_logs where action = 'calc.coeffs_saved' order by id`)).rows
    for (const coeffs of invalid) {
      await rejects(db, ADMIN, `select public.ls_calc3d_set_coeffs_065($1::jsonb)`, [coeffs === null ? null : JSON.stringify(coeffs)], /ضرایب نامعتبر/)
    }
    assert.deepEqual((await db.query(`select * from public.ls_calc3d_coeffs_065 order by version`)).rows, before)
    assert.deepEqual((await db.query(`select * from public.ls_audit_logs where action = 'calc.coeffs_saved' order by id`)).rows, audits)
    const legacyCoeffs = { ...c }
    delete legacyCoeffs.project_types
    assert.equal((await db.query(`select public.ls_calc3d_valid_coeffs_065($1::jsonb) as ok`, [JSON.stringify(legacyCoeffs)])).rows[0].ok, true)
  })

  await t.test('admin can version the project-type factors and new estimates follow them', async () => {
    const view = (await as(db, ADMIN, `select public.ls_calc3d_coeffs_view_065() as v`)).rows[0].v
    assert.equal(view.version, 2)
    const next = { ...view.coefficients, project_types: { ...view.coefficients.project_types, villa: 1.2 } }
    const saved = (await as(db, ADMIN, `select public.ls_calc3d_set_coeffs_065($1::jsonb, 'افزایش ضریب ویلای لوکس') as s`, [JSON.stringify(next)])).rows[0].s
    assert.equal(saved.version, 3)
    const r = (await db.query(`select public.ls_calc3d_estimate_065('${VILLA}'::jsonb) as e`)).rows[0].e
    assert.equal(r.coefficients_version, 3)
    assert.equal(r.tonnage, 39.05)
    const audit = (await db.query(`select count(*)::int as n from public.ls_audit_logs where action = 'calc.coeffs_saved'`)).rows[0]
    assert.equal(audit.n, 2)
  })

  await t.test('067 rollback keeps every row and refuses new UI inputs instead of underestimating', async () => {
    const saved = (await as(db, CUSTOMER, `select public.ls_calc3d_save_065('${TOWER}'::jsonb, 'پروژه جدید') as s`)).rows[0].s
    const coeffs = (await db.query(`select * from public.ls_calc3d_coeffs_065 order by version`)).rows
    const estimates = (await db.query(`select * from public.ls_project_estimates order by id`)).rows
    const audits = (await db.query(`select * from public.ls_audit_logs order by id`)).rows
    const registry = (await db.query(`select * from public.ls_module_registry_050 where key = 'tools.calculator3d'`)).rows
    await db.exec(R067)
    assert.deepEqual((await db.query(`select * from public.ls_calc3d_coeffs_065 order by version`)).rows, coeffs)
    assert.deepEqual((await db.query(`select * from public.ls_project_estimates order by id`)).rows, estimates)
    assert.deepEqual((await db.query(`select * from public.ls_audit_logs order by id`)).rows, audits)
    assert.deepEqual((await db.query(`select * from public.ls_module_registry_050 where key = 'tools.calculator3d'`)).rows, registry)
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065('${TOWER}'::jsonb)`), /نسخهٔ قبلی سازگار نیست/)
    const r = (await db.query(`select public.ls_calc3d_estimate_065(${LEGACY}) as e`)).rows[0].e
    assert.equal(r.area.total, 1500)
    assert.equal(r.tonnage, 113.03)
    assert.equal(r.project_type, undefined)
    assert.equal(r.coefficients_version, 3)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb)`, [saved.id, CONTACT], /نسخهٔ قبلی سازگار نیست.*استعلام/)
    assert.deepEqual((await db.query(`select * from public.ls_project_estimates order by id`)).rows, estimates)
    assert.deepEqual((await db.query(`select * from public.ls_audit_logs order by id`)).rows, audits)
    await rejects(db, ADMIN, `select public.ls_calc3d_set_coeffs_065('{}'::jsonb)`, [], /ضرایب نامعتبر/)
    await rejects(db, ADMIN, `select public.ls_calc3d_set_coeffs_065($1::jsonb)`, [JSON.stringify({ ...coeffs[2].coefficients, project_types: {} })], /ضرایب نامعتبر/)
  })
  await db.close()
})

test('067 and rollback never claim administrator versions or guess earlier state', async () => {
  const db = new PGlite()
  try {
    await db.exec(BASE)
    await db.exec(M065)
    const original = (await as(db, ADMIN, `select public.ls_calc3d_coeffs_view_065() as v`)).rows[0].v.coefficients
    // 065 accepted unvalidated extra project_types: retain it, but do not apply its unsafe factor.
    const v2 = { ...original, steel: { ...original.steel, structural_steel_kg_m2: 80 }, project_factors: { ...original.project_factors, residential: 1.37 }, project_types: { villa: 20 } }
    await as(db, ADMIN, `select public.ls_calc3d_set_coeffs_065($1::jsonb, 'مدیر نسخه دو')`, [JSON.stringify(v2)])
    const v3 = { ...v2, project_types: { ...PROJECT_TYPES, villa: 1.3 }, extra_admin_setting: { preserved: true } }
    await as(db, ADMIN, `select public.ls_calc3d_set_coeffs_065($1::jsonb, 'نسخه آینده مدیر')`, [JSON.stringify(v3)])
    await db.exec(`update public.ls_calc3d_coeffs_065 set active = false where active;
      update public.ls_calc3d_coeffs_065 set active = true where version = 2;
      update public.ls_module_registry_050 set description = 'custom administrator description' where key = 'tools.calculator3d';`)
    const snapshot = async () => ({
      coeffs: (await db.query(`select * from public.ls_calc3d_coeffs_065 order by version`)).rows,
      audits: (await db.query(`select * from public.ls_audit_logs order by id`)).rows,
      registry: (await db.query(`select * from public.ls_module_registry_050 where key = 'tools.calculator3d'`)).rows
    })
    const beforeV2 = await snapshot()
    await db.exec(M067)
    assert.deepEqual(await snapshot(), beforeV2)
    const withType = (await db.query(`select public.ls_calc3d_estimate_065('${VILLA}'::jsonb) as e`)).rows[0].e
    const withoutType = (await db.query(`select public.ls_calc3d_estimate_065($1::jsonb) as e`, [JSON.stringify({ ...JSON.parse(VILLA), project_type: null })])).rows[0].e
    assert.equal(withType.coefficients_version, 2)
    assert.equal(withType.tonnage, withoutType.tonnage)

    await db.exec(`update public.ls_calc3d_coeffs_065 set active = false where active;
      update public.ls_calc3d_coeffs_065 set active = true where version = 3;`)
    const beforeV3 = await snapshot()
    await db.exec(M067) // replay, with a future administrator version active
    assert.deepEqual(await snapshot(), beforeV3)
    const future = (await db.query(`select public.ls_calc3d_estimate_065('${VILLA}'::jsonb) as e`)).rows[0].e
    assert.equal(future.coefficients_version, 3)
    assert.notEqual(future.tonnage, withoutType.tonnage)

    // An incomplete core could have passed the old validator's SQL NULL checks.
    await db.query(`update public.ls_calc3d_coeffs_065 set coefficients = coefficients - 'waste_percent' where version = 3`)
    const invalidCore = await snapshot()
    await assert.rejects(() => db.query(`select public.ls_calc3d_estimate_065(${LEGACY})`), /ضرایب فعال محاسبه نامعتبر/)
    assert.deepEqual(await snapshot(), invalidCore)
    await db.query(`update public.ls_calc3d_coeffs_065 set coefficients = $1::jsonb where version = 3`, [JSON.stringify(v3)])

    await db.exec(`update public.ls_calc3d_coeffs_065 set active = false where active`)
    const beforeNoActive = await snapshot()
    await db.exec(M067)
    assert.deepEqual(await snapshot(), beforeNoActive)
    assert.equal((await db.query(`select public.ls_calc3d_estimate_065(${LEGACY}) as e`)).rows[0].e.coefficients_version, null)
    assert.equal((await db.query(`select public.ls_calc3d_estimate_065('${VILLA}'::jsonb) as e`)).rows[0].e.tonnage, 32.54)

    // Simulate an old deployment with no captured pre-migration state and later admin edits.
    await db.exec(`update public.ls_calc3d_coeffs_065 set active = true where version = 3`)
    const beforeRollback = await snapshot()
    await db.exec(R067)
    assert.deepEqual(await snapshot(), beforeRollback)
    await db.exec(R067)
    assert.deepEqual(await snapshot(), beforeRollback)
    await db.exec(M067)
    assert.deepEqual(await snapshot(), beforeRollback)
    assert.equal((await db.query(`select public.ls_calc3d_estimate_065('${VILLA}'::jsonb) as e`)).rows[0].e.coefficients_version, 3)
  } finally {
    await db.close()
  }
})

// Reproduce the existing owner-write policy and table grant in an isolated database.
async function enableOwnerWrites(db) {
  await db.exec(`
    grant usage on schema auth to authenticated;
    grant select on public.ls_profiles to authenticated;
    grant select, update on public.ls_project_estimates, public.ls_audit_logs to authenticated;
    alter table public.ls_project_estimates enable row level security;
    create policy "ls estimates own" on public.ls_project_estimates for all
      using (customer_id = auth.uid() or public.ls_is_admin())
      with check (customer_id = auth.uid() or public.ls_is_admin());
    alter table public.ls_audit_logs enable row level security;
    create policy "admin all ls_audit_logs" on public.ls_audit_logs for all
      using (public.ls_is_admin()) with check (public.ls_is_admin());
  `)
}

async function ownerUpdate(db, uid, id, data, weight = 0.01) {
  await db.exec('set role authenticated')
  try {
    return (await as(db, uid, `update public.ls_project_estimates
      set input_data = $2::jsonb, total_estimated_weight = $3
      where id = $1::uuid returning id`, [id, JSON.stringify(data), weight])).rows
  } finally {
    await db.exec('reset role')
  }
}

function forgedResult(result) {
  return {
    ...result,
    tonnage: 0.01,
    buildings: 1,
    project_type: 'factory',
    inputs: { ...result.inputs, floors: 1 },
    area: { ...result.area, total: 0.01 },
    materials: [{ key: 'beam', name: 'کالای جعلی', qty: 0.01, unit: 'ton' }],
    cost: { ...result.cost, available: true, complete: true, total: 1,
      lines: [{ key: 'beam', name: 'کالای جعلی', qty_ton: 0.01, price_per_ton: 100, amount: 1, currency: 'IRR' }] },
    products: [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', name: 'محصول جعلی', unit: 'ton', price: 1, currency: 'IRR' }]
  }
}

async function assertInquiryResult(db, id, leadId, inputs, expected) {
  const row = (await db.query(`select status, total_estimated_weight, input_data
    from public.ls_project_estimates where id = $1`, [id])).rows[0]
  assert.equal(row.status, 'converted')
  assert.equal(Number(row.total_estimated_weight), expected.tonnage)
  assert.deepEqual(row.input_data.inputs, inputs)
  assert.deepEqual(row.input_data.result, expected)
  assert.equal(row.input_data.inquiry.lead_id, leadId)
  const lead = (await db.query(`select tonnage, budget, purchase_volume, needed_products, notes
    from public.ls_crm_leads_060 where id = $1`, [leadId])).rows[0]
  assert.equal(Number(lead.tonnage), expected.tonnage)
  assert.equal(Number(lead.budget), expected.cost.total)
  assert.equal(Number(lead.purchase_volume.match(/^([\d.]+) تن \(برآورد\)$/)?.[1]), expected.tonnage)
  assert.deepEqual(lead.needed_products, expected.materials
    .filter(m => m.unit === 'ton' && m.key !== 'connectors')
    .sort((a, b) => a.key.localeCompare(b.key)).map(m => m.name))
  const noteValues = lead.notes.match(/([\d.]+) تن، ([\d.]+) مترمربع/)
  assert.ok(noteValues)
  assert.equal(Number(noteValues[1]), expected.tonnage)
  assert.equal(Number(noteValues[2]), expected.area.total)
  const audit = (await db.query(`select metadata from public.ls_audit_logs
    where action = 'calc.inquiry' and entity_id = $1`, [id])).rows[0].metadata
  assert.deepEqual(audit.inputs, inputs)
  assert.deepEqual(audit.result, expected)
  assert.equal(audit.tonnage, expected.tonnage)
  assert.equal(audit.budget, expected.cost.total)
}

test('067 inquiry recalculates owner-writable inputs and ignores plausible forged results', async () => {
  const db = new PGlite()
  try {
    await db.exec(BASE)
    await db.exec(`alter table public.ls_crm_leads_060 alter column budget type numeric(16,0)`)
    await enableOwnerWrites(db)
    await db.exec(M065)
    const legacy = (await as(db, OTHER, `select public.ls_calc3d_save_065(${LEGACY}) as s`)).rows[0].s
    const policiesBefore = (await db.query(`select * from pg_policies where tablename in
      ('ls_project_estimates', 'ls_audit_logs') order by tablename, policyname`)).rows
    await db.exec(M067)
    assert.deepEqual((await db.query(`select * from pg_policies where tablename in
      ('ls_project_estimates', 'ls_audit_logs') order by tablename, policyname`)).rows, policiesBefore)

    const saved = (await as(db, CUSTOMER, `select public.ls_calc3d_save_065($1::jsonb) as s`, [TOWER])).rows[0].s
    const other = (await as(db, OTHER, `select public.ls_calc3d_save_065($1::jsonb) as s`, [VILLA])).rows[0].s
    const input = { ...JSON.parse(TOWER), buildings: 2 }
    const forged = forgedResult(saved.estimate)
    const forgedData = { schema: 'calc3d/2', inputs: input, result: forged, extra: 'preserved' }
    assert.equal((await ownerUpdate(db, CUSTOMER, other.id, forgedData)).length, 0)
    assert.equal((await ownerUpdate(db, CUSTOMER, saved.id, forgedData)).length, 1)

    // Both schema and the saved input itself must be valid; failures are atomic.
    for (const [bad, error] of [
      [{ ...forgedData, schema: 'another-tool/1' }, /ورودی ذخیره‌شده/],
      [{ ...forgedData, schema: null }, /ورودی ذخیره‌شده/],
      [{ ...forgedData, inputs: null }, /ورودی ذخیره‌شده/],
      [{ ...forgedData, inputs: [] }, /ورودی ذخیره‌شده/],
      [{ ...forgedData, inputs: { ...input, floors: 0 } }, /تعداد طبقات/],
      [{ ...forgedData, inputs: { ...input, buildings: 0 } }, /تعداد ساختمان‌ها/]
    ]) {
      await ownerUpdate(db, CUSTOMER, saved.id, bad)
      const beforeRow = (await db.query(`select * from public.ls_project_estimates where id = $1`, [saved.id])).rows[0]
      const beforeAudits = (await db.query(`select * from public.ls_audit_logs order by id`)).rows
      const beforeLeads = (await db.query(`select * from public.ls_crm_leads_060 order by id`)).rows
      await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb)`, [saved.id, CONTACT], error)
      assert.deepEqual((await db.query(`select * from public.ls_project_estimates where id = $1`, [saved.id])).rows[0], beforeRow)
      assert.deepEqual((await db.query(`select * from public.ls_audit_logs order by id`)).rows, beforeAudits)
      assert.deepEqual((await db.query(`select * from public.ls_crm_leads_060 order by id`)).rows, beforeLeads)
    }
    await ownerUpdate(db, CUSTOMER, saved.id, forgedData)
    const beforeChange = (await db.query(`select public.ls_calc3d_estimate_065($1::jsonb) as e`, [JSON.stringify(input)])).rows[0].e
    const view = (await as(db, ADMIN, `select public.ls_calc3d_coeffs_view_065() as v`)).rows[0].v
    const next = { ...view.coefficients, steel: { ...view.coefficients.steel, structural_steel_kg_m2: 90 } }
    await as(db, ADMIN, `select public.ls_calc3d_set_coeffs_065($1::jsonb, 'test fixture')`, [JSON.stringify(next)])
    const afterCoeff = (await db.query(`select public.ls_calc3d_estimate_065($1::jsonb) as e`, [JSON.stringify(input)])).rows[0].e
    assert.notEqual(afterCoeff.tonnage, beforeChange.tonnage)
    await db.exec(`update public.ls_product_prices set price = price * 2 where currency = 'IRR';
      insert into public.ls_product_prices(product_id, price, currency, valid_from)
      values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 1200000000, 'IRR', now());`)
    const expected = (await db.query(`select public.ls_calc3d_estimate_065($1::jsonb) as e`, [JSON.stringify(input)])).rows[0].e
    assert.equal(expected.coefficients_version, 2)
    assert.equal(expected.tonnage, afterCoeff.tonnage)
    assert.notEqual(expected.cost.total, afterCoeff.cost.total)
    for (const previous of afterCoeff.cost.lines) {
      assert.equal(expected.cost.lines.find(line => line.key === previous.key).price_per_ton, previous.price_per_ton * 2)
    }
    assert.ok(expected.cost.lines.some(line => line.key === 'sheet'))
    assert.notDeepEqual(expected.products, forged.products)
    assert.notDeepEqual(expected.materials, forged.materials)
    assert.equal(expected.area.total, input.length * input.width * input.floors * input.buildings)

    await db.exec('set role authenticated')
    let out
    try {
      out = (await as(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb) as r`, [saved.id, CONTACT])).rows[0].r
      // The estimate remains owner-editable, but customer cannot rewrite the audit record.
      const changed = await db.query(`update public.ls_audit_logs set metadata = '{}'::jsonb where entity_id = $1 returning id`, [saved.id])
      assert.equal(changed.rows.length, 0)
    } finally {
      await db.exec('reset role')
    }
    await assertInquiryResult(db, saved.id, out.lead_id, input, expected)
    assert.equal((await db.query(`select input_data->>'extra' as extra from public.ls_project_estimates where id = $1`, [saved.id])).rows[0].extra, 'preserved')
    assert.match((await db.query(`select notes from public.ls_crm_leads_060 where id = $1`, [out.lead_id])).rows[0].notes, /۲ ساختمان|2 ساختمان/)
    const auditBeforeEdit = (await db.query(`select metadata from public.ls_audit_logs where action = 'calc.inquiry' and entity_id = $1`, [saved.id])).rows[0].metadata
    assert.equal((await ownerUpdate(db, CUSTOMER, saved.id, forgedData)).length, 1)
    assert.deepEqual((await db.query(`select metadata from public.ls_audit_logs where action = 'calc.inquiry' and entity_id = $1`, [saved.id])).rows[0].metadata, auditBeforeEdit)
    await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb)`, [saved.id, CONTACT], /قبلاً استعلام/)

    // The same protection applies to a genuinely old calc3d/1 row, not just calc3d/2.
    const legacyData = (await db.query(`select input_data from public.ls_project_estimates where id = $1`, [legacy.id])).rows[0].input_data
    assert.equal(legacyData.schema, 'calc3d/1')
    legacyData.result = forgedResult(legacy.estimate)
    await ownerUpdate(db, OTHER, legacy.id, legacyData)
    const legacyExpected = (await db.query(`select public.ls_calc3d_estimate_065($1::jsonb) as e`, [JSON.stringify(legacyData.inputs)])).rows[0].e
    assert.notEqual(legacyExpected.tonnage, legacy.estimate.tonnage)
    assert.notEqual(legacyExpected.cost.total, legacy.estimate.cost.total)
    const legacyOut = (await as(db, OTHER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb) as r`, [legacy.id, CONTACT])).rows[0].r
    await assertInquiryResult(db, legacy.id, legacyOut.lead_id, legacyData.inputs, legacyExpected)

    // CRM's numeric(16,0) budget can hold a 16-digit current price; don't silently drop it.
    const large = (await as(db, CUSTOMER, `select public.ls_calc3d_save_065($1::jsonb) as s`, [VILLA])).rows[0].s
    await db.exec(`update public.ls_product_prices set price = price * 100000 where currency = 'IRR'`)
    const largeExpected = (await db.query(`select public.ls_calc3d_estimate_065($1::jsonb) as e`, [VILLA])).rows[0].e
    assert.ok(largeExpected.cost.total >= 1e15 && largeExpected.cost.total < 1e16)
    assert.ok(Number.isSafeInteger(largeExpected.cost.total))
    const largeOut = (await as(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb) as r`, [large.id, CONTACT])).rows[0].r
    await assertInquiryResult(db, large.id, largeOut.lead_id, JSON.parse(VILLA), largeExpected)
    const overflow = (await as(db, CUSTOMER, `select public.ls_calc3d_save_065($1::jsonb) as s`, [VILLA])).rows[0].s
    await db.exec(`update public.ls_product_prices set price = price * 10 where currency = 'IRR'`)
    const overflowBefore = {
      row: (await db.query(`select * from public.ls_project_estimates where id = $1`, [overflow.id])).rows[0],
      leads: (await db.query(`select * from public.ls_crm_leads_060 order by id`)).rows,
      audits: (await db.query(`select * from public.ls_audit_logs order by id`)).rows
    }
    await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb)`, [overflow.id, CONTACT], /numeric field overflow/)
    assert.deepEqual((await db.query(`select * from public.ls_project_estimates where id = $1`, [overflow.id])).rows[0], overflowBefore.row)
    assert.deepEqual((await db.query(`select * from public.ls_crm_leads_060 order by id`)).rows, overflowBefore.leads)
    assert.deepEqual((await db.query(`select * from public.ls_audit_logs order by id`)).rows, overflowBefore.audits)
    await db.exec(`update public.ls_product_prices set price = price / 1000000 where currency = 'IRR'`)

    // Updating an existing lead must clear its old budget when current market prices disappear.
    const second = (await as(db, CUSTOMER, `select public.ls_calc3d_save_065($1::jsonb) as s`, [VILLA])).rows[0].s
    await db.exec(`update public.ls_product_prices set price = 0`)
    const unpriced = (await db.query(`select public.ls_calc3d_estimate_065($1::jsonb) as e`, [VILLA])).rows[0].e
    assert.equal(unpriced.cost.available, false)
    const secondOut = (await as(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb) as r`, [second.id, CONTACT])).rows[0].r
    assert.equal(secondOut.lead_id, out.lead_id)
    assert.equal(secondOut.updated, true)
    assert.equal((await db.query(`select budget from public.ls_crm_leads_060 where id = $1`, [out.lead_id])).rows[0].budget, null)
    assert.deepEqual((await db.query(`select input_data->'result' as result from public.ls_project_estimates where id = $1`, [second.id])).rows[0].result, unpriced)
    assert.equal((await db.query(`select metadata->'budget' as budget from public.ls_audit_logs where action = 'calc.inquiry' and entity_id = $1`, [second.id])).rows[0].budget, null)
  } finally {
    await db.close()
  }
})

test('rollback recalculates compatible old inputs and blocks every new project field atomically', async () => {
  const db = new PGlite()
  try {
    await db.exec(BASE)
    await db.exec(`alter table public.ls_crm_leads_060 alter column budget type numeric(16,0)`)
    await enableOwnerWrites(db)
    await db.exec(M065)
    const old = (await as(db, CUSTOMER, `select public.ls_calc3d_save_065(${LEGACY}) as s`)).rows[0].s
    await db.exec(M067)
    const compatible = (await as(db, OTHER, `select public.ls_calc3d_save_065(${LEGACY}) as s`)).rows[0].s
    const fields = [
      { buildings: 3 }, { buildings: 1 }, { buildings: null },
      { project_type: 'villa' }, { units: 2 }, { floor_height: 3.2 }, { facade: 'stone' },
      { facade_mix: ['stone', 'wood', 'glass'] }, { environment: 'forest' }
    ]
    const newer = []
    for (const field of fields) {
      const input = { ...old.estimate.inputs, ...field }
      // Old normalized inputs contain no 067 fields; each new field is tested independently.
      newer.push((await as(db, CUSTOMER, `select public.ls_calc3d_save_065($1::jsonb) as s`, [JSON.stringify(input)])).rows[0].s)
    }
    const policies = (await db.query(`select * from pg_policies where tablename in
      ('ls_project_estimates', 'ls_audit_logs') order by tablename, policyname`)).rows
    const snapshot = async () => ({
      estimates: (await db.query(`select * from public.ls_project_estimates order by id`)).rows,
      audits: (await db.query(`select * from public.ls_audit_logs order by id`)).rows,
      leads: (await db.query(`select * from public.ls_crm_leads_060 order by id`)).rows,
      coeffs: (await db.query(`select * from public.ls_calc3d_coeffs_065 order by version`)).rows
    })
    const beforeRollback = await snapshot()
    await db.exec(R067)
    assert.deepEqual(await snapshot(), beforeRollback)
    assert.deepEqual((await db.query(`select * from pg_policies where tablename in
      ('ls_project_estimates', 'ls_audit_logs') order by tablename, policyname`)).rows, policies)

    for (const estimate of newer) {
      const data = (await db.query(`select input_data from public.ls_project_estimates where id = $1`, [estimate.id])).rows[0].input_data
      data.result = forgedResult(estimate.estimate)
      await ownerUpdate(db, CUSTOMER, estimate.id, data)
      const before = await snapshot()
      await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb)`, [estimate.id, CONTACT], /چندساختمانی.*نسخهٔ قبلی سازگار نیست.*استعلام/)
      assert.deepEqual(await snapshot(), before)
    }

    const oldData = (await db.query(`select input_data from public.ls_project_estimates where id = $1`, [old.id])).rows[0].input_data
    for (const [bad, error] of [
      [{ ...oldData, inputs: null }, /ورودی ذخیره‌شده/],
      [{ ...oldData, schema: 'unknown' }, /ورودی ذخیره‌شده/],
      [{ ...oldData, inputs: { ...oldData.inputs, floors: 0 } }, /تعداد طبقات/]
    ]) {
      await ownerUpdate(db, CUSTOMER, old.id, bad)
      const before = await snapshot()
      await rejects(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb)`, [old.id, CONTACT], error)
      assert.deepEqual(await snapshot(), before)
    }
    await ownerUpdate(db, CUSTOMER, old.id, oldData)
    const view = (await as(db, ADMIN, `select public.ls_calc3d_coeffs_view_065() as v`)).rows[0].v
    const next = { ...view.coefficients, project_factors: { ...view.coefficients.project_factors, residential: 1.5 } }
    await as(db, ADMIN, `select public.ls_calc3d_set_coeffs_065($1::jsonb, 'test fixture')`, [JSON.stringify(next)])
    const afterCoeff = (await db.query(`select public.ls_calc3d_estimate_065($1::jsonb) as e`, [JSON.stringify(oldData.inputs)])).rows[0].e
    assert.notEqual(afterCoeff.tonnage, old.estimate.tonnage)
    await db.exec(`update public.ls_product_prices set price = price * 2 where currency = 'IRR'`)
    const afterPrice = (await db.query(`select public.ls_calc3d_estimate_065($1::jsonb) as e`, [JSON.stringify(oldData.inputs)])).rows[0].e
    assert.equal(afterPrice.tonnage, afterCoeff.tonnage)
    assert.notEqual(afterPrice.cost.total, afterCoeff.cost.total)
    for (const [estimate, uid, schema] of [[old, CUSTOMER, 'calc3d/1'], [compatible, OTHER, 'calc3d/2']]) {
      const data = (await db.query(`select input_data from public.ls_project_estimates where id = $1`, [estimate.id])).rows[0].input_data
      assert.equal(data.schema, schema)
      data.result = forgedResult(estimate.estimate)
      await ownerUpdate(db, uid, estimate.id, data)
      const expected = (await db.query(`select public.ls_calc3d_estimate_065($1::jsonb) as e`, [JSON.stringify(data.inputs)])).rows[0].e
      assert.equal(expected.coefficients_version, 2)
      assert.notEqual(expected.tonnage, estimate.estimate.tonnage)
      assert.notEqual(expected.cost.total, estimate.estimate.cost.total)
      const out = (await as(db, uid, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb) as r`, [estimate.id, CONTACT])).rows[0].r
      await assertInquiryResult(db, estimate.id, out.lead_id, data.inputs, expected)
    }
    const unpriced = (await as(db, CUSTOMER, `select public.ls_calc3d_save_065(${LEGACY}) as s`)).rows[0].s
    await db.exec(`update public.ls_product_prices set price = 0`)
    const out = (await as(db, CUSTOMER, `select public.ls_calc3d_inquiry_065($1::uuid, $2::jsonb) as r`, [unpriced.id, CONTACT])).rows[0].r
    assert.equal(out.updated, true)
    assert.equal((await db.query(`select budget from public.ls_crm_leads_060 where id = $1`, [out.lead_id])).rows[0].budget, null)
    assert.equal((await db.query(`select metadata->'budget' as budget from public.ls_audit_logs where action = 'calc.inquiry' and entity_id = $1`, [unpriced.id])).rows[0].budget, null)
  } finally {
    await db.close()
  }
})
