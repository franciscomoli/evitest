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
