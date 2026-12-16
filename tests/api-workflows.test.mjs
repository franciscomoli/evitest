import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import sharp from 'sharp'

const origin = process.env.TEST_ORIGIN
const jiraMockOrigin = process.env.JIRA_MOCK_ORIGIN
const adminEmail = process.env.TEST_ADMIN_EMAIL
const adminPassword = process.env.TEST_ADMIN_PASSWORD
assert.ok(origin && jiraMockOrigin && adminEmail && adminPassword,
  'El stage API debe proporcionar su origen, Jira mock y su administrador temporal.')

let cookie = ''
let image

async function request(path, { method = 'GET', data, expected = 200, authenticated = true } = {}) {
  const headers = { Origin: origin }
  if (authenticated && cookie) headers.Cookie = cookie
  let body = data
  if (data && !(data instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(data)
  }
  const response = await fetch(origin + '/api' + path, {
    method, headers, body, signal: AbortSignal.timeout(35_000)
  })
  const contentType = response.headers.get('content-type') || ''
  const payload = contentType.includes('application/json') ? await response.json() : await response.text()
  assert.equal(response.status, expected, `${method} ${path}: ${response.status} ${JSON.stringify(payload)}`)
  return { response, payload }
}

async function signIn() {
  await request('/me', { expected: 401, authenticated: false })
  await request('/login', { method: 'POST', expected: 401, authenticated: false,
    data: { email: adminEmail, password: 'invalid-temporary-password' } })
  const { response, payload } = await request('/login', { method: 'POST', authenticated: false,
    data: { email: adminEmail, password: adminPassword } })
  assert.equal(payload.role, 'admin')
  cookie = response.headers.get('set-cookie')?.split(';')[0] || ''
  assert.ok(cookie, 'El login no devolvió una sesión.')
  const profile = (await request('/me')).payload
  assert.equal(profile.role, 'admin')
}

async function createLab(project, cycle, jiraProjectUrl) {
  const teams = (await request('/teams')).payload
  assert.ok(teams.length, 'La migración no creó equipos para asignar el proyecto.')
  const { payload } = await request('/functional-labs', { method: 'POST', expected: 201,
    data: { project, cycle, jiraProjectUrl, teamId: teams[0].id } })
  const lab = (await request('/functional-labs/' + payload.id)).payload
  return { ...lab, id: payload.id }
}

async function createCase(lab, { caseId, name, businessFunction, variant = '' }) {
  const { payload } = await request('/functional-labs/' + lab.id + '/cases', {
    method: 'POST', expected: 201,
    data: { caseId, name, variant, businessFunction, steps: 'Ejecutar flujo API', expected: 'Resultado registrado' }
  })
  return payload.id
}

async function addCaseEvidence(lab, caseId, { name, result, status }) {
  const body = new FormData()
  body.append('data', JSON.stringify({ name, type: 'Otro', execution: '1', result, status,
    date: '2026-12-14', time: '12:00', project: lab.project, cycle: lab.cycle }))
  body.append('images', new Blob([image], { type: 'image/png' }), 'evidencia-api.png')
  const { payload } = await request(`/functional-labs/${lab.id}/cases/${caseId}/evidences`, {
    method: 'POST', expected: 201, data: body
  })
  assert.equal(payload.ids.length, 1)
  return payload.ids[0]
}

test('login y flujo API: crea evidencia, laboratorio, caso y evidencia vinculada', async () => {
  image = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">'
    + '<rect width="64" height="64" fill="#ffffff"/><circle cx="32" cy="32" r="20" fill="#234e39"/></svg>'))
    .png().toBuffer()
  await signIn()

  const project = 'API workflow ' + randomUUID()
  const cycle = 'Laboratorio API ' + randomUUID()
  const lab = await createLab(project, cycle)

  const standalone = new FormData()
  standalone.append('data', JSON.stringify({ name: 'Evidencia independiente API', type: 'Otro',
    project, cycle: cycle + ' sin caso', caseId: 'TC-API-STANDALONE', execution: '1',
    result: 'Pendiente', status: 'Pendiente', date: '2026-12-14', time: '12:00' }))
  standalone.append('original', new Blob([image], { type: 'image/png' }), 'captura-independiente.png')
  const standaloneId = (await request('/evidences', { method: 'POST', expected: 201, data: standalone })).payload.id
  const standaloneDetails = (await request('/evidences/' + standaloneId)).payload
  assert.equal(standaloneDetails.matrixCaseId, null)
  assert.equal(standaloneDetails.name, 'Evidencia independiente API')

  const caseId = await createCase(lab, { caseId: 'TC-API-001', name: 'Caso API', businessFunction: 'Operación API' })
  const evidenceId = await addCaseEvidence(lab, caseId, {
    name: 'Evidencia del caso API', result: 'Aprobado', status: 'Confirmada'
  })
  let labDetails = (await request('/functional-labs/' + lab.id)).payload
  assert.deepEqual([labDetails.cases[0].id, labDetails.cases[0].evidenceCount,
    labDetails.cases[0].outcome], [caseId, 1, 'Aprobado'])
  let evidence = (await request('/evidences/' + evidenceId)).payload
  assert.equal(evidence.matrixCaseId, caseId)
  assert.equal(evidence.caseId, 'TC-API-001')

  const update = new FormData()
  update.append('data', JSON.stringify({ ...evidence, result: 'Bloqueado' }))
  await request('/evidences/' + evidenceId, { method: 'PUT', data: update })
  labDetails = (await request('/functional-labs/' + lab.id)).payload
  assert.equal(labDetails.cases[0].outcome, 'Bloqueado')
  const labs = (await request('/functional-labs')).payload
  assert.equal(Number(labs.find(item => item.id === lab.id).blockedCount), 1)
})

test('API Jira: caso aprobado se crea Realizado, incluye su variante y admite nuevas evidencias', async () => {
  await fetch(jiraMockOrigin + '/__reset', { method: 'POST' })
  const project = 'API Jira aprobado ' + randomUUID()
  const cycle = 'Laboratorio API Jira ' + randomUUID()
  const lab = await createLab(project, cycle, 'https://jira.example.test/projects/QA')
  const caseId = await createCase(lab, {
    caseId: 'TC-API-JIRA-APP', variant: 'S01', name: 'Caso aprobado API', businessFunction: 'Ventas API'
  })
  await addCaseEvidence(lab, caseId, { name: 'Captura inicial', result: 'Aprobado', status: 'Confirmada' })

  const initialSend = (await request(`/functional-labs/${lab.id}/cases/${caseId}/jira`, {
    method: 'POST', expected: 200, data: {}
  })).payload
  assert.equal(initialSend.jiraStatus, 'Realizado')
  assert.equal(initialSend.evidenceCount, 1)
  let jiraState = (await (await fetch(jiraMockOrigin + '/__state')).json())
  assert.equal(jiraState.issues[0].fields.summary, '[EviTest] TC-API-JIRA-APP · S01 — Caso aprobado API')
  assert.equal(jiraState.issues[0].status, 'Realizado')
  assert.equal(jiraState.issues[0].attachments.length, 1)
  assert.equal(jiraState.createCount, 1)
  assert.equal(jiraState.transitionCount, 1)

  await addCaseEvidence(lab, caseId, { name: 'Captura nueva', result: 'Aprobado', status: 'Confirmada' })
  const linkedBeforeUpdate = (await request(`/functional-labs/${lab.id}`)).payload.cases[0]
  assert.equal(linkedBeforeUpdate.jiraStatus, 'Realizado')
  assert.equal(Number(linkedBeforeUpdate.jiraPendingEvidenceCount), 1)
  const update = (await request(`/functional-labs/${lab.id}/cases/${caseId}/jira`, {
    method: 'POST', expected: 200, data: {}
  })).payload
  assert.equal(update.action, 'updated')
  assert.equal(update.jiraStatus, 'Realizado')
  assert.equal(update.evidenceCount, 1)
  jiraState = await (await fetch(jiraMockOrigin + '/__state')).json()
  assert.equal(jiraState.createCount, 1)
  assert.equal(jiraState.transitionCount, 1)
  assert.equal(jiraState.issues[0].attachments.length, 2,
    'La actualización adjunta la evidencia nueva sin recrear el ticket ni repetir la transición')
})

test('los seis filtros de Dashboard limitan la calidad por función de negocio', async () => {
  const project = 'API Dashboard ' + randomUUID()
  const lab = await createLab(project, 'Laboratorio Dashboard ' + randomUUID())
  const cases = [
    { caseId: 'TC-QA-APPROVED', name: 'Aprobado', businessFunction: 'Ventas API', result: 'Aprobado', status: 'Confirmada' },
    { caseId: 'TC-QA-REVIEW', name: 'En revisión', businessFunction: 'Ventas API', result: 'Aprobado', status: 'Pendiente' },
    { caseId: 'TC-QA-FAILED', name: 'Fallido', businessFunction: 'Operaciones API', result: 'Fallido', status: 'Confirmada' },
    { caseId: 'TC-QA-BLOCKED', name: 'Bloqueado', businessFunction: 'Operaciones API', result: 'Bloqueado', status: 'Confirmada' },
    { caseId: 'TC-QA-EMPTY', name: 'Sin evidencia', businessFunction: 'Ventas API' }
  ]
  for (const item of cases) {
    const caseId = await createCase(lab, item)
    if (item.result) await addCaseEvidence(lab, caseId, item)
  }

  const expected = {
    cases: [
      ['Operaciones API', 2, 1, 0, 1, 0],
      ['Ventas API', 2, 0, 1, 0, 1]
    ],
    inReview: [['Ventas API', 1, 0, 0, 0, 1]],
    approved: [['Ventas API', 1, 0, 1, 0, 0]],
    failed: [['Operaciones API', 1, 1, 0, 0, 0]],
    blocked: [['Operaciones API', 1, 0, 0, 1, 0]],
    pendingCases: [['Ventas API', 1, 0, 0, 0, 1]]
  }
  for (const [metric, rows] of Object.entries(expected)) {
    const query = new URLSearchParams({ projectId: lab.projectId, labId: lab.id, metric })
    const dashboard = (await request('/dashboard?' + query)).payload
    assert.equal(dashboard.metric, metric)
    const actual = dashboard.businessFunctions.map(item => [item.businessFunction, Number(item.totalCases),
      Number(item.failedCases), Number(item.approvedCases), Number(item.blockedCases), Number(item.pendingCases)])
    assert.deepEqual(actual, rows, `El filtro ${metric} debe restringir la calidad por función.`)
  }
})
