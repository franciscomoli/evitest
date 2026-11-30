import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'

const origin = process.env.TEST_ORIGIN
const endpoint = 'http://127.0.0.1:9515'
let driver
let session

async function webdriver(path, method = 'GET', data) {
  const response = await fetch(endpoint + path, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    signal: AbortSignal.timeout(10_000)
  })
  const { value } = await response.json()
  assert.ok(response.ok, value?.message ?? path)
  return value
}

async function until(check, message) {
  const deadline = Date.now() + 8_000
  do {
    const value = await check()
    if (value) return value
    await delay(100)
  } while (Date.now() < deadline)
  assert.fail(message)
}

before(async () => {
  driver = spawn('chromedriver', ['--port=9515'], { stdio: 'ignore' })
  await until(() => webdriver('/status').then(value => value.ready).catch(() => false), 'ChromeDriver no inició')
  const result = await webdriver('/session', 'POST', { capabilities: { alwaysMatch: {
    browserName: 'chrome',
    'goog:chromeOptions': { args: ['--headless', '--no-sandbox', '--disable-dev-shm-usage'] }
  } } })
  session = '/session/' + result.sessionId
})

after(async () => {
  try { if (session) await webdriver(session, 'DELETE') } finally { driver?.kill() }
})

const evaluate = (script, ...args) => webdriver(session + '/execute/sync', 'POST', { script, args })
const element = selector => webdriver(session + '/element', 'POST', { using: 'css selector', value: selector })
const interact = async (selector, action, data) => {
  const item = await element(selector)
  const id = Object.values(item)[0]
  return webdriver(session + '/element/' + id + '/' + action, 'POST', data)
}
const click = selector => interact(selector, 'click', {})
const type = (selector, text) => interact(selector, 'value', { text })
const visible = selector => evaluate('const node = document.querySelector(arguments[0]); return Boolean(node?.getClientRects().length)', selector)
const shown = selector => until(() => visible(selector), 'No se mostró ' + selector)
const heading = text => until(() => evaluate('return document.querySelector("main h1")?.textContent === arguments[0]', text), 'No se mostró ' + text)

async function login(email, password) {
  await shown('#login-form')
  await type('#login-form [name=email]', email)
  await type('#login-form [name=password]', password)
  await click('#login-form button')
  await shown('#workspace')
}

async function createAccount(role, email, password) {
  await click('#add-user')
  await type('#account [name=email]', email)
  await type('#account [name=password]', password)
  await click('#account [name=role] option[value=' + role + ']')
  await click('#account button[type=submit]')
  await until(() => evaluate('return document.querySelector("main").textContent.includes(arguments[0])', email), 'El usuario no apareció en la lista')
}

test('el navegador muestra acciones por rol y permite crear usuarios desde el formulario', async () => {
  const email = role => role + '-' + randomUUID() + '@evitest.test'
  const editor = email('editor')
  const viewer = email('lector')
  const password = randomUUID()
  await webdriver(session + '/url', 'POST', { url: origin })
  await login('admin@evitest.test', 'EvitestDemo2026!')
  await shown('[data-view=users]')
  await shown('[data-view=audit]')
  await click('[data-view=users]')
  await heading('Usuarios')
  await createAccount('editor', editor, password)
  await createAccount('viewer', viewer, password)
  await click('[data-view=templates]')
  await heading('Plantillas OCR')
  await click('#new-template')
  await type('#template-form [name=name]', 'Plantilla de navegador')
  await click('#template-form [name=mode] option[value=position]')
  await type('#template-form [name=aliases]', 'FOLIO | N° BOLETA')
  await click('#template-form [name=direction] option[value=right]')
  await click('#template-form [name=zone] option[value=top]')
  await click('#add-position')
  await click('#template-form [name=active]')
  await click('#template-form button[type=submit]')
  await shown('[data-delete-template]')

  await click('#logout')
  await login(editor, password)
  assert.equal(await visible('[data-view=users]'), false)
  assert.equal(await visible('[data-view=audit]'), false)
  await click('[data-view=templates]')
  await heading('Plantillas OCR')
  await shown('[data-template]')
  assert.equal(await visible('#new-template'), false)
  assert.equal(await visible('[data-delete-template]'), false)
  await click('[data-template]')
  await shown('#template-preview, #template-empty')
  assert.equal(await visible('#template-form button[type=submit]'), false)
  await click('#close-dialog')
  await click('#logout')
  await login(viewer, password)
  assert.equal(await visible('[data-view=templates]'), false)
  assert.equal(await visible('[data-view=users]'), false)
  assert.equal(await visible('[data-view=audit]'), false)
  await shown('[data-view=evidences]')
})
