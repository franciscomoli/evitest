import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { Document, Packer, Paragraph } from 'docx'
import ExcelJS from 'exceljs'
import sharp from 'sharp'

const origin = process.env.TEST_ORIGIN
const jiraMockOrigin = process.env.JIRA_MOCK_ORIGIN
let admin
let editor
let viewer
let image

function client(cookie) {
  return async (path, expected = 200, { method = 'GET', data, headers: extraHeaders = {} } = {}) => {
    const headers = { Origin: origin }
    if (cookie) headers.Cookie = cookie
    let body = data
    if (data && !(data instanceof FormData)) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(data)
    }
    const response = await fetch(origin + '/api' + path, { method, headers: { ...headers, ...extraHeaders }, body, signal: AbortSignal.timeout(35_000) })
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
  const fidelityTeamId = (await (await admin('/teams')).json()).find(team => team.name === 'Fidelidad').id
  async function account(role) {
    const credentials = { email: role + '-' + randomUUID() + '@evitest.test', password: randomUUID() }
    const { id } = await (await admin('/users', 201, { method: 'POST', data: { ...credentials, role } })).json()
    await admin('/users/' + id + '/teams', 204, { method: 'PUT', data: { teamIds: [fidelityTeamId] } })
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
    JSON.stringify({ ...draft, adjustments: updatedAdjustments }), 'reference') })
  await editor(path, 403, { method: 'PATCH', data: { active: true } })
  await admin(path, 400, { method: 'PATCH', data: { active: 'true' } })
  await admin(path, 204, { method: 'PATCH', data: { active: true } })
  assert.ok(await hasTemplate(editor))
  const availableOnMobile = async () => (await (await viewer('/mobile/ocr-templates')).json()).some(item => item.id === id)
  assert.ok(await availableOnMobile())
  const reference = await editor(imagePath)
  assert.deepEqual(JSON.parse(reference.headers.get('x-image-adjustments')), updatedAdjustments)
  assert.deepEqual(Buffer.from(await reference.arrayBuffer()), image)

  const result = await editor('/ocr', 200, { method: 'POST', data: upload('templateId', id, 'adjusted') })
  assert.equal((await result.json()).fields.originalFolio, '40971')
  const adaptive = upload('templateId', id, 'adjusted')
  adaptive.append('mode', 'adaptive')
  const enhanced = await (await editor('/ocr', 200, { method: 'POST', data: adaptive })).json()
  assert.equal(enhanced.fields.folio, '20458')
  assert.equal(enhanced.fields.total, '9.990')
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
  await admin(path, 204, { method: 'PATCH', data: { active: false } })
  assert.equal(await availableOnMobile(), false)
  await admin(path, 204, { method: 'DELETE' })
  await admin(imagePath, 404)
  await editor('/ocr', 404, { method: 'POST', data: upload('templateId', id, 'adjusted') })
  assert.equal(await hasTemplate(admin), false)
})

test('un editor guarda y exporta una evidencia y el administrador puede eliminarla', async () => {
  const fidelityTeam = (await (await admin('/teams')).json()).find(team => team.name === 'Fidelidad')
  await admin('/functional-labs', 201, { method: 'POST', data: {
    project: 'Pruebas funcionales', cycle: 'Regresión', teamId: fidelityTeam.id
  } })
  const document = {
    name: 'Nota funcional', type: 'Nota de crédito', folio: '20458', originalFolio: '40971',
    project: 'Pruebas funcionales', cycle: 'Regresión', caseId: 'TC-0123', variant: 'P04-A',
    result: 'Aprobado', status: 'Confirmada'
  }
  const evidenceUpload = upload('data', JSON.stringify(document), 'original')
  const pdf = Buffer.from('%PDF-1.7\n evidencia PDF de prueba\n%%EOF')
  evidenceUpload.append('attachment', new Blob([pdf], { type: 'application/pdf' }), 'respaldo.pdf')
  const response = await editor('/evidences', 201, { method: 'POST', data: evidenceUpload })
  const { id } = await response.json()
  const path = '/evidences/' + id
  const detail = await (await editor(path)).json()
  assert.deepEqual([detail.attachment.fileName, detail.attachment.mimeType, detail.attachment.size],
    ['respaldo.pdf', 'application/pdf', pdf.length])
  const attachment = await editor(path + '/attachment')
  assert.match(attachment.headers.get('content-disposition'), /attachment;.*respaldo\.pdf/)
  assert.deepEqual(Buffer.from(await attachment.arrayBuffer()), pdf)
  await client()(path + '/attachment', 401)
  const word = await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph('Documento de evidencia')] }] }))
  const replaceAttachment = new FormData()
  replaceAttachment.append('data', JSON.stringify(detail))
  replaceAttachment.append('attachment', new Blob([word]), 'respaldo.docx')
  await editor(path, 200, { method: 'PUT', data: replaceAttachment })
  const wordDetails = await (await editor(path)).json()
  assert.equal(wordDetails.attachment.fileName, 'respaldo.docx')
  assert.deepEqual(Buffer.from(await (await editor(path + '/attachment')).arrayBuffer()), Buffer.from(word))
  const invalidAttachment = upload('data', JSON.stringify(document), 'original')
  invalidAttachment.append('attachment', new Blob([pdf]), 'malicioso.docm')
  await editor('/evidences', 400, { method: 'POST', data: invalidAttachment })
  const documentOnly = new FormData()
  documentOnly.append('data', JSON.stringify({ ...document, caseId: 'TC-PDF-ONLY', name: 'Evidencia solo PDF' }))
  documentOnly.append('attachment', new Blob([pdf], { type: 'application/pdf' }), 'solo-documento.pdf')
  const { id: documentOnlyId } = await (await editor('/evidences', 201, { method: 'POST', data: documentOnly })).json()
  const documentOnlyPath = '/evidences/' + documentOnlyId
  const documentOnlyDetails = await (await viewer(documentOnlyPath)).json()
  assert.equal(documentOnlyDetails.hasImage, false)
  assert.equal(documentOnlyDetails.attachment.fileName, 'solo-documento.pdf')
  await viewer(documentOnlyPath + '/image/original', 404)
  assert.deepEqual(Buffer.from(await (await viewer(documentOnlyPath + '/attachment')).arrayBuffer()), pdf)
  for (const q of ['TC-0123', 'p04-a', 'nota funcional', '20458']) {
    const results = await (await editor('/evidences?' + new URLSearchParams({ q }))).json()
    assert.ok(results.items.some(item => item.id === id), 'La búsqueda no encontró la evidencia por: ' + q)
  }
  const listedWithAttachment = await (await editor('/evidences?' + new URLSearchParams({ q: 'nota funcional' }))).json()
  assert.equal(listedWithAttachment.items.find(item => item.id === id)?.attachment?.fileName, 'respaldo.docx')
  const advanced = await (await editor('/evidences?' + new URLSearchParams({ name: 'nota', folio: '20458' }))).json()
  assert.ok(advanced.items.some(item => item.id === id), 'Los filtros avanzados por nombre y folio no encontraron la evidencia')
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
  await admin(documentOnlyPath, 204, { method: 'DELETE' })
  await editor(path, 404)
  await editor(path + '/attachment', 404)
  const audit = await (await admin('/audit')).json()
  assert.ok(audit.items.some(entry => entry.action === 'evidence.delete' && entry.entity === id))
  assert.ok(audit.items.some(entry => entry.action === 'evidence.create.image_file' && entry.entity === id))
  assert.ok(audit.metrics.totalBytes > 0)
  assert.ok(audit.metrics.tables.some(table => table.name === 'qa_evidence'))
  assert.ok(audit.metrics.tables.some(table => table.name === 'qa_evidence_attachments'))
})

test('la matriz se vincula a evidencias y el dashboard agrupa cada ejecución', async () => {
  const lab = { project: 'Proyecto de matriz', cycle: 'Laboratorio POS', allureUrl: 'https://example.test/allure/',
    jiraProjectUrl: 'https://jira.example.test/projects/POS' }
  const matrixCase = { caseId: 'TC-001', name: 'Venta', steps: 'Pagar', expected: 'Boleta emitida',
    businessFunction: 'Acumulación de puntos', emailTemplate: 'Confirmación de compra', channel: 'POS' }
  await viewer('/functional-labs', 403, { method: 'POST', data: lab })
  await editor('/functional-labs', 400, { method: 'POST', data: { ...lab, allureUrl: 'javascript:alert(1)' } })
  await editor('/functional-labs', 400, { method: 'POST', data: { ...lab, jiraProjectUrl: 'http://jira.example.test/projects/POS' } })
  const { id } = await (await editor('/functional-labs', 201, { method: 'POST', data: lab })).json()
  const path = '/functional-labs/' + id
  const projectQuery = '/dashboard?' + new URLSearchParams({ project: lab.project })
  assert.equal((await (await viewer(projectQuery)).json()).totalCases, 0)
  const progress = async () => {
    const labs = await (await viewer('/functional-labs')).json()
    const row = labs.find(lab => lab.id === id)
    return [row.caseCount, row.approvedCount, row.failedCount, row.blockedCount, row.pendingCount].map(Number)
  }
  assert.deepEqual(await progress(), [0, 0, 0, 0, 0])
  await editor('/functional-labs', 409, { method: 'POST', data: lab })
  await editor(path, 200, { method: 'PUT', data: { ...lab, cycle: 'Laboratorio renombrado' } })
  await editor(path, 200, { method: 'PUT', data: lab })
  const { id: caseId } = await (await editor(path + '/cases', 201, {
    method: 'POST', data: { ...matrixCase, jiraTicketUrl: 'https://attacker.example/browse/FAKE-1' }
  })).json()
  const createdCase = (await (await viewer(path)).json()).cases[0]
  assert.deepEqual([createdCase.businessFunction, createdCase.emailTemplate, createdCase.channel],
    ['Acumulación de puntos', 'Confirmación de compra', 'POS'])
  assert.equal(createdCase.jiraTicketUrl, null, 'La URL de Jira no se debe aceptar desde el formulario del caso')
  assert.deepEqual(await progress(), [1, 0, 0, 0, 1])
  await editor(path + '/cases', 409, { method: 'POST', data: matrixCase })
  const updatedTicket = 'https://jira.example.test/browse/POS-2'
  await editor(path + '/cases/' + caseId, 200, {
    method: 'PUT', data: { ...matrixCase, name: 'Venta aprobada', jiraTicketUrl: updatedTicket }
  })
  const editedCase = (await (await viewer(path)).json()).cases[0]
  assert.deepEqual([editedCase.businessFunction, editedCase.emailTemplate, editedCase.channel],
    ['Acumulación de puntos', 'Confirmación de compra', 'POS'])
  for (const [variant, result, status] of [
    ['', 'Aprobado', 'Confirmada'], ['', 'Fallido', 'Pendiente'], ['Otra', 'Aprobado', 'Confirmada']
  ]) {
    const document = { ...lab, caseId: matrixCase.caseId, name: 'Evidencia de matriz',
      type: result === 'Fallido' ? 'transaction amount view' : 'Loyalty members view',
      memberid: 'FIDO434234234334', variant, date: '2026-05-03', result, status }
    await editor('/evidences', 201, { method: 'POST', data: upload('data', JSON.stringify(document), 'original') })
    assert.deepEqual(await progress(), result === 'Aprobado' && !variant ? [1, 1, 0, 0, 0] : [1, 0, 1, 0, 0])
  }
  const detail = await (await viewer(path)).json()
  assert.equal(detail.allureUrl, lab.allureUrl)
  assert.equal(detail.jiraProjectUrl, lab.jiraProjectUrl)
  assert.equal(detail.cases[0].jiraTicketUrl, null, 'La URL de Jira solo se actualiza desde la integración')
  assert.equal(detail.cases[0].name, 'Venta aprobada')
  assert.equal(Number(detail.cases[0].evidenceCount), 2)
  assert.equal(detail.cases[0].outcome, 'Fallido')
  const filter = new URLSearchParams({ project: lab.project, from: '2026-05-03', to: '2026-05-03' })
  const dashboard = await (await viewer('/dashboard?' + filter)).json()
  assert.equal(dashboard.totalCases, 2)
  assert.equal(dashboard.plannedCases, 1)
  assert.equal(dashboard.evidenceCount, 3)
  assert.equal(dashboard.total, 2)
  assert.equal(dashboard.cases, 2)
  assert.equal(dashboard.inReview, 1)
  assert.equal(Object.hasOwn(dashboard.resultCounts, 'Mixto'), false)
  const linked = dashboard.items.find(item => !item.variant)
  assert.equal(linked.projectId, detail.projectId)
  assert.equal(linked.matrixCaseId, caseId)
  assert.equal(linked.executionResult, 'Mixto')
  const evidenceList = await (await viewer('/evidences?' + new URLSearchParams({
    project: lab.project, cycle: lab.cycle, caseId: matrixCase.caseId, noVariant: '1', q: 'fido434234234334'
  }))).json()
  assert.equal(evidenceList.total, 2)
  assert.ok(evidenceList.items.every(item => item.executionId === linked.executionId))
  const changed = evidenceList.items.find(item => item.result === 'Fallido')
  assert.equal(changed.type, 'transaction amount view')
  assert.equal(changed.memberid, 'FIDO434234234334')
  const revision = new FormData()
  revision.append('data', JSON.stringify({ ...changed, result: 'Aprobado' }))
  await editor('/evidences/' + changed.id, 200, { method: 'PUT', data: revision })
  assert.deepEqual(await progress(), [1, 0, 0, 0, 1])
  assert.equal((await (await viewer(path)).json()).cases[0].outcome, 'Pendiente')
  const updated = await (await viewer('/evidences/' + changed.id)).json()
  const confirmation = new FormData()
  confirmation.append('data', JSON.stringify({ ...updated, status: 'Confirmada' }))
  await editor('/evidences/' + changed.id, 200, { method: 'PUT', data: confirmation })
  assert.deepEqual(await progress(), [1, 1, 0, 0, 0])
  assert.equal((await (await viewer(path)).json()).cases[0].outcome, 'Aprobado')
  const refreshed = await (await viewer('/dashboard?' + filter)).json()
  assert.equal(refreshed.items.find(item => item.executionId === linked.executionId).executionResult, 'Aprobado')
  const emptyPeriod = await (await viewer('/dashboard?' + new URLSearchParams({
    project: lab.project, from: '2026-05-04'
  }))).json()
  assert.equal(emptyPeriod.totalCases, 1)
  assert.equal(emptyPeriod.total, 0)
  await editor(path + '/cases', 201, { method: 'POST', data: { ...matrixCase, caseId: 'TC-003' } })
  const combined = await (await viewer('/dashboard?' + filter)).json()
  assert.equal(combined.totalCases, 3)
  assert.equal(combined.cases, 2)
  await editor(path, 200, { method: 'PUT', data: { ...lab, cycle: 'Ciclo con evidencias' } })
  assert.equal(Number((await (await viewer(path)).json()).cases[0].evidenceCount), 2)
  await editor(path + '/cases/' + caseId, 409, { method: 'PUT', data: { ...matrixCase, caseId: 'TC-002' } })
  await editor(path, 200, { method: 'PUT', data: { ...lab, cycle: 'Ciclo con evidencias', jiraProjectUrl: '' } })
  await editor(path + '/cases/' + caseId, 200, { method: 'PUT', data: { ...matrixCase, jiraTicketUrl: '' } })
  const cleared = await (await viewer(path)).json()
  assert.equal(cleared.jiraProjectUrl, null)
  assert.equal(cleared.cases[0].jiraTicketUrl, null)
  await viewer(path + '/cases/' + caseId, 403, { method: 'DELETE' })
  await editor(path + '/cases/' + caseId, 204, { method: 'DELETE' })
  await editor(path + '/cases', 201, { method: 'POST', data: matrixCase })
  await viewer(path, 403, { method: 'DELETE' })
  await editor(path, 204, { method: 'DELETE' })
  await viewer(path, 404)
  assert.equal((await (await viewer('/evidences/' + evidenceList.items[0].id)).json()).caseId, matrixCase.caseId)
  const preserved = await (await viewer('/dashboard?' + filter)).json()
  assert.equal(preserved.totalCases, 2)
  assert.equal(preserved.items.find(item => item.executionId === linked.executionId).matrixCaseId, null)
})

test('el estado de la matriz se actualiza al cambiar evidencia entre pendiente, bloqueada, fallida y aprobada', async () => {
  const project = 'Estados de matriz ' + randomUUID()
  const cycle = 'Laboratorio estados'
  const { id: labId } = await (await editor('/functional-labs', 201, {
    method: 'POST', data: { project, cycle }
  })).json()
  const labPath = '/functional-labs/' + labId
  const testCase = { caseId: 'TC-STATUS', name: 'Estado dinámico', steps: '', expected: '' }
  const { id: caseId } = await (await editor(labPath + '/cases', 201, {
    method: 'POST', data: testCase
  })).json()
  const evidence = { project, cycle, caseId: testCase.caseId, name: testCase.name,
    type: 'Otro', execution: '1', date: '2026-12-14', result: 'Pendiente', status: 'Pendiente', matrixCaseId: caseId }
  const { id: evidenceId } = await (await editor('/evidences', 201, {
    method: 'POST', data: upload('data', JSON.stringify(evidence), 'original')
  })).json()
  const caseOutcome = async () => (await (await viewer(labPath)).json()).cases[0].outcome
  const labProgress = async () => {
    const labs = await (await viewer('/functional-labs')).json()
    const row = labs.find(item => item.id === labId)
    return [row.approvedCount, row.failedCount, row.blockedCount, row.pendingCount].map(Number)
  }
  assert.equal(await caseOutcome(), 'Pendiente')
  assert.deepEqual(await labProgress(), [0, 0, 0, 1])

  const changeEvidence = async changes => {
    const current = await (await editor('/evidences/' + evidenceId)).json()
    const body = new FormData()
    body.append('data', JSON.stringify({ ...current, ...changes }))
    await editor('/evidences/' + evidenceId, 200, { method: 'PUT', data: body })
  }
  await changeEvidence({ result: 'Bloqueado' })
  assert.equal(await caseOutcome(), 'Bloqueado')
  assert.deepEqual(await labProgress(), [0, 0, 1, 0])
  await changeEvidence({ result: 'Fallido' })
  assert.equal(await caseOutcome(), 'Fallido')
  assert.deepEqual(await labProgress(), [0, 1, 0, 0])
  await changeEvidence({ result: 'Aprobado', status: 'Pendiente' })
  assert.equal(await caseOutcome(), 'Pendiente')
  assert.deepEqual(await labProgress(), [0, 0, 0, 1])
  await changeEvidence({ status: 'Confirmada' })
  assert.equal(await caseOutcome(), 'Aprobado')
  assert.deepEqual(await labProgress(), [1, 0, 0, 0])
})

test('editar la variante del caso cambia evidencias vinculadas y permite editar una variante individual', async () => {
  const project = 'Variantes ' + randomUUID()
  const cycle = 'Laboratorio de variantes'
  const { id: labId } = await (await editor('/functional-labs', 201, { method: 'POST', data: { project, cycle } })).json()
  const labPath = '/functional-labs/' + labId
  const baseCase = { caseId: 'TC-VAR-01', variant: 'P04-A', name: 'Compra variante', steps: 'Pagar', expected: 'Aprobada' }
  const { id: caseId } = await (await editor(labPath + '/cases', 201, { method: 'POST', data: baseCase })).json()
  await editor(labPath + '/cases', 201, { method: 'POST', data: { ...baseCase, variant: 'P04-B' } })

  const saveEvidence = async variant => {
    const data = { project, cycle, caseId: baseCase.caseId, variant, execution: '1', name: 'Evidencia variante',
      type: 'Boleta', result: 'Aprobado', status: 'Confirmada', matrixCaseId: caseId }
    const { id } = await (await editor('/evidences', 201, {
      method: 'POST', data: upload('data', JSON.stringify(data), 'original')
    })).json()
    return id
  }
  const evidenceIds = await Promise.all(['P04-A', '', 'LEGACY'].map(saveEvidence))
  const casePath = labPath + '/cases/' + caseId
  await editor(casePath, 409, { method: 'PUT', data: { ...baseCase, variant: 'P04-B' } })
  const unchanged = await Promise.all(evidenceIds.map(async id => (await (await editor('/evidences/' + id)).json()).variant))
  assert.deepEqual(unchanged, ['P04-A', '', 'LEGACY'], 'un conflicto de variante no debe modificar evidencias')

  await editor(casePath, 200, { method: 'PUT', data: { ...baseCase, variant: 'P04-C' } })
  const caseDetails = await (await editor(labPath)).json()
  assert.equal(caseDetails.cases.find(item => item.id === caseId).variant, 'P04-C')
  const afterCaseEdit = await Promise.all(evidenceIds.map(async id => (await (await editor('/evidences/' + id)).json())))
  assert.ok(afterCaseEdit.every(item => item.variant === 'P04-C'), 'la variante del caso debe propagarse a sus evidencias')
  assert.ok(afterCaseEdit.every(item => item.matrixCaseId === caseId))
  assert.equal(new Set(afterCaseEdit.map(item => item.executionId)).size, 1,
    'las ejecuciones con el mismo código se consolidan después de cambiar la variante')

  const edited = afterCaseEdit[0]
  const payload = new FormData()
  payload.append('data', JSON.stringify({ ...edited, variant: '' }))
  await editor('/evidences/' + edited.id, 200, { method: 'PUT', data: payload })
  const noVariant = await (await editor('/evidences/' + edited.id)).json()
  assert.equal(noVariant.variant, '')
  const reassign = new FormData()
  reassign.append('data', JSON.stringify({ ...noVariant, variant: 'P04-D' }))
  await editor('/evidences/' + edited.id, 200, { method: 'PUT', data: reassign })
  const reassigned = await (await editor('/evidences/' + edited.id)).json()
  assert.equal(reassigned.variant, 'P04-D')
  assert.equal(reassigned.matrixCaseId, caseId)
  const otherEvidence = await (await editor('/evidences/' + evidenceIds[1])).json()
  assert.equal(otherEvidence.variant, 'P04-C', 'editar una evidencia no debe cambiar las demás')
})

test('Jira crea, asigna y vincula una sola tarea usando la URL de cada laboratorio', async () => {
  await fetch(jiraMockOrigin + '/__reset', { method: 'POST' })
  const projectUrl = 'https://jira.example.test/jira/software/c/projects/QA/boards/10970/backlog'
  const labData = { project: 'Laboratorios Jira', cycle: 'Regresión A', jiraProjectUrl: projectUrl }
  const { id: labId } = await (await editor('/functional-labs', 201, { method: 'POST', data: labData })).json()
  const { id: secondLabId } = await (await editor('/functional-labs', 201, {
    method: 'POST', data: { ...labData, cycle: 'Regresión B' }
  })).json()
  assert.equal((await (await viewer('/functional-labs/' + secondLabId)).json()).jiraProjectUrl, projectUrl,
    'Dos laboratorios pueden apuntar a la misma URL de Jira')

  const labPath = '/functional-labs/' + labId
  const { id: caseId } = await (await editor(labPath + '/cases', 201, { method: 'POST', data: {
    caseId: 'TC-JIRA-1', variant: 'P04-A', name: 'Compra desde EviTest', steps: 'Completar compra', expected: 'Compra registrada',
    jiraTicketUrl: 'https://attacker.example/browse/FAKE-2'
  } })).json()
  const beforeSend = (await (await viewer(labPath)).json()).cases[0]
  assert.equal(beforeSend.jiraTicketUrl, null)

  const sentResponse = await editor(labPath + '/cases/' + caseId + '/jira', 200, { method: 'POST', data: {} })
  const sent = await sentResponse.json()
  assert.equal(sent.status, 'sent')
  assert.equal(sent.jiraStatus, null)
  assert.equal(sent.issueKey, 'QA-1001')
  assert.equal(sent.url, 'https://jira.example.test/browse/QA-1001')

  const state = await (await fetch(jiraMockOrigin + '/__state')).json()
  assert.equal(state.createCount, 1)
  assert.equal(state.projectReads, 1, 'El proyecto se valida antes de la búsqueda/creación')
  assert.equal(state.issues[0].fields.project.key, 'QA')
  assert.match(state.issues[0].fields.summary, /TC-JIRA-1 · P04-A — Compra desde EviTest/)
  assert.deepEqual(state.issues[0].fields.assignee, { accountId: 'jira-self-account' })
  assert.ok(state.issues[0].fields.labels.includes('evitest-case-' + caseId.replaceAll('-', '')))
  assert.equal(state.issues[0].status, 'Abierto', 'Un caso pendiente no debe pasar a Realizado')
  assert.equal(state.transitionCount, 0)

  const sentCase = (await (await viewer(labPath)).json()).cases[0]
  assert.equal(sentCase.jiraTicketUrl, sent.url)
  assert.equal(sentCase.jiraSyncStatus, 'sent')
  const repeated = await (await editor(labPath + '/cases/' + caseId + '/jira', 200, { method: 'POST', data: {} })).json()
  assert.equal(repeated.issueKey, sent.issueKey)
  assert.equal((await (await fetch(jiraMockOrigin + '/__state')).json()).createCount, 1,
    'Reintentar una tarea creada no debe duplicarla')

  const unconfigured = { project: 'Laboratorio sin destino Jira', cycle: 'Sin Jira' }
  const { id: noJiraLabId } = await (await editor('/functional-labs', 201, { method: 'POST', data: unconfigured })).json()
  const { id: noJiraCaseId } = await (await editor('/functional-labs/' + noJiraLabId + '/cases', 201, {
    method: 'POST', data: { caseId: 'TC-NO-JIRA', name: 'Sin destino' }
  })).json()
  const missingUrl = await (await editor('/functional-labs/' + noJiraLabId + '/cases/' + noJiraCaseId + '/jira', 400,
    { method: 'POST', data: {} })).json()
  assert.match(missingUrl.error, /Configura la URL del proyecto o tablero Jira/)

  const invalidUrlLab = { project: 'Laboratorio URL Jira inválida', cycle: 'Sin clave',
    jiraProjectUrl: 'https://jira.example.test/secure/Dashboard.jspa' }
  const { id: invalidUrlLabId } = await (await editor('/functional-labs', 201, {
    method: 'POST', data: invalidUrlLab
  })).json()
  const { id: invalidUrlCaseId } = await (await editor('/functional-labs/' + invalidUrlLabId + '/cases', 201, {
    method: 'POST', data: { caseId: 'TC-BAD-URL', name: 'URL sin proyecto' }
  })).json()
  const noProjectKey = await (await editor('/functional-labs/' + invalidUrlLabId + '/cases/' + invalidUrlCaseId + '/jira', 400,
    { method: 'POST', data: {} })).json()
  assert.match(noProjectKey.error, /No se encontró la clave del proyecto Jira/)

  const missingProjectLab = { project: 'Laboratorio proyecto inexistente', cycle: 'Proyecto missing',
    jiraProjectUrl: 'https://jira.example.test/jira/software/projects/MISSING/boards/10970' }
  const { id: missingProjectLabId } = await (await editor('/functional-labs', 201, {
    method: 'POST', data: missingProjectLab
  })).json()
  const { id: missingProjectCaseId } = await (await editor('/functional-labs/' + missingProjectLabId + '/cases', 201, {
    method: 'POST', data: { caseId: 'TC-MISSING', name: 'Proyecto inexistente' }
  })).json()
  const missingProject = await (await editor('/functional-labs/' + missingProjectLabId + '/cases/' + missingProjectCaseId + '/jira', 502,
    { method: 'POST', data: {} })).json()
  assert.match(missingProject.error, /No se encontró el proyecto Jira “MISSING”/)
  assert.equal((await (await fetch(jiraMockOrigin + '/__state')).json()).createCount, 1,
    'No se crea tarea si Jira no encuentra el proyecto del laboratorio')
})

test('Jira crea casos aprobados como Realizado y actualiza el mismo ticket con evidencias nuevas', async () => {
  await fetch(jiraMockOrigin + '/__reset', { method: 'POST' })
  const project = 'Casos aprobados Jira ' + randomUUID()
  const cycle = 'Regresión Jira ' + randomUUID()
  const projectUrl = 'https://jira.example.test/projects/QA'
  const { id: labId } = await (await editor('/functional-labs', 201, { method: 'POST', data: {
    project, cycle, jiraProjectUrl: projectUrl
  } })).json()
  const labPath = '/functional-labs/' + labId
  const { id: caseId } = await (await editor(labPath + '/cases', 201, { method: 'POST', data: {
    caseId: 'TC-JIRA-APP', variant: 'S01', name: 'Ingreso aprobado', expected: 'Ingreso correcto'
  } })).json()

  async function addApprovedEvidence(name) {
    const body = upload('data', JSON.stringify({ name, type: 'Otro', execution: '1', project, cycle,
      caseId: 'TC-JIRA-APP', variant: 'S01', result: 'Aprobado', status: 'Confirmada' }), 'images')
    const { ids } = await (await editor(labPath + '/cases/' + caseId + '/evidences', 201,
      { method: 'POST', data: body })).json()
    return ids[0]
  }

  const initialEvidenceIds = [await addApprovedEvidence('Captura uno'), await addApprovedEvidence('Captura dos')]
  const approved = (await (await viewer(labPath)).json()).cases[0]
  assert.equal(approved.outcome, 'Aprobado')
  assert.equal(Number(approved.jiraPendingEvidenceCount), 2)

  const sent = await (await editor(labPath + '/cases/' + caseId + '/jira', 200,
    { method: 'POST', data: {} })).json()
  assert.equal(sent.status, 'sent')
  assert.equal(sent.jiraStatus, 'Realizado')
  assert.equal(sent.evidenceCount, 2)
  const afterCreate = await (await fetch(jiraMockOrigin + '/__state')).json()
  assert.equal(afterCreate.createCount, 1)
  assert.equal(afterCreate.transitionCount, 1)
  assert.equal(afterCreate.issues[0].status, 'Realizado')
  assert.match(afterCreate.issues[0].fields.summary, /TC-JIRA-APP · S01 — Ingreso aprobado/)
  assert.equal(afterCreate.issues[0].attachments.length, initialEvidenceIds.length,
    'Al crear la tarea se deben adjuntar todas las evidencias existentes')
  const linked = (await (await viewer(labPath)).json()).cases[0]
  assert.equal(linked.jiraStatus, 'Realizado')

  await addApprovedEvidence('Captura nueva')
  const pendingUpdate = (await (await viewer(labPath)).json()).cases[0]
  assert.equal(Number(pendingUpdate.jiraPendingEvidenceCount), 1)
  const updated = await (await editor(labPath + '/cases/' + caseId + '/jira', 200,
    { method: 'POST', data: {} })).json()
  assert.equal(updated.action, 'updated')
  assert.equal(updated.evidenceCount, 1)
  assert.equal(updated.jiraStatus, 'Realizado')
  const afterUpdate = await (await fetch(jiraMockOrigin + '/__state')).json()
  assert.equal(afterUpdate.createCount, 1, 'Actualizar evidencias debe conservar el mismo ticket Jira')
  assert.equal(afterUpdate.transitionCount, 1, 'No debe repetir la transición de un ticket ya realizado')
  assert.equal(afterUpdate.issues[0].attachments.length, 3,
    'La actualización debe adjuntar la evidencia nueva sin duplicar las anteriores')
  assert.match(afterUpdate.issues[0].fields.description.content.at(-1).content[1].text,
    new RegExp(caseId))
})

test('renombrar proyecto y laboratorio conserva sus IDs, evidencias y métricas filtradas', async () => {
  const project = 'QA nombres estables'
  const name = 'QA nombres actualizados'
  const lab = { project, cycle: 'Caja 1' }
  const { id: labId } = await (await editor('/functional-labs', 201, { method: 'POST', data: lab })).json()
  const { id: otherLab } = await (await editor('/functional-labs', 201, {
    method: 'POST', data: { project, cycle: 'Caja 2' }
  })).json()
  const { id: foreignLab } = await (await editor('/functional-labs', 201, {
    method: 'POST', data: { project: 'QA proyecto distinto', cycle: lab.cycle }
  })).json()
  const casePath = '/functional-labs/' + labId
  const { projectId } = await (await viewer(casePath)).json()
  const { id: matrixCaseId } = await (await editor(casePath + '/cases', 201, {
    method: 'POST', data: { caseId: 'TC-REN', name: 'Caso estable' }
  })).json()
  const capture = { ...lab, caseId: 'TC-REN', name: 'Evidencia estable', type: 'Boleta', result: 'Aprobado', status: 'Confirmada' }
  const save = async fields => (await editor('/evidences', 201, {
    method: 'POST', data: upload('data', JSON.stringify({ ...capture, ...fields }), 'original')
  })).json()
  const { id } = await save({})
  await save({ cycle: 'Caja 2' })
  await save({ cycle: 'Fuera de matriz' })
  const before = await (await viewer('/evidences/' + id)).json()
  const readDashboard = async filters => (await viewer('/dashboard?' + new URLSearchParams(filters))).json()
  const scope = { projectId, labId }
  const originalImage = Buffer.from(await (await viewer('/evidences/' + id + '/image/original')).arrayBuffer())
  await editor(casePath, 409, { method: 'PUT', data: { cycle: 'Caja 2' } })
  assert.equal((await (await viewer(casePath)).json()).cycle, lab.cycle)
  await viewer('/projects/' + projectId, 403, { method: 'PUT', data: { name } })
  await editor('/projects/' + projectId, 409, { method: 'PUT', data: { name: 'QA proyecto distinto' } })
  assert.equal((await (await viewer(casePath)).json()).project, project)
  await editor(casePath, 200, { method: 'PUT', data: { cycle: 'Caja renombrada' } })
  await editor('/projects/' + projectId, 200, { method: 'PUT', data: { name } })
  const after = await (await viewer('/evidences/' + id)).json()
  assert.equal(after.executionId, before.executionId)
  assert.equal(after.matrixCaseId, matrixCaseId)
  assert.equal(after.project, name)
  assert.equal(after.cycle, 'Caja renombrada')
  assert.equal(after.revision, before.revision + 2)
  assert.deepEqual(Buffer.from(await (await viewer('/evidences/' + id + '/image/original')).arrayBuffer()), originalImage)
  const stale = new FormData()
  stale.append('data', JSON.stringify(before))
  await editor('/evidences/' + id, 409, { method: 'PUT', data: stale })
  const { id: afterRenameId } = await save({ matrixCaseId })
  assert.equal((await (await viewer('/evidences/' + afterRenameId)).json()).executionId, before.executionId)
  const filtered = await readDashboard(scope)
  assert.deepEqual([filtered.plannedCases, filtered.evidenceCount, filtered.total, filtered.resultCounts.Aprobado], [1, 2, 1, 1])
  assert.equal((await readDashboard({ projectId, labId: otherLab })).evidenceCount, 1)
  assert.equal((await readDashboard({ projectId, labId: foreignLab })).totalCases, 0)
  assert.equal((await readDashboard({ projectId })).evidenceCount, 4)
  assert.equal((await readDashboard({ project: name })).evidenceCount, 4)
  assert.equal((await readDashboard({ project })).evidenceCount, 0)
  const detail = await (await viewer(casePath)).json()
  assert.deepEqual([detail.id, detail.projectId, detail.cases[0].id, Number(detail.cases[0].evidenceCount), detail.cases[0].outcome],
    [labId, projectId, matrixCaseId, 2, 'Aprobado'])
  const byId = await (await viewer('/evidences?' + new URLSearchParams({ labId, matrixCaseId }))).json()
  assert.deepEqual(new Set(byId.items.map(item => item.id)), new Set([id, afterRenameId]))
  await editor(casePath, 409, { method: 'PUT', data: { cycle: 'Fuera de matriz' } })
  assert.equal((await (await viewer(casePath)).json()).cycle, 'Caja renombrada')
  assert.equal((await (await viewer('/evidences/' + id)).json()).executionId, before.executionId)
  const mobilePayload = { ...capture, matrixCaseId, captureId: randomUUID() }
  const mobile = status => viewer('/mobile/evidences', status, {
    method: 'POST', data: upload('data', JSON.stringify(mobilePayload), 'images')
  }).then(response => response.json())
  const { ids } = await mobile(201)
  assert.deepEqual((await mobile(200)).ids, ids)
  const mobileEvidence = await (await viewer('/evidences/' + ids[0])).json()
  assert.deepEqual([mobileEvidence.project, mobileEvidence.cycle, mobileEvidence.matrixCaseId],
    [name, 'Caja renombrada', matrixCaseId])
  assert.equal((await (await viewer(casePath)).json()).cases[0].outcome, 'Pendiente')
  for (const target of [labId, otherLab, foreignLab]) await editor('/functional-labs/' + target, 204, { method: 'DELETE' })
})

test('un caso registra todas las imágenes del lote o ninguna', async () => {
  const lab = { project: 'Proyecto de carga múltiple', cycle: 'Laboratorio de imágenes' }
  const { id } = await (await editor('/functional-labs', 201, { method: 'POST', data: lab })).json()
  const path = '/functional-labs/' + id
  const { id: caseId } = await (await editor(path + '/cases', 201, { method: 'POST', data: {
    caseId: 'IMG-1', variant: 'PV', name: 'Compra con evidencia'
  } })).json()
  const uploadPath = path + '/cases/' + caseId + '/evidences'
  function batch(sources) {
    const form = new FormData()
    form.append('data', JSON.stringify({ name: 'Compra registrada', type: 'Otro', execution: '2',
      result: 'Aprobado', status: 'Pendiente', project: 'Otro proyecto', caseId: 'Otro caso' }))
    for (const source of sources) form.append('images', new Blob([source], { type: 'image/png' }), 'captura.png')
    return form
  }
  await viewer(uploadPath, 403, { method: 'POST', data: batch([image]) })
  await editor(uploadPath, 400, { method: 'POST', data: batch([image, 'imagen inválida']) })
  await editor(uploadPath, 400, { method: 'POST', data: batch(Array(6).fill(image)) })
  assert.equal(Number((await (await viewer(path)).json()).cases[0].evidenceCount), 0)
  const { ids } = await (await editor(uploadPath, 201, { method: 'POST', data: batch([image, image]) })).json()
  assert.equal(ids.length, 2)
  assert.equal(new Set(ids).size, 2)
  for (const [index, evidenceId] of ids.entries()) {
    const entry = await (await viewer('/evidences/' + evidenceId)).json()
    assert.equal(entry.name, 'Compra registrada (' + (index + 1) + '/2)')
    assert.equal(entry.project, lab.project)
    assert.equal(entry.cycle, lab.cycle)
    assert.equal(entry.caseId, 'IMG-1')
    assert.equal(entry.variant, 'PV')
    assert.equal(entry.execution, '2')
    assert.equal(entry.status, 'Pendiente')
    const original = await viewer('/evidences/' + evidenceId + '/image/original')
    assert.deepEqual(Buffer.from(await original.arrayBuffer()), image)
  }
  assert.equal(Number((await (await viewer(path)).json()).cases[0].evidenceCount), 2)
  await editor(path, 204, { method: 'DELETE' })
})

test('los tres roles pueden crear capturas móviles idempotentes para revisión', async () => {
  const fields = { project: 'Proyecto móvil', cycle: 'Piloto iPhone', caseId: 'IOS-1', execution: '2',
    name: 'Compra', type: 'Boleta', result: 'Aprobado', status: 'Confirmada' }
  function capture(id, name = fields.name) {
    const body = upload('data', JSON.stringify({ ...fields, name, captureId: id }), 'images')
    body.append('images', new Blob([image], { type: 'image/png' }), 'segunda.png')
    return body
  }
  const path = '/mobile/evidences'
  const capturedIds = []
  await client()(path, 401, { method: 'POST', data: capture(randomUUID()) })
  await viewer(path, 400, { method: 'POST', data: capture('inválido') })
  await viewer('/evidences', 403, { method: 'POST', data: capture(randomUUID()) })
  const captureId = randomUUID()
  await viewer(path, 400, { method: 'POST', data: capture(captureId) })
  const labPath = await createCaptureLab(fields)
  await viewer(labPath + '/cases', 403, { method: 'POST', data: { caseId: 'IOS-2', name: 'Sin permisos' } })
  for (const account of [viewer, editor, admin]) {
    const { ids } = await (await account(path, 201, { method: 'POST', data: capture(captureId),
      headers: { 'X-EviTest-Client': 'ios' } })).json()
    capturedIds.push(...ids)
    assert.equal(ids.length, 2)
    assert.deepEqual((await (await account(path, 200, { method: 'POST', data: capture(captureId) })).json()).ids, ids)
    await account(path, 409, { method: 'POST', data: capture(captureId, 'Otro nombre') })
    for (const id of ids) {
      const evidence = await (await account('/evidences/' + id)).json()
      assert.equal(evidence.result, 'Pendiente')
      assert.equal(evidence.status, 'Pendiente')
      assert.equal(evidence.execution, '2')
      assert.ok(evidence.matrixCaseId)
    }
  }
  const all = await (await viewer('/evidences?' + new URLSearchParams({ project: fields.project }))).json()
  assert.equal(all.total, 6)
  const audit = await (await admin('/audit')).json()
  assert.ok(audit.items.some(item => item.source === 'ios' && capturedIds.includes(item.entity)))
  await viewer('/evidences/' + all.items[0].id, 403, { method: 'DELETE' })
  await editor(labPath, 204, { method: 'DELETE' })
  assert.equal((await (await viewer(path, 200, { method: 'POST', data: capture(captureId) })).json()).ids.length, 2)
})

async function createCaptureLab({ project, cycle, caseId }) {
  const { id } = await (await editor('/functional-labs', 201, { method: 'POST', data: { project, cycle } })).json()
  const lab = '/functional-labs/' + id
  await editor(lab + '/cases', 201, { method: 'POST', data: { caseId, name: 'Caso de captura móvil' } })
  return lab
}

test('iOS guarda una foto filtrada junto con su original y permite reintentar el envío', async () => {
  await viewer('/online-count', 403)
  assert.ok((await (await admin('/online-count')).json()).onlineCount >= 1)
  const adjusted = await sharp(image).negate().jpeg().toBuffer()
  const captureId = randomUUID()
  const fields = { captureId, project: 'Fotos iOS', cycle: 'Filtros', caseId: 'IOS-FOTO', name: 'Foto en negativo', type: 'Boleta' }
  const labPath = await createCaptureLab(fields)
  function capture(filename, bytes = adjusted) {
    const body = upload('data', JSON.stringify(fields), 'images')
    body.append('adjusted', new Blob([bytes], { type: 'image/jpeg' }), filename)
    return body
  }
  const path = '/mobile/evidences'
  await viewer(path, 400, { method: 'POST', data: capture('2.jpg') })
  const { ids } = await (await viewer(path, 201, { method: 'POST', data: capture('1.jpg') })).json()
  assert.deepEqual((await (await viewer(path, 200, { method: 'POST', data: capture('1.jpg') })).json()).ids, ids)
  await viewer(path, 409, { method: 'POST', data: capture('1.jpg', image) })
  const originalResponse = await viewer('/evidences/' + ids[0] + '/image/original')
  assert.deepEqual(Buffer.from(await originalResponse.arrayBuffer()), image)
  const filteredResponse = await viewer('/evidences/' + ids[0] + '/image/adjusted')
  const preview = await sharp(Buffer.from(await filteredResponse.arrayBuffer()))
    .extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer()
  assert.ok(preview.every(channel => channel < 20))
  await editor(labPath, 204, { method: 'DELETE' })
})

test('web e iOS comparten el texto OCR y el Tipo 2 usa la vista previa corregida', async () => {
  const template = { name: 'Desde texto', type: 'Nota de crédito', active: true, regions: [
    { field: 'total', mode: 'text', before: '', after: '', previous: 'TOTAL A PAGAR:' }
  ] }
  const { id } = await (await admin('/ocr-templates', 201, { method: 'POST', data: template })).json()
  const listed = await (await editor('/ocr-templates')).json()
  assert.equal(listed.find(row => row.id === id).editorType, 'text')
  const preview = async (account, path, adaptive) => {
    const body = new FormData()
    body.append('adjusted', new Blob([image], { type: 'image/png' }), 'boleta.png')
    if (adaptive) body.append('mode', 'adaptive')
    return (await account(path, 200, { method: 'POST', data: body })).json()
  }
  const webPreview = await preview(editor, '/ocr', false)
  const mobilePreview = await preview(viewer, '/mobile/ocr-preview', false)
  assert.equal(mobilePreview.text, webPreview.text)
  assert.ok(mobilePreview.text.includes('9.990'))
  const adaptiveWeb = await preview(editor, '/ocr', true)
  const adaptiveMobile = await preview(viewer, '/mobile/ocr-preview', true)
  assert.equal(adaptiveMobile.text, adaptiveWeb.text)
  const web = await (await editor('/ocr', 200, {
    method: 'POST', data: upload('templateId', id, 'adjusted')
  })).json()
  assert.deepEqual(web.fields, { type: 'Nota de crédito', total: '9.990' })
  const mobile = await (await viewer('/mobile/ocr', 200, {
    method: 'POST', data: { templateId: id, text: mobilePreview.text.replace('9.990', '$12.490') }
  })).json()
  assert.deepEqual(mobile.fields, { type: 'Nota de crédito', total: '12.490' })
  await admin('/ocr-templates/' + id, 200, { method: 'PUT', data: { ...template, regions: [
    { field: 'total', mode: 'text', keywords: ['TOTAL A PAGAR', 'TOTAL'] },
    { field: 'date', mode: 'text', keywords: ['FECHA HORA'] }
  ] } })
  const keywordRead = await (await viewer('/mobile/ocr', 200, {
    method: 'POST', data: { templateId: id, text: 'FECHA. HORA\n03/12/26 :15:03\nSUB TOTAL $12.000\nTOTAL: $12.490', lines: [], crops: {} }
  })).json()
  assert.deepEqual(keywordRead.fields, { type: 'Nota de crédito', date: '2026-12-03', total: '12.490' })
  await admin('/ocr-templates', 400, { method: 'POST', data: { ...template,
    regions: [...template.regions, { field: 'folio', mode: 'label', label: 'Folio' }]
  } })
  await admin('/ocr-templates/' + id, 204, { method: 'DELETE' })
})

test('el Tipo 3 valida expresiones y aplica el mismo resultado al texto corregido de web e iOS', async () => {
  const template = { name: 'Voucher por expresión regular', type: 'Comprobante de pago', active: true, regions: [
    { field: 'total', mode: 'regex', pattern: String.raw`^TOTAL[ \t]*\$(?<valor>[\d.]+)` },
    { field: 'date', mode: 'regex', pattern: String.raw`^FECHA[ \t]*(\d{2}/\d{2}/\d{2})` },
    { field: 'time', mode: 'regex', pattern: String.raw`^HORA[ \t]*(\d{2}:\d{2})` }
  ] }
  await admin('/ocr-templates', 400, { method: 'POST', data: { ...template, regions: [
    { field: 'total', mode: 'regex', pattern: '(' }
  ] } })
  const { id } = await (await admin('/ocr-templates', 201, { method: 'POST', data: template })).json()
  const listed = await (await editor('/ocr-templates')).json()
  assert.equal(listed.find(row => row.id === id).editorType, 'regex')
  const text = 'SUBTOTAL $990\nTOTAL $12.490\nFECHA 03/12/26\nHORA 15:03'
  const expected = { type: 'Comprobante de pago', total: '12.490', date: '2026-12-03', time: '15:03' }
  for (const [account, path] of [[editor, '/ocr-text'], [viewer, '/mobile/ocr']]) {
    const result = await (await account(path, 200, { method: 'POST', data: { templateId: id, text } })).json()
    assert.deepEqual(result.fields, expected)
  }
  await editor('/ocr-text', 403, { method: 'POST', data: { draft: template, text } })
  const draft = await (await admin('/ocr-text', 200, { method: 'POST', data: { draft: template, text } })).json()
  assert.deepEqual(draft.fields, expected)
  await admin('/ocr-templates/' + id, 204, { method: 'DELETE' })
})

test('iOS aplica la plantilla activa al texto detectado y guarda campos distintos por foto', async () => {
  const active = { name: 'Plantilla lectura iOS', type: 'Boleta', active: true, regions: [
    { mode: 'label', field: 'folio', label: 'FOLIO' },
    { mode: 'crop', field: 'store', x: 0, y: 0, w: 0.4, h: 0.2 },
    { mode: 'position', field: 'total', aliases: ['TOTAL'], direction: 'right', zone: 'any' }
  ] }
  const { id } = await (await admin('/ocr-templates', 201, { method: 'POST', data: active })).json()
  const { id: inactive } = await (await admin('/ocr-templates', 201, {
    method: 'POST', data: { ...active, name: 'Plantilla sin activar', active: false }
  })).json()
  const templates = await (await viewer('/mobile/ocr-templates')).json()
  assert.ok(templates.some(template => template.id === id))
  assert.ok(!templates.some(template => template.id === inactive))
  const reading = { templateId: id, text: 'Folio: 20458\nTOTAL $9.990', crops: { store: 'Tienda QA' }, lines: [[
    { text: 'TOTAL', x: 200, y: 800, w: 950, h: 290, confidence: 99 },
    { text: '$9.990', x: 1250, y: 800, w: 820, h: 290, confidence: 98 }
  ]] }
  await viewer('/mobile/ocr', 404, { method: 'POST', data: { ...reading, templateId: inactive } })
  const mapped = await (await viewer('/mobile/ocr', 200, { method: 'POST', data: reading })).json()
  assert.deepEqual(mapped.fields, { type: 'Boleta', folio: '20458', store: 'Tienda QA', total: '9.990' })
  const captureId = randomUUID()
  const metadata = { captureId, project: 'OCR iOS', cycle: 'Plantilla', caseId: 'IOS-MAP', name: 'Evidencia OCR', type: 'Otro' }
  const labPath = await createCaptureLab(metadata)
  const documents = [mapped.fields, { type: 'Nota de crédito', folio: '20459' }]
  const send = async (expected, values) => {
    const body = upload('data', JSON.stringify({ ...metadata, documents: values }), 'images')
    body.append('images', new Blob([image], { type: 'image/png' }), 'segunda.png')
    return viewer('/mobile/evidences', expected, { method: 'POST', data: body })
  }
  await send(400, [{ result: 'Aprobado' }, {}])
  const { ids } = await (await send(201, documents)).json()
  assert.deepEqual((await (await send(200, documents)).json()).ids, ids)
  await send(409, [mapped.fields, { folio: '999' }])
  const first = await (await viewer('/evidences/' + ids[0])).json()
  const second = await (await viewer('/evidences/' + ids[1])).json()
  assert.deepEqual([first.folio, first.type, first.total, first.status], ['20458', 'Boleta', '9.990', 'Pendiente'])
  assert.deepEqual([second.folio, second.type, second.total, second.status], ['20459', 'Nota de crédito', '', 'Pendiente'])
  await editor(labPath, 204, { method: 'DELETE' })
  await admin('/ocr-templates/' + id, 204, { method: 'DELETE' })
  await admin('/ocr-templates/' + inactive, 204, { method: 'DELETE' })
})

test('las pruebas no funcionales y de seguridad ofrecen una vista HTML aislada', async () => {
  const security = '/test-records/security'
  const nonFunctional = '/test-records/non-functional'
  const metadata = { project: 'Proyecto QA', name: 'Informe de código', category: 'Inspección de código', result: 'Aprobado' }
  const fidelity = (await (await admin('/teams')).json()).find(team => team.name === 'Fidelidad')
  await admin('/functional-labs', 201, { method: 'POST', data: {
    project: metadata.project, cycle: 'REGRESION-SEGURIDAD', teamId: fidelity.id
  } })
  function report(fields, filename = 'reporte.html') {
    const form = new FormData()
    form.append('data', JSON.stringify(fields))
    if (filename) form.append('report', new Blob(['<h1>Informe estático</h1><table><tr><td>Detalle</td></tr></table>'
      + '<script>contenidoActivo()</script><img src="https://example.test/track" onload="contenidoActivo()">'
      + '<a href="https://example.test">enlace</a>'], { type: 'text/html' }), filename)
    return form
  }
  await viewer(security, 403, { method: 'POST', data: report(metadata) })
  await editor(nonFunctional, 400, { method: 'POST', data: report(metadata) })
  await editor(security, 400, { method: 'POST', data: report(metadata, 'reporte.txt') })
  const { id } = await (await editor(security, 201, { method: 'POST', data: report(metadata) })).json()
  const { id: withoutReport } = await (await editor(nonFunctional, 201, { method: 'POST',
    data: report({ ...metadata, name: 'Rendimiento de caja', category: 'No funcional', result: 'Pendiente', observations: 'Carga inicial' }, null) })).json()
  const detailPath = nonFunctional + '/' + withoutReport
  const initial = await (await viewer(detailPath)).json()
  assert.deepEqual([initial.name, initial.tool, initial.result, initial.observations],
    ['Rendimiento de caja', 'k6', 'Pendiente', 'Carga inicial'])
  await editor(nonFunctional, 409, { method: 'POST', data: report({ ...metadata, name: initial.name,
    category: 'No funcional', result: 'Pendiente' }, null) })
  await editor(nonFunctional, 400, { method: 'POST', data: report({ ...metadata, name: 'Otro nombre',
    category: 'No funcional', result: 'Ejecutado' }, null) })
  await viewer(detailPath, 403, { method: 'PATCH', data: { result: 'Ejecutado' } })
  await editor(detailPath, 400, { method: 'PATCH', data: { result: 'Aprobado' } })
  await editor(detailPath, 204, { method: 'PATCH', data: { result: 'Ejecutado', observations: 'Carga completada' } })
  await editor(detailPath, 409, { method: 'PATCH', data: { result: 'Fallado' } })
  await editor(detailPath, 409, { method: 'PATCH', data: { result: 'Pendiente' } })
  await editor(detailPath, 204, { method: 'PATCH', data: { observations: 'Segunda observación' } })
  const final = await (await viewer(detailPath)).json()
  assert.deepEqual([final.result, final.observations], ['Ejecutado', 'Segunda observación'])
  const items = await (await viewer(security)).json()
  assert.equal(items.items.length, 1)
  assert.ok(items.items[0].hasReport)
  assert.ok(items.categories.includes('Detección de secretos'))
  await viewer(nonFunctional + '/' + withoutReport + '/report', 404)
  await editor(detailPath, 204, { method: 'PATCH', data: report({}) })
  await editor(detailPath, 409, { method: 'PATCH', data: report({}) })
  assert.match(await (await viewer(detailPath + '/report')).text(), /Informe estático/)
  assert.match((await viewer(detailPath + '/report?view=download')).headers.get('content-disposition'), /attachment/)
  await viewer(nonFunctional + '/' + id + '/report', 404)
  const reportPath = security + '/' + id + '/report'
  await client()(reportPath, 401)
  const preview = await viewer(reportPath)
  assert.match(preview.headers.get('content-security-policy'), /sandbox; default-src 'none'/)
  const html = await preview.text()
  assert.match(html, /<h1>Informe estático<\/h1>/)
  assert.match(html, /<td>Detalle<\/td>/)
  assert.doesNotMatch(html, /contenidoActivo|example\.test|<script/)
  await viewer(reportPath + '?view=original', 404, { method: 'HEAD' })
  await viewer(reportPath + '?view=original', 404)

  const k6Events = [
    { event: 'param', data: { aggregates: { counter: ['count', 'rate'], gauge: ['value'], rate: ['rate'], trend: ['p(95)'] } } },
    { event: 'metric', data: { time: { type: 'gauge', contains: 'time' } } },
    { event: 'start', data: [[1000]] },
    { event: 'metric', data: { vus: { type: 'gauge' }, http_reqs: { type: 'counter' },
      http_req_failed: { type: 'rate' }, http_req_duration: { type: 'trend', contains: 'time' } } },
    { event: 'snapshot', data: [[240], [0.01], [50, 5], [11000], [20]] },
    { event: 'snapshot', data: [[310], [0.03], [75, 7.5], [21000], [40]] },
    { event: 'cumulative', data: [[290], [0.02], [125, 6.25], [21000], [40]] },
    { event: 'threshold', data: { http_req_failed: ['rate<0.01'] } }
  ]
  const embedded = gzipSync(k6Events.map(event => JSON.stringify(event)).join('\n')).toString('base64')
  const file = new Blob(['<script type="module">contenidoActivo()</script>'
    + '<script id="data" type="application/json; charset=utf-8; gzip; base64">' + embedded + '</script>'], { type: 'text/html' })
  const body = new FormData()
  body.append('data', JSON.stringify({ ...metadata, name: 'Rendimiento k6', category: 'No funcional', result: 'Pendiente' }))
  body.append('report', file, 'k6.html')
  const { id: k6Id } = await (await editor(nonFunctional, 201, { method: 'POST', data: body })).json()
  await editor(nonFunctional + '/' + k6Id, 204, { method: 'PATCH', data: { result: 'Fallado', observations: 'Umbral excedido' } })
  const failed = await (await viewer(nonFunctional + '/' + k6Id)).json()
  assert.deepEqual([failed.result, failed.tool, failed.observations, failed.hasReport], ['Fallado', 'k6', 'Umbral excedido', 1])
  const k6 = await (await viewer(nonFunctional + '/' + k6Id + '/report')).text()
  assert.match(k6, /<h1>Reporte k6<\/h1>/)
  assert.match(k6, /Solicitudes HTTP<\/span><strong>125<\/strong>/)
  assert.match(k6, /Latencia p95<\/span><strong>290 ms<\/strong>/)
  assert.match(k6, /<polyline/)
  assert.match(k6, /rate&lt;0\.01/)
  assert.doesNotMatch(k6, /contenidoActivo|<script/)
  await viewer(nonFunctional + '/' + k6Id + '/report?view=original', 404)
  const downloadPath = nonFunctional + '/' + k6Id + '/report?view=download'
  await client()(downloadPath, 401)
  const download = await viewer(downloadPath)
  assert.match(download.headers.get('content-disposition'), /^attachment;.*reporte-original\.html/)
  assert.match(download.headers.get('content-type'), /^application\/octet-stream/)
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), Buffer.from(await file.arrayBuffer()))
  await viewer(reportPath + '?view=download', 404)
})

test('administración de cuentas valida altas, duplicados y revoca sesiones al cambiar permisos', async () => {
  const adminId = (await (await admin('/me')).json()).id
  const onlineIds = (await (await admin('/users/presence')).json()).onlineIds
  assert.ok(onlineIds.includes(adminId))
  const fidelityTeamId = (await (await admin('/teams')).json()).find(team => team.name === 'Fidelidad').id
  const credentials = { email: 'gestion-' + randomUUID() + '@evitest.test', password: randomUUID() }
  const account = { ...credentials, role: 'editor' }
  await editor('/users', 403)
  await viewer('/users', 403, { method: 'POST', data: account })
  await admin('/users', 400, { method: 'POST', data: { ...account, password: 'corta' } })
  const { id } = await (await admin('/users', 201, { method: 'POST', data: account })).json()
  const path = '/users/' + id
  await admin('/users', 409, { method: 'POST', data: { ...account, email: account.email.toUpperCase() } })
  const users = await (await admin('/users')).json()
  assert.deepEqual(users.find(item => item.id === id), { id, email: account.email, role: 'editor', enabled: 1,
    teamIds: [], online: false })
  const presence = async account => (await (await account('/notifications')).json()).onlineCount
  const connected = await presence(admin)
  const session = await login(credentials)
  const secondSession = await login(credentials)
  const connectedUsers = await (await admin('/users')).json()
  assert.equal(connectedUsers.find(item => item.id === id)?.online, true)
  assert.equal(await presence(admin), connected + 1)
  assert.equal(await presence(viewer), undefined)
  await secondSession('/logout', 204, { method: 'POST' })
  assert.equal(await presence(admin), connected + 1)
  await editor(path, 403, { method: 'PATCH', data: { role: 'viewer', enabled: true } })
  await admin(path, 204, { method: 'PATCH', data: { role: 'viewer', enabled: true } })
  const revokedUsers = await (await admin('/users')).json()
  assert.equal(revokedUsers.find(item => item.id === id)?.online, false)
  assert.equal(await presence(admin), connected)
  await session('/me', 401)
  const reader = await login(credentials)
  assert.equal((await (await reader('/me')).json()).role, 'viewer')
  assert.equal(await presence(admin), connected + 1)
  await admin(path, 204, { method: 'PATCH', data: { role: 'viewer', enabled: false } })
  assert.equal(await presence(admin), connected)
  await reader('/me', 401)
  await client()('/login', 401, { method: 'POST', data: credentials })
})

test('el reporte resumen por proyecto y laboratorio incluye conteos y matriz por estado', async () => {
  const project = 'Proyecto resumen ' + randomUUID()
  const cycle = 'REGRESION'
  const { id: labId } = await (await editor('/functional-labs', 201, {
    method: 'POST', data: { project, cycle }
  })).json()
  const cases = [
    { caseId: 'TC-RES-01', name: 'Caso aprobado', outcome: 'Aprobado', status: 'Confirmada', evidenceCount: 2 },
    { caseId: 'TC-RES-02', name: 'Caso fallido', outcome: 'Fallido', status: 'Pendiente', evidenceCount: 1 },
    { caseId: 'TC-RES-03', name: 'Caso pendiente', outcome: null, status: null, evidenceCount: 0 }
  ]
  for (const item of cases) {
    await editor('/functional-labs/' + labId + '/cases', 201, { method: 'POST', data: {
      caseId: item.caseId, name: item.name, steps: '', expected: ''
    } })
    if (item.outcome) {
      const evidence = { project, cycle, caseId: item.caseId, name: item.name, type: 'Boleta',
        result: item.outcome, status: item.status }
      for (let index = 0; index < item.evidenceCount; index++) {
        await editor('/evidences', 201, { method: 'POST', data: upload('data', JSON.stringify(evidence), 'original') })
      }
    }
  }

  const invalidScope = { name: 'Resumen inválido', summary: true, format: 'xlsx', filters: { labId } }
  await editor('/reports', 400, { method: 'POST', data: invalidScope })
  const wrongProject = { ...invalidScope, filters: { projectId: randomUUID(), labId } }
  await editor('/reports', 400, { method: 'POST', data: wrongProject })

  const reportIds = []
  for (const format of ['xlsx', 'docx']) {
    const response = await editor('/reports', 201, { method: 'POST', data: {
      name: 'Resumen funcional ' + format, summary: true, format,
      filters: { projectId: (await (await viewer('/functional-labs')).json()).find(item => item.id === labId).projectId, labId }
    } })
    const { id } = await response.json()
    reportIds.push(id)
    const list = await (await editor('/reports?group=status')).json()
    const entry = list.find(item => item.id === id)
    assert.deepEqual([entry.group_by, entry.items], ['status', 3])
    const file = Buffer.from(await (await editor('/reports/' + id + '/file')).arrayBuffer())
    assert.equal(file.subarray(0, 4).toString('hex'), '504b0304')
    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.load(file)
      const sheet = workbook.getWorksheet('Resumen de ejecución')
      assert.equal(sheet.getCell('A1').value, 'Resumen de ejecución de pruebas')
      assert.equal(sheet.getCell('B2').value, project)
      assert.equal(sheet.getCell('B3').value, cycle)
      assert.deepEqual([sheet.getCell('A8').value, sheet.getCell('B8').value,
        sheet.getCell('A9').value, sheet.getCell('B9').value,
        sheet.getCell('A10').value, sheet.getCell('B10').value,
        sheet.getCell('A11').value, sheet.getCell('B11').value],
      ['Aprobado', 1, 'Fallido', 1, 'Pendiente', 1, 'Total', 3])
      assert.deepEqual([sheet.getCell('A15').value, sheet.getCell('B15').value, sheet.getCell('D15').value],
        ['Aprobado', 'TC-RES-01', 'Caso aprobado'])
      assert.deepEqual([sheet.getCell('A16').value, sheet.getCell('A17').value], ['Fallido', 'Pendiente'])
    }
  }
  await viewer('/reports?group=status').then(async response => {
    assert.ok((await response.json()).some(item => reportIds.includes(item.id)))
  })
})

test('flujo integral crea proyecto, laboratorio, caso y evidencia y refleja su aprobación en Dashboard', async () => {
  const project = 'E2E release ' + randomUUID()
  const cycle = 'REGRESION E2E'
  const { id: labId } = await (await editor('/functional-labs', 201, { method: 'POST', data: { project, cycle } })).json()
  const labPath = '/functional-labs/' + labId
  const { id: matrixCaseId } = await (await editor(labPath + '/cases', 201, { method: 'POST',
    data: { caseId: 'E2E-001', name: 'Compra POS integral' } })).json()

  const evidenceForm = new FormData()
  evidenceForm.append('data', JSON.stringify({ name: 'Voucher E2E', type: 'Boleta', project, cycle,
    caseId: 'E2E-001', result: 'Pendiente', status: 'Pendiente', matrixCaseId }))
  evidenceForm.append('original', new Blob([image], { type: 'image/png' }), 'voucher.png')
  const { id: evidenceId } = await (await editor('/evidences', 201, { method: 'POST', data: evidenceForm })).json()

  let evidence = await (await editor('/evidences/' + evidenceId)).json()
  const attachmentForm = new FormData()
  attachmentForm.append('data', JSON.stringify({ ...evidence, result: 'Aprobado' }))
  attachmentForm.append('attachment', new Blob(['%PDF-1.7\nE2E voucher'], { type: 'application/pdf' }), 'voucher-e2e.pdf')
  await editor('/evidences/' + evidenceId, 200, { method: 'PUT', data: attachmentForm })
  let lab = await (await editor(labPath)).json()
  assert.equal(lab.cases[0].outcome, 'Pendiente', 'evidencia sin confirmar deja el caso pendiente')

  evidence = await (await editor('/evidences/' + evidenceId)).json()
  const confirmationForm = new FormData()
  confirmationForm.append('data', JSON.stringify({ ...evidence, status: 'Confirmada' }))
  await editor('/evidences/' + evidenceId, 200, { method: 'PUT', data: confirmationForm })
  lab = await (await editor(labPath)).json()
  assert.equal(lab.cases[0].outcome, 'Aprobado')
  assert.equal(Number(lab.cases[0].evidenceCount), 1)

  const dashboard = await (await editor('/dashboard?' + new URLSearchParams({ projectId: lab.projectId, labId }))).json()
  assert.equal(dashboard.totalCases, 1)
  assert.equal(dashboard.cases, 1)
  assert.equal(dashboard.resultCounts.Aprobado, 1)
  assert.equal(dashboard.items[0].matrixCaseId, matrixCaseId)
  assert.equal(dashboard.items[0].executionResult, 'Aprobado')
  assert.deepEqual(dashboard.items[0].results, ['Aprobado'])
  const audit = await (await admin('/audit')).json()
  assert.ok(audit.items.some(item => item.entity === evidenceId && item.source === 'web'))
  await editor(labPath, 204, { method: 'DELETE' })
})

test('los teams restringen proyectos, laboratorios, evidencias y reportes según sus asignaciones', async () => {
  const teams = await (await admin('/teams')).json()
  const fidelity = teams.find(team => team.name === 'Fidelidad')
  const ecommerce = teams.find(team => team.name === 'Ecommerce')
  assert.ok(fidelity && ecommerce)
  const project = 'Proyecto Ecommerce ' + randomUUID()
  const { id: labId } = await (await admin('/functional-labs', 201, {
    method: 'POST', data: { project, cycle: 'REGRESION-TEAM', teamId: ecommerce.id }
  })).json()
  const projectId = ((await (await admin('/dashboard')).json()).projectOptions).find(item => item.name === project).id
  const editorId = (await (await editor('/me')).json()).id
  const editorTeams = [...new Set([fidelity.id, ecommerce.id])]
  await admin('/users/' + editorId + '/teams', 204, { method: 'PUT', data: { teamIds: editorTeams } })
  const { id: caseId } = await (await editor('/functional-labs/' + labId + '/cases', 201, {
    method: 'POST', data: { caseId: 'TC-TEAM-01', name: 'Aislamiento por team' }
  })).json()
  const meta = { project, cycle: 'REGRESION-TEAM', caseId: 'TC-TEAM-01', matrixCaseId: caseId,
    name: 'Evidencia Ecommerce', type: 'Boleta', result: 'Aprobado', status: 'Confirmada' }
  const saved = await (await editor('/functional-labs/' + labId + '/cases/' + caseId + '/evidences', 201, {
    method: 'POST', data: upload('data', JSON.stringify(meta), 'images')
  })).json()
  const evidenceId = saved.ids[0]
  const summary = await (await editor('/reports', 201, { method: 'POST', data: {
    name: 'Resumen Ecommerce ' + randomUUID(), summary: true, format: 'xlsx',
    filters: { projectId, labId }
  } })).json()

  const editorDashboard = await (await editor('/dashboard')).json()
  const viewerDashboard = await (await viewer('/dashboard')).json()
  assert.ok(editorDashboard.projectOptions.some(item => item.id === projectId))
  assert.ok(!viewerDashboard.projectOptions.some(item => item.id === projectId))
  assert.ok((await (await editor('/functional-labs')).json()).some(item => item.id === labId))
  assert.ok(!(await (await viewer('/functional-labs')).json()).some(item => item.id === labId))
  await viewer('/functional-labs/' + labId, 404)
  await viewer('/evidences/' + evidenceId, 404)
  assert.equal((await (await viewer('/evidences')).json()).items.some(item => item.id === evidenceId), false)
  await viewer('/reports/' + summary.id + '/file', 404)
  assert.equal((await (await viewer('/reports')).json()).some(item => item.id === summary.id), false)
  await admin('/teams/' + fidelity.id, 409, { method: 'DELETE' })
  assert.ok(!(await (await viewer('/functional-labs')).json()).some(item => item.id === labId))
  await editor('/evidences/' + evidenceId)
  await admin('/users/' + editorId + '/teams', 204, { method: 'PUT', data: { teamIds: [] } })
  const unauthorizedProject = 'Proyecto sin team ' + randomUUID()
  await editor('/functional-labs', 400, { method: 'POST', data: { project: unauthorizedProject, cycle: 'SIN-ACCESO' } })
  assert.ok(!(await (await admin('/dashboard')).json()).projectOptions.some(item => item.name === unauthorizedProject))
})
