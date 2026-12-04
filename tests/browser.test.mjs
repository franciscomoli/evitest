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

test('el dashboard y la matriz permiten navegar hasta el formulario de evidencia', async () => {
  await webdriver(session + '/url', 'POST', { url: origin })
  await login('admin@evitest.test', 'EvitestDemo2026!')
  await click('[data-view=dashboard]')
  await heading('Dashboard')
  await shown('#dashboard-filters')
  await click('[data-view=functional]')
  await shown('#new-lab')
  await click('#new-lab')
  await type('#lab-form [name=project]', 'Proyecto del navegador')
  await type('#lab-form [name=cycle]', 'Laboratorio del navegador')
  await type('#lab-form [name=jiraProjectUrl]', 'https://jira.example.test/projects/QA')
  await click('#use-example-allure')
  await click('#lab-form button[type=submit]')
  await heading('Laboratorio del navegador')
  await shown('a[href="https://jira.example.test/projects/QA"]')
  assert.equal(await evaluate('return document.querySelector("main").textContent.includes("Los resultados de Allure quedan fuera del conteo.")'), true)
  await click('#new-case')
  await type('#case-form [name=caseId]', 'TC-009')
  await type('#case-form [name=name]', 'Compra funcional')
  await type('#case-form [name=jiraTicketUrl]', 'https://jira.example.test/browse/QA-9')
  await click('#case-form button.primary')
  await shown('[data-case-upload]')
  await shown('a[href="https://jira.example.test/browse/QA-9"]')
  await click('[data-case-batch]')
  const selectedImages = await evaluate(`const input = document.querySelector('#matrix-image-files');
    const canvas = document.createElement('canvas');
    const bytes = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), byte => byte.charCodeAt(0));
    const transfer = new DataTransfer();
    for (const name of ['primera.png', 'segunda.png']) transfer.items.add(new File([bytes], name, { type: 'image/png' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
    return [input.multiple, input.files.length];`)
  assert.deepEqual(selectedImages, [true, 2])
  await click('#matrix-image-form button[value=Pendiente]')
  await until(() => evaluate('return document.querySelector("[data-case-evidence]")?.textContent === "Ver 2"'), 'Las dos imágenes no aparecieron en el caso')
  await click('[data-case-upload]')
  await shown('#evidence-form')
  assert.equal(await evaluate('return document.querySelector("#evidence-form [name=caseId]").value'), 'TC-009')
  assert.equal(await evaluate('return document.querySelector("#evidence-form [name=project]").readOnly'), true)
  await click('#close-dialog')
  await click('[data-view=evidences]')
  await shown('#matrix-evidence')
  await click('#matrix-evidence')
  await shown('#matrix-choices')
  await evaluate(`const select = document.querySelector('[name=lab]');
    select.value = Array.from(select.options).find(option => option.textContent.includes('Laboratorio del navegador')).value;
    select.dispatchEvent(new Event('change'));`)
  await shown('[data-pick-case]')
  await click('[data-pick-case]')
  await shown('#evidence-form')
  assert.equal(await evaluate('return document.querySelector("#evidence-form [name=cycle]").value'), 'Laboratorio del navegador')
  await click('#close-dialog')
  await click('[data-view=reports]')
  await shown('#project-report')
  await click('#project-report')
  await shown('#export-form [name=project]')
  const labChoice = await evaluate(`const form = document.querySelector('#export-form');
    form.elements.project.value = 'Proyecto del navegador';
    form.elements.project.dispatchEvent(new Event('change'));
    return [...form.elements.lab.options].find(option => option.textContent === 'Laboratorio del navegador')?.value;`)
  assert.ok(labChoice, 'No apareció el laboratorio del proyecto')
  await click('#export-form [name=lab] option[value="' + labChoice + '"]')
  await click('#export-form [name=format] option[value=xlsx]')
  await click('#export-form button[type=submit]')
  await shown('#modal a[href$="/file"]')
  await click('#close-dialog')
  await until(() => evaluate(`return [...document.querySelectorAll('main tbody tr')].some(row =>
    row.cells[0].textContent.includes('Reporte QA') && row.cells[1].textContent === 'XLSX' && row.cells[3].textContent === '2');`),
  'La bandeja no mostró el reporte con las dos evidencias del laboratorio')
  await click('[data-view=functional]')
  await shown('#edit-lab')
  await click('#edit-lab')
  await interact('#lab-form [name=cycle]', 'clear', {})
  await type('#lab-form [name=cycle]', 'Laboratorio renombrado')
  await click('#lab-form button[type=submit]')
  await heading('Laboratorio renombrado')
  await click('#rename-project')
  await interact('#project-form [name=name]', 'clear', {})
  await type('#project-form [name=name]', 'Proyecto renombrado')
  await click('#project-form button.primary')
  await until(() => evaluate('return document.querySelector("main").textContent.includes("Proyecto renombrado")'),
    'El proyecto no se renombró')
  assert.equal(await evaluate('return document.querySelector("[data-case-evidence]").textContent'), 'Ver 2')
  await click('[data-view=dashboard]')
  await shown('#dashboard-filters')
  const dashboardLab = await evaluate(`const form = document.querySelector('#dashboard-filters');
    const project = [...form.elements.projectId.options].find(option => option.textContent === 'Proyecto renombrado');
    form.elements.projectId.value = project.value;
    form.elements.projectId.dispatchEvent(new Event('change'));
    return [...form.elements.labId.options].find(option => option.textContent === 'Laboratorio renombrado')?.value;`)
  assert.ok(dashboardLab)
  await click('#dashboard-filters [name=labId] option[value="' + dashboardLab + '"]')
  await click('#dashboard-filters button.primary')
  await until(() => evaluate(`const rows = [...document.querySelectorAll('main tbody tr')];
    return rows.length === 1 && rows[0].textContent.includes('Laboratorio renombrado');`),
  'El Dashboard no mostró únicamente las ejecuciones del laboratorio filtrado')
  await click('[data-view=functional]')
  await shown('[data-case-edit]')
  await click('[data-case-edit]')
  assert.equal(await evaluate('return document.querySelector("#case-form [name=caseId]").value'), 'TC-009')
  await click('#close-dialog')
  await click('[data-case-delete]')
  await click('#confirm-delete')
  await until(() => evaluate('return !document.querySelector("[data-case-delete]")'), 'El caso sigue en la matriz')
  await shown('#back-labs')
  await click('#back-labs')
  await shown('[data-edit-lab]')
  await click('[data-edit-lab]')
  await shown('#lab-form')
  await click('#close-dialog')
  await click('[data-delete-lab]')
  await click('#confirm-delete')
  await until(() => evaluate('return document.querySelector("main .empty")?.textContent === "Todavía no hay laboratorios."'),
    'El laboratorio sigue en el listado')
  await click('[data-view=nonFunctional]')
  await heading('No Funcionales')
  await click('[data-view=security]')
  await heading('Seguridad')
  await click('#new-test-record')
  await type('#test-record-form [name=project]', 'Proyecto del navegador')
  await type('#test-record-form [name=name]', 'Análisis del navegador')
  await evaluate(`const input = document.querySelector('#test-record-file');
    const transfer = new DataTransfer();
    transfer.items.add(new File(['<h1>Contenido del reporte</h1><script>document.body.textContent="Inseguro"</script>'],
      'reporte.html', { type: 'text/html' }));
    input.files = transfer.files;`)
  await click('#test-record-form button[type=submit]')
  const ownReport = await until(() => evaluate(`return [...document.querySelectorAll('[data-test-report]')].find(button =>
    button.closest('tr').textContent.includes('Análisis del navegador'))?.getAttribute('data-test-report');`),
  'La prueba recién guardada no apareció en Seguridad')
  await click('[data-test-report="' + ownReport + '"]')
  await shown('.test-report-frame')
  await webdriver(session + '/frame', 'POST', { id: await element('.test-report-frame') })
  try {
    await until(() => evaluate('return document.querySelector("h1")?.textContent === "Contenido del reporte"'),
      'El HTML adjunto no se mostró en el visor')
  } finally {
    await webdriver(session + '/frame/parent', 'POST', {})
  }
  await click('#close-dialog')
  await webdriver(session + '/cookie', 'DELETE')
})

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
