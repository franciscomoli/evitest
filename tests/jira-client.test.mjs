import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createJiraClient, jiraTaskType } from '../backend/jira-client.js'

const env = {
  TOKEN_JIRA: 'test-token',
  JIRA_EMAIL: 'qa-owner@example.test',
  JIRA_SITE_URL: 'https://jira.example.test',
  JIRA_API_BASE_URL: 'http://jira-mock.test',
  JIRA_CLOUD_ID: 'test-cloud',
  DEMO_MODE: '1'
}

test('extrae la clave Jira de URL de proyecto y de tablero, incluidas ambas rutas Cloud', () => {
  const jira = createJiraClient({ env, fetchImpl: async () => { throw new Error('No debe hacer peticiones') } })
  assert.equal(jira.projectKeyFromUrl('https://jira.example.test/jira/software/c/projects/DAME/boards/10970/backlog'), 'DAME')
  assert.equal(jira.projectKeyFromUrl('https://jira.example.test/jira/software/projects/DAME/boards/10970?filter=&groupBy=custom'), 'DAME')
  assert.equal(jira.projectKeyFromUrl('https://jira.example.test/browse/QA-123'), '')
})

test('resuelve el accountId de la cuenta autenticada por el token', async () => {
  let request
  const jira = createJiraClient({ env, fetchImpl: async (url, options) => {
    request = { url, options }
    return new Response(JSON.stringify({ accountId: 'jira-self-account', displayName: 'QA owner' }), { status: 200 })
  } })
  const user = await jira.currentUser()
  assert.equal(user.accountId, 'jira-self-account')
  assert.equal(request.url, 'http://jira-mock.test/rest/api/3/myself')
  assert.equal(request.options.headers.Authorization,
    'Basic ' + Buffer.from('qa-owner@example.test:test-token').toString('base64'))
})

test('jiraTaskType elige Task/Tarea y excluye subtareas', () => {
  assert.deepEqual(jiraTaskType({ issueTypes: [
    { id: '1', name: 'Sub-task', subtask: true }, { id: '2', name: 'Tarea', subtask: false }
  ] }), { id: '2', name: 'Tarea', subtask: false })
  assert.equal(jiraTaskType({ issueTypes: [{ id: '1', name: 'Story', subtask: false }] }), undefined)
})

test('conserva mensajes de Jira y errores por campo para mostrarlos al usuario', async () => {
  const jira = createJiraClient({ env, fetchImpl: async () => new Response(JSON.stringify({
    errorMessages: ['El proyecto no existe'], errors: { summary: 'Este campo es obligatorio' }
  }), { status: 400 }) })
  await assert.rejects(jira.project('MISSING'), error => {
    assert.equal(error.status, 400)
    assert.match(error.message, /El proyecto no existe/)
    assert.match(error.message, /summary: Este campo es obligatorio/)
    return true
  })
})

test('valida la URL del sitio Jira y permite omitirla para usar el sitio predeterminado', () => {
  const jira = createJiraClient({ env: { TOKEN_JIRA: 'token', JIRA_EMAIL: 'user@example.test' } })
  assert.equal(jira.site, 'https://cencosud.atlassian.net')
  for (const JIRA_SITE_URL of [
    'no-es-url', 'http://jira.example.test', 'https://user:pass@jira.example.test',
    'https://jira.example.test/otra-ruta', 'https://jira.example.test/?token=secreto',
    'https://jira.example.test/#fragment'
  ]) {
    assert.throws(() => createJiraClient({ env: { ...env, JIRA_SITE_URL } }), /URL configurada de Jira/)
  }
})

test('informa credenciales faltantes antes de realizar una petición', async () => {
  let requests = 0
  const jira = createJiraClient({ env: {}, fetchImpl: async () => { requests++ } })
  await assert.rejects(jira.currentUser(), /Configura TOKEN_JIRA y JIRA_EMAIL/)
  assert.equal(requests, 0)
})

test('valida las respuestas del usuario actual y del descubrimiento de Jira Cloud', async () => {
  const missingAccount = createJiraClient({ env, fetchImpl: async () => new Response('{}') })
  await assert.rejects(missingAccount.currentUser(), /no devolvió el usuario asociado/)

  for (const response of [
    new Response('fallo', { status: 503 }),
    new Response('{"otraClave":"sin cloud id"}', { status: 200 })
  ]) {
    const cloud = createJiraClient({ env: { TOKEN_JIRA: 'token', JIRA_EMAIL: 'user@example.test' },
      fetchImpl: async () => response })
    await assert.rejects(cloud.currentUser(), /identificador de Jira Cloud/)
  }
})

test('escapa las claves de proyecto e issue y devuelve null o lista vacía cuando Jira no tiene datos', async () => {
  const requests = []
  const jira = createJiraClient({ env, fetchImpl: async (url, options) => {
    requests.push({ url, options })
    if (url.endsWith('/search/jql')) return new Response('{"issues":[]}')
    return new Response('{"fields":{}}')
  } })
  assert.equal(await jira.findByLabel('DAME/\"', 'caso \" #1'), null)
  assert.deepEqual(await jira.issueAttachments('DAME-1/#?'), [])
  assert.match(requests[0].options.body, /project = DAME/)
  assert.match(JSON.parse(requests[0].options.body).jql, /labels = "caso1"/)
  assert.match(requests[1].url, /DAME-1%2F%23%3F/)
})

test('envía adjuntos Jira multipart sin fijar el boundary de Content-Type', async () => {
  let captured
  const jira = createJiraClient({ env, fetchImpl: async (url, options) => {
    captured = { url, options }
    return new Response('[]', { status: 200 })
  } })
  await jira.uploadAttachment('DAME-1', 'voucher.pdf', Buffer.from('%PDF prueba'), 'application/pdf')
  assert.match(captured.url, /DAME-1\/attachments$/)
  assert.equal(captured.options.headers['X-Atlassian-Token'], 'no-check')
  assert.equal(captured.options.headers['Content-Type'], undefined)
  assert.ok(captured.options.body instanceof FormData)
  assert.equal(captured.options.body.get('file').name, 'voucher.pdf')
})

test('rechaza el tipo de tarea cuando Jira no entrega tipos o solo expone subtareas', () => {
  assert.equal(jiraTaskType(null), undefined)
  assert.equal(jiraTaskType({ issueTypes: 'Task' }), undefined)
  assert.equal(jiraTaskType({ issueTypes: [{ name: 'Tarea', subtask: true }] }), undefined)
})
