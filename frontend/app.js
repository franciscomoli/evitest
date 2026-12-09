const $ = (selector, root = document) => root.querySelector(selector)
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]
const main = $('#main')
const modal = $('#modal')
const dialog = $('#dialog-content')
const roles = { admin: 'Administrador', editor: 'Editor QA', viewer: 'Lector' }
const views = { dashboard: 'Dashboard', evidences: 'Evidencias', functional: 'Pruebas funcionales',
  nonFunctional: 'No Funcionales', security: 'Seguridad',
  reports: 'Reportes', templates: 'Plantillas OCR', audit: 'Auditoría', users: 'Usuarios' }
const types = ['Boleta', 'Comprobante de pago', 'Nota de crédito', 'Otro', 'Loyalty members view', 'transaction amount view']
const results = ['Pendiente', 'Aprobado', 'Fallido', 'Bloqueado']
const groups = { caseId: 'Caso de prueba', type: 'Tipo de documento', date: 'Fecha del documento' }
const fields = {
  name: 'Nombre de la evidencia', type: 'Tipo de documento', folio: 'Folio', date: 'Fecha del documento',
  time: 'Hora', total: 'Total', store: 'Tienda', terminal: 'Caja o terminal', payment: 'Medio de pago',
  originalFolio: 'Folio de venta original', project: 'Proyecto', cycle: 'Laboratorio', caseId: 'ID de caso',
  variant: 'Variante', execution: 'Ejecución', result: 'Resultado', environment: 'Ambiente',
  testUser: 'Usuario de prueba', observations: 'Observaciones', memberid: 'Member ID'
}
const paths = {
  brand: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="m8 12 3 3 5-6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  dashboard: '<path d="M4 19h16M7 15v-4m5 4V5m5 10V8"/>',
  functional: '<path d="M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 15h8"/>',
  nonFunctional: '<path d="M3 17a9 9 0 1 1 18 0M12 17l4-6M3 17h4m10 0h4"/><circle cx="12" cy="17" r="1"/>',
  report: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  shield: '<path d="M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10zM9 12l2 2 4-4"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2m1-15a3 3 0 1 1 0 6m2 3c2 0 3 2 3 4v2"/>',
  logout: '<path d="M10 4H4v16h6m4-4 4-4-4-4m4 4H9"/>',
  bell: '<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 20a2 2 0 0 0 4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  camera: '<path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="3"/>',
  filter: '<path d="M4 7h16M7 12h10m-7 5h4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  export: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1"/><path d="m3 18 6-6 4 4 3-3 5 5"/>'
}
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + paths[name] + '</svg>'
for (const target of $$('[data-icon]')) target.innerHTML = icon(target.dataset.icon)

let user
let current = 'evidences'
let page = 1
let filters = {}
let reportFilters = {}
let dashboardFilters = {}
let dashboardPage = 1
let dashboardMetric = ''
const listPages = { nonFunctional: 1, security: 1, reports: 1, audit: 1, users: 1 }
let activeLab = ''
let evidenceMatrixContext
let selected = new Set()
let pendingEditor
let cleanup
let toastTimer
let loadRevision = 0
const canEdit = () => user?.role !== 'viewer'
const admin = () => user?.role === 'admin'

function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char])
}

async function api(path, options = {}) {
  const response = await fetch('/api' + path, {
    method: options.method,
    body: options.data instanceof FormData ? options.data : JSON.stringify(options.data),
    headers: options.data && !(options.data instanceof FormData) ? { 'Content-Type': 'application/json' } : {}
  })
  if (!response.ok) {
    if (response.status === 401 && path !== '/login') showLogin()
    const { error } = await response.json().catch(() => ({}))
    throw new Error(error || 'No se pudo completar la solicitud.')
  }
  if (response.status === 204) return undefined
  const result = await response.json()
  if (Array.isArray(result) && response.headers.has('X-Page')) {
    return { items: result, page: Number(response.headers.get('X-Page')),
      pageSize: Number(response.headers.get('X-Page-Size')), total: Number(response.headers.get('X-Total-Count')) }
  }
  return result
}

const data = form => Object.fromEntries(new FormData(form))
const query = values => new URLSearchParams(values)
const reportLink = id => '/api/reports/' + id + '/file'
const imageLink = (id, version) => '/api/evidences/' + id + '/image/' + version
const stamp = value => value ? new Date(value.replace(' ', 'T') + 'Z').toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' }) : '—'

function toast(message, error = false) {
  const target = $('#toast')
  target.textContent = message
  target.hidden = false
  target.toggleAttribute('data-error', error)
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { target.hidden = true }, 5200)
}

function bind(form, action, errorTarget) {
  form.addEventListener('submit', async event => {
    event.preventDefault()
    const buttons = $$('button', form).filter(button => button.type === 'submit')
    buttons.forEach(button => { button.disabled = true })
    if (errorTarget) errorTarget.textContent = ''
    try { await action(event) } catch (error) {
      if (errorTarget) errorTarget.textContent = error.message
      else toast(error.message, true)
    } finally {
      buttons.forEach(button => { button.disabled = false })
    }
  })
}

function act(handler) {
  return async event => {
    const button = event.currentTarget
    button.disabled = true
    try { await handler(event) } catch (error) { toast(error.message, true) }
    finally { button.disabled = false }
  }
}

function showLogin() {
  user = undefined
  $('#online-count').hidden = true
  loadRevision++
  closeDialog()
  if (pendingEditor) {
    pendingEditor.abort()
    pendingEditor = undefined
  }
  main.replaceChildren()
  selected.clear()
  filters = {}
  reportFilters = {}
  evidenceMatrixContext = undefined
  page = 1
  $('#workspace').hidden = true
  $('#login').hidden = false
}
async function enter(account) {
  user = account
  $('#login').hidden = true
  $('#workspace').hidden = false
  $('#avatar').textContent = user.email[0].toUpperCase()
  $('#user-email').textContent = user.email
  $('#user-role').textContent = roles[user.role]
  $$('[data-admin]').forEach(item => { item.hidden = !admin() })
  $$('[data-editor]').forEach(item => { item.hidden = !canEdit() })
  await load('evidences')
  refreshNotifications()
  const evidence = new URL(location.href).searchParams.get('evidence')
  if (evidence) await openEvidence(evidence)
}

bind($('#login-form'), async () => {
  await enter(await api('/login', { method: 'POST', data: data($('#login-form')) }))
  $('#login-form').reset()
}, $('#login-error'))
$('#logout').onclick = act(async () => {
  await api('/logout', { method: 'POST' })
  if (location.search) history.replaceState(null, '', '/')
  showLogin()
})
for (const button of $$('[data-view]')) button.onclick = () => {
  if (button.dataset.view === 'evidences') evidenceMatrixContext = undefined
  return load(button.dataset.view)
}

function closeDialog() {
  cleanup?.()
  cleanup = undefined
  if (modal.open) modal.close()
  dialog.replaceChildren()
}
modal.addEventListener('cancel', event => {
  event.preventDefault()
  closeDialog()
})

function openDialog(title, contents, narrow = false) {
  closeDialog()
  modal.classList.toggle('narrow', narrow)
  dialog.innerHTML = '<header class="dialog-head"><h2>' + escape(title) + '</h2><button class="icon-button" id="close-dialog" aria-label="Cerrar">' + icon('close') + '</button></header>' + contents
  $('#close-dialog').onclick = closeDialog
  modal.showModal()
}

function heading(title, subtitle, actions = '') {
  return '<header class="heading"><div><h1>' + title + '</h1><p>' + subtitle + '</p></div>' + actions + '</header>'
}

function control(name, value = '', options, settings = {}) {
  const { label = fields[name] || name, required = false, type = 'text', placeholder = '', full = false,
    maxLength = type === 'password' ? 200 : 120 } = settings
  const common = ' name="' + name + '" ' + (required ? 'required' : '')
  const values = Array.isArray(options) ? Object.fromEntries(options.map(item => [item, item])) : options
  const input = values
    ? '<select' + common + '>' + Object.entries(values).map(([key, text]) =>
      '<option value="' + escape(key) + '"' + (key === value ? ' selected' : '') + '>' + escape(text) + '</option>').join('') + '</select>'
    : type === 'textarea'
      ? '<textarea maxlength="4000"' + common + '>' + escape(value) + '</textarea>'
      : '<input type="' + type + '"' + common + ' maxlength="' + maxLength + '" value="' + escape(value) + '" placeholder="' + escape(placeholder) + '">'
  return '<label' + (full ? ' class="full"' : '') + '>' + escape(label) + input + '</label>'
}

const options = (items, text = 'Todos') => ({ '': text, ...Object.fromEntries(items.map(item => [item, item])) })
function pill(value, count) {
  const style = ['Confirmada', 'Aprobado', 'Ejecutado'].includes(value) ? 'ok'
    : ['Pendiente', 'En revisión', 'Bloqueado'].includes(value) ? 'pending' : ['Fallido', 'Fallado'].includes(value) ? 'error' : ''
  return '<span class="pill ' + style + '">' + escape(count === undefined ? value : value + ': ' + count) + '</span>'
}
function table(head, rows, empty) {
  if (!rows.length) return '<p class="empty">' + empty + '</p>'
  return '<div class="table-wrap"><table><thead><tr>' + head.map(value => '<th scope="col">' + value + '</th>').join('')
    + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>'
}

function pageControls(key, page, total, pageSize) {
  const pages = Math.ceil(total / pageSize)
  return pages > 1 ? '<div class="pagination"><button id="' + key + '-prev"' + (page <= 1 ? ' disabled' : '')
    + '>Anterior</button><span>Página ' + page + ' de ' + pages + ' · ' + total + ' registros</span><button id="'
    + key + '-next"' + (page >= pages ? ' disabled' : '') + '>Siguiente</button></div>' : ''
}

function bindPageControls(key, stateKey, view) {
  if ($('#' + key + '-prev')) $('#' + key + '-prev').onclick = () => { listPages[stateKey]--; load(view) }
  if ($('#' + key + '-next')) $('#' + key + '-next').onclick = () => { listPages[stateKey]++; load(view) }
}

async function load(view = current) {
  const route = {
    dashboard: '/dashboard?' + query({ ...dashboardFilters, page: dashboardPage, metric: dashboardMetric }),
    functional: '/functional-labs' + (activeLab ? '/' + activeLab : ''),
    nonFunctional: '/test-records/non-functional?' + query({ page: listPages.nonFunctional }),
    security: '/test-records/security?' + query({ page: listPages.security }),
    evidences: '/evidences?' + query({ ...filters, page }),
    reports: '/reports?' + query({ ...reportFilters, page: listPages.reports }),
    audit: '/audit?' + query({ page: listPages.audit }), users: '/users?' + query({ page: listPages.users }), templates: '/ocr-templates'
  }[view]
  if (!route || !Object.hasOwn(views, view)) {
    toast('Esta sección no está disponible. Recarga la página.', true)
    return
  }
  const revision = ++loadRevision
  current = view
  if (view !== 'evidences') evidenceMatrixContext = undefined
  $('#breadcrumb').textContent = views[view]
  for (const button of $$('[data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page')
    else button.removeAttribute('aria-current')
  }
  main.innerHTML = '<p role="status">Cargando…</p>'
  try {
    const response = await api(route)
    if (revision !== loadRevision) return
    ;({ dashboard: renderDashboard, functional: activeLab ? renderLab : renderLabs,
      nonFunctional: response => renderTestRecords('non-functional', views.nonFunctional, response),
      security: response => renderTestRecords('security', views.security, response),
      evidences: renderEvidence, reports: renderReports, audit: renderAudit, users: renderUsers, templates: renderTemplates })[view](response)
  } catch (error) {
    if (revision === loadRevision && user) main.innerHTML = '<p role="alert">' + escape(error.message) + '</p>'
  }
}

function testReportUrl(section, id) {
  return '/api/test-records/' + section + '/' + encodeURIComponent(id) + '/report'
}

function testRecordPayload(form, values) {
  const file = $('#test-record-file', form)?.files[0]
  if (file && (!/\.html?$/i.test(file.name) || file.size > 2 * 1024 * 1024)) {
    throw new Error('Adjunta un archivo HTML de hasta 2 MB.')
  }
  const body = new FormData()
  body.append('data', JSON.stringify(values))
  if (file) body.append('report', file)
  return body
}

function renderTestRecords(section, title, { categories, items, total, page, pageSize }) {
  const nonFunctional = section === 'non-functional'
  const rows = items.map((item, index) => '<tr><td>'
    + (nonFunctional ? '<button class="link" data-non-functional="' + escape(item.id) + '">' + escape(item.name) + '</button>' : escape(item.name))
    + '</td><td>' + escape(item.project)
    + '</td><td>' + escape(nonFunctional ? item.tool : item.category) + '</td><td>' + pill(item.result)
    + '</td><td class="cell-nowrap">' + stamp(item.created) + '</td><td>'
    + (item.hasReport ? '<div class="actions"><button data-test-report="' + index + '">Ver HTML</button>'
      + (nonFunctional ? '<a class="button" download href="'
        + escape(testReportUrl(section, item.id)) + '?view=download">Descargar original</a>' : '') + '</div>' : '—') + '</td></tr>')
  main.innerHTML = heading(title, section === 'security' ? 'Registro de pruebas de seguridad.' : 'Registro de pruebas no funcionales.',
    canEdit() ? '<button class="primary" id="new-test-record">Nueva prueba</button>' : '')
    + '<section class="panel">' + table(['Nombre', 'Proyecto', nonFunctional ? 'Herramienta' : 'Tipo',
      nonFunctional ? 'Estado' : 'Resultado', 'Fecha', 'Reporte'], rows,
      'Todavía no hay pruebas registradas.') + pageControls('test-records', page, total, pageSize) + '</section>'
  bindPageControls('test-records', section === 'non-functional' ? 'nonFunctional' : 'security',
    section === 'non-functional' ? 'nonFunctional' : 'security')
  if (canEdit()) $('#new-test-record').onclick = () => testRecordDialog(section, categories)
  for (const button of $$('[data-non-functional]', main)) {
    button.onclick = act(() => openNonFunctionalRecord(button.dataset.nonFunctional))
  }
  for (const button of $$('[data-test-report]', main)) {
    button.onclick = () => {
      const item = items[button.dataset.testReport]
      openTestReport(item.name, testReportUrl(section, item.id))
    }
  }
}

async function openNonFunctionalRecord(id) {
  const path = '/test-records/non-functional/' + id
  const revision = loadRevision
  const item = await api(path)
  if (revision !== loadRevision) return
  const report = testReportUrl('non-functional', id)
  openDialog(item.name, '<form class="dialog-body grid" id="non-functional-form">'
    + '<p><strong>Proyecto</strong><br>' + escape(item.project) + '</p>'
    + '<p><strong>Herramienta</strong><br>' + escape(item.tool) + '</p>'
    + (canEdit() && item.result === 'Pendiente'
      ? control('result', item.result, ['Pendiente', 'Ejecutado', 'Fallado'], { label: 'Estado' })
      : '<p><strong>Estado</strong><br>' + pill(item.result) + '</p>')
    + (canEdit() ? control('observations', item.observations, undefined, { type: 'textarea', full: true })
      : '<div class="full"><strong>Observaciones</strong><p class="case-text">' + escape(item.observations || '—') + '</p></div>')
    + (canEdit() && !item.hasReport ? '<label class="full">Reporte HTML<input id="test-record-file" type="file" accept=".html,.htm,text/html"></label>' : '')
    + '<div class="actions full">'
    + (canEdit() ? '<button type="submit" class="primary">Guardar cambios</button>' : '')
    + (item.hasReport ? '<button type="button" id="non-functional-report">Ver HTML</button>'
      + '<a class="button" download href="' + escape(report) + '?view=download">Descargar original</a>' : '')
    + '</div><p class="full error-text" id="non-functional-error" role="alert"></p></form>', true)
  const form = $('#non-functional-form')
  if (canEdit()) bind(form, async () => {
    const values = data(form)
    const payload = $('#test-record-file', form)?.files.length ? testRecordPayload(form, values) : values
    await api(path, { method: 'PATCH', data: payload })
    if (!form.isConnected) return
    await load('nonFunctional')
    if (form.isConnected && current === 'nonFunctional') await openNonFunctionalRecord(id)
  }, $('#non-functional-error'))
  if (item.hasReport) $('#non-functional-report').onclick = () => openTestReport(item.name, report,
    act(() => openNonFunctionalRecord(id)))
}

function openTestReport(name, url, onBack) {
  const original = url + '?view=original'
  openDialog(name, '<div class="dialog-body">'
    + (onBack ? '<button id="back-to-non-functional" type="button">Volver a la prueba</button>' : '')
    + '<div class="actions test-report-options" hidden><button id="report-summary" aria-pressed="true">Resumen</button>'
    + '<button id="report-original" aria-pressed="false">HTML original</button></div>'
    + '<iframe class="test-report-frame" sandbox title="Reporte HTML" src="' + escape(url) + '"></iframe></div>')
  const iframe = $('.test-report-frame', dialog)
  const summaryButton = $('#report-summary')
  const originalButton = $('#report-original')
  if (onBack) $('#back-to-non-functional').onclick = onBack
  const show = originalView => {
    iframe.setAttribute('sandbox', originalView ? 'allow-scripts' : '')
    iframe.src = originalView ? original : url
    summaryButton.setAttribute('aria-pressed', String(!originalView))
    originalButton.setAttribute('aria-pressed', String(originalView))
  }
  summaryButton.onclick = () => show(false)
  originalButton.onclick = () => show(true)
  fetch(original, { method: 'HEAD' }).then(response => {
    if (response.ok && iframe.isConnected) $('.test-report-options', dialog).hidden = false
  }).catch(() => {})
}

function testRecordDialog(section, categories) {
  const nonFunctional = section === 'non-functional'
  openDialog('Nueva prueba', '<form class="dialog-body grid" id="test-record-form">'
    + control('project', '', undefined, { required: true })
    + control('name', '', undefined, { label: 'Nombre de la prueba', required: true })
    + (nonFunctional ? '<p><strong>Herramienta</strong><br>k6</p><p><strong>Estado</strong><br>' + pill('Pendiente') + '</p>'
      + control('observations', '', undefined, { type: 'textarea', full: true })
      : control('category', categories[0], categories, { label: 'Tipo de prueba' }) + control('result', 'Pendiente', results))
    + '<label class="full">Reporte HTML<input id="test-record-file" type="file" accept=".html,.htm,text/html"></label>'
    + '<p class="helper full">Opcional. Archivos HTML de hasta 2 MB.</p>'
    + '<div class="actions full"><button class="primary" type="submit">Guardar prueba</button></div>'
    + '<p class="full error-text" id="test-record-error" role="alert"></p></form>', true)
  const form = $('#test-record-form')
  bind(form, async () => {
    const values = data(form)
    const body = testRecordPayload(form, nonFunctional ? { ...values, category: categories[0] } : values)
    await api('/test-records/' + section, { method: 'POST', data: body })
    if (!form.isConnected) return
    closeDialog()
    toast('Prueba guardada.')
    listPages[nonFunctional ? 'nonFunctional' : 'security'] = 1
    await load()
  }, $('#test-record-error'))
}

function showExecution({ project, cycle, caseId, variant, execution, executionId, matrixCaseId }, matrixContext) {
  evidenceMatrixContext = matrixContext
  filters = { project, cycle, caseId, variant, ...(execution ? { execution } : {}),
    ...(variant === '' ? { noVariant: '1' } : {}), ...(executionId ? { executionId } : { matrixCaseId }) }
  selected.clear()
  page = 1
  return load('evidences')
}

function renderDashboard({ projectOptions, labs, totalCases, plannedCases, evidenceCount, cases, total, detailTotal = total, inReview, resultCounts, page: shownPage, items, metric = '' }) {
  dashboardPage = shownPage
  const stats = [['Casos totales', totalCases], ['Casos en matrices', plannedCases], ['Evidencias', evidenceCount],
    ['Casos con evidencia', cases], ['Ejecuciones', total], ['En revisión', inReview],
    ['Aprobadas', resultCounts.Aprobado], ['Fallidas', resultCounts.Fallido],
    ['Bloqueadas', resultCounts.Bloqueado], ['Pendientes de resultado', resultCounts.Pendiente], ['Resultados mixtos', resultCounts.Mixto]]
  const metricKeys = ['totalCases','plannedCases','evidenceCount','cases','executions','inReview','approved','failed','blocked','pendingCases','mixed']
  const canDrilldown = !metric && !Object.values(dashboardFilters).some(Boolean)
  const caseMode = ['totalCases', 'plannedCases', 'cases', 'pendingCases'].includes(metric)
  const rows = items.map((item, i) => caseMode
    ? '<tr><td data-label="Caso">' + escape(item.caseId) + (item.variant ? '<small>' + escape(item.variant) + '</small>' : '') + '</td>'
      + '<td data-label="Nombre">' + escape(item.name || '—') + '</td><td data-label="Proyecto / Laboratorio">' + escape(item.project) + '<small>' + escape(item.cycle) + '</small></td>'
      + '<td data-label="Estado">' + pill(item.outcome) + '</td><td data-label="Evidencias">' + item.evidenceCount + '</td></tr>'
    : '<tr><td class="cell-nowrap" data-label="Caso"><button class="link" data-execution="' + i + '">'
    + escape(item.caseId) + '</button>' + (item.variant ? '<small>' + escape(item.variant) + '</small>' : '') + '</td>'
    + '<td data-label="Proyecto">' + escape(item.project) + '<small>' + escape(item.cycle) + '</small></td>'
    + '<td data-label="Ejecución">' + escape(item.execution) + '</td><td data-label="Fecha">' + escape(item.lastDate || '—') + '</td>'
    + '<td data-label="Resultado"><div class="stat-pills">' + item.results.map(result => pill(result)).join('') + '</div></td>'
    + '<td data-label="Revisión">' + pill(item.inReview ? 'En revisión' : 'Confirmada') + '</td>'
    + '<td data-label="Evidencias">' + item.evidenceCount + '</td></tr>')
  const pages = Math.ceil(detailTotal / 24)
  main.innerHTML = heading('Dashboard', 'Resultados de las ejecuciones registradas en Evidencias.')
    + '<section class="panel"><form id="dashboard-filters" class="filter-bar">'
    + control('projectId', dashboardFilters.projectId || '', {
      '': 'Todos los proyectos', ...Object.fromEntries(projectOptions.map(item => [item.id, item.name]))
    }, { label: 'Proyecto' })
    + control('labId', '', { '': 'Todos los laboratorios' }, { label: 'Laboratorio' })
    + control('from', dashboardFilters.from, undefined, { label: 'Desde', type: 'date' })
    + control('to', dashboardFilters.to, undefined, { label: 'Hasta', type: 'date' })
    + '<div class="actions"><button class="primary">Filtrar</button><button type="button" id="dashboard-reset">Limpiar</button></div></form>'
    + '<p class="helper">Casos totales cuenta los casos de matriz y los casos con evidencia que no están asociados a una matriz. Casos con evidencia cuenta casos únicos con al menos una evidencia. Pendientes de resultado cuenta los casos de matriz sin evidencia. Las fechas filtran las evidencias.</p></section>'
    + '<dl class="dashboard-stats">' + stats.map(([label, value], i) => '<div class="panel' + (metric === metricKeys[i] ? ' selected' : '') + '"><dt>'
      + (canDrilldown ? '<button class="dashboard-stat" data-metric="' + metricKeys[i] + '">' + label + '</button>' : '<span class="dashboard-stat">' + label + '</span>')
      + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>'
    + '<section class="panel"><div class="section-heading"><h2>' + (metric ? stats[metricKeys.indexOf(metric)]?.[0] || 'Detalle' : 'Ejecuciones') + '</h2>'
    + (metric ? '<button type="button" id="dashboard-clear-metric">Volver a ejecuciones</button>' : '') + '</div>'
    + table(caseMode ? ['Caso', 'Nombre', 'Proyecto / Laboratorio', 'Estado', 'Evidencias'] : ['Caso', 'Proyecto / Laboratorio', 'Ejecución', 'Fecha', 'Resultado', 'Revisión', 'Evidencias'], rows, 'No hay registros para estos filtros.')
    + (pages > 1 ? '<div class="actions pagination"><button id="dashboard-prev"' + (shownPage === 1 ? ' disabled' : '')
      + '>Anterior</button><span>Página ' + shownPage + ' de ' + pages + ' · ' + detailTotal + ' registros</span><button id="dashboard-next"'
      + (shownPage >= pages ? ' disabled' : '') + '>Siguiente</button></div>' : '') + '</section>'
  const form = $('#dashboard-filters')
  for (const button of $$('[data-metric]')) button.onclick = () => { dashboardMetric = button.dataset.metric; dashboardPage = 1; load() }
  if ($('#dashboard-clear-metric')) $('#dashboard-clear-metric').onclick = () => { dashboardMetric = ''; dashboardPage = 1; load() }
  const updateLabs = selected => {
    const projectId = form.elements.projectId.value
    const matches = projectId ? labs.filter(lab => lab.projectId === projectId) : labs
    form.elements.labId.replaceChildren(new Option(projectId ? 'Todo el proyecto' : 'Todos los laboratorios', ''),
      ...matches.map(lab => new Option(projectId ? lab.cycle
        : projectOptions.find(item => item.id === lab.projectId)?.name + ' / ' + lab.cycle, lab.id)))
    form.elements.labId.value = matches.some(lab => lab.id === selected) ? selected : ''
  }
  form.elements.projectId.onchange = () => updateLabs(form.elements.labId.value)
  updateLabs(dashboardFilters.labId)
  bind(form, () => {
    const values = data(form)
    if (values.from && values.to && values.from > values.to) throw new Error('Revisa el rango de fechas.')
    dashboardFilters = values
    dashboardMetric = ''
    dashboardPage = 1
    return load()
  })
  $('#dashboard-reset').onclick = () => { dashboardFilters = {}; dashboardMetric = ''; dashboardPage = 1; load() }
  if (pages > 1) {
    $('#dashboard-prev').onclick = () => { dashboardPage--; load() }
    $('#dashboard-next').onclick = () => { dashboardPage++; load() }
  }
  for (const button of $$('[data-execution]')) button.onclick = () => showExecution(items[button.dataset.execution])
}

const exampleAllure = 'https://cencosud.pages.cencosud.net/fidelidad/chile/fidcl_quality_assurance_automation/'
const allureLegend = 'Los resultados de Allure quedan fuera del conteo. Los casos creados en la matriz cuentan en el Dashboard y aparecen en Evidencias al adjuntarles una evidencia.'
const allureControl = value => control('allureUrl', value, undefined,
  { label: 'URL de Allure', type: 'url', maxLength: 2048, placeholder: exampleAllure, full: true })
function externalAnchor(value, label) {
  if (!value?.startsWith('https://')) return ''
  return '<a href="' + escape(value) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>'
}
const allureAnchor = value => externalAnchor(value, 'Abrir reporte Allure')
const jiraProjectAnchor = value => externalAnchor(value, 'Abrir proyecto en Jira')
const jiraTicketAnchor = value => externalAnchor(value, 'Abrir ticket en Jira')
const jiraControl = (name, value, label) => control(name, value, undefined, { label, type: 'url', maxLength: 2048, full: true })

function renderLabs(labs) {
  const editable = canEdit()
  const rows = labs.map((lab, index) => '<tr><td data-label="Laboratorio"><button class="link" data-lab="' + escape(lab.id) + '">'
    + escape(lab.cycle) + '</button></td><td data-label="Proyecto">' + escape(lab.project)
    + (lab.jiraProjectUrl ? '<small>' + jiraProjectAnchor(lab.jiraProjectUrl) + '</small>' : '') + '</td>'
    + '<td data-label="Casos">' + lab.caseCount + '</td><td data-label="Avance"><div class="stat-pills">'
    + pill('Aprobado', lab.approvedCount) + pill('Fallido', lab.failedCount) + pill('Pendiente', lab.pendingCount)
    + '</div></td><td data-label="Allure">'
    + (lab.allureUrl ? allureAnchor(lab.allureUrl) + '<small>' + allureLegend + '</small>' : '—') + '</td>'
    + (editable ? '<td><div class="actions"><button data-edit-lab="' + index + '">Editar</button>'
      + '<button class="danger" data-delete-lab="' + index + '">Eliminar</button></div></td>' : '') + '</tr>')
  main.innerHTML = heading('Pruebas funcionales', 'Matrices de prueba por proyecto.',
    editable ? '<button class="primary" id="new-lab">Nuevo laboratorio</button>' : '')
    + '<section class="panel">' + table(['Laboratorio', 'Proyecto', 'Casos', 'Avance', 'Allure', ...(editable ? ['Acciones'] : [])],
      rows, 'Todavía no hay laboratorios.') + '</section>'
  for (const button of $$('[data-lab]')) button.onclick = () => { activeLab = button.dataset.lab; load() }
  if (!editable) return
  $('#new-lab').onclick = () => labDialog()
  for (const button of $$('[data-edit-lab]')) button.onclick = () => labDialog(labs[button.dataset.editLab])
  for (const button of $$('[data-delete-lab]')) button.onclick = () => deleteLab(labs[button.dataset.deleteLab])
}

function deleteLab(lab) {
  confirmDelete('/functional-labs/' + lab.id, 'Eliminar laboratorio', {
    message: 'Se eliminarán el laboratorio y sus casos. Las evidencias registradas seguirán disponibles.',
    onDeleted: () => { activeLab = '' }
  })
}

function labDialog(lab) {
  openDialog(lab ? 'Editar laboratorio' : 'Nuevo laboratorio',
    '<form class="dialog-body grid" id="lab-form">'
    + control('project', lab?.project, undefined, { required: true })
    + control('cycle', lab?.cycle, undefined, { label: 'Nombre del laboratorio', required: true })
    + jiraControl('jiraProjectUrl', lab?.jiraProjectUrl, 'URL del proyecto en Jira')
    + allureControl(lab?.allureUrl) + '<div class="actions full"><button type="submit" class="primary">Guardar</button>'
    + '<button type="button" id="use-example-allure">Usar URL de Fidelidad Chile</button></div>'
    + '<p class="full error" id="lab-error" role="alert"></p></form>', true)
  const form = $('#lab-form')
  if (lab) form.elements.project.readOnly = true
  $('#use-example-allure').onclick = () => { form.elements.allureUrl.value = exampleAllure }
  bind(form, async () => {
    const values = data(form)
    if (lab) delete values.project
    const response = await api('/functional-labs' + (lab ? '/' + lab.id : ''),
      { method: lab ? 'PUT' : 'POST', data: values })
    activeLab = response.id
    closeDialog()
    await load('functional')
  }, $('#lab-error'))
}

function projectDialog(project) {
  openDialog('Renombrar proyecto', '<form class="dialog-body grid" id="project-form">'
    + control('name', project.name, undefined, { label: 'Nombre del proyecto', required: true, full: true })
    + '<div class="actions full"><button class="primary">Guardar</button></div>'
    + '<p class="full error" id="project-error" role="alert"></p></form>', true)
  const form = $('#project-form')
  bind(form, async () => {
    await api('/projects/' + project.id, { method: 'PUT', data: data(form) })
    closeDialog()
    await load()
  }, $('#project-error'))
}

function renderLab(lab) {
  const rows = lab.cases.map((item, index) => '<tr><td data-label="Caso">' + escape(item.caseId)
    + '<small>' + escape(item.variant) + '</small></td><td data-label="Nombre"><button class="link" data-case-view="' + index + '">'
    + escape(item.name) + '</button>' + (item.jiraTicketUrl ? '<small>' + jiraTicketAnchor(item.jiraTicketUrl) + '</small>' : '')
    + '</td><td data-label="Estado">' + pill(item.outcome) + '</td><td data-label="Evidencias">' + (item.evidenceCount
      ? '<button class="link" data-case-evidence="' + index + '">Ver ' + item.evidenceCount + '</button>' : '0')
    + '</td>' + (canEdit() ? '<td><div class="actions"><button data-case-upload="' + index + '">Subir evidencia</button>'
      + '<button data-case-batch="' + index + '">Subir varias imágenes</button>'
      + '<button data-case-edit="' + index + '">Editar</button><button class="danger" data-case-delete="' + index + '">Eliminar</button></div></td>' : '') + '</tr>')
  main.innerHTML = heading(escape(lab.cycle), 'Proyecto ' + escape(lab.project),
    '<button id="back-labs">Volver a laboratorios</button>')
    + '<section class="panel functional-matrix"><div class="heading"><h2>Matriz de prueba</h2><div class="actions">'
    + jiraProjectAnchor(lab.jiraProjectUrl) + allureAnchor(lab.allureUrl)
    + (canEdit() ? '<button id="edit-lab">Editar laboratorio</button><button id="rename-project">Renombrar proyecto</button><button id="delete-lab" class="danger">Eliminar laboratorio</button>'
      + '<button class="primary" id="new-case">Agregar caso</button>' : '')
    + '</div></div>' + (lab.allureUrl ? '<p class="helper">' + allureLegend + '</p>' : '')
    + table(['Caso', 'Nombre', 'Estado', 'Evidencias', ...(canEdit() ? ['Acciones'] : [])], rows, 'Agrega el primer caso a la matriz.') + '</section>'
  $('#back-labs').onclick = () => { activeLab = ''; load() }
  for (const button of $$('[data-case-view]')) button.onclick = () => caseDialog(lab, lab.cases[button.dataset.caseView])
  for (const button of $$('[data-case-evidence]')) button.onclick = () => {
    const item = lab.cases[button.dataset.caseEvidence]
    return showExecution({ ...lab, ...item, matrixCaseId: item.id }, { lab, item })
  }
  if (!canEdit()) return
  const path = '/functional-labs/' + lab.id
  $('#edit-lab').onclick = () => labDialog(lab)
  $('#rename-project').onclick = () => projectDialog({ id: lab.projectId, name: lab.project })
  $('#delete-lab').onclick = () => deleteLab(lab)
  $('#new-case').onclick = () => caseDialog(lab)
  for (const button of $$('[data-case-upload]')) button.onclick = () => attachMatrixEvidence(lab, lab.cases[button.dataset.caseUpload])
  for (const button of $$('[data-case-batch]')) button.onclick = () => matrixImageDialog(lab, lab.cases[button.dataset.caseBatch])
  for (const button of $$('[data-case-edit]')) button.onclick = () => caseDialog(lab, lab.cases[button.dataset.caseEdit])
  for (const button of $$('[data-case-delete]')) button.onclick = () => {
    const item = lab.cases[button.dataset.caseDelete]
    confirmDelete(path + '/cases/' + item.id, 'Eliminar caso', {
      message: 'Se eliminará el caso de la matriz. Las evidencias registradas seguirán disponibles.'
    })
  }
}

function attachMatrixEvidence(lab, item) {
  editor(undefined, { project: lab.project, cycle: lab.cycle, caseId: item.caseId, variant: item.variant,
    name: item.name, matrixCaseId: item.id })
}

function matrixImageDialog(lab, item) {
  openDialog('Subir varias imágenes', '<form class="dialog-body grid" id="matrix-image-form">'
    + '<p class="full">' + escape([lab.project, lab.cycle, item.caseId, item.variant].filter(Boolean).join(' / ')) + '</p>'
    + '<label class="full">Imágenes de evidencia<input id="matrix-image-files" type="file" multiple required accept="image/jpeg,image/png,image/webp"></label>'
    + '<p class="helper full" id="matrix-image-count" aria-live="polite"></p>'
    + '<p class="helper full">Hasta 5 imágenes JPG, PNG o WebP de 8 MB cada una. Todas compartirán la misma ejecución y resultado.</p>'
    + control('name', item.name, undefined, { required: true, full: true })
    + control('execution', '1', undefined, { required: true })
    + control('result', 'Pendiente', results)
    + control('type', 'Otro', types)
    + control('memberid', '', undefined, { placeholder: 'Ej. FIDO434234234334' })
    + control('date', '', undefined, { type: 'date' })
    + '<div class="actions full"><button type="submit" value="Pendiente" class="primary">Guardar para revisión</button>'
    + '<button type="submit" value="Confirmada">Confirmar imágenes</button></div>'
    + '<p class="full error-text" id="matrix-image-error" role="alert"></p></form>', true)
  const form = $('#matrix-image-form')
  const files = $('#matrix-image-files')
  const count = $('#matrix-image-count')
  files.onchange = () => {
    count.textContent = files.files.length ? files.files.length + ' imágenes seleccionadas' : ''
  }
  bind(form, async event => {
    const images = [...files.files]
    if (!images.length || images.length > 5) throw new Error('Selecciona entre 1 y 5 imágenes.')
    if (images.some(image => image.size > 8 * 1024 * 1024)) throw new Error('Cada imagen debe pesar hasta 8 MB.')
    const payload = new FormData()
    payload.append('data', JSON.stringify({ ...data(form), status: event.submitter?.value || 'Pendiente' }))
    for (const image of images) payload.append('images', image)
    const { ids } = await api('/functional-labs/' + lab.id + '/cases/' + item.id + '/evidences', { method: 'POST', data: payload })
    if (!form.isConnected) return
    closeDialog()
    await load('functional')
    refreshNotifications()
    toast(ids.length === 1 ? 'Imagen guardada.' : ids.length + ' imágenes guardadas.')
  }, $('#matrix-image-error'))
}

async function chooseMatrixCase() {
  const revision = loadRevision
  const labs = await api('/functional-labs')
  if (revision !== loadRevision) return
  if (!labs.length) {
    toast('Crea un laboratorio y agrega un caso en Pruebas funcionales.')
    return load('functional')
  }
  const projects = Object.fromEntries(labs.map(lab => [lab.projectId, lab.project]))
  openDialog('Elegir caso de la matriz', '<div class="dialog-body stack">'
    + control('projectId', '', { '': 'Selecciona un proyecto', ...projects }, { label: 'Proyecto' })
    + control('lab', '', { '': 'Selecciona un laboratorio' }, { label: 'Laboratorio' })
    + '<div id="matrix-choices" class="stack"></div></div>', true)
  const project = $('[name=projectId]', dialog)
  const select = $('[name=lab]', dialog)
  const target = $('#matrix-choices')
  let selection = 0
  select.disabled = true
  project.onchange = () => {
    selection++
    select.replaceChildren(new Option('Selecciona un laboratorio', ''),
      ...labs.filter(lab => lab.projectId === project.value).map(lab => new Option(lab.cycle, lab.id)))
    select.disabled = !project.value
    target.replaceChildren()
  }
  select.onchange = async () => {
    const id = select.value
    const request = ++selection
    target.replaceChildren()
    if (!id) return
    target.textContent = 'Cargando casos…'
    let lab
    try { lab = await api('/functional-labs/' + id) } catch (error) {
      if (select.isConnected && request === selection) target.textContent = error.message
      return
    }
    if (!select.isConnected || request !== selection) return
    target.innerHTML = (lab.cases.length ? lab.cases.map((item, index) => '<button data-pick-case="' + index + '">'
      + escape([item.caseId, item.variant, item.name].filter(Boolean).join(' · ')) + '</button>').join('')
      : '<p>El laboratorio aún no tiene casos.</p>') + '<button id="matrix-create-case">Crear caso en este laboratorio</button>'
    for (const button of $$('[data-pick-case]', target)) button.onclick = () => attachMatrixEvidence(lab, lab.cases[button.dataset.pickCase])
    $('#matrix-create-case', target).onclick = () => caseDialog(lab, undefined, item => attachMatrixEvidence(lab, item))
  }
}

function caseDialog(lab, item, onCreate) {
  if (!canEdit()) {
    openDialog(item.name, '<div class="dialog-body grid">'
      + '<p><strong>Función de negocio</strong><br>' + escape(item.businessFunction || '—') + '</p>'
      + '<p><strong>Template de correo</strong><br>' + escape(item.emailTemplate || '—') + '</p>'
      + '<p><strong>Canal</strong><br>' + escape(item.channel || '—') + '</p>'
      + '<div class="full"><h3>Pasos</h3><p class="case-text">' + escape(item.steps || '—') + '</p></div>'
      + '<div class="full"><h3>Resultado esperado</h3><p class="case-text">' + escape(item.expected || '—') + '</p></div>'
      + jiraTicketAnchor(item.jiraTicketUrl) + '</div>', true)
    return
  }
  openDialog(item ? 'Editar caso' : 'Agregar caso', '<form class="dialog-body grid" id="case-form">'
    + control('caseId', item?.caseId, undefined, { required: true }) + control('variant', item?.variant)
    + control('name', item?.name, undefined, { label: 'Nombre del caso', required: true, full: true })
    + control('businessFunction', item?.businessFunction, undefined, { label: 'Función de negocio' })
    + control('emailTemplate', item?.emailTemplate, undefined, { label: 'Template de correo' })
    + control('channel', item?.channel, undefined, { label: 'Canal' })
    + jiraControl('jiraTicketUrl', item?.jiraTicketUrl, 'URL del ticket en Jira')
    + control('steps', item?.steps, undefined, { label: 'Pasos', type: 'textarea', full: true })
    + control('expected', item?.expected, undefined, { label: 'Resultado esperado', type: 'textarea', full: true })
    + '<div class="actions full"><button class="primary">Guardar caso</button></div>'
    + '<p class="full error" id="case-error" role="alert"></p></form>', true)
  const form = $('#case-form')
  if (item?.evidenceCount) {
    form.elements.caseId.readOnly = true
    form.elements.variant.readOnly = true
  }
  bind(form, async () => {
    const values = data(form)
    const saved = await api('/functional-labs/' + lab.id + '/cases' + (item ? '/' + item.id : ''),
      { method: item ? 'PUT' : 'POST', data: values })
    closeDialog()
    if (onCreate) return onCreate({ ...values, id: saved.id })
    await load('functional')
  }, $('#case-error'))
}

function renderEvidence({ items, total }) {
  const matrixContext = evidenceMatrixContext
  const captureHint = matrixContext
    ? [matrixContext.lab.project, matrixContext.lab.cycle, matrixContext.item.caseId, matrixContext.item.variant].filter(Boolean).join(' / ')
    : 'Elige un proyecto, un laboratorio y un caso para registrar la evidencia.'
  const advanced = ['project', 'cycle', 'caseId', 'variant', 'execution'].map(name =>
    control(name, filters[name], undefined, { placeholder: name === 'caseId' ? 'TC-002' : '' })).join('')
    + '<label class="template-active"><input type="checkbox" name="noVariant" value="1"'
    + (filters.noVariant === '1' ? ' checked' : '') + '>Sin variante</label>'
    + control('type', filters.type || '', options(types))
    + control('result', filters.result || '', options(results))
    + control('status', filters.status || '', options(['Pendiente', 'Confirmada']), { label: 'Revisión' })
    + control('from', filters.from, undefined, { label: 'Fecha desde', type: 'date' })
    + control('to', filters.to, undefined, { label: 'Fecha hasta', type: 'date' })
  const rows = items.map(item => '<tr><td class="item-select">' + (canEdit() ? '<input type="checkbox" data-select="' + item.id + '" aria-label="Seleccionar ' + escape(item.name) + '"' + (selected.has(item.id) ? ' checked' : '') + '>' : '')
    + '</td><td class="item-name"><button class="link" data-open="' + item.id + '">' + escape(item.name) + '</button><small>' + escape(item.type) + '</small></td>'
    + '<td data-label="Folio">' + escape(item.folio || '—') + '</td><td data-label="Caso"><strong>' + escape(item.caseId) + '</strong><small>' + escape([item.variant, item.project].filter(Boolean).join(' · ')) + '</small></td>'
    + '<td data-label="Fecha">' + escape(item.date || '—') + '</td><td data-label="Resultado">' + pill(item.result) + '</td><td data-label="Revisión">' + pill(item.status) + '</td></tr>')
  const advancedOpen = Object.entries(filters).some(([key, value]) => key !== 'q' && value)
  main.innerHTML = heading('Evidencias', 'Captura, revisa y encuentra las pruebas de tus ejecuciones POS.',
    matrixContext ? '<button id="back-to-lab">Volver al laboratorio</button>' : '')
    + (canEdit() ? '<section class="hero"><span class="hero-mark">' + icon('camera') + '</span><div><h2>Registrar evidencia</h2><p>'
      + escape(captureHint) + '</p></div><div class="actions"><button id="matrix-evidence" class="primary">'
      + icon('plus') + 'Nueva evidencia</button></div></section>' : '')
    + '<section class="panel"><form id="filters"><div class="toolbar"><label class="grow">Buscar evidencia<input name="q" value="' + escape(filters.q) + '" placeholder="Folio, nombre, caso o variante"></label><button type="submit">Buscar</button><button type="button" id="clear-filters">Limpiar</button></div>'
    + '<details' + (advancedOpen ? ' open' : '') + '><summary>' + 'Filtros avanzados</summary><div class="grid filters">' + advanced + '</div></details></form></section>'
    + '<section class="panel evidence-panel"><div class="heading"><div><h2>Bandeja de evidencias</h2><p>' + total + ' ' + (total === 1 ? 'evidencia' : 'evidencias') + '</p></div>'
    + (canEdit() ? '<button id="export" type="button">' + icon('export') + '<span>Exportar</span></button>' : '') + '</div>'
    + table([canEdit() && items.length ? '<input type="checkbox" id="select-all" aria-label="Seleccionar esta página">' : '', 'Evidencia', 'Folio', 'Caso de prueba', 'Fecha', 'Resultado', 'Revisión'], rows, 'No se encontraron evidencias.')
    + (total > 24 ? '<div class="pagination"><button id="prev"' + (page === 1 ? ' disabled' : '') + '>Anterior</button><span>Página ' + page + ' de ' + Math.ceil(total / 24) + '</span><button id="next"' + (page * 24 >= total ? ' disabled' : '') + '>Siguiente</button></div>' : '') + '</section>'
  if ($('#back-to-lab')) $('#back-to-lab').onclick = () => {
    activeLab = matrixContext.lab.id
    return load('functional')
  }
  const form = $('#filters')
  bind(form, () => {
    const values = data(form)
    if (['project', 'cycle', 'caseId', 'variant', 'execution', 'noVariant'].every(key =>
      (values[key] || '') === (filters[key] || ''))) {
      values.executionId = filters.executionId
      values.matrixCaseId = filters.matrixCaseId
    }
    filters = values
    selected.clear()
    page = 1
    return load()
  })
  $('#clear-filters').onclick = () => { filters = {}; selected.clear(); page = 1; load() }
  if ($('#prev')) $('#prev').onclick = () => { page--; load() }
  if ($('#next')) $('#next').onclick = () => { page++; load() }
  for (const button of $$('[data-open]')) button.onclick = act(() => openEvidence(button.dataset.open))
  if (!canEdit()) return
  $('#matrix-evidence').onclick = matrixContext
    ? () => attachMatrixEvidence(matrixContext.lab, matrixContext.item) : act(chooseMatrixCase)
  $('#export').onclick = () => exportDialog()
  const boxes = $$('[data-select]')
  function countSelection() {
    const count = selected.size
    $('#export span').textContent = count ? 'Exportar (' + count + ')' : 'Exportar'
    const all = $('#select-all')
    if (all) {
      all.checked = boxes.every(box => box.checked)
      all.indeterminate = !all.checked && boxes.some(box => box.checked)
    }
  }
  for (const box of boxes) box.onchange = () => {
    if (box.checked) selected.add(box.dataset.select)
    else selected.delete(box.dataset.select)
    countSelection()
  }
  if ($('#select-all')) $('#select-all').onchange = event => {
    for (const box of boxes) {
      box.checked = event.currentTarget.checked
      if (box.checked) selected.add(box.dataset.select)
      else selected.delete(box.dataset.select)
    }
    countSelection()
  }
  countSelection()
}

function reportDialog(title, scopeControls, resolveScope, afterCreate) {
  openDialog(title, '<form class="stack" id="export-form">'
    + control('name', 'Reporte QA', undefined, { label: 'Nombre del reporte', required: true })
    + scopeControls
    + control('format', 'docx', { docx: 'Word (.docx)', xlsx: 'Excel (.xlsx)' }, { label: 'Formato' })
    + control('group', 'caseId', groups, { label: 'Agrupar por' })
    + '<div id="privacy">'
    + control('privacy', 'masked', { masked: 'Incluir solo imágenes con zonas ocultas', adjusted: 'Incluir imágenes revisadas', omit: 'Omitir todas las imágenes' }, { label: 'Privacidad de las imágenes' })
    + '<p class="helper">Las zonas marcadas siempre se cubren. Usa imágenes revisadas para incluir también las que no requieren zonas ocultas.</p></div>'
    + '<button class="primary" type="submit">' + icon('export') + 'Generar reporte</button><p id="export-error" class="error-text" role="alert"></p></form>', true)
  const form = $('#export-form')
  form.elements.format.onchange = () => { $('#privacy').hidden = form.elements.format.value === 'xlsx' }
  bind(form, async () => {
    const values = data(form)
    const { name, format, group, privacy } = values
    const { id } = await api('/reports', { method: 'POST', data: { name, format, group, privacy, ...resolveScope(values) } })
    if (form.isConnected) {
      openDialog('Reporte listo', '<div class="stack"><p>El archivo está disponible en la bandeja de reportes.</p><a class="button primary" href="' + reportLink(id) + '">' + icon('export') + 'Descargar reporte</a></div>', true)
    }
    afterCreate?.()
    refreshNotifications()
  }, $('#export-error'))
  return form
}

function exportDialog() {
  const scopes = selected.size
    ? { selected: 'Seleccionadas (' + selected.size + ')', filtered: 'Resultados filtrados' }
    : { filtered: 'Resultados filtrados' }
  reportDialog('Generar reporte', control('scope', selected.size ? 'selected' : 'filtered', scopes, { label: 'Evidencias' }),
    values => values.scope === 'selected' ? { ids: [...selected] } : { filters })
}

async function projectReportDialog() {
  const revision = loadRevision
  const labs = await api('/functional-labs')
  if (revision !== loadRevision) return
  if (!labs.length) {
    toast('Crea un laboratorio en Funcionales para generar un reporte por proyecto.')
    return
  }
  const projects = [...new Set(labs.map(lab => lab.project))]
  const form = reportDialog('Reporte por proyecto o laboratorio',
    control('project', '', options(projects, 'Selecciona un proyecto'), { required: true })
    + control('lab', '', { '': 'Todo el proyecto' }, { label: 'Laboratorio' }),
    ({ project, lab }) => {
      const selectedLab = labs.find(item => item.id === lab && item.project === project)
      if (!projects.includes(project) || (lab && !selectedLab)) throw new Error('Selecciona un proyecto y laboratorio válidos.')
      return { filters: selectedLab ? { labId: selectedLab.id } : { projectId: labs.find(item => item.project === project).projectId } }
    },
    () => { if (current === 'reports') load() })
  const projectSelect = form.elements.project
  const labSelect = form.elements.lab
  function updateLabs() {
    labSelect.replaceChildren(new Option('Todo el proyecto', ''),
      ...labs.filter(lab => lab.project === projectSelect.value).map(lab => new Option(lab.cycle, lab.id)))
    labSelect.disabled = !projectSelect.value
  }
  projectSelect.onchange = updateLabs
  updateLabs()
}

function renderReports({ items, total, page, pageSize }) {
  const rows = items.map(item => '<tr><td><strong>' + escape(item.name) + '</strong><small>' + stamp(item.created) + '</small></td><td>'
    + escape(item.format.toUpperCase()) + '</td><td>' + escape(groups[item.group_by]) + '</td><td>' + item.items + '</td><td><div class="actions">'
    + '<a class="button" href="' + reportLink(item.id) + '">Descargar</a>'
    + (canEdit() ? '<button data-rename-report="' + item.id + '">Renombrar</button>' : '')
    + (admin() ? '<button class="danger" data-remove-report="' + item.id + '">Eliminar</button>' : '') + '</div></td></tr>')
  main.innerHTML = heading('Reportes', 'Encuentra y descarga los archivos generados para tus pruebas.',
    canEdit() ? '<button class="primary" id="project-report">' + icon('plus') + 'Reporte por proyecto o laboratorio</button>' : '')
    + '<section class="panel"><form id="report-filters" class="stack"><div class="grid filters">'
    + control('q', reportFilters.q, undefined, { label: 'Nombre' })
    + control('format', reportFilters.format || '', { '': 'Todos', docx: 'Word', xlsx: 'Excel' }, { label: 'Formato' })
    + control('group', reportFilters.group || '', { '': 'Todas', ...groups }, { label: 'Agrupación' })
    + control('from', reportFilters.from, undefined, { label: 'Creado desde', type: 'date' })
    + control('to', reportFilters.to, undefined, { label: 'Creado hasta', type: 'date' })
    + '</div><div class="actions"><button type="submit">Buscar</button><button type="button" id="clear-reports">Limpiar</button></div></form></section>'
    + '<section class="panel">' + table(['Reporte', 'Formato', 'Agrupación', 'Evidencias', 'Acciones'], rows, 'No se encontraron reportes.')
    + pageControls('reports', page, total, pageSize) + '</section>'
  bindPageControls('reports', 'reports', 'reports')
  const form = $('#report-filters')
  if (canEdit()) $('#project-report').onclick = act(projectReportDialog)
  bind(form, () => { reportFilters = data(form); listPages.reports = 1; return load() })
  $('#clear-reports').onclick = () => { reportFilters = {}; listPages.reports = 1; load() }
  for (const button of $$('[data-rename-report]')) button.onclick = () => renameReport(items.find(item => item.id === button.dataset.renameReport))
  for (const button of $$('[data-remove-report]')) button.onclick = () => confirmDelete('/reports/' + button.dataset.removeReport, 'Eliminar reporte')
}

function renameReport(item) {
  openDialog('Renombrar reporte', '<form class="stack" id="rename-report">'
    + control('name', item.name, undefined, { label: 'Nombre', required: true })
    + '<button class="primary" type="submit">Guardar nombre</button><p class="error-text" id="rename-error" role="alert"></p></form>', true)
  const form = $('#rename-report')
  bind(form, async () => {
    await api('/reports/' + item.id, { method: 'PATCH', data: data(form) })
    closeDialog()
    load()
    refreshNotifications()
    toast('Nombre del reporte actualizado.')
  }, $('#rename-error'))
}

function confirmDelete(path, title, { message = 'Esta acción es permanente.', onDeleted } = {}) {
  openDialog(title, '<div class="stack"><p>' + escape(message) + '</p><div class="actions"><button id="cancel-delete">Cancelar</button><button class="danger" id="confirm-delete">Eliminar</button></div></div>', true)
  $('#cancel-delete').onclick = closeDialog
  $('#confirm-delete').onclick = act(async () => {
    await api(path, { method: 'DELETE' })
    onDeleted?.()
    selected.delete(path.split('/').at(-1))
    closeDialog()
    page = 1
    load()
    refreshNotifications()
    toast('Elemento eliminado.')
  })
}

function renderAudit({ items, total, page, pageSize }) {
  const rows = items.map(item => '<tr><td class="cell-nowrap">' + stamp(item.created) + '</td><td>' + escape(item.email || '—') + '</td><td>'
    + escape(item.action) + '</td><td>' + escape(item.entity || '—') + '</td></tr>')
  main.innerHTML = heading('Auditoría', 'Revisa la actividad de los usuarios y los cambios en el espacio QA.')
    + '<section class="panel">' + table(['Fecha', 'Usuario', 'Acción', 'Identificador'], rows, 'Aún no hay actividad.')
    + pageControls('audit', page, total, pageSize) + '</section>'
  bindPageControls('audit', 'audit', 'audit')
}

function renderUsers({ items, total, page, pageSize }) {
  const rows = items.map(item => '<tr><td>' + escape(item.email) + '</td><td>' + escape(roles[item.role]) + '</td><td>'
    + pill(item.enabled ? 'Activa' : 'Deshabilitada') + '</td><td>'
    + (item.id === user.id ? 'Tu cuenta' : '<button data-account="' + item.id + '">Administrar</button>') + '</td></tr>')
  main.innerHTML = heading('Usuarios', 'Gestiona los accesos y permisos del espacio QA.', '<button class="primary" id="add-user">' + icon('plus') + 'Nuevo usuario</button>')
    + '<section class="panel">' + table(['Correo', 'Rol', 'Cuenta', 'Acciones'], rows, 'No hay usuarios.')
    + pageControls('users', page, total, pageSize) + '</section>'
  bindPageControls('users', 'users', 'users')
  $('#add-user').onclick = () => accountDialog()
  for (const button of $$('[data-account]')) button.onclick = () => accountDialog(items.find(item => item.id === button.dataset.account))
}

function accountDialog(item) {
  openDialog(item ? 'Administrar usuario' : 'Crear usuario', '<form id="account" class="stack">'
    + (item ? '<p>' + escape(item.email) + '</p>' : control('email', '', undefined, { label: 'Correo electrónico', type: 'email', required: true }))
    + control('role', item?.role || 'editor', roles, { label: 'Rol' })
    + (item ? control('enabled', String(Boolean(item.enabled)), { true: 'Activa', false: 'Deshabilitada' }, { label: 'Cuenta' }) : '')
    + control('password', '', undefined, { label: item ? 'Nueva contraseña (opcional)' : 'Contraseña', type: 'password', required: !item })
    + '<p class="helper">La contraseña debe tener al menos 12 caracteres.</p><button class="primary" type="submit">Guardar</button><p class="error-text" id="account-error" role="alert"></p></form>', true)
  const form = $('#account')
  bind(form, async () => {
    const values = data(form)
    if (item) {
      values.enabled = values.enabled === 'true'
      if (!values.password) delete values.password
    }
    await api(item ? '/users/' + item.id : '/users', { method: item ? 'PATCH' : 'POST', data: values })
    closeDialog()
    toast('Usuario guardado.')
    if (!item) listPages.users = 1
    load()
  }, $('#account-error'))
}

async function refreshNotifications() {
  if (!user) return
  const account = user
  try {
    const { unread, onlineCount } = await api('/notifications')
    if (user !== account) return
    const badge = $('#notify-count')
    badge.hidden = !unread
    badge.textContent = unread > 99 ? '99+' : unread
    const presence = $('#online-count')
    presence.hidden = !admin() || onlineCount === undefined
    if (!presence.hidden) presence.textContent = 'Online: ' + onlineCount
  } catch { /* La bandeja muestra errores al abrirse. */ }
}

$('#notify').onclick = act(async () => {
  const { items, unread } = await api('/notifications')
  const list = items.map(item => '<div><strong>' + escape(item.message) + '</strong><p class="helper">'
    + stamp(item.created) + (item.seen ? '' : ' · Sin leer') + '</p></div>').join('')
  openDialog('Notificaciones', '<div class="stack">' + (list || '<p>Aún no tienes notificaciones.</p>')
    + (unread ? '<button id="mark-read">Marcar como leídas</button>' : '') + '</div>', true)
  if ($('#mark-read')) $('#mark-read').onclick = act(async () => {
    await api('/notifications/read', { method: 'POST' })
    closeDialog()
    refreshNotifications()
  })
})
setInterval(refreshNotifications, 30000)

async function openEvidence(id) {
  closeDialog()
  pendingEditor?.abort()
  const request = new AbortController()
  pendingEditor = request
  try {
    const item = await api('/evidences/' + encodeURIComponent(id))
    if (!request.signal.aborted && user) editor(item)
  } catch (error) {
    if (!request.signal.aborted && user) toast(error.message, true)
  } finally {
    if (pendingEditor === request) pendingEditor = undefined
  }
}

const ocrFields = ['folio', 'date', 'time', 'total', 'store', 'terminal', 'payment', 'originalFolio']
const canvasJPEG = target => new Promise((resolve, reject) => target.toBlob(blob => {
  if (blob) resolve(blob)
  else reject(new Error('No se pudo preparar la imagen.'))
}, 'image/jpeg', .91))
const adaptiveOcrControl = '<label class="template-active"><input type="checkbox" data-ocr-adaptive checked> Mejorar contraste para OCR</label>'
const templateKinds = { manual: 'Tipo 1 · Manual', text: 'Tipo 2 · Desde texto', regex: 'Tipo 3 · Regex' }

function renderTemplates(templates) {
  const editable = admin()
  main.innerHTML = heading('Plantillas OCR', editable ? 'Define los campos de tus boletas y notas de crédito.'
    : 'Consulta las plantillas disponibles para el OCR de evidencias.',
    editable ? '<button class="primary" id="new-template">' + icon('plus') + 'Nueva plantilla</button>' : '')
    + '<section class="panel">' + table(['Nombre', 'Documento', 'Tipo de plantilla', 'Estado', ''], templates.map(item =>
      '<tr><td class="cell-nowrap">' + escape(item.name) + '</td><td>' + escape(item.type) + '</td><td>'
      + escape(templateKinds[item.editorType] ?? templateKinds.manual) + '</td><td>'
      + (item.active ? '<span class="pill ok">Activa</span>' : pill('Borrador')) + '</td><td><div class="actions">'
      + '<button data-template="' + escape(item.id) + '">' + (editable ? 'Editar' : 'Ver plantilla') + '</button>'
      + (editable ? '<button data-toggle-template="' + escape(item.id) + '" data-active="' + item.active + '">'
        + (item.active ? 'Desactivar' : 'Activar') + '</button>'
        + '<button class="danger" data-delete-template="' + escape(item.id) + '">Eliminar</button>' : '')
      + '</div></td></tr>'), editable ? 'Aún no hay plantillas.' : 'Aún no hay plantillas activas.') + '</section>'
  if (editable) $('#new-template').onclick = () => {
    openDialog('Nueva plantilla OCR', '<div class="dialog-body stack">'
      + '<button id="template-kind-manual">' + templateKinds.manual + '</button>'
      + '<button id="template-kind-text">' + templateKinds.text + '</button>'
      + '<button id="template-kind-regex">' + templateKinds.regex + '</button></div>')
    $('#template-kind-manual').onclick = () => openTemplate()
    $('#template-kind-text').onclick = () => openTextTemplate()
    $('#template-kind-regex').onclick = () => openTextTemplate(undefined, 'regex')
  }
  $$('[data-template]', main).forEach(button => {
    button.onclick = () => {
      const item = templates.find(item => item.id === button.dataset.template)
      if (item.editorType === 'text' || item.editorType === 'regex') openTextTemplate(item, item.editorType)
      else openTemplate(item)
    }
  })
  $$('[data-delete-template]', main).forEach(button => {
    button.onclick = () => confirmDelete('/ocr-templates/' + button.dataset.deleteTemplate, 'Eliminar plantilla OCR')
  })
  for (const button of $$('[data-toggle-template]', main)) {
    button.onclick = act(async () => {
      const active = button.dataset.active !== 'true'
      await api('/ocr-templates/' + button.dataset.toggleTemplate, { method: 'PATCH', data: { active } })
      if (current === 'templates') await load()
    })
  }
}

async function decodeImage(blob) {
  const url = URL.createObjectURL(blob)
  const image = new Image()
  try {
    image.src = url
    await image.decode()
    if (image.naturalWidth * image.naturalHeight > 36_000_000) throw new Error('La imagen supera los 36 megapíxeles.')
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

function drawAdjustedImage(source, clean, angle, adjustments) {
  const { width, height } = source
  const rotated = angle % 180 !== 0
  const rw = rotated ? height : width
  const rh = rotated ? width : height
  const settings = Object.fromEntries(adjustments.map(input => [input.name, Number(input.value)]))
  const { top = 0, bottom = 0, left = 0, right = 0, brightness = 0, contrast = 0 } = settings
  const scale = Math.min(1, 2100 / Math.max(width, height))
  clean.width = Math.max(1, Math.round(rw * scale * (100 - left - right) / 100))
  clean.height = Math.max(1, Math.round(rh * scale * (100 - top - bottom) / 100))
  const ctx = clean.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, clean.width, clean.height)
  ctx.save()
  ctx.scale(scale, scale)
  ctx.translate(rw * (.5 - left / 100), rh * (.5 - top / 100))
  ctx.rotate(angle * Math.PI / 180)
  ctx.drawImage(source, -width / 2, -height / 2, width, height)
  ctx.restore()
  if (brightness || contrast) {
    const image = ctx.getImageData(0, 0, clean.width, clean.height)
    const gain = 1 + contrast / 100
    const offset = brightness * 2.55 + 128 * (1 - gain)
    for (let i = 0; i < image.data.length; i += 4) {
      image.data[i] = image.data[i] * gain + offset
      image.data[i + 1] = image.data[i + 1] * gain + offset
      image.data[i + 2] = image.data[i + 2] * gain + offset
    }
    ctx.putImageData(image, 0, 0)
  }
}

function imageAdjustmentControls() {
  return '<div class="actions"><button type="button" data-rotate="-90">Rotar a la izquierda</button><button type="button" data-rotate="90">Rotar a la derecha</button></div>'
  + '<details class="controls"><summary>Recortar y ajustar</summary><div class="grid">'
  + [['top', 'Recortar arriba'], ['bottom', 'Recortar abajo'], ['left', 'Recortar izquierda'], ['right', 'Recortar derecha'],
    ['brightness', 'Brillo'], ['contrast', 'Contraste']].map(([key, label]) => {
    const crop = !['brightness', 'contrast'].includes(key)
    return '<label>' + label + '<input type="range" name="' + key + '" min="' + (crop ? 0 : -60) + '" max="' + (crop ? 45 : 70) + '" value="0"></label>'
  }).join('') + '</div></details>'
}

function openTemplate(item) {
  const editable = admin()
  const availableFields = Object.fromEntries(ocrFields.map(field => [field, fields[field]]))
  const regions = new Map((item?.regions ?? []).map(region => [region.field, region]))
  openDialog(editable ? (item ? 'Editar plantilla OCR' : 'Nueva plantilla OCR') : item.name, '<form id="template-form" class="dialog-body stack">'
    + (editable ? '<div class="grid">'
    + control('name', item?.name, undefined, { label: 'Nombre de la plantilla', required: true })
    + control('type', item?.type ?? types[0], [types[0], types[2]])
    + control('active', String(Boolean(item?.active)), { false: 'Borrador', true: 'Activa' }, { label: 'Estado' })
    + '<p class="helper">' + templateKinds.manual + '</p>'
    + '</div>' : '<p>' + escape(item.type) + '</p>')
    + '<div class="dialog-body editor"><section class="stack">'
    + (editable ? '<label>Imagen de prueba<input type="file" id="template-image" accept="image/jpeg,image/png,image/webp"></label>' : '')
    + '<div class="preview"><p id="template-empty">Sube una foto del documento.</p><canvas id="template-preview"' + (editable ? ' class="masking"' : '') + ' aria-label="Imagen de referencia de la plantilla" hidden></canvas></div>'
    + '<div id="template-image-tools" class="stack" hidden>' + imageAdjustmentControls()
    + '<p class="helper" id="template-adjust-status" role="status"></p></div>'
    + '</section><section class="stack">'
    + (editable ? control('field', 'folio', availableFields, { label: 'Campo' })
    + control('mode', 'crop', { crop: 'Recuadro en la imagen', label: 'Etiqueta en el texto', position: 'Posición relativa a una etiqueta' }, { label: 'Método de lectura' })
    + '<p class="helper" id="template-instruction">Arrastra sobre la imagen para marcar solo el valor del campo.</p>'
    + '<div id="template-label" hidden>' + control('label', '', undefined, { label: 'Texto de la etiqueta', placeholder: 'Ej. TOTAL A PAGAR' })
    + '<p class="helper">Para folios, fechas, horas y totales, el valor puede estar a la derecha o en la línea siguiente.</p>'
    + '<button type="button" id="add-label">Guardar etiqueta</button></div>'
    + '<div id="template-position" class="stack" hidden>'
    + control('aliases', '', undefined, { label: 'Etiquetas posibles', placeholder: 'FOLIO | N° BOLETA' })
    + control('direction', 'either', { right: 'A la derecha', below: 'Debajo', either: 'A la derecha o debajo' }, { label: 'Ubicación del valor' })
    + control('zone', 'any', { any: 'Todo el documento', top: 'Encabezado', bottom: 'Parte inferior' }, { label: 'Zona de la etiqueta' })
    + '<button type="button" id="add-position">Guardar posición</button></div>'
    + '<div id="template-fields" class="stack"></div>'
      : '<h3>Campos configurados</h3><ul>' + Array.from(regions.values(), region =>
        '<li>' + escape(fields[region.field]) + ' · ' + escape(region.aliases?.join(' | ') || region.label || 'Recuadro') + '</li>').join('') + '</ul>')
    + '</section></div>'
    + (editable ? adaptiveOcrControl
    + '<div class="actions"><button type="button" id="test-template">Probar OCR</button>'
    + '<button type="submit" class="primary">Guardar plantilla</button></div>'
    + '<div id="template-results" class="stack" aria-live="polite"></div><p id="template-error" class="error-text" role="alert"></p>' : '<div id="template-results" hidden></div>') + '</form>')
  const form = $('#template-form')
  const canvas = $('#template-preview')
  const source = document.createElement('canvas')
  const output = $('#template-results')
  const { field, mode, label, aliases, direction, zone } = form.elements
  const imageInput = $('#template-image')
  const imageTools = $('#template-image-tools')
  const adjustments = $$('input[type=range]', imageTools)
  const adjustStatus = $('#template-adjust-status')
  let original
  let referenceFile
  let angle = 0
  let revision = 0
  let loadingImage = 0
  let start
  let positionReadings = []
  function paint(draft) {
    if (!original || !form.isConnected) return
    const ctx = canvas.getContext('2d')
    ctx.drawImage(source, 0, 0)
    ctx.lineWidth = Math.max(3, canvas.width / 240)
    ctx.strokeStyle = getComputedStyle(canvas).getPropertyValue('--green')
    ctx.fillStyle = 'rgba(232, 242, 235, .3)'
    for (const region of [...regions.values(), draft]) {
      if (region?.mode !== 'crop') continue
      const rect = [region.x * canvas.width, region.y * canvas.height, region.w * canvas.width, region.h * canvas.height]
      ctx.fillRect(...rect)
      ctx.strokeRect(...rect)
    }
    for (const reading of positionReadings) {
      ctx.setLineDash([ctx.lineWidth * 2, ctx.lineWidth])
      const { x, y, w, h } = reading.anchor
      ctx.strokeRect(x * canvas.width, y * canvas.height, w * canvas.width, h * canvas.height)
      ctx.setLineDash([])
      const box = reading.box
      ctx.fillRect(box.x * canvas.width, box.y * canvas.height, box.w * canvas.width, box.h * canvas.height)
      ctx.strokeRect(box.x * canvas.width, box.y * canvas.height, box.w * canvas.width, box.h * canvas.height)
    }
  }

  function clearTemplateResults() {
    revision++
    positionReadings = []
    output.replaceChildren()
  }

  function renderFields() {
    clearTemplateResults()
    $('#template-fields').innerHTML = Array.from(regions.values(), region =>
      '<div class="actions"><button type="button" data-edit-field="' + region.field + '">' + escape(fields[region.field])
      + ' · ' + escape(region.aliases?.join(' | ') || region.label || 'Recuadro') + '</button><button type="button" data-remove-field="' + region.field
      + '" aria-label="Quitar ' + escape(fields[region.field]) + '">Quitar</button></div>').join('')
    $$('[data-edit-field]', form).forEach(button => {
      button.onclick = () => { field.value = button.dataset.editField; syncField() }
    })
    $$('[data-remove-field]', form).forEach(button => {
      button.onclick = () => { regions.delete(button.dataset.removeField); syncField(); renderFields() }
    })
    paint()
  }

  function syncMode() {
    $('#template-label').hidden = mode.value !== 'label'
    $('#template-position').hidden = mode.value !== 'position'
    $('#template-instruction').hidden = mode.value !== 'crop'
  }
  function syncField() {
    const region = regions.get(field.value)
    mode.value = region?.mode ?? 'crop'
    label.value = region?.label ?? ''
    aliases.value = region?.aliases?.join(' | ') ?? ''
    direction.value = region?.direction ?? 'either'
    zone.value = region?.zone ?? 'any'
    const supportsPosition = ['folio', 'originalFolio', 'date', 'time', 'total'].includes(field.value)
    mode.querySelector('[value=position]').disabled = !supportsPosition
    syncMode()
  }
  if (!editable) {
    restoreReference()
    return
  }
  field.onchange = syncField
  mode.onchange = syncMode
  form.elements.name.oninput = form.elements.type.onchange = () => {
    clearTemplateResults()
    paint()
  }
  label.maxLength = 60
  $('#add-label').onclick = act(() => {
    if (!label.value.trim()) throw new Error('Escribe el texto de la etiqueta.')
    regions.set(field.value, { field: field.value, mode: 'label', label: label.value.trim() })
    renderFields()
  })

  aliases.maxLength = 310
  $('#add-position').onclick = act(() => {
    const labels = aliases.value.split('|').map(value => value.trim()).filter(Boolean)
    if (!labels.length || labels.length > 5 || labels.some(value => value.length > 60)) {
      throw new Error('Escribe hasta cinco etiquetas de 60 caracteres, separadas por |.')
    }
    regions.set(field.value, { field: field.value, mode: 'position', aliases: labels, direction: direction.value, zone: zone.value })
    renderFields()
  })

  function adjustImage(geometryChanged = false) {
    drawAdjustedImage(original, source, angle, adjustments)
    canvas.width = source.width
    canvas.height = source.height
    start = undefined
    if (geometryChanged && [...regions.values()].some(region => region.mode === 'crop')) {
      adjustStatus.textContent = 'Revisa los recuadros sobre la imagen ajustada y vuelve a marcarlos si hace falta.'
    }
    clearTemplateResults()
    paint()
  }

  $$('[data-rotate]', imageTools).forEach(button => {
    button.onclick = () => {
      angle = (angle + Number(button.dataset.rotate)) % 360
      adjustImage(true)
    }
  })
  adjustments.forEach(input => {
    input.oninput = () => adjustImage(!['brightness', 'contrast'].includes(input.name))
  })

  async function loadReference(blob, request, settings) {
    const image = await decodeImage(blob)
    if (request !== loadingImage || !form.isConnected) return
    original = image
    referenceFile = blob
    angle = settings?.angle ?? 0
    adjustments.forEach(input => { input.value = String(settings?.[input.name] ?? 0) })
    adjustStatus.textContent = ''
    canvas.hidden = false
    $('#template-empty').hidden = true
    imageTools.hidden = !editable
    adjustImage(!settings)
  }

  imageInput.onchange = async () => {
    const file = imageInput.files[0]
    if (!file) return
    const request = ++loadingImage
    if (file.size > 14 * 1024 * 1024) return toast('Selecciona una imagen de hasta 14 MB.', true)
    try {
      await loadReference(file, request)
    } catch (error) {
      if (request === loadingImage && form.isConnected) toast(error.message || 'No se pudo abrir la imagen de prueba.', true)
    }
  }

  async function restoreReference() {
    const request = ++loadingImage
    const hint = $('#template-empty')
    hint.textContent = 'Cargando imagen de referencia…'
    try {
      const response = await fetch('/api/ocr-templates/' + item.id + '/image')
      if (request !== loadingImage || !form.isConnected) return
      if (response.status === 404) {
        hint.textContent = 'Esta plantilla no tiene una imagen guardada.' + (editable ? ' Sube una foto de referencia.' : '')
        return
      }
      if (!response.ok) throw new Error('No se pudo cargar la imagen de referencia.')
      const settings = JSON.parse(response.headers.get('X-Image-Adjustments'))
      await loadReference(await response.blob(), request, settings)
    } catch (error) {
      if (request === loadingImage && form.isConnected) hint.textContent = error.message
    }
  }
  function point(event) {
    const bounds = canvas.getBoundingClientRect()
    const clamp = value => Math.min(1, Math.max(0, value))
    return { x: clamp((event.clientX - bounds.left) / bounds.width), y: clamp((event.clientY - bounds.top) / bounds.height) }
  }
  function box(event) {
    const end = point(event)
    return { field: start.field, mode: 'crop', x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
      w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y) }
  }
  canvas.onpointerdown = event => {
    if (mode.value !== 'crop' || !event.isPrimary || event.button !== 0) return
    start = { ...point(event), field: field.value }
    canvas.setPointerCapture(event.pointerId)
  }
  canvas.onpointermove = event => { if (start && event.isPrimary) paint(box(event)) }
  canvas.onpointerup = event => {
    if (!start || !event.isPrimary) return
    const region = box(event)
    start = undefined
    if (region.w >= .005 && region.h >= .005) {
      regions.set(region.field, region)
      renderFields()
    } else paint()
  }
  canvas.onpointercancel = () => { start = undefined; paint() }

  function values() {
    return { name: form.elements.name.value, type: form.elements.type.value,
      active: form.elements.active.value === 'true', regions: [...regions.values()] }
  }
  $('#test-template').onclick = act(async () => {
    if (!form.reportValidity()) return
    if (!original) throw new Error('Selecciona una imagen de prueba.')
    const version = revision
    const draft = values()
    const payload = new FormData()
    payload.append('draft', JSON.stringify(draft))
    if ($('[data-ocr-adaptive]', form).checked) payload.append('mode', 'adaptive')
    payload.append('adjusted', await canvasJPEG(source), 'prueba.jpg')
    if (!form.isConnected || version !== revision) return
    output.textContent = 'Leyendo imagen…'
    try {
      const result = await api('/ocr', { method: 'POST', data: payload })
      if (!form.isConnected || version !== revision) return
      positionReadings = result.readings.filter(reading => reading.anchor && reading.box)
      paint()
      output.innerHTML = (positionReadings.length ? '<p class="helper">Borde punteado para la etiqueta y continuo para el valor.</p>' : '')
        + table(['Campo', 'Recorte', 'Lectura', 'Valor sugerido'], result.readings.map(reading =>
        '<tr><td>' + escape(fields[reading.field]) + '</td><td data-crop="' + reading.field + '">—</td><td>'
        + escape(reading.raw || 'Sin lectura') + '</td><td>' + escape(reading.value || 'Revisar')
        + (reading.fallback ? '<p class="helper">Lectura general · Revisar</p>' : '')
        + (reading.review ? '<p class="helper">Baja confianza · Revisar</p>' : '') + '</td></tr>'), '')
      for (const region of draft.regions.filter(region => region.mode === 'crop')) {
        const sample = document.createElement('canvas')
        const width = region.w * source.width
        const height = region.h * source.height
        sample.width = Math.max(1, Math.round(width))
        sample.height = Math.max(1, Math.round(height))
        sample.getContext('2d').drawImage(source, region.x * source.width, region.y * source.height,
          width, height, 0, 0, sample.width, sample.height)
        sample.className = 'ocr-crop'
        $('[data-crop="' + region.field + '"]', output).replaceChildren(sample)
      }
    } catch (error) {
      if (form.isConnected && version === revision) output.textContent = error.message
    }
  })
  bind(form, async () => {
    let payload = values()
    if (referenceFile) {
      const settings = Object.fromEntries(adjustments.map(input => [input.name, Number(input.value)]))
      const body = new FormData()
      body.append('template', JSON.stringify({ ...payload, adjustments: { ...settings, angle } }))
      body.append('reference', referenceFile, 'referencia')
      payload = body
    }
    await api('/ocr-templates' + (item ? '/' + item.id : ''), { method: item ? 'PUT' : 'POST', data: payload })
    if (!form.isConnected) return
    closeDialog()
    toast('Plantilla guardada.')
    await load('templates')
  }, $('#template-error'))
  syncField()
  renderFields()
  if (item) restoreReference()
}

function openTextTemplate(item, kind = 'text') {
  const editable = admin()
  const regex = kind === 'regex'
  const regions = new Map((item?.regions ?? []).map(region => [region.field, region]))
  const fieldOptions = Object.fromEntries(ocrFields.map(field => [field, fields[field]]))
  openDialog((item ? 'Plantilla OCR · ' : 'Nueva plantilla OCR · ') + templateKinds[kind],
    '<form id="text-template-form" class="dialog-body stack">'
    + (editable ? '<div class="grid">'
      + control('name', item?.name, undefined, { label: 'Nombre de la plantilla', required: true })
      + control('type', item?.type ?? types[0], regex ? types : [types[0], types[2]])
      + control('active', String(Boolean(item?.active)), { false: 'Borrador', true: 'Activa' }, { label: 'Estado' })
      + '</div><label>Imagen de prueba<input id="text-template-image" type="file" accept="image/jpeg,image/png,image/webp"></label>'
      : '<p>' + escape(item.name) + ' · ' + escape(item.type) + '</p>')
    + '<div class="preview"><p id="text-template-image-hint">Sube una imagen de prueba.</p>'
    + '<canvas id="text-template-preview" aria-label="Imagen de prueba" hidden></canvas></div>'
    + (editable ? adaptiveOcrControl + '<button id="text-template-read" type="button" disabled>Obtener texto con OCR</button>'
      + '<label id="text-template-source" hidden>Texto reconocido<textarea id="text-template-recognized" rows="8"'
      + (regex ? '' : ' readonly') + '></textarea></label>'
      + '<div id="text-template-mapping" class="actions">' + control('field', 'folio', fieldOptions, { label: 'Campo' })
      + (regex ? '' : '<button id="text-template-assign" type="button" hidden>Asignar selección</button>') + '</div>'
      + (regex ? '<div class="actions">'
        + control('pattern', '', undefined, { label: 'Expresión regular', maxLength: 500,
          placeholder: String.raw`^TOTAL[ \t]*\$?[ \t]*([\d.,]+)` })
        + '<button id="text-template-regex" type="button">Asignar expresión regular</button></div>'
        + '<p class="helper">Escribe el patrón sin barras delimitadoras. Para extraer solo el valor, usa un grupo entre paréntesis o un grupo llamado <code>valor</code>.</p>'
        : '<div class="actions">'
      + control('keywords', '', undefined, { label: 'Palabras clave', placeholder: 'Ej. TOTAL A PAGAR | TOTAL', maxLength: 310 })
      + '<button id="text-template-keywords" type="button">Asignar palabras clave</button></div>'
      + '<p class="helper">Escribe hasta cinco alternativas separadas por |, en orden de preferencia.</p>'
      + '<p id="text-template-selection-help" class="helper" hidden>Selecciona un valor del texto y elige su campo. Se guarda el texto que lo rodea para encontrar el valor en otros documentos.</p>') : '')
    + '<h3>Campos configurados</h3><div id="text-template-fields" class="stack"></div>'
    + (editable ? '<div class="actions"><button id="text-template-test" type="button" disabled>Probar mapeo</button>'
      + '<button type="submit" class="primary">Guardar plantilla</button></div>'
      + '<div id="text-template-results" aria-live="polite"></div><p id="text-template-error" class="error-text" role="alert"></p>' : '')
    + '</form>')
  const form = $('#text-template-form')
  const canvas = $('#text-template-preview')
  const hint = $('#text-template-image-hint')
  const recognized = $('#text-template-recognized')
  const output = $('#text-template-results')
  const errorText = $('#text-template-error')
  let reference
  let selectedFile
  let version = 0
  let mappingRevision = 0
  let loading = false

  function renderFields() {
    $('#text-template-fields').innerHTML = Array.from(regions.values(), region =>
      '<div class="actions"><strong>' + escape(fields[region.field]) + '</strong><span>'
      + escape(region.pattern ?? (region.keywords ? 'Palabras clave · ' + region.keywords.join(' | ') : region.previous ? 'Debajo de «' + region.previous + '»'
        + (region.column === undefined ? '' : ' · columna ' + (region.column + 1)) : [region.before, region.after].filter(Boolean).join(' … ')))
      + '</span>' + (editable ? '<button type="button" data-remove-text-field="' + escape(region.field) + '">Quitar</button>' : '') + '</div>'
    ).join('') || '<p class="helper">Aún no hay campos asignados.</p>'
    for (const button of $$('[data-remove-text-field]', form)) button.onclick = () => {
      regions.delete(button.dataset.removeTextField)
      mappingRevision++
      output.replaceChildren()
      renderFields()
      syncRuleInput()
    }
    if (editable) {
      $('#text-template-read').disabled = loading || !reference
      $('#text-template-test').disabled = loading || !reference || !regions.size || (regex && !recognized.value.trim())
    }
  }
  renderFields()

  async function showImage(blob, request) {
    const image = await decodeImage(blob)
    if (request !== version || !form.isConnected) return
    drawAdjustedImage(image, canvas, 0, [])
    reference = blob
    hint.hidden = true
    canvas.hidden = false
    renderFields()
  }
  if (item) {
    const request = ++version
    fetch('/api/ocr-templates/' + item.id + '/image').then(async response => {
      if (response.ok) await showImage(await response.blob(), request)
      else if (request === version && form.isConnected) hint.textContent = 'Esta plantilla no tiene una imagen de referencia disponible.'
    }).catch(() => {
      if (request === version && form.isConnected) hint.textContent = 'No se pudo abrir la imagen de prueba.'
    })
  }
  if (!editable) return

  function displayText(text) {
    recognized.value = text
    for (const id of ['text-template-source', 'text-template-assign', 'text-template-selection-help']) {
      const control = $('#' + id)
      if (control) control.hidden = !text
    }
    renderFields()
  }
  $('#text-template-image').onchange = async event => {
    const file = event.currentTarget.files[0]
    if (!file) return
    if (file.size > 14 * 1024 * 1024) {
      errorText.textContent = 'Selecciona una imagen de hasta 14 MB.'
      return
    }
    const request = ++version
    loading = true
    renderFields()
    output.replaceChildren()
    errorText.textContent = ''
    displayText('')
    try {
      await showImage(file, request)
      if (request === version && form.isConnected) selectedFile = file
    } catch {
      if (request === version && form.isConnected) errorText.textContent = 'No se pudo abrir la imagen de prueba.'
    } finally {
      if (request === version && form.isConnected) {
        loading = false
        renderFields()
      }
    }
  }
  const values = () => ({
    name: form.elements.name.value, type: form.elements.type.value,
    active: form.elements.active.value === 'true', regions: [...regions.values()]
  })
  let reading = false
  async function readOCR(testMapping) {
    if (!reference || reading || loading || (testMapping && !form.reportValidity())) return
    reading = true
    const request = version
    const revision = mappingRevision
    const mapPreview = regex && testMapping
    const text = recognized.value
    output.textContent = mapPreview ? 'Aplicando expresiones regulares…' : 'Leyendo imagen…'
    errorText.textContent = ''
    try {
      let result
      if (mapPreview) {
        result = await api('/ocr-text', { method: 'POST', data: { draft: values(), text } })
      } else {
        const payload = new FormData()
        if (testMapping) payload.append('draft', JSON.stringify(values()))
        if ($('[data-ocr-adaptive]', form).checked) payload.append('mode', 'adaptive')
        payload.append('adjusted', await canvasJPEG(canvas), 'prueba.jpg')
        if (request !== version || (testMapping && revision !== mappingRevision) || !form.isConnected) return
        result = await api('/ocr', { method: 'POST', data: payload })
      }
      if (request !== version || (testMapping && revision !== mappingRevision) || !form.isConnected) return
      if (!mapPreview) displayText(result.text)
      output.innerHTML = testMapping ? table(['Campo', 'Valor sugerido'], result.readings.map(reading =>
        '<tr><td>' + escape(fields[reading.field]) + '</td><td>' + escape(reading.value || 'Sin lectura')
        + (reading.value && reading.review ? '<small>Revisar</small>' : '') + '</td></tr>'), 'Sin resultados.')
        : result.text ? '' : '<p>No se detectó texto en la imagen.</p>'
    } catch (error) {
      if (request === version && form.isConnected) {
        output.replaceChildren()
        errorText.textContent = error.message
      }
    } finally {
      reading = false
      if (form.isConnected) renderFields()
    }
  }
  $('#text-template-read').onclick = act(() => readOCR(false))
  $('#text-template-test').onclick = act(() => readOCR(true))
  const fieldControl = form.elements.field
  const ruleInput = form.elements[regex ? 'pattern' : 'keywords']
  function syncRuleInput() {
    const rule = regions.get(fieldControl.value)
    ruleInput.value = (regex ? rule?.pattern : rule?.keywords?.join(' | ')) ?? ''
  }
  fieldControl.onchange = syncRuleInput
  syncRuleInput()
  function setTextRule(rule) {
    const field = fieldControl.value
    regions.set(field, { field, mode: kind, ...rule })
    mappingRevision++
    output.replaceChildren()
    renderFields()
    syncRuleInput()
  }
  if (regex) {
    recognized.oninput = () => { mappingRevision++; output.replaceChildren(); renderFields() }
    $('#text-template-regex').onclick = () => {
      const pattern = ruleInput.value
      try {
        if (!pattern.trim()) throw new Error()
        new RegExp(pattern, 'imu')
      } catch {
        errorText.textContent = 'Escribe una expresión regular válida.'
        return
      }
      errorText.textContent = ''
      setTextRule({ pattern })
    }
  } else {
    $('#text-template-keywords').onclick = () => {
      const keywords = ruleInput.value.split('|').map(value => value.trim()).filter(Boolean)
      if (!keywords.length || keywords.length > 5 || keywords.some(value => value.length > 60 || !/\p{L}/u.test(value))) {
        errorText.textContent = 'Escribe hasta cinco palabras o frases clave de 60 caracteres.'
        return
      }
      errorText.textContent = ''
      setTextRule({ keywords })
    }
    $('#text-template-assign').onclick = () => {
      errorText.textContent = ''
      const text = recognized.value
      const selection = text.slice(recognized.selectionStart, recognized.selectionEnd)
      const start = recognized.selectionStart + selection.length - selection.trimStart().length
      const end = recognized.selectionEnd - (selection.length - selection.trimEnd().length)
      const selected = selection.trim()
      if (!selected || /[\r\n]/.test(selected)) {
        errorText.textContent = 'Selecciona un solo valor en una línea del texto.'
        return
      }
      const left = text.slice(0, start).split('\n')
      const before = left.pop().trim()
      const after = text.slice(end).split('\n', 1)[0].trim()
      const header = left.reverse().find(line => line.trim())?.trim() ?? ''
      const underHeader = ![before, after].some(anchor => /\p{L}/u.test(anchor)) && /\p{L}/u.test(header)
      let rule
      if (underHeader && (before || after)) {
        const prefixInToken = text.slice(0, start).match(/[^\s]*$/)[0]
        const suffixInToken = text.slice(end).match(/^[^\s]*/)[0]
        if (/\s/.test(selected) || !/^[:$]*$/.test(prefixInToken) || suffixInToken) {
          errorText.textContent = 'Selecciona el valor completo de una sola columna.'
          return
        }
        const preceding = prefixInToken ? before.slice(0, -prefixInToken.length).trimEnd() : before
        const column = preceding ? preceding.split(/\s+/).length : 0
        if (column >= 50 || header.length > 120) {
          errorText.textContent = 'La línea o su encabezado supera el tamaño admitido.'
          return
        }
        rule = { previous: header, column }
      } else {
        const previous = before || after ? '' : header
        if (![before, after, previous].some(anchor => /\p{L}/u.test(anchor))
          || [before, after, previous].some(anchor => anchor.length > 120)) {
          errorText.textContent = 'El valor necesita texto de referencia en la misma línea o una etiqueta en la línea anterior.'
          return
        }
        rule = { before, after, previous }
      }
      setTextRule(rule)
    }
  }
  bind(form, async () => {
    if (loading) throw new Error('Espera a que termine de cargar la imagen.')
    const template = values()
    if (!template.regions.length) throw new Error('Asigna al menos un campo antes de guardar.')
    let data = template
    if (selectedFile) {
      data = new FormData()
      data.append('template', JSON.stringify({ ...template, adjustments: {
        top: 0, bottom: 0, left: 0, right: 0, brightness: 0, contrast: 0, angle: 0
      } }))
      data.append('reference', selectedFile)
    }
    await api('/ocr-templates' + (item ? '/' + item.id : ''), { method: item ? 'PUT' : 'POST', data })
    if (!form.isConnected) return
    closeDialog()
    toast('Plantilla guardada.')
    await load('templates')
  }, errorText)
}

function editor(item, matrixCase) {
  const editable = canEdit()
  const initial = item || {
    project: filters.project || '', cycle: filters.cycle || '', caseId: filters.caseId || '',
    variant: filters.variant || '', execution: matrixCase ? '1' : filters.execution || '1',
    type: 'Otro', result: 'Pendiente', status: 'Pendiente', ...matrixCase
  }
  const entry = (name, settings, choices) => control(name, initial[name], choices, settings)
  openDialog(item ? 'Revisar evidencia' : 'Nueva evidencia', '<div class="dialog-body editor"><section>'
    + '<div class="preview" id="picture"><p id="picture-empty">' + icon('image') + 'Toma una foto o selecciona un archivo.</p><video id="video" playsinline autoplay muted hidden></video><canvas id="preview" aria-label="Vista previa de la evidencia" hidden></canvas></div>'
    + (item ? '<a href="' + imageLink(item.id, 'original') + '" target="_blank" rel="noopener">Ver imagen original</a>' : '')
    + (!editable ? '' : '<div class="actions">'
      + (!item ? '<button id="camera">' + icon('camera') + 'Usar cámara</button><button id="take" hidden>Tomar foto</button><button id="stop-camera" hidden>Cerrar cámara</button><button id="browse">Subir imagen</button><input type="file" id="file" accept="image/jpeg,image/png,image/webp" hidden><input type="file" id="capture" accept="image/*" capture="environment" hidden>'
        : '<button id="reset-original">Editar desde el original</button>')
      + '</div><div id="image-tools" class="stack" hidden>' + imageAdjustmentControls()
      + '<div class="actions"><button id="mask" aria-pressed="false">Marcar zona sensible</button><button id="undo-mask" hidden>Deshacer zona</button></div>'
      + '<p id="mask-help" class="helper" hidden>Arrastra sobre la imagen para cubrir una zona en Word. El original queda disponible dentro de la aplicación.</p>'
      + adaptiveOcrControl + '<button id="ocr">Leer texto con OCR</button>'
      + '<label id="ocr-detail" hidden>Texto reconocido<textarea id="ocr-text" rows="8"></textarea></label>'
      + '<div id="ocr-template-actions" class="actions" hidden>'
      + control('ocrTemplate', '', { '': 'Selecciona una plantilla' }, { label: 'Plantilla OCR' })
      + '<button id="apply-ocr-template" disabled>Aplicar plantilla</button></div></div>')
    + '<p class="helper" role="status" id="image-status"></p></section><form id="evidence-form"><fieldset class="grid"'
    + (!editable ? ' disabled' : '') + '>'
    + '<h3 class="full">Datos del documento</h3>'
    + entry('name', { required: true, full: true, placeholder: 'Ej. Venta con débito' })
    + entry('type', undefined, types) + entry('folio') + entry('memberid', { placeholder: 'Ej. FIDO434234234334' })
    + entry('date', { type: 'date' }) + entry('time', { type: 'time' }) + entry('total') + entry('store') + entry('terminal')
    + entry('payment') + entry('originalFolio')
    + '<h3 class="full">Ejecución de prueba</h3>'
    + entry('project', { required: true, placeholder: 'POS Retail' }) + entry('cycle', { required: true, placeholder: 'Regresión POS' })
    + entry('caseId', { required: true, placeholder: 'TC-002' }) + entry('variant', { placeholder: 'P04-A' })
    + entry('execution', { placeholder: '1' }) + entry('result', undefined, results)
    + '<p class="helper full">Usa el mismo proyecto, laboratorio, caso, variante y número de ejecución para asociar varias evidencias.</p>'
    + entry('environment', { placeholder: 'QA' }) + entry('testUser')
    + entry('observations', { type: 'textarea', full: true })
    + '</fieldset>'
    + (editable ? '<div class="actions"><button type="submit" value="Confirmada" class="primary">Confirmar evidencia</button><button type="submit" value="Pendiente">Guardar pendiente</button></div>'
      : '<p>Revisión · ' + escape(initial.status) + '</p>')
    + (item && admin() ? '<div><button type="button" id="remove-evidence" class="danger">Eliminar evidencia</button></div>' : '')
    + '<p id="evidence-error" class="error-text" role="alert"></p></form></div>')
  if (item && admin()) $('#remove-evidence').onclick = () => confirmDelete('/evidences/' + item.id, 'Eliminar evidencia')

  const form = $('#evidence-form')
  const canvas = $('#preview')
  const video = $('#video')
  const status = $('#image-status')
  const clean = document.createElement('canvas')
  const adjustments = $$('input[type=range]', dialog)
  let live = true
  let cameraRevision = 0
  let source
  let original
  let stream
  let angle = 0
  let changed = false
  let sourceRevision = 0
  let frameRevision = 0
  let ocrFrame
  let masks = (item?.masks || []).map(mask => ({ ...mask }))
  let maskMode = false
  let pointerStart

  function stopCamera() {
    cameraRevision++
    stream?.getTracks().forEach(track => track.stop())
    stream = undefined
    video.srcObject = null
    video.hidden = true
    canvas.hidden = !source
    $('#picture-empty', dialog).hidden = Boolean(source)
    const take = $('#take', dialog)
    if (take) {
      take.hidden = true
      $('#stop-camera', dialog).hidden = true
    }
  }
  cleanup = () => { live = false; stopCamera() }

  function showMasks(pending) {
    const ctx = canvas.getContext('2d')
    ctx.drawImage(clean, 0, 0)
    ctx.fillStyle = '#000'
    for (const mask of pending ? [...masks, pending] : masks) {
      ctx.fillRect(mask.x * canvas.width, mask.y * canvas.height, mask.w * canvas.width, mask.h * canvas.height)
    }
    if (editable) $('#undo-mask').hidden = !masks.length
  }

  function draw() {
    if (!source) return
    frameRevision++
    if (editable) {
      ocrFrame = undefined
      $('#ocr-detail').hidden = true
      $('#ocr-template-actions').hidden = true
    }
    drawAdjustedImage(source, clean, angle, adjustments)
    canvas.width = clean.width
    canvas.height = clean.height
    showMasks()
  }

  async function setSource(blob, replace) {
    if (blob.size > 14 * 1024 * 1024) throw new Error('La imagen supera los 14 MB.')
    const revision = ++sourceRevision
    const image = await decodeImage(blob)
    if (!live || revision !== sourceRevision) return
    source = image
    if (!item) original = blob
    if (replace) {
      changed = true
      if (masks.length) status.textContent = 'Vuelve a marcar las zonas sensibles después de ajustar la imagen.'
      else status.textContent = ''
      masks = []
    }
    angle = 0
    adjustments.forEach(input => { input.value = '0' })
    stopCamera()
    if (editable) $('#image-tools').hidden = false
    draw()
  }

  function adjust() {
    changed = true
    if (masks.length) {
      masks = []
      status.textContent = 'Vuelve a marcar las zonas sensibles después de ajustar la imagen.'
    }
    draw()
  }

  if (item) fetch(imageLink(item.id, 'adjusted')).then(response => {
    if (!response.ok) throw new Error('No se pudo abrir la imagen.')
    return response.blob()
  }).then(blob => { if (live && !sourceRevision) return setSource(blob, false) }).catch(error => {
    if (live && !source) status.textContent = error.message
  })

  if (!editable) return
  const templateSelect = $('[name="ocrTemplate"]', dialog)
  const templateApply = $('#apply-ocr-template')
  const ocrText = $('#ocr-text')
  const ocrRead = $('#ocr')
  const adaptiveControl = $('[data-ocr-adaptive]', dialog)
  const templates = new Map()
  templateSelect.onchange = () => { templateApply.disabled = !templateSelect.value }
  adaptiveControl.onchange = () => {
    ocrFrame = undefined
    $('#ocr-detail').hidden = true
    $('#ocr-template-actions').hidden = true
  }
  const suggested = new Map()
  form.addEventListener('input', event => suggested.delete(event.target.name))
  api('/ocr-templates').then(items => {
    if (!live) return
    for (const template of items.filter(template => template.active)) {
      templates.set(template.id, template)
      templateSelect.add(new Option(template.name + ' · ' + (templateKinds[template.editorType] ?? templateKinds.manual), template.id))
    }
  }).catch(() => {
    if (live) status.textContent = 'No se pudieron cargar las plantillas. Puedes usar la lectura general.'
  })

  if (!item) {
    $('#camera').onclick = act(async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        status.textContent = 'Para la vista en vivo usa HTTPS. Puedes abrir la cámara del dispositivo o subir una imagen.'
        $('#capture').click()
        return
      }
      const revision = ++cameraRevision
      let acquired
      try {
        acquired = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (!live || revision !== cameraRevision) {
          acquired.getTracks().forEach(track => track.stop())
          return
        }
        stream?.getTracks().forEach(track => track.stop())
        stream = acquired
        video.srcObject = stream
        video.hidden = false
        canvas.hidden = true
        $('#picture-empty').hidden = true
        $('#take').hidden = false
        $('#stop-camera').hidden = false
        status.textContent = ''
      } catch {
        if (!live || revision !== cameraRevision) return
        stopCamera()
        status.textContent = 'La cámara no está disponible. Usa «Subir imagen» para continuar.'
      }
    })
    $('#stop-camera').onclick = stopCamera
    $('#take').onclick = act(async () => {
      if (!video.videoWidth) throw new Error('Espera a que se active la cámara.')
      const frame = document.createElement('canvas')
      frame.width = video.videoWidth
      frame.height = video.videoHeight
      frame.getContext('2d').drawImage(video, 0, 0)
      await setSource(await canvasJPEG(frame), true)
      if (live) $('#camera').innerHTML = icon('camera') + 'Repetir foto'
    })
    $('#browse').onclick = () => $('#file').click()
    for (const input of [$('#file'), $('#capture')]) input.onchange = async () => {
      const file = input.files[0]
      input.value = ''
      if (!file) return
      try { await setSource(file, true) } catch (error) {
        if (live) status.textContent = error.message || 'La imagen no se pudo abrir.'
      }
    }
  } else {
    $('#reset-original').onclick = act(async () => {
      const response = await fetch(imageLink(item.id, 'original'))
      if (!response.ok) throw new Error('No se pudo abrir el original.')
      if (live) await setSource(await response.blob(), true)
    })
  }
  $$('[data-rotate]', dialog).forEach(button => {
    button.onclick = () => { angle = (angle + Number(button.dataset.rotate)) % 360; adjust() }
  })
  adjustments.forEach(input => { input.oninput = adjust })
  $('#mask').onclick = event => {
    maskMode = !maskMode
    event.currentTarget.setAttribute('aria-pressed', String(maskMode))
    event.currentTarget.textContent = maskMode ? 'Terminar marcado' : 'Marcar zona sensible'
    $('#mask-help').hidden = !maskMode
    canvas.classList.toggle('masking', maskMode)
  }
  $('#undo-mask').onclick = () => { masks.pop(); showMasks() }

  function position(event) {
    const bounds = canvas.getBoundingClientRect()
    return { x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) }
  }
  function rectangle(event) {
    const end = position(event)
    return { x: Math.min(pointerStart.x, end.x), y: Math.min(pointerStart.y, end.y),
      w: Math.abs(pointerStart.x - end.x), h: Math.abs(pointerStart.y - end.y) }
  }
  canvas.onpointerdown = event => {
    if (!maskMode || !event.isPrimary) return
    pointerStart = position(event)
    canvas.setPointerCapture(event.pointerId)
  }
  canvas.onpointermove = event => { if (pointerStart && event.isPrimary) showMasks(rectangle(event)) }
  canvas.onpointerup = event => {
    if (!pointerStart || !event.isPrimary) return
    const mask = rectangle(event)
    pointerStart = undefined
    if (mask.w > .005 && mask.h > .005 && masks.length < 30) masks.push(mask)
    showMasks()
  }
  canvas.onpointercancel = () => { pointerStart = undefined; showMasks() }

  async function runEvidenceOCR(template) {
    if (!source) return
    const frame = frameRevision
    const before = data(form)
    const adaptive = adaptiveControl.checked
    const usesPreview = template && ['text', 'regex'].includes(template.editorType)
    const text = ocrText.value
    if (template && ocrFrame !== frame) return
    if (usesPreview && !text.trim()) {
      status.textContent = 'Revisa o completa el texto reconocido antes de aplicar la plantilla.'
      return
    }
    ocrRead.disabled = true
    templateApply.disabled = true
    templateSelect.disabled = true
    adaptiveControl.disabled = true
    ocrText.readOnly = true
    status.textContent = template ? 'Aplicando plantilla…' : 'Leyendo imagen…'
    try {
      let result
      if (usesPreview) {
        result = await api('/ocr-text', { method: 'POST', data: { templateId: template.id, text } })
      } else {
        const payload = new FormData()
        if (template) payload.append('templateId', template.id)
        if (adaptive) payload.append('mode', 'adaptive')
        payload.append('adjusted', await canvasJPEG(clean), 'ocr.jpg')
        if (!live || frame !== frameRevision) return
        result = await api('/ocr', { method: 'POST', data: payload })
      }
      if (!live || frame !== frameRevision) return
      if (!template) {
        ocrFrame = frame
        ocrText.value = result.text
        $('#ocr-detail').hidden = false
        $('#ocr-template-actions').hidden = false
      }
      const changedReadings = []
      for (const [name, value] of Object.entries(result.fields)) {
        const field = form.elements[name]
        if (!field || before[name] !== field.value) continue
        const wasSuggested = suggested.get(name) === field.value
        if (!wasSuggested && field.value && (name !== 'type' || field.value !== 'Otro')) continue
        if (adaptive && !value && !template) continue
        if (wasSuggested && field.value && value && value !== field.value) changedReadings.push(fields[name])
        if (value || wasSuggested) {
          field.value = value
          if (field.value && field.value === value) suggested.set(name, value)
          else suggested.delete(name)
        }
      }
      const missing = result.readings?.filter(reading => !reading.value).map(reading => fields[reading.field]) ?? []
      const fallback = result.readings?.filter(reading => reading.fallback).map(reading => fields[reading.field]) ?? []
      const review = result.readings?.filter(reading => reading.review).map(reading => fields[reading.field]) ?? []
      const notices = []
      if (changedReadings.length) notices.push('La lectura cambió estos valores: ' + changedReadings.join(', ') + '.')
      if (review.length) notices.push('Revisa estos valores: ' + review.join(', ') + '.')
      if (missing.length) notices.push('Sin lectura en la plantilla: ' + missing.join(', ') + '.')
      if (fallback.length) notices.push('Revisa los valores sugeridos por la lectura general: ' + fallback.join(', ') + '.')
      status.textContent = notices.join(' ') || (result.text || result.readings?.some(reading => reading.value)
        ? 'Revisa los datos sugeridos antes de confirmar.' : 'No se detectó texto legible. Ingresa los datos manualmente.')
    } catch (error) {
      if (live && frame === frameRevision) status.textContent = error.message + ' La imagen sigue disponible.'
    } finally {
      ocrRead.disabled = false
      templateApply.disabled = !templateSelect.value
      templateSelect.disabled = false
      adaptiveControl.disabled = false
      ocrText.readOnly = false
    }
  }
  ocrRead.onclick = () => runEvidenceOCR()
  templateApply.onclick = () => {
    const template = templates.get(templateSelect.value)
    if (template) return runEvidenceOCR(template)
  }

  if (initial.matrixCaseId) {
    for (const name of ['project', 'cycle', 'caseId', 'variant']) form.elements[name].readOnly = true
  }
  bind(form, async event => {
    if (!item && !original) throw new Error('Toma una foto o sube una imagen antes de guardar.')
    if (stream) throw new Error('Toma la foto o cierra la cámara antes de guardar.')
    const payload = new FormData()
    payload.append('data', JSON.stringify({
      ...data(form), status: event.submitter?.value || 'Confirmada', masks, revision: item?.revision,
      matrixCaseId: initial.matrixCaseId
    }))
    if (original) payload.append('original', original, 'original')
    if (changed && source) payload.append('adjusted', await canvasJPEG(clean), 'ajustada.jpg')
    if (!live) return
    await api(item ? '/evidences/' + item.id : '/evidences', { method: item ? 'PUT' : 'POST', data: payload })
    if (live) closeDialog()
    if (location.search) history.replaceState(null, '', '/')
    notifySaved(event.submitter?.value)
  }, $('#evidence-error'))
}

function notifySaved(status) {
  page = 1
  load()
  refreshNotifications()
  toast(status === 'Pendiente' ? 'Evidencia guardada para revisión.' : 'Evidencia confirmada.')
}

api('/me').then(enter).catch(error => {
  if ($('#login').hidden) {
    showLogin()
    $('#login-error').textContent = error.message
  }
})
