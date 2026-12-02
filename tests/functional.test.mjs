import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, test } from 'node:test'
import sharp from 'sharp'

const origin = process.env.TEST_ORIGIN
let admin
let editor
let viewer
let image

function client(cookie) {
  return async (path, expected = 200, { method = 'GET', data } = {}) => {
    const headers = { Origin: origin }
    if (cookie) headers.Cookie = cookie
    let body = data
    if (data && !(data instanceof FormData)) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(data)
    }
    const response = await fetch(origin + '/api' + path, { method, headers, body, signal: AbortSignal.timeout(35_000) })
    if (response.status !== expected) assert.fail(method + ' ' + path + ': ' + response.status + ' ' + await response.text())
    return response
  }
}

async function login(credentials) {
  const response = await client()('/login', 200, { method: 'POST', data: credentials })
  return client(response.headers.get('set-cookie').split(';')[0])
}

before(async () => {
  admin = await login({ email: 'admin@evitest.test', password: 'EvitestDemo2026!' })
  async function account(role) {
    const credentials = { email: role + '-' + randomUUID() + '@evitest.test', password: randomUUID() }
    await admin('/users', 201, { method: 'POST', data: { ...credentials, role } })
    return login(credentials)
  }
  editor = await account('editor')
  viewer = await account('viewer')
  image = await sharp(Buffer.from(`<svg width="800" height="450" xmlns="http://www.w3.org/2000/svg">
    <rect width="800" height="450" fill="white"/>
    <g font-family="DejaVu Sans" font-size="32">
      <text x="35" y="55">NOTA DE CRÉDITO</text>
      <text x="35" y="125">FOLIO:</text><text x="195" y="125">20458</text>
      <text x="35" y="195">VENTA ORIGINAL:</text><text x="395" y="195">40971</text>
      <text x="35" y="265">TOTAL A PAGAR:</text><text x="35" y="310">9.990</text>
    </g>
  </svg>`)).png().toBuffer()
})

function upload(field, metadata, fileField, source = image) {
  const body = new FormData()
  body.append(field, metadata)
  body.append(fileField, new Blob([source], { type: 'image/png' }), 'nota.png')
  return body
}

test('las plantillas conservan su foto y ajustes y solo el administrador puede modificarlas', async () => {
  const draft = { name: 'Nota POS funcional', type: 'Nota de crédito', active: false, regions: [
    { field: 'folio', mode: 'crop', x: .23, y: .195, w: .16, h: .11 },
    { field: 'originalFolio', mode: 'crop', x: .48, y: .35, w: .16, h: .115 },
    { field: 'total', mode: 'label', label: 'TOTAL A PAGAR' }
  ] }
  const adjustments = { top: 5, bottom: 0, left: 2, right: 1, brightness: -10, contrast: 20, angle: 90 }
  const body = upload('template', JSON.stringify({ ...draft, adjustments }), 'reference')
  const { id } = await (await admin('/ocr-templates', 201, { method: 'POST', data: body })).json()
  const path = '/ocr-templates/' + id
  const imagePath = path + '/image'
  const hasTemplate = async user => (await (await user('/ocr-templates')).json()).some(item => item.id === id)
  assert.ok(await hasTemplate(admin))
  assert.equal(await hasTemplate(editor), false)
  await editor(imagePath, 404)
  await viewer('/ocr-templates', 403)

  const sample = upload('draft', JSON.stringify(draft), 'adjusted')
  const preview = await (await admin('/ocr', 200, { method: 'POST', data: sample })).json()
  assert.equal(preview.fields.folio, '20458')
  assert.equal(preview.fields.originalFolio, '40971')
  assert.equal(preview.fields.total, '9.990')
  await editor('/ocr', 403, { method: 'POST', data: sample })
  await admin('/ocr-templates', 400, { method: 'POST', data: { ...draft, regions: [draft.regions[0], draft.regions[0]] } })

  const updatedAdjustments = { ...adjustments, angle: -90 }
  await admin(path, 200, { method: 'PUT', data: upload('template',
    JSON.stringify({ ...draft, active: true, adjustments: updatedAdjustments }), 'reference') })
  assert.ok(await hasTemplate(editor))
  const reference = await editor(imagePath)
  assert.deepEqual(JSON.parse(reference.headers.get('x-image-adjustments')), updatedAdjustments)
  assert.deepEqual(Buffer.from(await reference.arrayBuffer()), image)

  const result = await editor('/ocr', 200, { method: 'POST', data: upload('templateId', id, 'adjusted') })
  assert.equal((await result.json()).fields.originalFolio, '40971')
  const shifted = await sharp(image).extract({ left: 0, top: 0, width: 800, height: 400 })
    .extend({ top: 50, bottom: 0, left: 0, right: 0, background: 'white' }).png().toBuffer()
  const shiftedResult = await (await editor('/ocr', 200, {
    method: 'POST', data: upload('templateId', id, 'adjusted', shifted)
  })).json()
  assert.equal(shiftedResult.fields.folio, '20458')
  assert.equal(shiftedResult.fields.originalFolio, '40971')
  assert.equal(shiftedResult.fields.total, '9.990')
  assert.deepEqual(shiftedResult.readings.filter(reading => reading.fallback).map(reading => reading.field), ['folio', 'originalFolio'])
  const positioned = { ...draft, regions: [
    { field: 'folio', mode: 'position', aliases: ['N° BOLETA', 'FOLIO'], direction: 'right', zone: 'top' },
    { field: 'total', mode: 'position', aliases: ['TOTAL A PAGAR'], direction: 'below', zone: 'any' }
  ] }
  const positionedResult = await (await admin('/ocr', 200, {
    method: 'POST', data: upload('draft', JSON.stringify(positioned), 'adjusted')
  })).json()
  assert.equal(positionedResult.fields.folio, '20458')
  assert.equal(positionedResult.fields.total, '9.990')
  assert.ok(positionedResult.readings.every(reading =>
    reading.anchor && reading.box && reading.box.x >= 0 && reading.box.y >= 0))
  await admin('/ocr-templates', 400, { method: 'POST', data: {
    ...draft, regions: [{ ...positioned.regions[0], direction: 'otro' }]
  } })
  await editor('/ocr-templates', 403, { method: 'POST', data: draft })
  await editor(path, 403, { method: 'PUT', data: draft })
  await editor(path, 403, { method: 'DELETE' })
  await admin(path, 204, { method: 'DELETE' })
  await admin(imagePath, 404)
  await editor('/ocr', 404, { method: 'POST', data: upload('templateId', id, 'adjusted') })
  assert.equal(await hasTemplate(admin), false)
})

test('un editor guarda y exporta una evidencia y el administrador puede eliminarla', async () => {
  const document = {
    name: 'Nota funcional', type: 'Nota de crédito', folio: '20458', originalFolio: '40971',
    project: 'Pruebas funcionales', cycle: 'Regresión', caseId: 'TC-002', variant: 'P04-A',
    result: 'Aprobado', status: 'Confirmada'
  }
  const response = await editor('/evidences', 201, { method: 'POST', data: upload('data', JSON.stringify(document), 'original') })
  const { id } = await response.json()
  const path = '/evidences/' + id
  const results = await (await editor('/evidences?' + new URLSearchParams({ q: '20458', project: document.project }))).json()
  assert.ok(results.items.some(item => item.id === id))
  assert.equal((await (await viewer(path)).json()).originalFolio, '40971')
  const original = await editor(path + '/image/original')
  assert.deepEqual(Buffer.from(await original.arrayBuffer()), image)
  await client()(path + '/image/original', 401)
  for (const format of ['xlsx', 'docx']) {
    const report = await editor('/reports', 201, { method: 'POST', data: {
      format, group: 'caseId', privacy: 'adjusted', ids: [id], name: 'Reporte funcional'
    } })
    const { id: reportId } = await report.json()
    const file = await editor('/reports/' + reportId + '/file')
    assert.equal(Buffer.from(await file.arrayBuffer()).subarray(0, 4).toString('hex'), '504b0304')
  }
  await editor(path, 403, { method: 'DELETE' })
  await viewer(path, 403, { method: 'DELETE' })
  await admin(path, 204, { method: 'DELETE' })
  await editor(path, 404)
  const audit = await (await admin('/audit')).json()
  assert.ok(audit.some(entry => entry.action === 'evidence.delete' && entry.entity === id))
})

test('administración de cuentas valida altas, duplicados y revoca sesiones al cambiar permisos', async () => {
  const credentials = { email: 'gestion-' + randomUUID() + '@evitest.test', password: randomUUID() }
  const account = { ...credentials, role: 'editor' }
  await editor('/users', 403)
  await viewer('/users', 403, { method: 'POST', data: account })
  await admin('/users', 400, { method: 'POST', data: { ...account, password: 'corta' } })
  const { id } = await (await admin('/users', 201, { method: 'POST', data: account })).json()
  const path = '/users/' + id
  await admin('/users', 409, { method: 'POST', data: { ...account, email: account.email.toUpperCase() } })
  const users = await (await admin('/users')).json()
  assert.deepEqual(users.find(item => item.id === id), { id, email: account.email, role: 'editor', enabled: 1 })
  const session = await login(credentials)
  await editor(path, 403, { method: 'PATCH', data: { role: 'viewer', enabled: true } })
  await admin(path, 204, { method: 'PATCH', data: { role: 'viewer', enabled: true } })
  await session('/me', 401)
  const reader = await login(credentials)
  assert.equal((await (await reader('/me')).json()).role, 'viewer')
  await admin(path, 204, { method: 'PATCH', data: { role: 'viewer', enabled: false } })
  await reader('/me', 401)
  await client()('/login', 401, { method: 'POST', data: credentials })
})
