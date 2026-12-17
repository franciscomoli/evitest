import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'

const origin = process.env.TEST_ORIGIN
const jiraMockOrigin = process.env.JIRA_MOCK_ORIGIN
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
  const deadline = Date.now() + 15_000
  do {
    const value = await check()
    if (value) return value
    await delay(100)
  } while (Date.now() < deadline)
  assert.fail(typeof message === 'function' ? await message() : message)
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
  for (let attempt = 0; ; attempt++) {
    const item = await element(selector)
    const id = Object.values(item)[0]
    try { return await webdriver(session + '/element/' + id + '/' + action, 'POST', data) }
    catch (error) {
      if (attempt >= 2 || !error.message.includes('stale element reference')) throw error
    }
  }
}
const click = selector => interact(selector, 'click', {})
const type = (selector, text) => interact(selector, 'value', { text })
const visible = selector => evaluate('const node = document.querySelector(arguments[0]); return Boolean(node?.getClientRects().length)', selector)
const shown = selector => until(() => visible(selector), 'No se mostró ' + selector)
const heading = text => until(() => evaluate('return document.querySelector("main h1")?.textContent === arguments[0]', text), 'No se mostró ' + text)

async function login(email, password) {
  await webdriver(session + '/cookie', 'DELETE')
  await webdriver(session + '/url', 'POST', { url: origin })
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
  await fetch(jiraMockOrigin + '/__reset', { method: 'POST' })
  await webdriver(session + '/url', 'POST', { url: origin })
  await login('admin@evitest.test', 'EvitestDemo2026!')
  await click('[data-view=dashboard]')
  await heading('Dashboard')
  await shown('#dashboard-filters')
  const metricLayout = await evaluate(`const buttons = [...document.querySelectorAll('.dashboard-summary .dashboard-metric-button')];
    return buttons.map(button => ({ numberOffset: button.querySelector('strong').getBoundingClientRect().top
        - button.closest('.panel').getBoundingClientRect().top,
      textAlign: getComputedStyle(button).textAlign, labelHeight: button.querySelector('span').getBoundingClientRect().height }));`)
  assert.ok(metricLayout.length >= 7)
  assert.ok(metricLayout.every(item => item.textAlign === 'center' && item.labelHeight > 0))
  assert.equal(new Set(metricLayout.map(item => item.numberOffset)).size, 1, 'los números deben quedar alineados dentro de sus indicadores')
  await click('[data-view=functional]')
  await shown('#new-lab')
  await click('#new-lab')
  await shown('#lab-form')
  await click('#lab-form [name=projectChoice] option[value=__create_project__]')
  await type('#lab-form [name=project]', 'Proyecto del navegador')
  await evaluate(`const team = document.querySelector('#lab-form [name=teamId]');
    if (team?.options.length > 1) {
      team.value = team.options[1].value;
      team.dispatchEvent(new Event('change', { bubbles: true }));
    }`)
  await type('#lab-form [name=cycle]', 'Laboratorio del navegador')
  await type('#lab-form [name=jiraProjectUrl]', 'https://jira.example.test/projects/QA')
  await click('#use-example-allure')
  await click('#lab-form button[type=submit]')
  await heading('Laboratorio del navegador')
  await shown('a[href="https://jira.example.test/projects/QA"]')
  assert.equal(await evaluate('return document.querySelector("main").textContent.includes("Los resultados de Allure quedan fuera del conteo.")'), true)
  await click('#back-labs')
  await shown('#functional-search')
  await type('#functional-search [name=q]', 'Proyecto del navegador')
  await click('#functional-search button[type=submit]')
  await until(() => evaluate(`const rows = [...document.querySelectorAll('main tbody tr')];
    return rows.length === 1 && rows[0].textContent.includes('Proyecto del navegador');`),
  'La búsqueda funcional no encontró el proyecto')
  await type('#functional-search [name=q]', 'Laboratorio que no existe')
  await click('#functional-search button[type=submit]')
  await until(() => evaluate(`return document.querySelector('main').textContent.includes('No hay proyectos o laboratorios que coincidan.');`),
    'La búsqueda funcional no mostró el estado vacío')
  await click('#clear-functional-search')
  await evaluate(`const row = [...document.querySelectorAll('main tbody tr')]
    .find(item => item.textContent.includes('Laboratorio del navegador'));
    row?.querySelector('[data-lab]')?.click();`)
  await heading('Laboratorio del navegador')
  await click('#new-case')
  await type('#case-form [name=caseId]', 'TC-009')
  await type('#case-form [name=name]', 'Compra funcional')
  assert.deepEqual(await evaluate(`const field = document.querySelector('#case-form [name=jiraTicketUrl]');
    return [field.readOnly, field.value];`), [true, ''])
  await click('#case-form button.primary')
  await shown('[data-case-upload]')
  assert.equal(await evaluate('return document.querySelector("[data-case-jira]").disabled'), false)
  const evidenceUpload = await evaluate(`const labs = await (await fetch('/api/functional-labs')).json();
    const lab = labs.find(item => item.project === 'Proyecto del navegador' && item.cycle === 'Laboratorio del navegador');
    const detail = await (await fetch('/api/functional-labs/' + lab.id)).json();
    const item = detail.cases.find(testCase => testCase.caseId === 'TC-009');
    const canvas = document.createElement('canvas');
    canvas.width = 2; canvas.height = 2;
    canvas.getContext('2d').fillRect(0, 0, 2, 2);
    const bytes = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), value => value.charCodeAt(0));
    const body = new FormData();
    body.append('data', JSON.stringify({ name: item.name, type: 'Otro', execution: '1',
      result: 'Pendiente', status: 'Pendiente', date: '2026-12-14', time: '12:00', project: lab.project,
      cycle: lab.cycle, caseId: item.caseId, variant: item.variant, matrixCaseId: item.id }));
    body.append('images', new Blob([bytes], { type: 'image/png' }), 'captura.png');
    const response = await fetch('/api/functional-labs/' + lab.id + '/cases/' + item.id + '/evidences',
      { method: 'POST', body });
    return { status: response.status, ids: (await response.json()).ids };`)
  assert.equal(evidenceUpload.status, 201)
  assert.equal(evidenceUpload.ids.length, 1)
  await click('#back-labs')
  await shown('#functional-search')
  await evaluate(`const row = [...document.querySelectorAll('main tbody tr')]
    .find(item => item.textContent.includes('Laboratorio del navegador'));
    row?.querySelector('[data-lab]')?.click();`)
  await heading('Laboratorio del navegador')
  await until(() => evaluate(`const button = document.querySelector('[data-case-evidence]');
    return button?.querySelector('span:first-child')?.textContent === 'Ver evidencias'
      && button.querySelector('.evidence-view-count')?.textContent === '(1)';`),
  'La evidencia creada no apareció en el caso')
  await click('[data-case-edit]')
  await shown('#case-form [name=variant]')
  assert.deepEqual(await evaluate(`const field = document.querySelector('#case-form [name=variant]');
    return [field.value, field.readOnly];`), ['', false])
  await type('#case-form [name=variant]', 'P04-A')
  await click('#case-form button.primary')
  await until(() => evaluate(`return [...document.querySelectorAll('main tbody tr')].some(row =>
    row.querySelector('[data-case-edit]') && row.textContent.includes('P04-A'));`),
  'No se pudo cambiar la variante del caso que ya tiene evidencias')
  await shown('[data-matrix-filter="executed"]')
  await click('[data-matrix-filter="executed"]')
  await until(() => evaluate(`const rows = [...document.querySelectorAll('main tbody tr')];
    return rows.length === 1 && rows[0].textContent.includes('Compra funcional');`), 'El indicador de casos ejecutados no filtró la matriz')
  await click('[data-matrix-filter="all"]')
  await click('[data-case-evidence]')
  await heading('Evidencias')
  await shown('#back-to-lab')
  await click('[data-open]')
  await shown('#evidence-form [name=result]')
  await click('#evidence-form [name=result] option[value="Bloqueado"]')
  await click('#evidence-form button[value=Pendiente]')
  await until(() => evaluate(`return [...document.querySelectorAll('#evidence-content tbody tr')]
    .some(row => row.querySelector('[data-label="Resultado"]')?.textContent.trim() === 'Bloqueado');`),
  'La evidencia no guardó el estado Bloqueado')
  await click('#back-to-lab')
  await heading('Laboratorio del navegador')
  await until(() => evaluate(`const status = document.querySelector('[data-matrix-filter="Bloqueado"]');
    const row = [...document.querySelectorAll('.functional-matrix tbody tr')].find(item => item.textContent.includes('Compra funcional'));
    return status?.querySelector('strong')?.childNodes[0]?.textContent.trim() === '1'
      && row?.querySelector('[data-label="Estado"]')?.textContent.trim() === 'Bloqueado';`),
  'La vista del laboratorio no reflejó el cambio de la evidencia a Bloqueado')
  assert.equal(await evaluate(`const cards = [...document.querySelectorAll('.matrix-summary > .panel')];
    return new Set(cards.map(card => Math.round(card.getBoundingClientRect().top))).size;`), 1,
  'Los indicadores del laboratorio deben permanecer en una sola fila')
  await click('[data-case-evidence]')
  await heading('Evidencias')
  await shown('#back-to-lab')
  await click('#clear-filters')
  await shown('#filters')
  const attachmentName = 'Descarga funcional ' + Date.now()
  const matrixCaseId = await evaluate(`const labs = await (await fetch('/api/functional-labs')).json();
    const lab = labs.find(item => item.project === 'Proyecto del navegador' && item.cycle === 'Laboratorio del navegador');
    const detail = await (await fetch('/api/functional-labs/' + lab.id)).json();
    return detail.cases.find(item => item.caseId === 'TC-009').id;`)
  const uploaded = await evaluate(`const data = { name: arguments[0], type: 'Boleta', project: 'Proyecto del navegador',
      cycle: 'Laboratorio del navegador', caseId: 'TC-009', variant: 'P04-A', matrixCaseId: arguments[1],
      result: 'Aprobado', status: 'Pendiente' };
    const form = new FormData();
    form.append('data', JSON.stringify(data));
    form.append('attachment', new File(['%PDF-1.7\\nprueba funcional\\n%%EOF'], 'evidencia.pdf', { type: 'application/pdf' }));
    const response = await fetch('/api/evidences', { method: 'POST', body: form });
    return { status: response.status, body: await response.json() };`, attachmentName, matrixCaseId)
  assert.equal(uploaded.status, 201, JSON.stringify(uploaded.body))
  const approvedEvidenceUpdate = await evaluate(`for (const id of arguments) {
      const existing = await (await fetch('/api/evidences/' + id)).json();
      const body = new FormData();
      body.append('data', JSON.stringify({ ...existing, result: 'Aprobado', status: 'Confirmada' }));
      const response = await fetch('/api/evidences/' + id, { method: 'PUT', body });
      if (!response.ok) return { status: response.status, error: await response.text() };
    }
    return { status: 200 };`, evidenceUpload.ids[0], uploaded.body.id)
  assert.equal(approvedEvidenceUpdate.status, 200, JSON.stringify(approvedEvidenceUpdate))
  await click('#clear-filters')
  await until(() => evaluate('return [...document.querySelectorAll("a[data-evidence-download]")].some(link => link.href.endsWith(arguments[0] + "/attachment"))', uploaded.body.id),
    'La evidencia con archivo no apareció con su enlace de descarga en la lista')
  const downloadResult = await evaluate(`const link = [...document.querySelectorAll('a[data-evidence-download]')]
      .find(item => item.href.endsWith(arguments[0] + '/attachment'));
    if (!link) return { found: false };
    const response = await fetch(link.href);
    return { found: true, href: link.getAttribute('href'), status: response.status,
      disposition: response.headers.get('content-disposition'), body: await response.text() };`, uploaded.body.id)
  assert.equal(downloadResult.found, true)
  assert.equal(downloadResult.status, 200)
  assert.match(downloadResult.href, new RegExp('/api/evidences/' + uploaded.body.id + '/attachment$'))
  assert.match(downloadResult.disposition, /attachment/)
  assert.match(downloadResult.body, /prueba funcional/)
  await click('#clear-filters')
  await shown('#filters')
  await type('#filters [name=q]', 'TC-009')
  await click('#filters button[type=submit]')
  await until(() => evaluate('return document.querySelector("#evidence-content")?.textContent.includes("TC-009")'),
    'La búsqueda por ID de caso no encontró las evidencias')
  await evaluate(`window.__originalFetch = window.fetch;
    window.fetch = (input, options) => String(input).startsWith('/api/evidences?')
      ? Promise.resolve(new Response(JSON.stringify({ error: 'Error de búsqueda de prueba' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }))
      : window.__originalFetch(input, options);`)
  await click('#filters button[type=submit]')
  await shown('#evidence-alert')
  assert.equal(await evaluate('return document.querySelector("#evidence-alert").textContent'), 'Error de búsqueda de prueba')
  assert.equal(await evaluate('return Boolean(document.querySelector("#filters"))'), true)
  assert.equal(await evaluate('return document.querySelector("#evidence-content").textContent.trim()'), '')
  await evaluate('window.fetch = window.__originalFetch; delete window.__originalFetch;')
  await click('#matrix-evidence')
  await shown('#evidence-form')
  assert.equal(await evaluate('return document.querySelector("#evidence-attachment")?.accept.includes(".docx")'), true)
  assert.deepEqual(await evaluate(`const form = document.querySelector('#evidence-form');
    return ['project', 'cycle', 'caseId', 'variant'].map(name => {
      const input = form.elements[name];
      return [input.value, input.readOnly];
    });`), [['Proyecto del navegador', true], ['Laboratorio del navegador', true], ['TC-009', true], ['P04-A', false]])
  await click('#close-dialog')
  await click('#back-to-lab')
  await heading('Laboratorio del navegador')
  await shown('[data-case-evidence]')
  assert.equal(await evaluate('return document.querySelector("[data-case-jira]").disabled'), false)
  await click('[data-case-jira]')
  await until(() => evaluate('return document.querySelector("#toast").textContent.includes("quedó en estado Realizado")'),
    'El caso aprobado no confirmó que Jira lo dejó en estado Realizado')
  await until(() => evaluate(`const button = document.querySelector('[data-case-jira]');
    return button?.disabled && Boolean(document.querySelector('a[href^="https://jira.example.test/browse/QA-"]'));`),
  'El caso no quedó bloqueado o no mostró la URL generada por Jira')
  const jiraIssueLink = await evaluate(`return document.querySelector('a[href^="https://jira.example.test/browse/QA-"]')?.href;`)
  const jiraState = await (await fetch(jiraMockOrigin + '/__state')).json()
  const sentIssue = jiraState.issues.find(issue => issue.key === jiraIssueLink.split('/').at(-1))
  assert.ok(sentIssue)
  assert.equal(sentIssue.fields.assignee.accountId, 'jira-self-account')
  assert.match(sentIssue.fields.summary, /TC-009 · P04-A — Compra funcional/, 'El resumen Jira debe incluir la variante')
  assert.equal(sentIssue.status, 'Realizado')
  assert.equal(jiraState.transitionCount, 1)
  assert.equal(sentIssue.attachments.length, 2, 'Jira recibió todas las evidencias existentes al crear la tarea')
  assert.ok(sentIssue.attachments.some(item => item.filename.endsWith('-evidencia-pdf')))

  const addedEvidence = await evaluate(`const labs = await (await fetch('/api/functional-labs')).json();
    const lab = labs.find(item => item.project === 'Proyecto del navegador' && item.cycle === 'Laboratorio del navegador');
    const testCase = (await (await fetch('/api/functional-labs/' + lab.id)).json()).cases.find(item => item.caseId === 'TC-009');
    const canvas = document.createElement('canvas');
    canvas.width = 2; canvas.height = 2;
    canvas.getContext('2d').fillRect(0, 0, 2, 2);
    const bytes = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), value => value.charCodeAt(0));
    const body = new FormData();
    body.append('data', JSON.stringify({ name: 'Nueva evidencia Jira', type: 'Otro', execution: '1',
      result: 'Aprobado', status: 'Confirmada', date: '2026-12-14', time: '12:00', project: lab.project,
      cycle: lab.cycle, caseId: testCase.caseId, variant: testCase.variant, matrixCaseId: testCase.id }));
    body.append('images', new Blob([bytes], { type: 'image/png' }), 'nueva-captura.png');
    const response = await fetch('/api/functional-labs/' + lab.id + '/cases/' + testCase.id + '/evidences',
      { method: 'POST', body });
    return { status: response.status, ids: (await response.json()).ids };`)
  assert.equal(addedEvidence.status, 201)
  assert.equal(addedEvidence.ids.length, 1)
  await click('#back-labs')
  await shown('#functional-search')
  await type('#functional-search [name=q]', 'Proyecto del navegador')
  await click('#functional-search button[type=submit]')
  await until(() => evaluate(`return [...document.querySelectorAll('main tbody tr')]
    .some(row => row.textContent.includes('Laboratorio del navegador'));`), 'No se pudo volver al laboratorio para actualizar Jira')
  await evaluate(`const row = [...document.querySelectorAll('main tbody tr')]
    .find(item => item.textContent.includes('Laboratorio del navegador'));
    row?.querySelector('[data-lab]')?.click();`)
  await heading('Laboratorio del navegador')
  await until(() => evaluate(`return document.querySelector('[data-case-jira]')?.textContent.trim() === 'Actualizar Jira';`),
    'La evidencia nueva no habilitó Actualizar Jira')
  await click('[data-case-jira]')
  await until(() => evaluate('return document.querySelector("#toast").textContent.includes("quedó en estado Realizado")'),
    'Actualizar Jira no conservó el estado Realizado del caso aprobado')
  await until(async () => {
    const state = await (await fetch(jiraMockOrigin + '/__state')).json()
    return state.createCount === 1 && state.transitionCount === 1 && state.issues[0].attachments.length === 3
  }, 'Jira no recibió solo la evidencia nueva en la tarea existente')
  await click('[data-case-view]')
  await shown('#case-view-evidence')
  assert.equal(await evaluate('return document.querySelector("#case-view-evidence .evidence-view-count")?.textContent'), '(3)')
  assert.deepEqual(await evaluate(`const field = document.querySelector('#case-form [name=jiraTicketUrl]');
    return [field.value, field.readOnly];`), [jiraIssueLink, true])
  await click('#case-view-evidence')
  await heading('Evidencias')
  await shown('#back-to-lab')
  await click('#back-to-lab')
  await heading('Laboratorio del navegador')
  await click('[data-case-view]')
  await shown('#case-view-evidence')
  await click('#close-dialog')
  await click('[data-case-upload]')
  await shown('#evidence-form')
  assert.equal(await evaluate('return document.querySelector("#modal [data-ocr-adaptive]").checked'), true)
  assert.equal(await evaluate('return document.querySelector("#evidence-form [name=caseId]").value'), 'TC-009')
  assert.equal(await evaluate('return document.querySelector("#evidence-form [name=project]").readOnly'), true)
  await click('#close-dialog')
  await click('[data-view=evidences]')
  await shown('#matrix-evidence')
  assert.equal(await visible('#back-to-lab'), false)
  await click('#matrix-evidence')
  await shown('#matrix-choices')
  await evaluate(`const project = document.querySelector('[name=projectId]');
    project.value = Array.from(project.options).find(option => option.textContent === 'Proyecto del navegador').value;
    project.dispatchEvent(new Event('change'));
    const select = document.querySelector('[name=lab]');
    select.value = Array.from(select.options).find(option => option.textContent.includes('Laboratorio del navegador')).value;
    select.dispatchEvent(new Event('change'));`)
  await shown('[data-pick-case]')
  await click('[data-pick-case]')
  await shown('#evidence-form')
  assert.equal(await evaluate('return document.querySelector("#evidence-form [name=cycle]").value'), 'Laboratorio del navegador')
  await click('#close-dialog')
  await click('#matrix-evidence')
  await shown('#matrix-choices')
  await evaluate(`const project = document.querySelector('[name=projectId]');
    project.value = [...project.options].find(option => option.textContent === 'Proyecto del navegador').value;
    project.dispatchEvent(new Event('change'));
    const lab = document.querySelector('[name=lab]');
    lab.value = [...lab.options].find(option => option.textContent === 'Laboratorio del navegador').value;
    lab.dispatchEvent(new Event('change'));`)
  await shown('#matrix-create-case')
  await click('#matrix-create-case')
  await type('#case-form [name=caseId]', 'TC-DESDE-EVIDENCIA')
  await type('#case-form [name=name]', 'Caso creado desde Evidencias')
  await type('#case-form [name=businessFunction]', 'Compra con puntos')
  await type('#case-form [name=emailTemplate]', 'Confirmación POS')
  await type('#case-form [name=channel]', 'Web')
  await click('#case-form button.primary')
  await shown('#evidence-form')
  assert.equal(await evaluate('return document.querySelector("#evidence-form [name=caseId]").value'), 'TC-DESDE-EVIDENCIA')
  await click('#close-dialog')
  await click('[data-view=functional]')
  await shown('[data-case-edit]')
  await evaluate(`const row = [...document.querySelectorAll('main tbody tr')]
    .find(item => item.textContent.includes('TC-DESDE-EVIDENCIA'));
    row?.querySelector('[data-case-edit]')?.click();`)
  assert.deepEqual(await evaluate(`const form = document.querySelector('#case-form');
    return [form.elements.businessFunction.value, form.elements.emailTemplate.value, form.elements.channel.value];`),
  ['Compra con puntos', 'Confirmación POS', 'Web'])
  await click('#close-dialog')
  await click('[data-view=reports]')
  await shown('#project-report')
  await click('#project-report')
  await shown('#export-form [name=project]')
  assert.equal(await visible('#export-form [name=group]'), false)
  assert.equal(await visible('#export-form [name=privacy]'), false)
  assert.equal(await evaluate('return document.querySelector("#export-form [name=name]").value'), 'Resumen de ejecución')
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
  await click('[data-view=reports]')
  let reportRows = []
  await until(async () => {
    reportRows = await evaluate(`return [...document.querySelectorAll('main tbody tr')].map(row =>
      [...row.cells].map(cell => cell.innerText.trim()));`)
    return reportRows.some(row => row[0]?.includes('Resumen de ejecución') && row[1] === 'XLSX' && row[3] === '2')
  }, async () => 'La bandeja no mostró el reporte resumen del laboratorio: ' + JSON.stringify(reportRows))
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
  assert.deepEqual(await evaluate(`const button = document.querySelector('[data-case-evidence]');
    return [button.querySelector('span:first-child')?.textContent, button.querySelector('.evidence-view-count')?.textContent];`),
  ['Ver evidencias', '(3)'])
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
  await until(() => evaluate(`const rows = [...document.querySelectorAll('#dashboard-detail tbody tr')];
    return rows.length === 1 && rows[0].textContent.includes('Laboratorio renombrado');`),
  'El Dashboard no mostró únicamente las ejecuciones del laboratorio filtrado')
  await click('[data-view=functional]')
  await shown('[data-case-edit]')
  await click('[data-case-edit]')
  assert.equal(await evaluate('return document.querySelector("#case-form [name=caseId]").value'), 'TC-009')
  await click('#close-dialog')
  await click('[data-case-delete]')
  await click('#confirm-delete')
  await until(() => evaluate(`return ![...document.querySelectorAll('main tbody tr')]
    .some(row => row.querySelector('[data-label="Caso"]')?.textContent.includes('TC-009'));`), 'El caso eliminado sigue en la matriz')
  await shown('#back-labs')
  await click('#back-labs')
  await shown('#functional-search')
  await click('#clear-functional-search')
  await shown('[data-edit-lab]')
  await click('[data-edit-lab]')
  await shown('#lab-form')
  await click('#close-dialog')
  await click('[data-delete-lab]')
  await type('#delete-confirmation', 'ELIMINAR')
  await click('#confirm-delete')
  await until(() => evaluate(`return ![...document.querySelectorAll('main tbody tr')]
    .some(row => row.textContent.includes('Laboratorio del navegador'));`),
  'El laboratorio eliminado sigue en el listado')
  await until(() => evaluate('return !document.querySelector("#modal").open'), 'El diálogo de eliminación sigue abierto')
  await click('#new-lab')
  await shown('#lab-form')
  await type('#lab-form [name=project]', 'Proyecto sin Jira · navegador')
  await evaluate(`const team = document.querySelector('#lab-form [name=teamId]');
    if (team?.options.length > 1) {
      team.value = team.options[1].value;
      team.dispatchEvent(new Event('change', { bubbles: true }));
    }`)
  await type('#lab-form [name=cycle]', 'Laboratorio sin Jira · navegador')
  await click('#lab-form button[type=submit]')
  await heading('Laboratorio sin Jira · navegador')
  await click('#new-case')
  await type('#case-form [name=caseId]', 'TC-SIN-JIRA')
  await type('#case-form [name=name]', 'Caso sin Jira')
  await click('#case-form button.primary')
  await shown('[data-case-jira]')
  assert.deepEqual(await evaluate(`const button = document.querySelector('[data-case-jira]');
    return [button.disabled, getComputedStyle(button).cursor, Boolean(button.title)];`), [true, 'not-allowed', true])
  assert.equal(await evaluate(`window.__fetchBeforeDisabledHover = window.fetch;
    let jiraCalls = 0;
    window.fetch = (...args) => { if (String(args[0]).includes('/jira')) jiraCalls++; return window.__fetchBeforeDisabledHover(...args); };
    const button = document.querySelector('[data-case-jira]');
    button.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    window.fetch = window.__fetchBeforeDisabledHover;
    delete window.__fetchBeforeDisabledHover;
    return jiraCalls;`), 0, 'pasar el mouse sobre el botón deshabilitado no debe enviar a Jira')

  await click('#back-labs')
  await shown('#new-lab')
  await click('#new-lab')
  await shown('#lab-form')
  await type('#lab-form [name=project]', 'Proyecto Jira inexistente · navegador')
  await evaluate(`const team = document.querySelector('#lab-form [name=teamId]');
    if (team?.options.length > 1) {
      team.value = team.options[1].value;
      team.dispatchEvent(new Event('change', { bubbles: true }));
    }`)
  await type('#lab-form [name=cycle]', 'Laboratorio Jira inexistente · navegador')
  await type('#lab-form [name=jiraProjectUrl]', 'https://jira.example.test/projects/MISSING')
  await click('#lab-form button[type=submit]')
  await heading('Laboratorio Jira inexistente · navegador')
  await click('#new-case')
  await type('#case-form [name=caseId]', 'TC-JIRA-ERROR')
  await type('#case-form [name=name]', 'Caso con proyecto Jira inexistente')
  await click('#case-form button.primary')
  await shown('[data-case-jira]')
  await click('[data-case-jira]')
  await until(() => evaluate(`const toast = document.querySelector('#toast');
    return toast?.textContent.includes('MISSING') && !document.querySelector('[data-case-jira]')?.disabled;`),
  'El error de Jira debe explicar el proyecto inválido y permitir reintentar')
  await click('[data-view=nonFunctional]')
  await heading('No Funcionales')
  await shown('#new-test-record')
  await click('#new-test-record')
  await shown('#test-record-form')
  await evaluate(`const select = document.querySelector('#test-record-form [name=project]');
    select.value = [...select.options].find(option => option.value).value;`)
  await type('#test-record-form [name=name]', 'Carga desde el navegador')
  await type('#test-record-form [name=observations]', 'Preparada para ejecutar')
  await click('#test-record-form button[type=submit]')
  const testId = await until(() => evaluate(`return [...document.querySelectorAll('[data-non-functional]')].find(button =>
    button.textContent === 'Carga desde el navegador')?.dataset.nonFunctional;`),
  async () => 'La prueba no funcional no apareció en la lista: ' + await evaluate(`return JSON.stringify({
    error: document.querySelector('#test-record-error')?.textContent,
    page: document.querySelector('main')?.innerText.slice(0, 500), modalOpen: document.querySelector('#modal')?.open
  });`))
  await click('[data-non-functional="' + testId + '"]')
  await shown('#non-functional-form [name=result]')
  assert.equal(await evaluate('return document.querySelector("#non-functional-form [name=result]").value'), 'Pendiente')
  assert.ok(await evaluate('return document.querySelector("#non-functional-form").textContent.includes("k6")'))
  await click('#non-functional-form [name=result] option[value=Fallado]')
  await interact('#non-functional-form [name=observations]', 'clear', {})
  await type('#non-functional-form [name=observations]', 'Umbral de carga excedido')
  await evaluate(`const input = document.querySelector('#non-functional-form #test-record-file');
    const transfer = new DataTransfer();
    transfer.items.add(new File(['<h1>Reporte de carga</h1>'], 'carga.html', { type: 'text/html' }));
    input.files = transfer.files;`)
  await click('#non-functional-form button[type=submit]')
  await until(() => evaluate(`const form = document.querySelector('#non-functional-form');
    return !form?.elements.result && form?.textContent.includes('Fallado')
      && form.elements.observations.value === 'Umbral de carga excedido';`), 'El detalle no conservó el estado y las observaciones')
  await shown('#non-functional-form a[download]')
  await click('#non-functional-report')
  await shown('.test-report-frame')
  await shown('#back-to-non-functional')
  await click('#back-to-non-functional')
  await shown('#non-functional-form')
  await click('#close-dialog')
  await click('[data-view=security]')
  await heading('Seguridad')
  await click('#new-test-record')
  await shown('#test-record-form')
  await evaluate(`const select = document.querySelector('#test-record-form [name=project]');
    select.value = [...select.options].find(option => option.value).value;`)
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

test('el administrador cambia el estado de una plantilla desde el editor y gestiona usuarios', async () => {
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
  const teamName = 'Equipo navegador ' + randomUUID()
  await type('#team-create-form [name=name]', teamName)
  await evaluate('window.scrollTo(0, document.body.scrollHeight)')
  await click('#team-create-form button[type=submit]')
  await until(() => evaluate(`return document.querySelector('main').textContent.includes(arguments[0]);`, teamName), async () =>
    'No se creó el team desde Usuarios: ' + await evaluate(`return JSON.stringify({
      input: document.querySelector('#team-create-form [name=name]')?.value,
      error: document.querySelector('#team-create-error')?.textContent,
      teamRows: [...document.querySelectorAll('#teams-list [data-team-row]')].map(row => row.textContent.trim())
    });`))
  const teamId = await evaluate(`return document.querySelector('#teams-list [data-team-row]')?.dataset.teamRow
    && [...document.querySelectorAll('#teams-list [data-team-row]')].find(row => row.textContent.includes(arguments[0])).dataset.teamRow;`, teamName)
  await evaluate(`const row = [...document.querySelectorAll('main tbody tr')].find(item => item.textContent.includes(arguments[0]));
    row.querySelector('[data-account]').click();`, editor)
  await shown('#account')
  await evaluate(`const checkbox = [...document.querySelectorAll('#account [name=teamId]')]
    .find(input => input.parentElement.textContent.includes(arguments[0])); checkbox.checked = true;`, teamName)
  await click('#account button[type=submit]')
  await until(() => evaluate(`return [...document.querySelectorAll('main tbody tr')]
    .some(row => row.textContent.includes(arguments[0]) && row.textContent.includes(arguments[1]));`, editor, teamName),
  'No se asignó el team al usuario')
  await until(() => evaluate(`return document.querySelector('#teams-list [data-team-row="' + arguments[0] + '"] .team-members')
    ?.textContent.includes(arguments[1]);`, teamId, editor), 'El team no mostró su usuario asignado a la derecha')
  assert.equal(await visible('#user-team-form'), false, 'La asignación debe quedar dentro de Administrar usuario')
  assert.equal(await visible('[data-delete-team]'), false, 'Los equipos no deben poder eliminarse desde Usuarios')
  await click('[data-view=functional]')
  await shown('#new-lab')
  await click('#new-lab')
  await shown('#lab-form')
  const assignedProject = 'Proyecto navegador ' + randomUUID()
  await type('#lab-form [name=project]', assignedProject)
  await type('#lab-form [name=cycle]', 'Laboratorio navegador')
  await evaluate(`document.querySelector('#lab-form [name=teamId]').value = arguments[0];`, teamId)
  await click('#lab-form button[type=submit]')
  await until(() => evaluate(`return document.querySelector('main').textContent.includes(arguments[0]);`, assignedProject),
    'No se creó el proyecto y laboratorio con el team seleccionado')
  await click('[data-view=templates]')
  await heading('Plantillas OCR')
  await click('#new-template')
  await click('#template-kind-manual')
  await type('#template-form [name=name]', 'Plantilla de navegador')
  await click('#template-form [name=mode] option[value=position]')
  await type('#template-form [name=aliases]', 'FOLIO | N° BOLETA')
  await click('#template-form [name=direction] option[value=right]')
  await click('#template-form [name=zone] option[value=top]')
  await click('#add-position')
  await click('#template-form button[type=submit]')
  await shown('[data-toggle-template][data-active=false]')
  await click('[data-toggle-template][data-active=false]')
  await shown('[data-toggle-template][data-active=true]')
  const stateSelector = '#template-form select[name=active]'
  await click('[data-template]')
  await shown(stateSelector)
  assert.equal(await evaluate('return document.querySelector(arguments[0]).value', stateSelector), 'true')
  await click(stateSelector + ' option[value=false]')
  await click('#template-form button[type=submit]')
  await shown('[data-toggle-template][data-active=false]')
  await click('[data-template]')
  await shown(stateSelector)
  assert.equal(await evaluate('return document.querySelector(arguments[0]).value', stateSelector), 'false')
  await click(stateSelector + ' option[value=true]')
  await click('#template-form button[type=submit]')
  await shown('[data-toggle-template][data-active=true]')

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
  assert.equal(await visible(stateSelector), false)
  assert.equal(await visible('#template-form button[type=submit]'), false)
  await click('#close-dialog')
  await click('#logout')
  await login(viewer, password)
  assert.equal(await visible('[data-view=templates]'), false)
  assert.equal(await visible('[data-view=users]'), false)
  assert.equal(await visible('[data-view=audit]'), false)
  await shown('[data-view=evidences]')
})

test('las plantillas OCR, el idioma y los filtros de calidad del Dashboard funcionan en navegador', async () => {
  await webdriver(session + '/cookie', 'DELETE')
  await webdriver(session + '/url', 'POST', { url: origin })
  await login('admin@evitest.test', 'EvitestDemo2026!')
  await click('[data-view=templates]')
  await shown('#new-template')
  await click('#new-template')
  await shown('#template-kind-manual')
  await click('#template-kind-text')
  await type('#text-template-form [name=name]', 'Boleta desde texto · navegador')

  async function sample(amount) {
    await evaluate(`const canvas = document.createElement('canvas');
      canvas.width = 850; canvas.height = 380;
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff'; context.fillRect(0, 0, 850, 380);
      context.fillStyle = '#000'; context.font = '48px sans-serif';
      context.fillText('BOLETA', 42, 75);
      context.fillText('TOTAL A PAGAR $' + arguments[0], 42, 180);
      const png = Uint8Array.from(atob(canvas.toDataURL().split(',')[1]), byte => byte.charCodeAt(0));
      const input = document.querySelector('#text-template-image');
      const transfer = new DataTransfer();
      transfer.items.add(new File([png], 'boleta.png', { type: 'image/png' }));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change'));`, amount)
    await until(() => evaluate('return document.querySelector("#text-template-preview").hidden === false'), 'No se abrió la imagen de referencia')
  }

  await sample('9.990')
  await click('#text-template-read')
  await shown('#text-template-recognized')
  assert.equal(await evaluate(`const source = document.querySelector('#text-template-recognized');
    const match = source.value.match(/\\$?9\\.990/);
    if (!match) return false;
    source.focus();
    source.setSelectionRange(match.index, match.index + match[0].length);
    return true;`), true)
  await click('#text-template-mapping [name=field] option[value=total]')
  await click('#text-template-assign')
  await click('#text-template-test')
  await until(() => evaluate('return document.querySelector("#text-template-results tbody")?.textContent.includes("9.990")'),
    'La plantilla no interpretó el monto de ejemplo')
  await click('#text-template-form button[type=submit]')
  await until(() => evaluate('return !document.querySelector("#modal").open && Array.from(document.querySelectorAll("main tbody tr")).some(row => row.textContent.includes("Boleta desde texto · navegador") && row.textContent.includes("Tipo 2"))'),
    'La plantilla tipo 2 no apareció en la lista')
  const editorId = await evaluate(`return Array.from(document.querySelectorAll("main tbody tr")).find(row =>
    row.textContent.includes("Boleta desde texto · navegador")).querySelector("[data-template]").dataset.template;`)
  await click('[data-template="' + editorId + '"]')
  await shown('#text-template-preview')
  await sample('12.490')
  await until(() => evaluate('return !document.querySelector("#text-template-test").disabled'), 'El editor no permite probar el mapeo')
  await click('#text-template-test')
  await until(() => evaluate('return document.querySelector("#text-template-results tbody")?.textContent.includes("12.490")'),
    'La plantilla no reconoció el monto nuevo')
  const recognizedRow = 'FECHA HORA LOCAL CA: TRX ID\n03/12/26 :15:03 1501:03 007040'
  for (const [field, value, column] of [['date', '03/12/26', 1], ['time', '15:03', 2]]) {
    await click('#text-template-mapping [name=field] option[value=' + field + ']')
    await evaluate(`const source = document.querySelector('#text-template-recognized');
      source.value = arguments[0];
      const start = source.value.indexOf(arguments[1]);
      source.setSelectionRange(start, start + arguments[1].length);`, recognizedRow, value)
    await click('#text-template-assign')
    assert.ok(await evaluate(`const row = document.querySelector('[data-remove-text-field="' + arguments[0] + '"]')?.parentElement;
      return row?.textContent.includes('columna ' + arguments[1]);`, field, column))
  }
  await click('#text-template-form button[type=submit]')
  await until(() => evaluate('return !document.querySelector("#modal").open'), 'No se guardaron las columnas de fecha y hora')
  await shown('[data-template="' + editorId + '"]')
  await click('[data-template="' + editorId + '"]')
  await shown('[data-remove-text-field=date]')
  await shown('[data-remove-text-field=time]')
  await click('#text-template-mapping [name=field] option[value=total]')
  await type('#text-template-form [name=keywords]', 'TOTAL A PAGAR | TOTAL')
  await click('#text-template-keywords')
  assert.ok(await evaluate('return document.querySelector("[data-remove-text-field=total]").parentElement.textContent.includes("TOTAL A PAGAR | TOTAL")'))
  await click('#close-dialog')

  await click('#new-template')
  await click('#template-kind-regex')
  assert.equal(await evaluate('return document.querySelector("#modal [data-ocr-adaptive]").checked'), true)
  await type('#text-template-form [name=name]', 'Monto Regex · navegador')
  await sample('9.990')
  await click('#text-template-read')
  await shown('#text-template-recognized')
  await evaluate(`const source = document.querySelector('#text-template-recognized');
    source.value = 'TOTAL A PAGAR $12.490';
    source.dispatchEvent(new Event('input'));`)
  await click('#text-template-mapping [name=field] option[value=total]')
  await type('#text-template-form [name=pattern]', String.raw`^TOTAL A PAGAR[ \t]+\$(?<valor>[0-9.]+)`)
  await click('#text-template-regex')
  await click('#text-template-test')
  await until(() => evaluate('return document.querySelector("#text-template-results tbody")?.textContent.includes("12.490")'),
    'La plantilla Regex no usó la vista previa corregida')
  await click('#text-template-form button[type=submit]')
  await until(() => evaluate(`return !document.querySelector('#modal').open
    && [...document.querySelectorAll('main tbody tr')].some(row => row.textContent.includes('Monto Regex · navegador')
      && row.textContent.includes('Tipo 3'));`), 'La plantilla Regex no quedó guardada como Tipo 3')

  await click('#profile')
  await shown('#preferences-form [name=language]')
  await click('#preferences-form [name=language] option[value=en]')
  await click('#preferences-form button[type=submit]')
  await heading('My account')
  assert.equal(await evaluate('return document.documentElement.lang'), 'en')
  assert.equal(await evaluate('return document.querySelector("#workspace .brand small").textContent'), 'Test Management')

  for (const [view, title] of [
    ['dashboard', 'Dashboard'], ['functional', 'Functional tests'], ['nonFunctional', 'Non-functional'],
    ['security', 'Security'], ['templates', 'OCR templates'], ['audit', 'Audit'], ['users', 'Users']
  ]) {
    await click('[data-view="' + view + '"]')
    await heading(title)
    if (view === 'users') {
      const usersText = await evaluate('return document.querySelector("main").innerText')
      assert.match(usersText, /Connection status/)
      assert.match(usersText, /Online/)
    }
  }

  await click('[data-view=evidences]')
  await heading('Evidence')
  const evidenceText = await evaluate('return document.querySelector("main").innerText')
  assert.match(evidenceText, /Record evidence/)
  assert.match(evidenceText, /Evidence inbox/)
  assert.match(evidenceText, /Advanced filters/)
  assert.equal(await evaluate('return document.querySelector("#filters [name=q]").placeholder'),
    'Case, variant, name, reference number, project, store, total...')
  const searchAlignment = await evaluate(`const input = document.querySelector('#filters [name=q]').getBoundingClientRect();
    const buttons = [...document.querySelectorAll('#filters .evidence-search-toolbar > button')]
      .map(button => button.getBoundingClientRect().bottom);
    return buttons.map(bottom => Math.abs(bottom - input.bottom));`)
  assert.ok(searchAlignment.every(offset => offset <= 2), 'Los botones no están alineados con el campo de búsqueda')

  await click('[data-view=reports]')
  await heading('Reports')
  const reportText = await evaluate('return document.querySelector("main").innerText')
  assert.match(reportText, /Find and download files generated for your tests\./)
  assert.match(reportText, /Report by project or lab/)
  assert.match(reportText, /Group by/)
  assert.match(reportText, /Created from/)
  assert.match(reportText, /Created to/)

  await click('#profile')
  await shown('#preferences-form [name=language]')
  await click('#preferences-form [name=language] option[value=ja]')
  await click('#preferences-form button[type=submit]')
  await heading('マイアカウント')
  assert.equal(await evaluate('return document.documentElement.lang'), 'ja')
  assert.equal(await evaluate('return document.querySelector("#workspace .brand small").textContent'), 'テスト管理')
  for (const [view, title] of [
    ['dashboard', 'ダッシュボード'], ['functional', '機能テスト'], ['nonFunctional', '非機能テスト'],
    ['security', 'セキュリティ'], ['templates', 'OCRテンプレート'], ['audit', '監査'], ['users', 'ユーザー'],
    ['evidences', '証拠'], ['reports', 'レポート']
  ]) {
    await click('[data-view="' + view + '"]')
    await heading(title)
  }

  await click('#profile')
  await heading('マイアカウント')
  await click('#preferences-form [name=language] option[value=es]')
  await click('#preferences-form button[type=submit]')
  await heading('Mi cuenta')
  assert.equal(await evaluate('return document.documentElement.lang'), 'es')
  assert.equal(await evaluate('return document.querySelector("#workspace .brand small").textContent'), 'GESTIÓN DE PRUEBAS')
  await click('[data-view=evidences]')
  await heading('Evidencias')
  assert.equal((await evaluate('return document.querySelector("main").innerText')).includes('Bandeja de evidencias'), true)
  await click('[data-view=reports]')
  await heading('Reportes')
  assert.equal((await evaluate('return document.querySelector("main").innerText')).includes('Reporte por proyecto o laboratorio'), true)

  const fixture = await evaluate(`const suffix = Date.now() + '-' + Math.random().toString(36).slice(2);
    const teams = await (await fetch('/api/teams')).json();
    const project = 'Dashboard navegador ' + suffix;
    const cycle = 'Calidad por función ' + suffix;
    const labResponse = await fetch('/api/functional-labs', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project, cycle, teamId: teams[0].id }) });
    const lab = await labResponse.json();
    if (!labResponse.ok) return { error: lab.error || labResponse.status };
    const detail = await (await fetch('/api/functional-labs/' + lab.id)).json();
    const canvas = document.createElement('canvas');
    canvas.width = 2; canvas.height = 2; canvas.getContext('2d').fillRect(0, 0, 2, 2);
    const image = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), value => value.charCodeAt(0));
    const specs = [
      { caseId: 'TC-BROWSER-APP', name: 'Aprobado', businessFunction: 'Ventas navegador', result: 'Aprobado', status: 'Confirmada' },
      { caseId: 'TC-BROWSER-REV', name: 'En revisión', businessFunction: 'Ventas navegador', result: 'Aprobado', status: 'Pendiente' },
      { caseId: 'TC-BROWSER-FAIL', name: 'Fallido', businessFunction: 'Operaciones navegador', result: 'Fallido', status: 'Confirmada' },
      { caseId: 'TC-BROWSER-BLOCK', name: 'Bloqueado', businessFunction: 'Operaciones navegador', result: 'Bloqueado', status: 'Confirmada' },
      { caseId: 'TC-BROWSER-EMPTY', name: 'Sin evidencia', businessFunction: 'Ventas navegador' }
    ];
    for (const spec of specs) {
      const item = detail.cases.find(testCase => testCase.caseId === spec.caseId)
        || await (async () => {
          const response = await fetch('/api/functional-labs/' + lab.id + '/cases', { method: 'POST',
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(spec) });
          const created = await response.json();
          if (!response.ok) throw new Error(created.error || 'No se pudo crear un caso de prueba.');
          return { ...spec, id: created.id };
        })();
      if (!spec.result) continue;
      const data = { name: spec.name, type: 'Otro', execution: '1', result: spec.result, status: spec.status,
        date: '2026-12-14', time: '12:00', project, cycle, caseId: spec.caseId };
      const body = new FormData();
      body.append('data', JSON.stringify(data));
      body.append('images', new Blob([image], { type: 'image/png' }), 'dashboard.png');
      const response = await fetch('/api/functional-labs/' + lab.id + '/cases/' + item.id + '/evidences',
        { method: 'POST', body });
      if (!response.ok) throw new Error((await response.text()).slice(0, 300));
    }
    return { project, projectId: lab.projectId, cycle, sales: 'Ventas navegador', operations: 'Operaciones navegador' };`)
  assert.equal(fixture.error, undefined, fixture.error)

  await click('[data-view=dashboard]')
  await heading('Dashboard')
  async function checkQualityMetric(metric, expectedRows) {
    await shown('[data-metric="' + metric + '"]')
    await click('[data-metric="' + metric + '"]')
    let actualRows
    await until(async () => {
      actualRows = await evaluate(`return [...document.querySelectorAll('.business-function-analytics tbody tr')].map(row =>
        [row.cells[0].innerText.trim(), ...[...row.cells].slice(1, 6).map(cell => Number(cell.textContent.trim()) || 0)]);`)
      return actualRows.length > 0
    }, 'El indicador ' + metric + ' no actualizó la calidad por función')
    actualRows.sort((left, right) => left[0].localeCompare(right[0]))
    expectedRows.sort((left, right) => left[0].localeCompare(right[0]))
    const fixtureRows = actualRows.filter(row => [fixture.sales, fixture.operations].includes(row[0]))
    assert.deepEqual(fixtureRows, expectedRows, 'La tabla de calidad no aplicó el filtro ' + metric)
    await click('#dashboard-clear-metric')
    await until(() => evaluate('return !document.querySelector("#dashboard-clear-metric")'),
      'No se pudo limpiar el filtro ' + metric)
  }
  await checkQualityMetric('cases', [
    [fixture.operations, 1, 0, 1, 0, 1], [fixture.sales, 0, 1, 0, 1, 1]
  ])
  await checkQualityMetric('inReview', [[fixture.sales, 0, 0, 0, 1, 0]])
  await checkQualityMetric('approved', [[fixture.sales, 0, 1, 0, 0, 1]])
  await checkQualityMetric('failed', [[fixture.operations, 1, 0, 0, 0, 1]])
  await checkQualityMetric('blocked', [[fixture.operations, 0, 0, 1, 0, 0]])
  await checkQualityMetric('pendingCases', [[fixture.sales, 0, 0, 0, 1, 0]])
})

test('copiar un caso precarga sus campos y deja vacía la variante para crear una copia editable', async () => {
  await webdriver(session + '/cookie', 'DELETE')
  await webdriver(session + '/url', 'POST', { url: origin })
  await login('admin@evitest.test', 'EvitestDemo2026!')

  const project = 'Proyecto copia ' + randomUUID()
  const cycle = 'Laboratorio copia ' + randomUUID()
  const sourceCaseId = 'TC-COPY-SOURCE'
  const lab = await evaluate(`const teams = await (await fetch('/api/teams')).json();
    const response = await fetch('/api/functional-labs', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: arguments[0], cycle: arguments[1], teamId: teams[0].id }) });
    const createdLab = await response.json();
    if (!response.ok) throw new Error(createdLab.error || 'No se pudo crear el laboratorio de prueba.');
    const createdCase = await fetch('/api/functional-labs/' + createdLab.id + '/cases', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: arguments[2], variant: 'S01', name: 'Ingreso titular',
        businessFunction: 'Ventas', emailTemplate: 'Confirmación POS', channel: 'Web',
        steps: 'Ingresar datos y confirmar', expected: 'La compra queda registrada' }) });
    const caseBody = await createdCase.json();
    if (!createdCase.ok) throw new Error(caseBody.error || 'No se pudo crear el caso original.');
    return { id: createdLab.id, caseId: caseBody.id };`, project, cycle, sourceCaseId)

  await click('[data-view=functional]')
  await evaluate(`document.querySelector('#back-labs')?.click()`)
  await shown('#functional-search')
  await until(() => visible('[data-lab="' + lab.id + '"]'), 'El laboratorio de copia no apareció en la lista')
  await click('[data-lab="' + lab.id + '"]')
  await heading(cycle)
  await shown('[data-case-copy]')
  await click('[data-case-copy]')
  await shown('#case-form')
  assert.deepEqual(await evaluate(`const form = document.querySelector('#case-form');
    return ['caseId', 'variant', 'name', 'businessFunction', 'emailTemplate', 'channel', 'steps', 'expected']
      .map(name => [name, form.elements[name].value]);`), [
    ['caseId', sourceCaseId], ['variant', ''], ['name', 'Ingreso titular'], ['businessFunction', 'Ventas'],
    ['emailTemplate', 'Confirmación POS'], ['channel', 'Web'], ['steps', 'Ingresar datos y confirmar'],
    ['expected', 'La compra queda registrada']
  ])

  const copyCaseId = 'TC-COPY-NEW-' + randomUUID().slice(0, 8)
  for (const [name, value] of Object.entries({ caseId: copyCaseId, variant: 'P01', name: 'Ingreso Prime',
    businessFunction: 'Atención preferente', emailTemplate: 'Confirmación Prime', channel: 'App',
    steps: 'Ingresar como Prime y confirmar', expected: 'La compra Prime queda registrada' })) {
    await interact('#case-form [name=' + name + ']', 'clear', {})
    await type('#case-form [name=' + name + ']', value)
  }
  await click('#case-form button.primary')
  const detail = await until(async () => {
    const result = await evaluate(`const response = await fetch('/api/functional-labs/' + arguments[0]);
      return response.json();`, lab.id)
    return result.cases?.length === 2 ? result : false
  }, 'La copia del caso no apareció en la matriz')
  const source = detail.cases.find(item => item.id === lab.caseId)
  const copy = detail.cases.find(item => item.caseId === copyCaseId)
  assert.equal(source.variant, 'S01')
  assert.equal(source.name, 'Ingreso titular')
  assert.deepEqual([copy.variant, copy.name, copy.businessFunction, copy.emailTemplate, copy.channel,
    copy.steps, copy.expected, Number(copy.evidenceCount)], ['P01', 'Ingreso Prime', 'Atención preferente',
    'Confirmación Prime', 'App', 'Ingresar como Prime y confirmar', 'La compra Prime queda registrada', 0])
})
