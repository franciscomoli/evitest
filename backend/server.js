import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { AsyncLocalStorage } from 'node:async_hooks'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import multer from 'multer'
import sanitizeHtml from 'sanitize-html'
import sharp from 'sharp'
import { exportImage, isTextTemplate, labels, makeExecutionSummaryReport, makeReport, mapMobileRecognition, recognizableImage, recognize, results, scrub, templateFields, types } from './documents.js'
import { createDatabase } from './database.js'
import { associateCase, lockProject, refreshExecutionResult, resolveExecution } from './execution-model.js'
import { migrate, requireMigrations } from './migrate.js'
import { k6OriginalPolicy, renderK6Report, renderOriginalK6Report } from './k6-report.js'
import { allureMime, parseAllureReport } from './allure-report.js'
import { createJiraClient, jiraTaskType } from './jira-client.js'
import { apnsConfigured, sendAPNs } from './push-notifications.js'

const env = process.env
const production = env.NODE_ENV === 'production'
const key = Buffer.from(env.DATA_KEY || '', 'hex')
if (key.length !== 32 || !/^[0-9a-f]{64}$/i.test(env.DATA_KEY)) {
  throw new Error('DATA_KEY debe contener 32 bytes en hexadecimal.')
}
const origin = new URL(env.PUBLIC_ORIGIN || 'http://localhost:8787')
if (production && origin.protocol !== 'https:') throw new Error('PUBLIC_ORIGIN requiere HTTPS en producción.')
const localOrigin = !production && env.LOCAL_ORIGIN ? new URL(env.LOCAL_ORIGIN) : null
if (localOrigin && (localOrigin.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(localOrigin.hostname))) {
  throw new Error('LOCAL_ORIGIN requiere una URL HTTP de loopback.')
}
const secureCookie = origin.protocol === 'https:'
const cookie = { httpOnly: true, sameSite: 'strict', path: '/' }
const pool = await createDatabase(env)
const requestSourceContext = new AsyncLocalStorage()
const activeSessions = new Map()
const presenceWindowMs = 90_000
let databaseMetricsCache
const runtimeLogLines = []
const runtimeLogStreams = new Set()
const maxRuntimeLogLines = 500
let runtimeLoggingEnabled = false

function appendRuntimeLog(level, value) {
  if (!runtimeLoggingEnabled) return
  const scrubbed = String(value)
    .replace(/(password|passwd|token|secret|data[_-]?key|authorization|cookie)(["'\s:=]+)[^\s,;"']+/gi, '$1$2[redactado]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redactado]')
    .slice(0, 1500)
  const line = { time: new Date().toISOString(), level, message: scrubbed }
  runtimeLogLines.push(line)
  if (runtimeLogLines.length > maxRuntimeLogLines) runtimeLogLines.shift()
  const data = 'data: ' + JSON.stringify(line) + '\n\n'
  for (const stream of runtimeLogStreams) stream.write(data)
}

for (const level of ['log', 'info', 'warn', 'error']) {
  const original = console[level].bind(console)
  console[level] = (...values) => {
    original(...values)
    if (runtimeLoggingEnabled) appendRuntimeLog(level, values.map(value => {
      if (value instanceof Error) return value.stack || value.message
      if (typeof value === 'string') return value
      try { return JSON.stringify(value) } catch { return '[valor no serializable]' }
    }).join(' '))
  }
}

function prunePresence(now) {
  for (const [token, session] of activeSessions) {
    if (session.seenAt > now - presenceWindowMs) break
    activeSessions.delete(token)
  }
}

function recordPresence(token, userId) {
  const now = Date.now()
  prunePresence(now)
  activeSessions.delete(token)
  activeSessions.set(token, { userId, seenAt: now })
}

function onlineUserCount() {
  return onlineUserIds().size
}

function onlineUserIds() {
  prunePresence(Date.now())
  return new Set(Array.from(activeSessions.values(), session => session.userId))
}

function requestOrigin(req) {
  return localOrigin && req.get('host') === localOrigin.host ? localOrigin : origin
}

function sessionCookie(req) {
  const secure = requestOrigin(req).protocol === 'https:'
  return { name: secure ? '__Host-evitest' : 'evitest', options: { ...cookie, secure } }
}

const authTagLength = 16
const sealedHeaderLength = 12 + authTagLength

function seal(data, context) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv, { authTagLength })
  cipher.setAAD(Buffer.from(context))
  const content = Buffer.concat([cipher.update(data), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), content])
}

function open(data, context) {
  const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12), { authTagLength })
  cipher.setAAD(Buffer.from(context))
  cipher.setAuthTag(data.subarray(12, sealedHeaderLength))
  return Buffer.concat([cipher.update(data.subarray(sealedHeaderLength)), cipher.final()])
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status })
}

const hash = token => createHash('sha256').update(token).digest('hex')
const passwordHash = (password, salt) => scryptSync(password, salt, 64).toString('hex')
const uuid = value => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value)
const audit = (db, user, action, entity = null) =>
  db.execute('INSERT INTO qa_audit (user_id,action,entity,source) VALUES (?,?,?,?)',
    [user, action, entity, requestSourceContext.getStore() || 'api'])
const notify = (db, user, message) =>
  db.execute('INSERT INTO qa_notifications (user_id,message) VALUES (?,?)', [user, message])

async function transaction(work) {
  const db = await pool.getConnection()
  try {
    await db.beginTransaction()
    const result = await work(db)
    await db.commit()
    return result
  } catch (error) {
    await db.rollback()
    throw error
  } finally {
    db.release()
  }
}

function dateOK(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.slice(0, 4) < '1000') return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function pagination(req, total, pageSize = 50) {
  const requested = Math.max(1, Math.min(10000, parseInt(req.query.page, 10) || 1))
  const pages = Math.ceil(total / pageSize) || 1
  const page = Math.min(requested, pages)
  return { page, pageSize, offset: (page - 1) * pageSize }
}

function setPaginationHeaders(res, paging, total) {
  res.set('X-Page', String(paging.page))
  res.set('X-Page-Size', String(paging.pageSize))
  res.set('X-Total-Count', String(total))
}

function normalize(body) {
  if (!body || typeof body !== 'object') fail(400, 'Datos de evidencia inválidos.')
  const values = {}
  for (const name of Object.keys(labels)) {
    const value = body[name] ?? ''
    const max = name === 'observations' ? 4000 : 120
    if (typeof value !== 'string' || value.length > max) fail(400, 'Revisa el campo ' + labels[name] + '.')
    if (name === 'memberid') {
      const memberid = value.trim()
      if (memberid && !/^(?:FIDO[0-9]{1,32}|(?:[0-9]{7,8}|[0-9]{1,2}\.[0-9]{3}\.[0-9]{3})-?[0-9K])$/i.test(memberid)) {
        fail(400, 'Ingresa un Member ID con formato RUT o FIDO seguido de dígitos.')
      }
      if (memberid) values.memberid = memberid
      continue
    }
    values[name] = scrub(value.trim())
  }
  if (!values.name || !values.project || !values.cycle || !values.caseId) {
    fail(400, 'Completa el nombre, proyecto, ciclo e ID de caso.')
  }
  if (!types.includes(values.type) || !results.includes(values.result)
    || !['Pendiente', 'Confirmada'].includes(values.status)
    || (values.date && !dateOK(values.date))
    || (values.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(values.time))) {
    fail(400, 'Revisa el tipo, estado, resultado, fecha y hora.')
  }
  values.execution ||= '1'
  values.masks = body.masks ?? []
  if (!Array.isArray(values.masks) || values.masks.length > 30 || values.masks.some(mask =>
    !mask || !['x', 'y', 'w', 'h'].every(name => Number.isFinite(mask[name]) && mask[name] >= 0 && mask[name] <= 1)
    || !mask.w || !mask.h || mask.x + mask.w > 1.00001 || mask.y + mask.h > 1.00001)) {
    fail(400, 'Revisa las zonas ocultas.')
  }
  values.masks = values.masks.map(({ x, y, w, h }) => ({ x, y, w, h }))
  return values
}

const indexes = ['project', 'cycle', 'case_id', 'variant', 'execution_code', 'document_type', 'result', 'status', 'document_date']
const indexValues = item => [item.project, item.cycle, item.caseId, item.variant, item.execution, item.type,
  item.result, item.status, item.date || null]
const unpack = row => ({
  ...JSON.parse(open(row.payload, row.id + ':payload')), id: row.id, created: row.created, revision: row.revision,
  project: row.project, cycle: row.cycle, executionId: row.execution_id, matrixCaseId: row.matrixCaseId
})

async function prepare(buffer, quality) {
  try {
    return await recognizableImage(buffer, quality)
  } catch {
    fail(400, 'La imagen debe ser un JPG, PNG o WebP válido de hasta 36 megapíxeles.')
  }
}

async function evidenceExecution(db, item, matrixCaseId) {
  if (matrixCaseId != null && !uuid(matrixCaseId)) fail(400, 'Identificador de caso inválido.')
  const execution = await resolveExecution(db, item, matrixCaseId)
  if (!execution) fail(404, 'El caso de la matriz ya no existe.')
  return execution
}

async function insertEvidence(db, id, user, data, original, adjusted, mime, matrixCaseId) {
  const { id: executionId, item } = await evidenceExecution(db, data, matrixCaseId)
  const encoded = seal(JSON.stringify(item), id + ':payload')
  await db.execute(
    'INSERT INTO qa_evidence (id,owner,payload,original,adjusted,mime,execution_id,' + indexes.join(',') + ') VALUES (' +
    Array(16).fill('?').join(',') + ')',
    [id, user, encoded, original ? seal(original, id + ':original') : null,
      adjusted ? seal(adjusted, id + ':adjusted') : null, mime ?? null, executionId, ...indexValues(item)])
  await refreshExecutionResult(db, executionId)
}

async function prepareEvidenceImages(files = []) {
  if (files.length > 4) fail(400, 'Una evidencia puede tener hasta 5 imágenes en total.')
  const images = []
  for (const file of files) {
    if (file.size > 8 * 1024 * 1024) fail(413, 'Cada imagen adicional debe pesar hasta 8 MB.')
    const prepared = await prepare(file.buffer)
    images.push({ id: randomUUID(), original: file.buffer, adjusted: prepared.jpeg, mime: prepared.mime })
  }
  return images
}

async function saveEvidenceImages(db, evidenceId, images, masks = []) {
  if (!images.length) return
  const [[position]] = await db.execute('SELECT COALESCE(MAX(position),0) AS lastPosition FROM qa_evidence_images WHERE evidence_id=? FOR UPDATE', [evidenceId])
  for (const [index, image] of images.entries()) {
    const imageMasks = Array.isArray(masks[index]) ? masks[index] : []
    await db.execute(`INSERT INTO qa_evidence_images
      (id,evidence_id,position,original,adjusted,mime,masks) VALUES (?,?,?,?,?,?,?)`,
    [image.id, evidenceId, Number(position.lastPosition) + index + 1,
      seal(image.original, image.id + ':original'), seal(image.adjusted, image.id + ':adjusted'), image.mime,
      seal(JSON.stringify(imageMasks), image.id + ':masks')])
  }
}

const publicFields = `id,payload,created,revision,execution_id,project,cycle,
  (SELECT matrix_case_id FROM qa_executions WHERE qa_executions.id=qa_evidence.execution_id) AS matrixCaseId`
async function evidence(id, columns = publicFields) {
  if (!uuid(id)) fail(404, 'Evidencia no encontrada.')
  const [[row]] = await pool.execute('SELECT ' + columns + ' FROM qa_evidence WHERE id=?', [id])
  if (!row) fail(404, 'Evidencia no encontrada.')
  return row
}

function evidenceConditions(filters = {}, ids) {
  if (!filters || typeof filters !== 'object') fail(400, 'Filtros inválidos.')
  const clauses = []
  const params = []
  const add = (condition, value) => { clauses.push(condition); params.push(value) }
  for (const [field, column] of Object.entries({ projectId: 'project_id', labId: 'lab_id', matrixCaseId: 'matrix_case_id' })) {
    if (filters[field]) {
      if (!uuid(filters[field])) fail(400, 'Identificador de filtro inválido.')
      add('execution_id IN (SELECT id FROM qa_executions WHERE ' + column + '=?)', filters[field])
    }
  }
  if (filters.executionId) {
    if (!uuid(filters.executionId)) fail(400, 'Identificador de ejecución inválido.')
    add('execution_id=?', filters.executionId)
  }
  for (const [field, column] of Object.entries({
    project: 'project', cycle: 'cycle', caseId: 'case_id', variant: 'variant',
    execution: 'execution_code', type: 'document_type', result: 'result', status: 'status'
  })) {
    if ((filters.executionId || filters.matrixCaseId)
      && ['project', 'cycle', 'caseId', 'variant'].includes(field)) continue
    if (typeof filters[field] === 'string' && filters[field].trim()) add(column + '=?', filters[field].trim())
  }
  if (!filters.executionId && !filters.matrixCaseId && filters.noVariant === '1' && !filters.variant?.trim?.()) add('variant=?', '')
  if (filters.from && !dateOK(filters.from) || filters.to && !dateOK(filters.to)
    || dateOK(filters.from) && dateOK(filters.to) && filters.from > filters.to) fail(400, 'Revisa el rango de fechas.')
  if (dateOK(filters.from)) {
    clauses.push('(document_date>=? OR (document_date IS NULL AND created>=?))')
    params.push(filters.from, filters.from + ' 00:00:00')
  }
  if (dateOK(filters.to)) {
    clauses.push('(document_date<=? OR (document_date IS NULL AND created<DATE_ADD(?,INTERVAL 1 DAY)))')
    params.push(filters.to, filters.to)
  }
  if (ids) {
    clauses.push('id IN (' + ids.map(() => '?').join(',') + ')')
    params.push(...ids)
  }
  return { clauses, params }
}

function searchText(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').trim()
}

function searchableValues(value, found = []) {
  if (value == null) return found
  if (typeof value === 'object') {
    for (const child of Object.values(value)) searchableValues(child, found)
  } else if (typeof value === 'string' || typeof value === 'number') found.push(searchText(value))
  return found
}

const payloadSearchFields = ['name', 'folio', 'originalFolio', 'store', 'payment', 'total', 'terminal', 'observations']
function matchesPayloadFilters(item, filters = {}) {
  return payloadSearchFields.every(field => {
    const expected = searchText(filters[field])
    return !expected || searchText(item[field]).includes(expected)
  })
}

function fuzzyMatch(item, query, filters = {}) {
  const needle = searchText(query)
  return (!needle || searchableValues(item).some(value => value.includes(needle))) && matchesPayloadFilters(item, filters)
}

async function search(filters = {}, ids, req) {
  const { clauses, params } = evidenceConditions(filters, ids)
  const access = projectScope(req.user, 'x.project_id')
  clauses.push(`execution_id IN (SELECT x.id FROM qa_executions x WHERE ${access.sql})`)
  params.push(...access.params)
  const query = typeof filters.q === 'string' ? filters.q.trim().toLocaleLowerCase('es') : ''
  const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : ''
  if (!query) {
    const [countRows] = await pool.execute('SELECT COUNT(*) AS total FROM qa_evidence' + where, params)
    if (Number(countRows[0].total) > 100) fail(400, 'Acota la selección a un máximo de 100 evidencias por reporte.')
    const [rows] = await pool.execute('SELECT ' + publicFields + ' FROM qa_evidence' + where
      + ' ORDER BY created DESC,id DESC LIMIT 101', params)
    return rows.map(unpack)
  }
  const [rows] = await pool.execute('SELECT ' + publicFields + ' FROM qa_evidence' + where
    + ' ORDER BY created DESC,id DESC LIMIT 10001', params)
  if (rows.length > 10000) fail(422, 'Acota los filtros del reporte para reducir los registros que debe revisar.')
  return rows.map(unpack).filter(item => fuzzyMatch(item, query, filters))
}

const app = express()
app.use((req, _res, next) => {
  const requested = req.get('x-evitest-client')?.toLowerCase()
  const source = ['ios', 'web', 'api'].includes(requested) ? requested
    : req.path.startsWith('/api/mobile/') ? 'ios'
      : req.get('sec-fetch-site') || req.get('origin') === origin.origin ? 'web' : 'api'
  requestSourceContext.run(source, next)
})
if (env.TRUST_PROXY === '1') app.set('trust proxy', 1)
app.use(helmet({
  contentSecurityPolicy: {
    directives: { imgSrc: ["'self'", 'blob:', 'data:'], mediaSrc: ["'self'", 'blob:'],
      upgradeInsecureRequests: secureCookie ? [] : null }
  },
  strictTransportSecurity: secureCookie && production ? undefined : false
}))
app.use((req, res, next) => {
  res.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()')
  if (req.path.startsWith('/api')) {
    res.set('Cache-Control', 'no-store')
    if (!['GET', 'HEAD'].includes(req.method) && req.get('origin') !== requestOrigin(req).origin) {
      fail(403, 'Origen de solicitud inválido. Abre la aplicación desde PUBLIC_ORIGIN.')
    }
  }
  next()
})
app.use(express.json({ limit: '64kb' }))
const uploadLimits = { fileSize: 14 * 1024 * 1024, files: 7, fields: 1, fieldSize: 36_000 }
const upload = multer({ limits: uploadLimits })
const ocrUpload = multer({ limits: { ...uploadLimits, files: 1, fields: 2 } }).single('adjusted')
const pictures = upload.fields([{ name: 'original', maxCount: 1 }, { name: 'adjusted', maxCount: 1 },
  { name: 'attachment', maxCount: 1 }, { name: 'extraImages', maxCount: 4 }])
const maxMatrixImages = 5
const matrixImages = multer({ limits: { fileSize: 8 * 1024 * 1024, files: maxMatrixImages, fields: 1, fieldSize: 36_000 } })
  .array('images', maxMatrixImages)
const mobileImages = multer({ limits: { fileSize: 8 * 1024 * 1024, files: maxMatrixImages * 2, fields: 1, fieldSize: 36_000 } })
  .fields([{ name: 'images', maxCount: maxMatrixImages }, { name: 'adjusted', maxCount: maxMatrixImages }])
const htmlReport = multer({ limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 1, fieldSize: 24_000 } })
  .single('report')
const allureUpload = multer({ limits: { fileSize: 128 * 1024 * 1024, files: 1, fields: 0 } }).single('report')
const throttle = (limit, minutes) => rateLimit({
  limit, windowMs: minutes * 60_000, handler: (_req, res) => res.status(429).json({ error: 'Demasiadas solicitudes. Reintenta en unos minutos.' })
})

app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1')
  res.json({ ok: true })
})

app.post('/api/login', throttle(12, 15), async (req, res) => {
  const { email, password } = req.body ?? {}
  if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string' || password.length > 200) {
    fail(400, 'Credenciales inválidas.')
  }
  const [[user]] = await pool.execute('SELECT * FROM qa_users WHERE email=? AND enabled=TRUE', [email.trim().toLowerCase()])
  const [salt, stored] = (user?.password ?? '00000000000000000000000000000000:').split(':')
  const actual = passwordHash(password, salt)
  if (!user || !timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(stored, 'hex'))) {
    await audit(pool, user?.id ?? null, 'login.failed')
    fail(401, 'Correo o contraseña incorrectos.')
  }
  const token = randomBytes(32).toString('hex')
  const tokenHash = hash(token)
  const previous = sessionToken(req)
  const previousHash = previous && hash(previous)
  await transaction(async db => {
    await db.execute('DELETE FROM qa_sessions WHERE expires<=UTC_TIMESTAMP()')
    if (previousHash) await db.execute('DELETE FROM qa_sessions WHERE token=?', [previousHash])
    await db.execute('INSERT INTO qa_sessions VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 12 HOUR))', [tokenHash, user.id])
    await audit(db, user.id, 'login')
  })
  if (previousHash) activeSessions.delete(previousHash)
  recordPresence(tokenHash, user.id)
  const { name, options } = sessionCookie(req)
  res.cookie(name, token, { ...options, maxAge: 43_200_000 })
    .json({ id: user.id, email: user.email, role: user.role, language: user.language || 'es' })
})

function sessionToken(req) {
  const { name } = sessionCookie(req)
  const token = req.headers.cookie?.split(/;\s*/).find(part => part.startsWith(name + '='))?.split('=')[1]
  return /^[0-9a-f]{64}$/.test(token ?? '') ? token : ''
}

app.use('/api', async (req, _res, next) => {
  const token = sessionToken(req)
  if (!token) fail(401, 'Inicia sesión.')
  const tokenHash = hash(token)
  const [[user]] = await pool.execute(
    'SELECT u.id,u.email,u.role,u.language FROM qa_sessions s JOIN qa_users u ON u.id=s.user_id WHERE s.token=? AND s.expires>UTC_TIMESTAMP() AND u.enabled=TRUE',
    [tokenHash])
  if (!user) {
    activeSessions.delete(tokenHash)
    fail(401, 'La sesión expiró. Inicia sesión.')
  }
  recordPresence(tokenHash, user.id)
  req.user = user
  req.tokenHash = tokenHash
  next()
})

app.use('/api', (req, res, next) => {
  if (!runtimeLoggingEnabled || ['/audit/logs', '/audit/logging'].includes(req.path)) return next()
  const started = Date.now()
  res.once('finish', () => {
    appendRuntimeLog('http', req.method + ' ' + req.path + ' ' + res.statusCode + ' · ' + (Date.now() - started) + ' ms')
  })
  next()
})

const allow = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) fail(403, 'Tu rol no tiene permiso para esta acción.')
  next()
}
const edit = allow('admin', 'editor')
const admin = allow('admin')

function projectScope(user, projectColumn) {
  if (user.role === 'admin') return { sql: '1=1', params: [] }
  return {
    sql: `EXISTS (SELECT 1 FROM qa_projects access_project
      JOIN qa_user_teams access_membership ON access_membership.team_id=access_project.team_id
      WHERE access_project.id=${projectColumn} AND access_membership.user_id=?)`,
    params: [user.id]
  }
}

async function requireProjectAccess(req, projectId, db = pool) {
  if (req.user.role === 'admin') return
  const [[allowed]] = await db.execute(`SELECT 1 FROM qa_projects p
    JOIN qa_user_teams ut ON ut.team_id=p.team_id WHERE p.id=? AND ut.user_id=?`, [projectId, req.user.id])
  if (!allowed) fail(404, 'Proyecto no encontrado.')
}

async function requireProjectNameAccess(req, projectName, db = pool) {
  const sql = req.user.role === 'admin'
    ? 'SELECT id FROM qa_projects WHERE name=?'
    : `SELECT p.id FROM qa_projects p JOIN qa_user_teams ut ON ut.team_id=p.team_id
      WHERE p.name=? AND ut.user_id=?`
  const [[allowed]] = await db.execute(sql, req.user.role === 'admin' ? [projectName] : [projectName, req.user.id])
  if (!allowed) fail(404, 'Proyecto no encontrado.')
}

async function requireEvidenceAccess(req, evidenceId, db = pool) {
  if (req.user.role === 'admin') return
  const [[allowed]] = await db.execute(`SELECT 1 FROM qa_evidence e
    JOIN qa_executions x ON x.id=e.execution_id JOIN qa_projects p ON p.id=x.project_id
    JOIN qa_user_teams ut ON ut.team_id=p.team_id WHERE e.id=? AND ut.user_id=?`, [evidenceId, req.user.id])
  if (!allowed) fail(404, 'Evidencia no encontrada.')
}

async function requireTestRecordAccess(req, id, db = pool) {
  if (req.user.role === 'admin') return
  const [[allowed]] = await db.execute(`SELECT 1 FROM qa_test_records r
    JOIN qa_projects p ON p.id=r.project_id JOIN qa_user_teams ut ON ut.team_id=p.team_id
    WHERE r.id=? AND ut.user_id=?`, [id, req.user.id])
  if (!allowed) fail(404, 'Prueba no encontrada.')
}

function reportAccess(user, reportColumn = 'r.id') {
  if (user.role === 'admin') return { sql: '1=1', params: [] }
  return {
    sql: `(EXISTS (SELECT 1 FROM qa_report_projects rp JOIN qa_projects p ON p.id=rp.project_id
      JOIN qa_user_teams ut ON ut.team_id=p.team_id WHERE rp.report_id=${reportColumn} AND ut.user_id=?)
      OR (NOT EXISTS (SELECT 1 FROM qa_report_projects legacy_rp WHERE legacy_rp.report_id=${reportColumn})
      AND ${reportColumn} IN (SELECT owned.id FROM qa_reports owned WHERE owned.owner=?)))`,
    params: [user.id, user.id]
  }
}

async function requireReportAccess(req, id, db = pool) {
  const access = reportAccess(req.user, 'r.id')
  const [[allowed]] = await db.execute(`SELECT 1 FROM qa_reports r WHERE r.id=? AND ${access.sql}`,
    [id, ...access.params])
  if (!allowed) fail(404, 'Reporte no encontrado.')
}

async function requireTeamMembership(req, teamId, db = pool) {
  if (!uuid(teamId)) fail(400, 'Selecciona un equipo válido.')
  if (req.user.role === 'admin') {
    const [[team]] = await db.execute('SELECT id FROM qa_teams WHERE id=?', [teamId])
    if (!team) fail(400, 'Selecciona un equipo válido.')
    return
  }
  const [[team]] = await db.execute(`SELECT t.id FROM qa_teams t JOIN qa_user_teams ut ON ut.team_id=t.id
    WHERE t.id=? AND ut.user_id=?`, [teamId, req.user.id])
  if (!team) fail(404, 'Equipo no encontrado.')
}

async function labAccess(req, _res, next) {
  const lab = await functionalLab(req.params.id)
  await requireProjectAccess(req, lab.projectId)
  req.lab = lab
  next()
}

async function accessibleProjectId(db, req, name, teamId, { allowCreate = true } = {}) {
  const [[existing]] = await db.execute('SELECT id,team_id AS teamId FROM qa_projects WHERE name=? FOR UPDATE', [name])
  if (existing) {
    await requireProjectAccess(req, existing.id, db)
    return existing.id
  }
  if (!allowCreate) fail(400, 'Crea primero un laboratorio para este proyecto.')
  let assignedTeam = teamId
  if (!assignedTeam) {
    if (req.user.role === 'admin') fail(400, 'Selecciona el equipo del nuevo proyecto.')
    const [memberships] = await db.execute('SELECT team_id AS id FROM qa_user_teams WHERE user_id=? LIMIT 2', [req.user.id])
    if (memberships.length !== 1) fail(400, 'Selecciona un equipo al crear un proyecto.')
    assignedTeam = memberships[0].id
  }
  await requireTeamMembership(req, assignedTeam, db)
  const id = randomUUID()
  await db.execute('INSERT INTO qa_projects (id,name,team_id) VALUES (?,?,?)', [id, name, assignedTeam])
  return id
}

app.get('/api/me', (req, res) => res.json(req.user))
app.put('/api/me/preferences', async (req, res) => {
  const language = req.body?.language
  if (!['es', 'en', 'ja'].includes(language)) fail(400, 'Idioma no válido.')
  await transaction(async db => {
    await db.execute('UPDATE qa_users SET language=? WHERE id=?', [language, req.user.id])
    await audit(db, req.user.id, 'user.language.update')
  })
  req.user.language = language
  res.json(req.user)
})
app.put('/api/me/password', async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {}
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string'
    || newPassword.length < 12 || newPassword.length > 200) {
    fail(400, 'La nueva contraseña debe tener entre 12 y 200 caracteres.')
  }
  const [[account]] = await pool.execute('SELECT password FROM qa_users WHERE id=?', [req.user.id])
  const [salt, stored] = (account?.password ?? '').split(':')
  const expected = /^[0-9a-f]{128}$/i.test(stored || '') ? Buffer.from(stored, 'hex') : Buffer.alloc(64)
  const actual = Buffer.from(passwordHash(currentPassword, salt || '00000000000000000000000000000000'), 'hex')
  if (!account || !timingSafeEqual(actual, expected)) fail(400, 'La contraseña actual no coincide.')
  const nextSalt = randomBytes(16).toString('hex')
  await transaction(async db => {
    await db.execute('UPDATE qa_users SET password=? WHERE id=?', [nextSalt + ':' + passwordHash(newPassword, nextSalt), req.user.id])
    await db.execute('DELETE FROM qa_sessions WHERE user_id=? AND token<>?', [req.user.id, req.tokenHash])
    await audit(db, req.user.id, 'user.password.update')
  })
  for (const [token, session] of activeSessions) if (session.userId === req.user.id && token !== req.tokenHash) activeSessions.delete(token)
  res.sendStatus(204)
})
app.get('/api/online-count', admin, (_req, res) => res.json({ onlineCount: onlineUserCount() }))
app.post('/api/audit/logging', admin, (req, res) => {
  if (typeof req.body?.enabled !== 'boolean') fail(400, 'Indica si el registro en vivo queda activo.')
  if (req.body.enabled) {
    runtimeLoggingEnabled = true
    appendRuntimeLog('info', 'Registro en vivo activado por administrador.')
  } else {
    appendRuntimeLog('info', 'Registro en vivo detenido por administrador.')
    runtimeLoggingEnabled = false
    for (const stream of runtimeLogStreams) {
      stream.write('event: stopped\ndata: {}\n\n')
      stream.end()
    }
    runtimeLogStreams.clear()
    runtimeLogLines.length = 0
  }
  res.json({ enabled: runtimeLoggingEnabled })
})
app.get('/api/audit/logs', admin, (req, res) => {
  if (!runtimeLoggingEnabled) fail(409, 'Activa el registro en vivo desde Auditoría.')
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
  res.flushHeaders()
  for (const line of runtimeLogLines) res.write('data: ' + JSON.stringify(line) + '\n\n')
  runtimeLogStreams.add(res)
  const heartbeat = setInterval(() => res.write(': keep-alive\n\n'), 20_000)
  heartbeat.unref()
  req.on('close', () => {
    clearInterval(heartbeat)
    runtimeLogStreams.delete(res)
  })
})
app.post('/api/push-devices', throttle(30, 60), async (req, res) => {
  const { token, environment } = req.body ?? {}
  if (typeof token !== 'string' || token.length < 64 || token.length > 512 || token.length % 2 !== 0
    || !/^[\da-f]+$/i.test(token) || !['development', 'production'].includes(environment)) {
    fail(400, 'Datos del dispositivo push inválidos.')
  }
  const tokenHash = hash(token.toLowerCase())
  await transaction(async db => {
    await db.execute(`INSERT INTO qa_push_devices (token_hash,user_id,environment,token) VALUES (?,?,?,?)
      ON DUPLICATE KEY UPDATE user_id=VALUES(user_id),environment=VALUES(environment),token=VALUES(token)`,
    [tokenHash, req.user.id, environment, seal(Buffer.from(token.toLowerCase(), 'ascii'), 'push:' + tokenHash)])
    await audit(db, req.user.id, 'push.device.register')
  })
  res.sendStatus(204)
})
app.delete('/api/push-devices', throttle(30, 60), async (req, res) => {
  const token = req.body?.token
  if (typeof token !== 'string' || token.length < 64 || token.length > 512 || token.length % 2 !== 0
    || !/^[\da-f]+$/i.test(token)) fail(400, 'Token de dispositivo push inválido.')
  const tokenHash = hash(token.toLowerCase())
  await transaction(async db => {
    await db.execute('DELETE FROM qa_push_devices WHERE token_hash=? AND user_id=?', [tokenHash, req.user.id])
    await audit(db, req.user.id, 'push.device.unregister')
  })
  res.sendStatus(204)
})
app.post('/api/logout', async (req, res) => {
  await transaction(async db => {
    await db.execute('DELETE FROM qa_sessions WHERE token=?', [req.tokenHash])
    await audit(db, req.user.id, 'logout')
  })
  activeSessions.delete(req.tokenHash)
  const { name, options } = sessionCookie(req)
  res.clearCookie(name, options).sendStatus(204)
})

function validateTemplate(body) {
  const name = typeof body?.name === 'string' ? scrub(body.name.trim()) : ''
  const { type, regions, active } = body ?? {}
  const allowedTypes = Array.isArray(regions) && regions.every(region => region?.mode === 'regex') ? types : [types[0], types[2]]
  if (!name || name.length > 120 || !allowedTypes.includes(type)
    || typeof active !== 'boolean' || !Array.isArray(regions) || !regions.length || regions.length > templateFields.length) {
    fail(400, 'Indica un nombre, un tipo y al menos un campo para la plantilla.')
  }
  const seen = new Set()
  const clean = regions.map(region => {
    const { field, mode, x, y, w, h } = region ?? {}
    if (!templateFields.includes(field) || seen.has(field)) fail(400, 'Selecciona campos distintos y válidos.')
    seen.add(field)
    if (mode === 'position') {
      const { aliases, direction, zone } = region
      if (!['folio', 'originalFolio', 'total', 'date', 'time'].includes(field)
        || !['right', 'below', 'either'].includes(direction) || !['any', 'top', 'bottom'].includes(zone)
        || !Array.isArray(aliases) || aliases.length < 1 || aliases.length > 5
        || !aliases.every(label => typeof label === 'string' && label.trim() && label.length <= 60 && !/[\r\n]/.test(label))) {
        fail(400, 'Configura hasta cinco etiquetas y una posición para el campo.')
      }
      return { field, mode, aliases: aliases.map(label => scrub(label.trim())), direction, zone }
    }
    if (mode === 'label') {
      const label = typeof region.label === 'string' ? scrub(region.label.trim()) : ''
      if (!label || label.length > 60 || /[\r\n]/.test(label)) fail(400, 'Indica una etiqueta de hasta 60 caracteres.')
      return { field, mode, label }
    }
    if (mode === 'text') {
      const { before = '', after = '', previous = '', column, keywords } = region
      if (keywords !== undefined) {
        if (!Array.isArray(keywords) || keywords.length < 1 || keywords.length > 5
          || !keywords.every(keyword => typeof keyword === 'string' && keyword.length <= 60
            && /\p{L}/u.test(keyword) && !/[\r\n]/.test(keyword) && scrub(keyword) === keyword)) {
          fail(400, 'Escribe hasta cinco palabras o frases clave de 60 caracteres.')
        }
        return { field, mode, keywords: keywords.map(keyword => keyword.trim()) }
      }
      if (![before, after, previous].every(anchor => typeof anchor === 'string' && anchor.length <= 120
        && !/[\r\n]/.test(anchor) && scrub(anchor) === anchor)
        || ![before, after, previous].some(anchor => /\p{L}/u.test(anchor))
        || (previous && (before || after))
        || (column !== undefined && (!previous.trim() || !Number.isInteger(column) || column < 0 || column > 49))) {
        fail(400, 'Selecciona un valor con una etiqueta o texto de referencia.')
      }
      return { field, mode, before: before.trim(), after: after.trim(), previous: previous.trim(),
        ...(column === undefined ? {} : { column }) }
    }
    if (mode === 'regex') {
      const { pattern } = region
      if (typeof pattern !== 'string' || !pattern.trim() || pattern.length > 500) {
        fail(400, 'Escribe una expresión regular de hasta 500 caracteres.')
      }
      try { new RegExp(pattern, 'gimu') }
      catch { fail(400, 'La expresión regular de ' + labels[field] + ' no es válida.') }
      return { field, mode, pattern }
    }
    if (mode !== 'crop' || ![x, y, w, h].every(Number.isFinite)
      || x < 0 || y < 0 || w < .005 || h < .005 || x + w > 1.000001 || y + h > 1.000001) {
      fail(400, 'Marca un recuadro válido para cada campo por zona.')
    }
    return { field, mode, x, y, w, h }
  })
  if (isTextTemplate(clean) && clean.some(region => region.mode !== clean[0].mode)) {
    fail(400, 'Usa un solo tipo de configuración por plantilla.')
  }
  return { name, type, regions: clean, active }
}

const readDatabaseJson = value => typeof value === 'string' ? JSON.parse(value) : value

async function activeTemplate(id) {
  if (!uuid(id)) fail(400, 'Plantilla inválida.')
  const [[row]] = await pool.execute('SELECT document_type AS type, regions FROM qa_ocr_templates WHERE id=? AND active=TRUE', [id])
  if (!row) fail(404, 'Esta plantilla ya no está activa. Puedes usar la lectura general.')
  return { ...row, regions: readDatabaseJson(row.regions) }
}

app.get('/api/mobile/ocr-templates', async (_req, res) => {
  const [rows] = await pool.query(`SELECT id,name,document_type AS type,regions FROM qa_ocr_templates
    WHERE active=TRUE ORDER BY name,id`)
  res.json(rows.map(row => ({ ...row, regions: readDatabaseJson(row.regions) })))
})

async function mapOCRText(req, res) {
  const { templateId, draft, text, lines = [], crops = {} } = req.body ?? {}
  const boundedText = (value, size) => typeof value === 'string' && value.length <= size
  if (!boundedText(text, 48_000) || !Array.isArray(lines) || lines.length > 150
    || lines.some(line => !Array.isArray(line) || line.length > 50 || line.some(word =>
      !boundedText(word?.text, 120) || !['x', 'y', 'w', 'h'].every(key => Number.isInteger(word[key]) && word[key] >= 0 && word[key] <= 10_000)
      || !Number.isInteger(word.confidence) || word.confidence < 0 || word.confidence > 100))
    || !crops || typeof crops !== 'object' || Array.isArray(crops)
    || Object.entries(crops).some(([field, value]) => !templateFields.includes(field) || !boundedText(value, 500))) {
    fail(400, 'Revisa los datos de la lectura OCR.')
  }
  if (draft !== undefined && (req.path !== '/api/ocr-text' || req.user.role !== 'admin')) {
    fail(403, 'Solo un administrador puede probar borradores desde la web.')
  }
  const template = draft === undefined ? await activeTemplate(templateId) : validateTemplate(draft)
  if (req.path === '/api/ocr-text' && !isTextTemplate(template.regions)) {
    fail(400, 'Selecciona una plantilla que use el texto reconocido.')
  }
  const result = await mapMobileRecognition(template, { text, lines, crops })
  await audit(pool, req.user.id, 'ocr.completed')
  res.json({ fields: result.fields, readings: result.readings,
    review: result.readings.filter(item => item.review || item.fallback).map(item => item.field) })
}
const textOCRThrottle = throttle(25, 5)
app.post('/api/mobile/ocr', textOCRThrottle, mapOCRText)
app.post('/api/ocr-text', edit, textOCRThrottle, mapOCRText)

app.get('/api/ocr-templates', edit, async (req, res) => {
  const [rows] = await pool.query(`SELECT id, name, document_type AS type, regions, active
    FROM qa_ocr_templates ${req.user.role === 'admin' ? '' : 'WHERE active = TRUE'} ORDER BY name, id`)
  res.json(rows.map(row => {
    const regions = readDatabaseJson(row.regions)
    return { ...row, regions, active: Boolean(row.active),
      editorType: isTextTemplate(regions) ? regions[0].mode : 'manual' }
  }))
})

app.get('/api/ocr-templates/:id/image', edit, async (req, res) => {
  const { id } = req.params
  if (!uuid(id)) fail(404, 'Imagen de referencia no encontrada.')
  const [[reference]] = await pool.execute(
    `SELECT ref.image, ref.mime, ref.adjustments FROM qa_ocr_template_images ref
     JOIN qa_ocr_templates template ON template.id=ref.template_id
     WHERE ref.template_id=? ${req.user.role === 'admin' ? '' : 'AND template.active=TRUE'}`, [id])
  if (!reference) fail(404, 'Imagen de referencia no encontrada.')
  await audit(pool, req.user.id, 'ocr.template.image.viewed', id)
  res.set('X-Image-Adjustments', JSON.stringify(readDatabaseJson(reference.adjustments)))
  res.type(reference.mime).send(open(reference.image, id + ':ocr-template-image'))
})

function templateImageAdjustments(settings) {
  const limits = {
    top: [0, 45], bottom: [0, 45], left: [0, 45], right: [0, 45],
    brightness: [-60, 70], contrast: [-60, 70], angle: [-270, 270]
  }
  if (!Object.entries(limits).every(([key, [min, max]]) =>
    Number.isInteger(settings?.[key]) && settings[key] >= min && settings[key] <= max)
    || settings.angle % 90 !== 0) fail(400, 'Ajustes de imagen inválidos.')
  return Object.fromEntries(Object.keys(limits).map(key => [key, settings[key]]))
}

async function saveTemplate(req, res) {
  let body = req.body
  if (req.is('multipart/form-data')) {
    try { body = JSON.parse(req.body.template) } catch { fail(400, 'Plantilla inválida.') }
  }
  const { name, type, regions, active } = validateTemplate(body)
  const settings = req.file ? templateImageAdjustments(body.adjustments) : undefined
  const reference = req.file ? await prepare(req.file.buffer) : undefined
  const id = req.params.id ?? randomUUID()
  if (!uuid(id)) fail(404, 'Plantilla no encontrada.')
  const updating = Boolean(req.params.id)
  await transaction(async db => {
    if (updating) {
      const [[existing]] = await db.execute('SELECT id FROM qa_ocr_templates WHERE id=? FOR UPDATE', [id])
      if (!existing) fail(404, 'Plantilla no encontrada.')
      await db.execute('UPDATE qa_ocr_templates SET name=?, document_type=?, regions=?, active=? WHERE id=?',
        [name, type, JSON.stringify(regions), active, id])
    } else {
      await db.execute('INSERT INTO qa_ocr_templates (name, document_type, regions, active, id) VALUES (?,?,?,?,?)',
        [name, type, JSON.stringify(regions), active, id])
    }
    if (reference) {
      const image = seal(req.file.buffer, id + ':ocr-template-image')
      await db.execute(`INSERT INTO qa_ocr_template_images (template_id, image, mime, adjustments)
        VALUES (?,?,?,?)
        ON DUPLICATE KEY UPDATE image=VALUES(image), mime=VALUES(mime), adjustments=VALUES(adjustments)`,
      [id, image, reference.mime, JSON.stringify(settings)])
    }
    await audit(db, req.user.id, updating ? 'ocr.template.updated' : 'ocr.template.created', id)
  })
  res.status(updating ? 200 : 201).json({ id })
}

app.post('/api/ocr-templates', admin, upload.single('reference'), saveTemplate)
app.put('/api/ocr-templates/:id', admin, upload.single('reference'), saveTemplate)

app.patch('/api/ocr-templates/:id', admin, async (req, res) => {
  const { id } = req.params
  const { active } = req.body ?? {}
  if (!uuid(id)) fail(404, 'Plantilla no encontrada.')
  if (typeof active !== 'boolean') fail(400, 'Indica si la plantilla debe estar activa.')
  await transaction(async db => {
    const [[template]] = await db.execute('SELECT active FROM qa_ocr_templates WHERE id=? FOR UPDATE', [id])
    if (!template) fail(404, 'Plantilla no encontrada.')
    if (Boolean(template.active) === active) return
    await db.execute('UPDATE qa_ocr_templates SET active=? WHERE id=?', [active, id])
    await audit(db, req.user.id, active ? 'ocr.template.activated' : 'ocr.template.deactivated', id)
  })
  res.sendStatus(204)
})

app.delete('/api/ocr-templates/:id', admin, async (req, res) => {
  const { id } = req.params
  if (!uuid(id)) fail(404, 'Plantilla no encontrada.')
  await transaction(async db => {
    const [deleted] = await db.execute('DELETE FROM qa_ocr_templates WHERE id=?', [id])
    if (!deleted.affectedRows) fail(404, 'Plantilla no encontrada.')
    await audit(db, req.user.id, 'ocr.template.deleted', id)
  })
  res.sendStatus(204)
})

const imageOCRThrottle = throttle(25, 5)

async function recognizeUpload(req, template) {
  if (!req.file) fail(400, 'Selecciona una imagen.')
  const { mode } = req.body
  if (mode !== undefined && mode !== 'adaptive') fail(400, 'Modo de OCR inválido.')
  const image = await prepare(req.file.buffer, 88)
  try {
    const result = await recognize(image.jpeg, template, mode === 'adaptive')
    await audit(pool, req.user.id, 'ocr.completed')
    return result
  } catch (error) {
    await audit(pool, req.user.id, 'ocr.failed')
    if (error.status) throw error
    fail(503, 'No se pudo leer la imagen. Puedes completar los campos manualmente.')
  }
}

app.post('/api/ocr', edit, imageOCRThrottle, ocrUpload, async (req, res) => {
  let template
  if (req.body?.draft !== undefined) {
    if (req.user.role !== 'admin') fail(403, 'Solo un administrador puede probar borradores.')
    let draft
    try { draft = JSON.parse(req.body.draft) } catch { fail(400, 'Plantilla inválida.') }
    template = validateTemplate(draft)
  } else if (req.body?.templateId) {
    template = await activeTemplate(req.body.templateId)
  }
  res.json(await recognizeUpload(req, template))
})

app.post('/api/mobile/ocr-preview', imageOCRThrottle, ocrUpload, async (req, res) => {
  if (req.body?.draft !== undefined) fail(400, 'Selecciona una plantilla activa.')
  const template = req.body?.templateId ? await activeTemplate(req.body.templateId) : undefined
  const result = await recognizeUpload(req, template)
  res.json({ text: result.text, fields: result.fields,
    review: result.readings?.filter(item => item.review || item.fallback).map(item => item.field) ?? [] })
})

app.get('/api/dashboard', async (req, res) => {
  const { project, projectId, labId, from, to, metric = '' } = req.query
  const requestedBusinessFunction = req.query.businessFunction
  if (requestedBusinessFunction !== undefined
    && (typeof requestedBusinessFunction !== 'string' || requestedBusinessFunction.length > 160)) {
    fail(400, 'Función de negocio inválida.')
  }
  const businessFunction = requestedBusinessFunction?.trim() || ''
  if (businessFunction && req.user.role !== 'admin') fail(403, 'Solo un administrador puede consultar este análisis.')
  if ((from && !dateOK(from)) || (to && !dateOK(to)) || (from && to && from > to)) {
    fail(400, 'Revisa el rango de fechas.')
  }
  if ((projectId && !uuid(projectId)) || (labId && !uuid(labId))) fail(400, 'Filtro de proyecto o laboratorio inválido.')
  const scope = [
    ...(projectId ? [['project_id', projectId]] : typeof project === 'string' && project ? [['project', project]] : []),
    ...(labId ? [['lab', labId]] : [])
  ]
  const scopeWhere = columns => scope.map(([field]) => columns[field] + '=?')
  const scopeParams = scope.map(([, value]) => value)
  const evidenceAccess = projectScope(req.user, 'x.project_id')
  const conditions = [...scopeWhere({ project_id: 'x.project_id', project: 'e.project', lab: 'x.lab_id' }), evidenceAccess.sql]
  const params = [...scopeParams, ...evidenceAccess.params]
  const date = 'COALESCE(e.document_date, DATE(e.created))'
  if (from) {
    conditions.push('(e.document_date>=? OR (e.document_date IS NULL AND e.created>=?))')
    params.push(from, from + ' 00:00:00')
  }
  if (to) {
    conditions.push('(e.document_date<=? OR (e.document_date IS NULL AND e.created<DATE_ADD(?,INTERVAL 1 DAY)))')
    params.push(to, to)
  }
  const access = projectScope(req.user, 'p.id')
  const [projects] = await pool.execute(`SELECT p.id,p.name FROM qa_projects p WHERE ${access.sql} ORDER BY p.name`, access.params)
  const labAccess = projectScope(req.user, 'l.project_id')
  const [labs] = await pool.execute(`SELECT l.id,l.project_id AS projectId,l.cycle FROM qa_functional_labs l
    WHERE ${labAccess.sql} ORDER BY l.project,l.cycle`, labAccess.params)
  const matrixAccess = projectScope(req.user, 'l.project_id')
  const matrixScope = [...scopeWhere({ project_id: 'l.project_id', project: 'l.project', lab: 'l.id' }), matrixAccess.sql]
  const matrixParams = [...scopeParams, ...matrixAccess.params]
  const [[matrix]] = await pool.execute(`SELECT COUNT(*) AS total,
      COUNT(CASE WHEN NOT EXISTS (
        SELECT 1 FROM qa_executions x JOIN qa_evidence e ON e.execution_id=x.id
        WHERE x.matrix_case_id=c.id) THEN 1 END) AS pendingCases
    FROM qa_functional_cases c JOIN qa_functional_labs l ON l.id=c.lab_id
    ${matrixScope.length ? 'WHERE ' + matrixScope.join(' AND ') : ''}`, matrixParams)
  const businessFunctionMetricConditions = {
    cases: 'r.evidenceCount>0',
    inReview: 'r.inReview=1',
    approved: "r.outcome='Aprobado'",
    failed: "r.outcome='Fallido'",
    blocked: "r.outcome='Bloqueado'",
    pendingCases: 'r.evidenceCount=0'
  }
  const businessFunctionPredicates = [...matrixScope,
    ...(businessFunctionMetricConditions[metric] ? [businessFunctionMetricConditions[metric]] : [])]
  const businessFunctions = req.user.role === 'admin'
    ? (await pool.execute(`${matrixCaseResults()}
      SELECT COALESCE(NULLIF(TRIM(c.business_function),''),'Sin función de negocio') AS businessFunction,
        COUNT(*) AS totalCases,
        SUM(r.outcome='Fallido') AS failedCases,
        SUM(r.outcome='Aprobado') AS approvedCases,
        SUM(r.outcome='Bloqueado') AS blockedCases,
        SUM(r.outcome='Pendiente') AS pendingCases
      FROM case_results r JOIN qa_functional_cases c ON c.id=r.id
      JOIN qa_functional_labs l ON l.id=r.lab_id
      ${businessFunctionPredicates.length ? 'WHERE ' + businessFunctionPredicates.join(' AND ') : ''}
      GROUP BY COALESCE(NULLIF(TRIM(c.business_function),''),'Sin función de negocio')
      ORDER BY failedCases DESC,totalCases DESC,businessFunction`, matrixParams))[0].map(row => ({
      ...row, totalCases: Number(row.totalCases), failedCases: Number(row.failedCases),
      approvedCases: Number(row.approvedCases), blockedCases: Number(row.blockedCases), pendingCases: Number(row.pendingCases)
    }))
    : undefined
  const grouped = `SELECT e.project,e.cycle,e.case_id AS caseId,e.variant,MAX(c.name) AS name,
      e.execution_code AS execution,e.execution_id AS executionId,
      x.project_id AS projectId,x.lab_id AS labId,x.matrix_case_id AS matrixCaseId,
      x.executed_at AS executedAt,x.result AS executionResult,COUNT(*) AS evidenceCount,
      MAX(e.status='Pendiente') AS inReview,
      CASE WHEN COUNT(DISTINCT e.result)=1 THEN MIN(e.result) ELSE 'Mixto' END AS result,
      GROUP_CONCAT(DISTINCT e.result ORDER BY e.result SEPARATOR ',') AS resultValues,
      MAX(${date}) AS lastDate
      FROM qa_evidence e LEFT JOIN qa_executions x ON x.id=e.execution_id
      LEFT JOIN qa_functional_cases c ON c.id=x.matrix_case_id
      ${conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''}
      GROUP BY e.execution_id,e.project,e.cycle,e.case_id,e.variant,e.execution_code,
        x.project_id,x.lab_id,x.matrix_case_id,x.executed_at,x.result`
  const [[caseMetrics]] = await pool.execute(`SELECT
      COUNT(DISTINCT CASE WHEN x.matrix_case_id IS NOT NULL THEN CONCAT('m:',x.matrix_case_id)
        ELSE CONCAT('e:',JSON_ARRAY(COALESCE(x.project_id,e.project),COALESCE(x.lab_id,e.cycle),e.case_id,e.variant)) END) AS casesWithEvidence,
      COUNT(DISTINCT CASE WHEN x.matrix_case_id IS NULL
        THEN CONCAT('e:',JSON_ARRAY(COALESCE(x.project_id,e.project),COALESCE(x.lab_id,e.cycle),e.case_id,e.variant)) END) AS standaloneCases
      FROM qa_evidence e LEFT JOIN qa_executions x ON x.id=e.execution_id
      ${conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''}`, params)
  const pageSize = 24
  const requestedPage = Math.max(1, Math.min(10000, parseInt(req.query.page, 10) || 1))
  const caseMetricKeys = ['totalCases', 'plannedCases', 'cases', 'pendingCases']
  const executionFilters = {
    executions: '', inReview: 'WHERE inReview=1', approved: "WHERE result='Aprobado'", failed: "WHERE result='Fallido'",
    blocked: "WHERE result='Bloqueado'"
  }
  const filteredGrouped = executionFilters[metric] !== undefined ? `SELECT * FROM (${grouped}) base ${executionFilters[metric]}` : grouped
  const loadPage = (page, source = filteredGrouped) => pool.execute(`SELECT grouped_executions.*,
      COUNT(*) OVER() AS total,SUM(evidenceCount) OVER() AS totalEvidenceCount,
      SUM(inReview) OVER() AS totalInReview,
      SUM(result='Aprobado') OVER() AS approved,SUM(result='Fallido') OVER() AS failed,
      SUM(result='Pendiente') OVER() AS pending,SUM(result='Bloqueado') OVER() AS blocked
      FROM (${source}) grouped_executions
      ORDER BY lastDate DESC,executionId DESC,caseId DESC LIMIT ? OFFSET ?`,
  [...params, pageSize, (page - 1) * pageSize])
  let page = requestedPage
  let [rows] = await loadPage(page)
  if (!rows.length && page > 1) {
    const [firstPage] = await loadPage(1)
    const pageCount = Math.ceil(Number(firstPage[0]?.total || 0) / pageSize) || 1
    page = Math.min(page, pageCount)
    ;[rows] = page === 1 ? [firstPage] : await loadPage(page)
  }
  const [[summary]] = await pool.execute(`SELECT COUNT(*) AS total,SUM(evidenceCount) AS totalEvidenceCount,
      SUM(inReview) AS totalInReview,SUM(result='Aprobado') AS approved,SUM(result='Fallido') AS failed,
      SUM(result='Bloqueado') AS blocked
      FROM (${grouped}) dashboard_summary`, params)
  const resultCounts = Object.fromEntries(results.map(result => [result, 0]))
  resultCounts.Aprobado = Number(summary.approved || 0)
  resultCounts.Fallido = Number(summary.failed || 0)
  resultCounts.Pendiente = Number(matrix.pendingCases)
  resultCounts.Bloqueado = Number(summary.blocked || 0)
  const evidenceCount = Number(summary.totalEvidenceCount || 0)
  if (caseMetricKeys.includes(metric)) {
    const predicates = [...matrixScope]
    const values = [...matrixParams]
    if (businessFunction === 'Sin función de negocio') predicates.push("(c.business_function IS NULL OR TRIM(c.business_function)='')")
    else if (businessFunction) {
      predicates.push('c.business_function=?')
      values.push(businessFunction)
    }
    if (metric === 'cases') predicates.push('r.evidenceCount>0')
    if (metric === 'pendingCases') predicates.push('r.evidenceCount=0')
    const where = predicates.length ? 'WHERE ' + predicates.join(' AND ') : ''
    const queryCases = offset => pool.execute(`${matrixCaseResults()}
      SELECT c.lab_id AS labId,c.case_id AS caseId,c.variant,c.name,l.project,l.cycle,r.evidenceCount,r.outcome,
        COUNT(*) OVER() AS total
      FROM case_results r JOIN qa_functional_cases c ON c.id=r.id
      JOIN qa_functional_labs l ON l.id=c.lab_id ${where}
      ORDER BY l.project,l.cycle,c.case_id,c.variant LIMIT ? OFFSET ?`, [...values, pageSize, offset])
    let casePage = requestedPage
    let [items] = await queryCases((casePage - 1) * pageSize)
    if (!items.length && casePage > 1) {
      const [[countRow]] = await pool.execute(`${matrixCaseResults()}
        SELECT COUNT(*) AS total FROM case_results r JOIN qa_functional_cases c ON c.id=r.id
        JOIN qa_functional_labs l ON l.id=r.lab_id ${where}`, values)
      casePage = Math.max(1, Math.ceil(Number(countRow.total) / pageSize))
      ;[items] = await queryCases((casePage - 1) * pageSize)
    }
    res.json({ projects: projects.map(row => row.name), projectOptions: projects, labs,
      totalCases: Number(matrix.total) + Number(caseMetrics.standaloneCases), plannedCases: Number(matrix.total),
      evidenceCount, cases: Number(caseMetrics.casesWithEvidence), total: Number(summary.total || 0), detailTotal: Number(items[0]?.total || 0),
      inReview: Number(summary.totalInReview || 0), resultCounts, page: casePage, metric,
      ...(businessFunctions ? { businessFunctions } : {}), businessFunction,
      items: items.map(({ total: _total, ...item }) => ({ ...item, evidenceCount: Number(item.evidenceCount) })) })
    return
  }
  res.json({ projects: projects.map(row => row.name), projectOptions: projects, labs,
    totalCases: Number(matrix.total) + Number(caseMetrics.standaloneCases),
    plannedCases: Number(matrix.total), evidenceCount,
    cases: Number(caseMetrics.casesWithEvidence), total: Number(summary.total || 0), inReview: Number(summary.totalInReview || 0), resultCounts,
    ...(businessFunctions ? { businessFunctions } : {}), businessFunction,
    page, metric, detailTotal: Number(rows[0]?.total || 0), items: rows.map(({ total: _total, totalEvidenceCount: _evidenceCount, totalInReview: _inReview,
      approved: _approved, failed: _failed, pending: _pending, blocked: _blocked, mixed: _mixed, ...row }) => ({
      ...row, evidenceCount: Number(row.evidenceCount), inReview: Boolean(row.inReview),
      results: row.resultValues ? row.resultValues.split(',') : [] })) })
})

function matrixText(value, label, max = 120, required = false) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    fail(400, 'Revisa el campo ' + label + '.')
  }
  return scrub(value.trim())
}

function externalLink(value = '', label) {
  if (typeof value !== 'string' || value.length > 2048) fail(400, 'Revisa ' + label + '.')
  if (!value.trim()) return ''
  let url
  try { url = new URL(value.trim()) } catch { fail(400, 'Ingresa una URL HTTPS válida en ' + label + '.') }
  if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 2048) {
    fail(400, 'Ingresa una URL HTTPS válida en ' + label + '.')
  }
  return url.href
}

async function saveJiraLink(db, type, id, url) {
  const [table, column] = type === 'lab'
    ? ['qa_functional_lab_jira', 'lab_id'] : ['qa_functional_case_jira', 'case_id']
  if (!url) {
    await db.execute(`DELETE FROM ${table} WHERE ${column}=?`, [id])
    return
  }
  await db.execute(`INSERT INTO ${table} (${column},url) VALUES (?,?) ON DUPLICATE KEY UPDATE url=?`, [id, url, url])
}

async function matrixChange(work, conflict) {
  try {
    await transaction(work)
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') fail(409, conflict)
    throw error
  }
}

async function functionalLab(id, db = pool) {
  if (!uuid(id)) fail(404, 'Laboratorio no encontrado.')
  const sql = `SELECT l.id,l.project,l.project_id AS projectId,l.cycle,l.allure_url AS allureUrl,l.created,
    (SELECT url FROM qa_functional_lab_jira WHERE lab_id=l.id) AS jiraProjectUrl
    FROM qa_functional_labs l WHERE l.id=?`
  if (db !== pool) {
    const [[reference]] = await db.execute(sql, [id])
    if (!reference) fail(404, 'Laboratorio no encontrado.')
    await lockProject(db, reference.projectId)
  }
  const [[lab]] = await db.execute(sql + (db === pool ? '' : ' FOR UPDATE'), [id])
  if (!lab) fail(404, 'Laboratorio no encontrado.')
  return lab
}

async function hasMatrixEvidence(db, caseId) {
  const [[row]] = await db.execute(`SELECT 1 FROM qa_evidence e
    JOIN qa_executions x ON x.id=e.execution_id WHERE x.matrix_case_id=? LIMIT 1 FOR UPDATE`, [caseId])
  return Boolean(row)
}

async function changeMatrixCaseEvidenceVariant(db, caseId, variant) {
  const [executions] = await db.execute(`SELECT id,project_id AS projectId,cycle,case_code AS caseId,execution_code AS execution
    FROM qa_executions WHERE matrix_case_id=? ORDER BY execution_code,id FOR UPDATE`, [caseId])
  if (!executions.length) return
  const executionIds = executions.map(execution => execution.id)
  const [evidences] = await db.execute(`SELECT id,payload FROM qa_evidence
    WHERE execution_id IN (${executionIds.map(() => '?').join(',')}) FOR UPDATE`, executionIds)
  for (const row of evidences) {
    const payload = JSON.parse(open(row.payload, row.id + ':payload'))
    payload.variant = variant
    await db.execute('UPDATE qa_evidence SET payload=?,variant=?,revision=revision+1 WHERE id=?',
      [seal(JSON.stringify(payload), row.id + ':payload'), variant, row.id])
  }

  const grouped = Map.groupBy(executions, execution => execution.execution)
  for (const [executionCode, rows] of grouped) {
    const first = rows[0]
    const [[existing]] = await db.execute(`SELECT id FROM qa_executions WHERE project_id=? AND cycle=? AND case_code=?
      AND variant=? AND execution_code=? FOR UPDATE`, [first.projectId, first.cycle, first.caseId, variant, executionCode])
    const survivorId = existing?.id ?? first.id
    if (existing) await db.execute('UPDATE qa_executions SET matrix_case_id=? WHERE id=?', [caseId, survivorId])
    else await db.execute('UPDATE qa_executions SET variant=?,matrix_case_id=? WHERE id=?', [variant, caseId, survivorId])
    const duplicateIds = rows.filter(row => row.id !== survivorId).map(row => row.id)
    if (duplicateIds.length) {
      await db.execute(`UPDATE qa_evidence SET execution_id=? WHERE execution_id IN (${duplicateIds.map(() => '?').join(',')})`,
        [survivorId, ...duplicateIds])
      await db.execute(`DELETE FROM qa_executions WHERE id IN (${duplicateIds.map(() => '?').join(',')})`, duplicateIds)
    }
    await refreshExecutionResult(db, survivorId)
  }
}

const matrixCaseResults = (singleLab = false) => `WITH case_results AS (
    SELECT c.lab_id,c.id,COUNT(e.id) AS evidenceCount,MAX(e.status='Pendiente') AS inReview,
      CASE WHEN COUNT(CASE WHEN e.result='Fallido' THEN 1 END)>0 THEN 'Fallido'
        WHEN COUNT(CASE WHEN e.result='Bloqueado' THEN 1 END)>0 THEN 'Bloqueado'
        WHEN COUNT(e.id)>0 AND COUNT(e.id)=COUNT(CASE
          WHEN e.result='Aprobado' AND e.status='Confirmada' THEN 1 END) THEN 'Aprobado'
        ELSE 'Pendiente' END AS outcome
    FROM qa_functional_cases c
    LEFT JOIN qa_executions x ON x.matrix_case_id=c.id
    LEFT JOIN qa_evidence e ON e.execution_id=x.id
    ${singleLab ? 'WHERE c.lab_id=?' : ''}
    GROUP BY c.lab_id,c.id
  )`

const completedCaseOutcomes = new Set(['Aprobado', 'Fallido', 'Bloqueado'])

async function matrixCaseOutcome(db, caseId) {
  const [[row]] = await db.execute(`SELECT CASE
    WHEN COUNT(CASE WHEN e.result='Fallido' THEN 1 END)>0 THEN 'Fallido'
    WHEN COUNT(CASE WHEN e.result='Bloqueado' THEN 1 END)>0 THEN 'Bloqueado'
    WHEN COUNT(e.id)>0 AND COUNT(e.id)=COUNT(CASE
      WHEN e.result='Aprobado' AND e.status='Confirmada' THEN 1 END) THEN 'Aprobado'
    ELSE 'Pendiente' END AS outcome
    FROM qa_functional_cases c LEFT JOIN qa_executions x ON x.matrix_case_id=c.id
    LEFT JOIN qa_evidence e ON e.execution_id=x.id WHERE c.id=? GROUP BY c.id`, [caseId])
  return row?.outcome ?? null
}

async function lockCaseOutcomes(db, caseIds) {
  const outcomes = new Map()
  for (const caseId of [...new Set(caseIds.filter(Boolean))].sort()) {
    const [[existing]] = await db.execute('SELECT id FROM qa_functional_cases WHERE id=? FOR UPDATE', [caseId])
    if (existing) outcomes.set(caseId, await matrixCaseOutcome(db, caseId))
  }
  return outcomes
}

async function changedCompletedCases(db, previous) {
  const transitions = []
  for (const [caseId, before] of previous) {
    const after = await matrixCaseOutcome(db, caseId)
    if (completedCaseOutcomes.has(after) && after !== before) transitions.push({ caseId, outcome: after })
  }
  return transitions
}

async function sendCaseOutcomePush(transition) {
  if (!transition || !apnsConfigured()) return
  try {
    const [[testCase]] = await pool.execute(`SELECT c.case_id AS caseId,c.variant,c.name,l.id AS labId,l.cycle,p.name AS project
      FROM qa_functional_cases c JOIN qa_functional_labs l ON l.id=c.lab_id
      JOIN qa_projects p ON p.id=l.project_id WHERE c.id=?`, [transition.caseId])
    if (!testCase) return
    const [rows] = await pool.execute(`SELECT d.token_hash AS tokenHash,d.environment,d.token
      FROM qa_push_devices d JOIN qa_users u ON u.id=d.user_id
      JOIN qa_functional_labs l ON l.id=? JOIN qa_projects p ON p.id=l.project_id
      LEFT JOIN qa_user_teams ut ON ut.user_id=u.id AND ut.team_id=p.team_id
      WHERE u.enabled=TRUE AND (u.role='admin' OR ut.user_id IS NOT NULL)`, [testCase.labId])
    const devices = rows.map(row => ({ tokenHash: row.tokenHash, environment: row.environment,
      token: open(row.token, 'push:' + row.tokenHash).toString('ascii') }))
    const label = transition.outcome === 'Aprobado' ? 'Caso aprobado'
      : transition.outcome === 'Fallido' ? 'Caso fallido' : 'Caso bloqueado'
    const caseName = testCase.caseId + (testCase.variant ? ' · ' + testCase.variant : '')
    const payload = { aps: { alert: { title: label, body: caseName + ' · ' + testCase.name + ' · ' + testCase.cycle }, sound: 'default' },
      labId: testCase.labId, caseId: testCase.caseId, variant: testCase.variant, outcome: transition.outcome }
    const results = await sendAPNs(devices, payload)
    const expired = results.filter(result => result.status === 410).map(result => result.tokenHash)
    if (expired.length) await pool.execute(`DELETE FROM qa_push_devices WHERE token_hash IN (${expired.map(() => '?').join(',')})`, expired)
    const failures = results.filter(result => result.error || (result.status && result.status >= 400 && result.status !== 410)).length
    if (failures) console.warn('APNs no pudo enviar ' + failures + ' notificación(es) de estado de caso.')
  } catch (error) {
    console.warn('No se pudo enviar una notificación push de estado de caso:', error.message)
  }
}

async function sendCaseOutcomePushes(transitions) {
  for (const transition of transitions) await sendCaseOutcomePush(transition)
}

async function findMatrixCase(db, item, matrixCaseId) {
  if (matrixCaseId) return matrixCaseId
  const [[row]] = await db.execute(`SELECT c.id FROM qa_projects p
    JOIN qa_functional_labs l ON l.project_id=p.id JOIN qa_functional_cases c ON c.lab_id=l.id
    WHERE p.name=? AND l.cycle=? AND c.case_id=? AND c.variant=? LIMIT 1`,
  [item.project, item.cycle, item.caseId, item.variant])
  return row?.id ?? null
}

const jira = createJiraClient()
const jiraSafeSegment = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '')
  .replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 72) || 'caso'
const jiraParagraph = (label, value) => ({ type: 'paragraph', content: [
  { type: 'text', text: label + ': ', marks: [{ type: 'strong' }] }, { type: 'text', text: String(value || '—').slice(0, 8000) }
] })

function jiraDescription(testCase, lab, evidences) {
  const content = [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Caso de prueba de EviTest' }] },
    jiraParagraph('ID del caso', testCase.caseId + (testCase.variant ? ' · ' + testCase.variant : '')),
    jiraParagraph('Proyecto', lab.project), jiraParagraph('Laboratorio', lab.cycle),
    jiraParagraph('Función de negocio', testCase.businessFunction), jiraParagraph('Canal', testCase.channel),
    jiraParagraph('Template de correo', testCase.emailTemplate),
    { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Pasos' }] },
    ...String(testCase.steps || '—').split(/\r?\n/).slice(0, 80).map(value => ({ type: 'paragraph', content: [{ type: 'text', text: value.slice(0, 1000) || ' ' }] })),
    { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Resultado esperado' }] },
    ...String(testCase.expected || '—').split(/\r?\n/).slice(0, 80).map(value => ({ type: 'paragraph', content: [{ type: 'text', text: value.slice(0, 1000) || ' ' }] })),
    { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Evidencias adjuntas' }] }
  ]
  if (!evidences.length) content.push(jiraParagraph('Evidencias', 'El caso aún no tiene evidencias en EviTest.'))
  for (const [index, evidence] of evidences.entries()) {
    content.push(jiraParagraph('Evidencia ' + (index + 1), evidence.data.name),
      jiraParagraph('Fecha', evidence.data.date || evidence.created),
      jiraParagraph('Resultado / revisión', (evidence.data.result || 'Pendiente') + ' / ' + (evidence.data.status || 'Pendiente')),
      jiraParagraph('Observaciones', evidence.data.observations))
  }
  content.push(jiraParagraph('Caso en EviTest', 'Identificador interno: ' + testCase.id))
  return { type: 'doc', version: 1, content }
}

function jiraEvidenceComment(testCase, lab, evidence, files, marker) {
  const content = [
    { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Nueva evidencia desde EviTest' }] },
    jiraParagraph('ID del caso', testCase.caseId + (testCase.variant ? ' · ' + testCase.variant : '')),
    jiraParagraph('Proyecto / laboratorio', lab.project + ' / ' + lab.cycle),
    jiraParagraph('Evidencia', evidence.data.name),
    jiraParagraph('Fecha', evidence.data.date || evidence.created),
    jiraParagraph('Resultado / revisión', (evidence.data.result || 'Pendiente') + ' / ' + (evidence.data.status || 'Pendiente')),
    jiraParagraph('Observaciones', evidence.data.observations)
  ]
  if (files.length) {
    content.push({ type: 'heading', attrs: { level: 4 }, content: [{ type: 'text', text: 'Archivos adjuntos' }] })
    for (const file of files) {
      content.push({ type: 'paragraph', content: file.url
        ? [{ type: 'text', text: file.name, marks: [{ type: 'link', attrs: { href: file.url } }] }]
        : [{ type: 'text', text: file.name }] })
    }
  } else content.push(jiraParagraph('Archivos adjuntos', 'Sin archivos'))
  content.push(jiraParagraph('Referencia de sincronización EviTest', marker))
  return { type: 'doc', version: 1, content }
}

function jiraAttachmentUrl(attachment, filename) {
  if (typeof attachment?.content === 'string') {
    try {
      const url = new URL(attachment.content)
      if (url.protocol === 'https:' && url.origin === jira.site) return url.toString()
    } catch {}
  }
  if (!attachment?.id) return null
  return jira.site + '/secure/attachment/' + encodeURIComponent(attachment.id) + '/' + encodeURIComponent(filename)
}

function jiraAdfText(node) {
  if (!node || typeof node !== 'object') return ''
  if (Array.isArray(node)) return node.map(jiraAdfText).join('')
  return (typeof node.text === 'string' ? node.text : '') + jiraAdfText(node.content)
}

async function jiraCommentExists(issueKey, marker) {
  let startAt = 0
  while (true) {
    const page = await jira.issueComments(issueKey, startAt)
    const comments = Array.isArray(page?.comments) ? page.comments : []
    if (comments.some(comment => jiraAdfText(comment.body).includes(marker))) return true
    startAt += comments.length
    if (!comments.length || (page?.total !== undefined && startAt >= Number(page.total))) return false
  }
}

function jiraEvidenceFiles(evidences, testCase) {
  const prefix = jiraSafeSegment(testCase.caseId)
  const files = []
  for (const evidence of evidences) {
    const suffix = evidence.id
    if (evidence.image) {
      const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[evidence.mime] || 'bin'
      files.push({ name: `EviTest-${prefix}-${suffix}-original.${extension}`, mime: evidence.mime, bytes: evidence.image })
    }
    for (const [index, image] of evidence.extraImages.entries()) {
      const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[image.mime] || 'bin'
      files.push({ name: `EviTest-${prefix}-${suffix}-foto-${index + 2}.${extension}`, mime: image.mime, bytes: image.bytes })
    }
    if (evidence.attachment) files.push({ name: `EviTest-${prefix}-${suffix}-${jiraSafeSegment(evidence.attachment.name)}`,
      mime: evidence.attachment.mime, bytes: evidence.attachment.bytes })
  }
  return files
}

async function loadJiraCaseData(db, lab, caseId) {
  const [[testCase]] = await db.execute(`SELECT id,case_id AS caseId,variant,name,steps,expected,
    business_function AS businessFunction,email_template AS emailTemplate,channel
    FROM qa_functional_cases WHERE id=? AND lab_id=?`, [caseId, lab.id])
  if (!testCase) fail(404, 'Caso no encontrado.')
  const [rows] = await db.execute(`SELECT e.id,e.payload,e.original,e.mime,e.created,e.document_date AS documentDate,
      ea.file_name AS fileName,ea.mime_type AS attachmentMime,ea.content AS attachmentContent,
      synced.evidence_id AS jiraSyncedEvidenceId
    FROM qa_evidence e JOIN qa_executions x ON x.id=e.execution_id
    LEFT JOIN qa_evidence_attachments ea ON ea.evidence_id=e.id
    LEFT JOIN qa_case_jira_evidence_sync synced ON synced.case_id=? AND synced.evidence_id=e.id
    WHERE x.matrix_case_id=? ORDER BY e.created,e.id`, [caseId, caseId])
  const imageIds = rows.map(row => row.id)
  const [extraRows] = imageIds.length ? await db.execute(`SELECT id,evidence_id AS evidenceId,position,mime,original
    FROM qa_evidence_images WHERE evidence_id IN (${imageIds.map(() => '?').join(',')}) ORDER BY evidence_id,position`, imageIds) : [[]]
  const extraByEvidence = new Map()
  for (const image of extraRows) {
    const list = extraByEvidence.get(image.evidenceId) ?? []
    list.push({ id: image.id, position: Number(image.position), mime: image.mime,
      bytes: open(image.original, image.id + ':original') })
    extraByEvidence.set(image.evidenceId, list)
  }
  const evidences = rows.map(row => {
    const data = JSON.parse(open(row.payload, row.id + ':payload'))
    const date = data.date || (row.documentDate ? String(row.documentDate).slice(0, 10) : '')
    return { id: row.id, created: row.created ? new Date(row.created).toISOString() : '', date, data,
      mime: row.mime, image: row.original ? open(row.original, row.id + ':original') : null,
      attachment: row.attachmentContent ? { name: row.fileName, mime: row.attachmentMime,
        bytes: open(row.attachmentContent, row.id + ':attachment') } : null,
      extraImages: extraByEvidence.get(row.id) ?? [],
      jiraSynced: Boolean(row.jiraSyncedEvidenceId) }
  })
  return { testCase, evidences }
}

async function reserveJiraCase(caseId) {
  return transaction(async db => {
    const [[testCase]] = await db.execute('SELECT id FROM qa_functional_cases WHERE id=? FOR UPDATE', [caseId])
    if (!testCase) fail(404, 'Caso no encontrado.')
    const [[result]] = await db.execute(`SELECT CASE
      WHEN COUNT(CASE WHEN e.result='Fallido' THEN 1 END)>0 THEN 'Fallido'
      WHEN COUNT(CASE WHEN e.result='Bloqueado' THEN 1 END)>0 THEN 'Bloqueado'
      WHEN COUNT(e.id)>0 AND COUNT(e.id)=COUNT(CASE
        WHEN e.result='Aprobado' AND e.status='Confirmada' THEN 1 END) THEN 'Aprobado'
      ELSE 'Pendiente' END AS outcome
      FROM qa_functional_cases c
      LEFT JOIN qa_executions x ON x.matrix_case_id=c.id
      LEFT JOIN qa_evidence e ON e.execution_id=x.id
      WHERE c.id=? GROUP BY c.id`, [caseId])
    const approved = result?.outcome === 'Aprobado'
    const [[sync]] = await db.execute(`SELECT status,issue_id AS issueId,issue_key AS issueKey,url,
      jira_status AS jiraStatus,updated < DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 5 MINUTE) AS stale
      FROM qa_case_jira_sync WHERE case_id=? FOR UPDATE`, [caseId])
    if (sync?.status === 'sending' && !sync.stale) fail(409, 'El envío a Jira ya está en curso.')
    const shouldMarkDone = approved && sync?.jiraStatus !== 'Realizado'
    if (sync?.status === 'sent') {
      const [[pending]] = await db.execute(`SELECT COUNT(*) AS total FROM qa_executions x
        JOIN qa_evidence e ON e.execution_id=x.id
        LEFT JOIN qa_case_jira_evidence_sync synced ON synced.case_id=? AND synced.evidence_id=e.id
        WHERE x.matrix_case_id=? AND synced.evidence_id IS NULL`, [caseId, caseId])
      if (Number(pending.total) === 0 && !shouldMarkDone) return { alreadySent: true, ...sync }
    }
    await db.execute(`INSERT INTO qa_case_jira_sync (case_id,status,error_message) VALUES (?,'sending',NULL)
      ON DUPLICATE KEY UPDATE status='sending',error_message=NULL`, [caseId])
    return sync ? { ...sync, alreadySent: false, shouldMarkDone } : { alreadySent: false, shouldMarkDone }
  })
}

async function jiraCaseStatus(caseId, status, issue = {}, message = null, jiraStatus = null) {
  await pool.execute(`UPDATE qa_case_jira_sync SET status=?,issue_id=COALESCE(?,issue_id),
    issue_key=COALESCE(?,issue_key),url=COALESCE(?,url),error_message=?,jira_status=COALESCE(?,jira_status) WHERE case_id=?`,
  [status, issue.id || null, issue.key || null, issue.url || null, message?.slice(0, 500) || null, jiraStatus, caseId])
}

function jiraProjectForLab(lab) {
  if (!lab.jiraProjectUrl) fail(400, 'Configura la URL del proyecto o tablero Jira en este laboratorio antes de enviar la tarea.')
  let url
  try { url = new URL(lab.jiraProjectUrl) } catch { fail(400, 'Revisa la URL del proyecto Jira del laboratorio.') }
  if (url.origin !== jira.site) fail(400, 'El proyecto Jira del laboratorio debe pertenecer al sitio Jira configurado.')
  const key = jira.projectKeyFromUrl(lab.jiraProjectUrl)
  if (!/^[A-Z][A-Z0-9_]{1,20}$/.test(key)) {
    fail(400, 'No se encontró la clave del proyecto Jira en la URL guardada para este laboratorio. Ingresa la URL del proyecto o del tablero.')
  }
  return key
}

app.get('/api/functional-labs', async (req, res) => {
  const access = projectScope(req.user, 'l.project_id')
  const [labs] = await pool.execute(`${matrixCaseResults()}, lab_progress AS (
    SELECT lab_id, COUNT(*) AS caseCount,
      COUNT(CASE WHEN outcome='Aprobado' THEN 1 END) AS approvedCount,
      COUNT(CASE WHEN outcome='Fallido' THEN 1 END) AS failedCount,
      COUNT(CASE WHEN outcome='Bloqueado' THEN 1 END) AS blockedCount,
      COUNT(CASE WHEN outcome='Pendiente' THEN 1 END) AS pendingCount
    FROM case_results GROUP BY lab_id
  )
  SELECT l.id,l.project,l.project_id AS projectId,l.cycle,l.allure_url AS allureUrl,l.created,j.url AS jiraProjectUrl,
    ar.id AS latestAllureRunId,ar.report_name AS latestAllureName,ar.total AS allureTotal,ar.passed AS allurePassed,
    ar.failed AS allureFailed,ar.broken AS allureBroken,ar.skipped AS allureSkipped,ar.unknown AS allureUnknown,
    COALESCE(p.caseCount,0) AS caseCount, COALESCE(p.approvedCount,0) AS approvedCount,
    COALESCE(p.failedCount,0) AS failedCount, COALESCE(p.blockedCount,0) AS blockedCount,
    COALESCE(p.pendingCount,0) AS pendingCount
  FROM qa_functional_labs l
  LEFT JOIN qa_functional_lab_jira j ON j.lab_id=l.id
  LEFT JOIN lab_progress p ON p.lab_id=l.id
  LEFT JOIN qa_allure_runs ar ON ar.id=(SELECT latest.id FROM qa_allure_runs latest WHERE latest.lab_id=l.id
    ORDER BY latest.created DESC,latest.id DESC LIMIT 1)
  WHERE ${access.sql}
  ORDER BY l.project,l.cycle`, access.params)
  res.json(labs)
})

app.get('/api/functional-labs/:id', labAccess, async (req, res) => {
  const lab = await functionalLab(req.params.id)
  const [cases] = await pool.execute(`${matrixCaseResults(true)}
    SELECT c.id,c.case_id AS caseId,c.variant,c.name,c.steps,c.expected,
      c.business_function AS businessFunction,c.email_template AS emailTemplate,c.channel,
      s.url AS jiraTicketUrl,s.issue_key AS jiraIssueKey,s.url AS jiraIssueUrl,
      s.status AS jiraSyncStatus,s.error_message AS jiraSyncError,s.jira_status AS jiraStatus,r.evidenceCount,r.outcome,
      (SELECT COUNT(*) FROM qa_executions pending_x JOIN qa_evidence pending_e ON pending_e.execution_id=pending_x.id
        LEFT JOIN qa_case_jira_evidence_sync synced ON synced.case_id=c.id AND synced.evidence_id=pending_e.id
        WHERE pending_x.matrix_case_id=c.id AND synced.evidence_id IS NULL) AS jiraPendingEvidenceCount
    FROM case_results r JOIN qa_functional_cases c ON c.id=r.id
    LEFT JOIN qa_case_jira_sync s ON s.case_id=c.id
    ORDER BY c.case_id,c.variant`, [lab.id])
  const [allureRuns] = await pool.execute(`SELECT id,report_name AS reportName,started_ms AS startedMs,
    duration_ms AS durationMs,total,passed,failed,broken,skipped,unknown,archive_bytes AS archiveBytes,created
    FROM qa_allure_runs WHERE lab_id=? ORDER BY created DESC,id DESC`, [lab.id])
  res.json({ ...lab, cases, allureRuns: allureRuns.map(run => ({ ...run,
    startedMs: Number(run.startedMs), durationMs: Number(run.durationMs), archiveBytes: Number(run.archiveBytes),
    total: Number(run.total), passed: Number(run.passed), failed: Number(run.failed), broken: Number(run.broken),
    skipped: Number(run.skipped), unknown: Number(run.unknown) })) })
})

async function allureRunForLab(labId, runId) {
  if (!uuid(runId)) fail(404, 'Ejecución Allure no encontrada.')
  const [[run]] = await pool.execute(`SELECT id,lab_id AS labId,report_name AS reportName,started_ms AS startedMs,
    duration_ms AS durationMs,total,passed,failed,broken,skipped,unknown,archive_bytes AS archiveBytes,created
    FROM qa_allure_runs WHERE id=? AND lab_id=?`, [runId, labId])
  if (!run) fail(404, 'Ejecución Allure no encontrada.')
  return { ...run, startedMs: Number(run.startedMs), durationMs: Number(run.durationMs), archiveBytes: Number(run.archiveBytes),
    total: Number(run.total), passed: Number(run.passed), failed: Number(run.failed), broken: Number(run.broken),
    skipped: Number(run.skipped), unknown: Number(run.unknown) }
}

function publicAllureValue(value, attachments, labId, runId) {
  if (Array.isArray(value)) return value.map(item => publicAllureValue(item, attachments, labId, runId))
  if (!value || typeof value !== 'object') return value
  const result = {}
  for (const [key, item] of Object.entries(value)) {
    if (key === 'descriptionHtml') continue
    if (key === 'attachments' && Array.isArray(item)) {
      result.attachments = item.map(attachment => {
        const saved = attachments.get(attachment.source)
        return { name: String(attachment.name || saved?.fileName || 'Adjunto').slice(0, 200),
          type: String(attachment.type || saved?.mimeType || 'application/octet-stream').slice(0, 100),
          size: Number(attachment.size) || saved?.size || 0,
          href: saved ? `/api/functional-labs/${encodeURIComponent(labId)}/allure-runs/${encodeURIComponent(runId)}/attachments/${encodeURIComponent(saved.id)}` : '' }
      })
    } else result[key] = publicAllureValue(item, attachments, labId, runId)
  }
  return result
}

app.post('/api/functional-labs/:id/allure-runs', edit, throttle(8, 15), labAccess, allureUpload, async (req, res) => {
  if (!req.file) fail(400, 'Selecciona un archivo ZIP de reporte Allure.')
  const fileName = String(req.file.originalname || '').toLowerCase()
  if (!fileName.endsWith('.zip')) fail(400, 'Selecciona un archivo ZIP de reporte Allure.')
  const report = parseAllureReport(req.file.buffer)
  const runId = randomUUID()
  await transaction(async db => {
    await db.execute(`INSERT INTO qa_allure_runs
      (id,lab_id,owner,report_name,started_ms,duration_ms,total,passed,failed,broken,skipped,unknown,archive_bytes)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, [runId, req.lab.id, req.user.id, scrub(report.reportName), report.start,
      report.duration, report.statistic.total, report.statistic.passed, report.statistic.failed,
      report.statistic.broken, report.statistic.skipped, report.statistic.unknown, req.file.size])
    for (const attachment of report.attachments) {
      const id = randomUUID()
      const name = attachment.source.split('/').at(-1).slice(0, 200)
      await db.execute(`INSERT INTO qa_allure_attachments (id,run_id,source,file_name,mime_type,content)
        VALUES (?,?,?,?,?,?)`, [id, runId, attachment.source, name, allureMime(attachment.source),
        seal(attachment.content, runId + ':allure-attachment:' + id)])
    }
    for (const test of report.tests) {
      const id = randomUUID()
      await db.execute('INSERT INTO qa_allure_results (id,run_id,uid,result) VALUES (?,?,?,?)',
        [id, runId, test.uid, seal(JSON.stringify(test.result), runId + ':allure-result:' + test.uid)])
    }
    await audit(db, req.user.id, 'functional.lab.allure.import', runId)
  })
  res.status(201).json({ id: runId, reportName: report.reportName, ...report.statistic,
    testCount: report.tests.length, attachmentCount: report.attachments.length })
})

app.get('/api/functional-labs/:id/allure-runs/:runId', labAccess, async (req, res) => {
  const run = await allureRunForLab(req.lab.id, req.params.runId)
  const [rows] = await pool.execute('SELECT uid,result FROM qa_allure_results WHERE run_id=? ORDER BY uid', [run.id])
  const tests = rows.map(row => {
    const result = JSON.parse(open(row.result, run.id + ':allure-result:' + row.uid))
    const label = name => (result.labels || []).find(item => item.name === name)?.value || ''
    let attachmentCount = 0
    const countAttachments = value => {
      if (!value || typeof value !== 'object') return
      if (Array.isArray(value)) { value.forEach(countAttachments); return }
      if (Array.isArray(value.attachments)) attachmentCount += value.attachments.length
      for (const [key, item] of Object.entries(value)) if (key !== 'attachments') countAttachments(item)
    }
    countAttachments(result)
    return { uid: row.uid, name: result.name, fullName: result.fullName, status: result.status,
      time: { duration: Number(result.time?.duration) || 0 }, flaky: Boolean(result.flaky), attachmentCount,
      parentSuite: label('parentSuite'), suite: label('suite'), severity: label('severity'),
      feature: label('feature'), story: label('story') }
  })
  res.json({ ...run, tests })
})

app.get('/api/functional-labs/:id/allure-runs/:runId/tests/:uid', labAccess, async (req, res) => {
  const run = await allureRunForLab(req.lab.id, req.params.runId)
  const [[row]] = await pool.execute('SELECT uid,result FROM qa_allure_results WHERE run_id=? AND uid=?', [run.id, req.params.uid])
  if (!row) fail(404, 'Prueba Allure no encontrada.')
  const [savedAttachments] = await pool.execute(`SELECT id,source,file_name AS fileName,mime_type AS mimeType,
    OCTET_LENGTH(content)-28 AS size FROM qa_allure_attachments WHERE run_id=?`, [run.id])
  const attachments = new Map(savedAttachments.map(item => [item.source, { ...item, size: Number(item.size) }]))
  const result = JSON.parse(open(row.result, run.id + ':allure-result:' + row.uid))
  res.json(publicAllureValue(result, attachments, req.lab.id, run.id))
})

app.get('/api/functional-labs/:id/allure-runs/:runId/attachments/:attachmentId', labAccess, async (req, res) => {
  const run = await allureRunForLab(req.lab.id, req.params.runId)
  const [[attachment]] = await pool.execute(`SELECT id,file_name AS fileName,mime_type AS mimeType,content
    FROM qa_allure_attachments WHERE id=? AND run_id=?`, [req.params.attachmentId, run.id])
  if (!attachment) fail(404, 'Adjunto Allure no encontrado.')
  await audit(pool, req.user.id, 'functional.lab.allure.attachment.view', run.id)
  res.set('Content-Type', attachment.mimeType)
  res.set('X-Content-Type-Options', 'nosniff')
  if (req.query.download === '1' || attachment.mimeType === 'application/octet-stream') res.attachment(attachment.fileName)
  else res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`)
  res.send(open(attachment.content, run.id + ':allure-attachment:' + attachment.id))
})

app.post('/api/functional-labs/:id/cases/:case/jira', edit, labAccess, async (req, res) => {
  const lab = req.lab
  const caseId = req.params.case
  if (!uuid(caseId)) fail(404, 'Caso no encontrado.')
  if (!env.TOKEN_JIRA || !env.JIRA_EMAIL) fail(503, 'Configura TOKEN_JIRA y JIRA_EMAIL en el entorno del backend.')
  const projectKey = jiraProjectForLab(lab)
  const reserved = await reserveJiraCase(caseId)
  if (reserved.alreadySent) {
    res.json({ status: 'sent', issueKey: reserved.issueKey, url: reserved.url,
      jiraStatus: reserved.jiraStatus || null,
      message: `La tarea ${reserved.issueKey} ya está creada y vinculada desde este caso.` })
    return
  }
  let remoteIssue = reserved.issueKey && reserved.issueId
    ? { id: reserved.issueId, key: reserved.issueKey }
    : null
  let issueUrl = reserved.url || null
  let jiraProject = null
  let issueCreated = false
  try {
    const { testCase, evidences } = await loadJiraCaseData(pool, lab, caseId)
    const pendingEvidences = evidences.filter(evidence => !evidence.jiraSynced)
    if (!remoteIssue) {
      try { jiraProject = await jira.project(projectKey) } catch (error) {
        if (error.status === 404) {
          throw new Error(`No se encontró el proyecto Jira “${projectKey}”. Verifica la URL configurada en el laboratorio y que tu cuenta tenga acceso al proyecto.`)
        }
        throw error
      }
    }
    const marker = 'evitest-case-' + testCase.id.replaceAll('-', '')
    if (!remoteIssue) remoteIssue = await jira.findByLabel(projectKey, marker)
    if (!remoteIssue) {
      const issueType = jiraTaskType(jiraProject)
      if (!issueType) throw new Error('El proyecto ' + projectKey + ' no tiene disponible el tipo de tarea Task/Tarea.')
      const suffix = testCase.variant ? ' · ' + testCase.variant : ''
      const summary = ('[EviTest] ' + testCase.caseId + suffix + ' — ' + testCase.name).slice(0, 255)
      const jiraUser = await jira.currentUser()
      const created = await jira.createIssue({
        project: { key: projectKey }, issuetype: { id: String(issueType.id) }, summary,
        assignee: { accountId: jiraUser.accountId },
        description: jiraDescription(testCase, lab, evidences),
        labels: ['evitest', marker, 'evitest-lab-' + jiraSafeSegment(lab.cycle).toLowerCase()]
      })
      if (!created?.key || !created?.id) throw new Error('Jira no devolvió la clave de la tarea creada.')
      remoteIssue = { id: String(created.id), key: String(created.key) }
      issueCreated = true
    }
    issueUrl = jira.site + '/browse/' + encodeURIComponent(remoteIssue.key)
    await jiraCaseStatus(caseId, 'sending', { ...remoteIssue, url: issueUrl })
    const present = new Set((await jira.issueAttachments(remoteIssue.key)).map(item => item.filename))
    for (const evidence of pendingEvidences) {
      const files = jiraEvidenceFiles([evidence], { caseId: testCase.caseId })
      for (const file of files) {
        if (present.has(file.name)) continue
        await jira.uploadAttachment(remoteIssue.key, file.name, file.bytes, file.mime)
        present.add(file.name)
      }
    }
    const attachmentByName = new Map((pendingEvidences.length
      ? await jira.issueAttachments(remoteIssue.key) : []).map(item => [item.filename, item]))
    for (const evidence of pendingEvidences) {
      const files = jiraEvidenceFiles([evidence], { caseId: testCase.caseId }).map(file => ({
        name: file.name,
        url: jiraAttachmentUrl(attachmentByName.get(file.name), file.name)
      }))
      if (!issueCreated) {
        const marker = 'evitest-evidence-' + testCase.id.replaceAll('-', '') + '-' + evidence.id.replaceAll('-', '')
        if (!await jiraCommentExists(remoteIssue.key, marker)) {
          await jira.addIssueComment(remoteIssue.key, jiraEvidenceComment(testCase, lab, evidence, files, marker))
        }
      }
    }
    await transaction(async db => {
      for (const evidence of pendingEvidences) {
        await db.execute(`INSERT IGNORE INTO qa_case_jira_evidence_sync (case_id,evidence_id) VALUES (?,?)`,
          [caseId, evidence.id])
      }
    })
    const jiraStatus = reserved.shouldMarkDone ? await jira.transitionToRealizado(remoteIssue.key) : null
    await jiraCaseStatus(caseId, 'sent', { ...remoteIssue, url: issueUrl }, null, jiraStatus)
    await audit(pool, req.user.id, issueCreated ? 'functional.case.jira.create' : 'functional.case.jira.update', caseId)
    const evidenceSummary = issueCreated ? 'recibió las evidencias iniciales'
      : pendingEvidences.length ? `registró ${pendingEvidences.length} evidencia(s) nueva(s) en comentarios y adjuntos`
        : 'no tenía evidencias nuevas para registrar'
    res.json({ status: 'sent', issueKey: remoteIssue.key, url: issueUrl,
      jiraStatus: jiraStatus || reserved.jiraStatus || null,
      action: issueCreated ? 'created' : 'updated', evidenceCount: pendingEvidences.length,
      message: jiraStatus ? `Jira ${issueCreated ? 'creó' : 'actualizó'} la tarea ${remoteIssue.key}, ${evidenceSummary} y la dejó en estado ${jiraStatus}.`
        : issueCreated ? `Jira creó la tarea ${remoteIssue.key} y recibió las evidencias del caso.`
          : pendingEvidences.length
            ? `Jira actualizó la tarea ${remoteIssue.key} con ${pendingEvidences.length} evidencia(s) nueva(s) en comentarios y adjuntos.`
            : `Jira actualizó la tarea ${remoteIssue.key}.` })
  } catch (error) {
    const detail = String(error.message || 'Jira rechazó la solicitud.')
    const message = /default assignee.*assignable|unassigned work items are turned off|user.*cannot be assigned|assignee.*not assignable/i.test(detail)
      ? 'Jira no permitió asignar la tarea a la cuenta configurada. Solicita al administrador del proyecto el permiso “Assignable user”.'
      : error.status === 401 ? 'Jira rechazó la autenticación. Revisa TOKEN_JIRA y JIRA_EMAIL.'
        : error.status === 403 ? 'La cuenta de Jira no tiene acceso suficiente para validar el proyecto, crear tareas, comentar o adjuntar evidencias.'
          : error.status === 400 ? 'Jira rechazó los datos de la tarea: ' + detail.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 700)
            : error.status === 404 ? `Jira no encontró el recurso solicitado para el proyecto ${projectKey}. Verifica la URL del laboratorio y los permisos de la cuenta.`
              : 'Jira no pudo completar el envío: ' + detail.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 700)
    await jiraCaseStatus(caseId, 'failed', { ...(remoteIssue || {}), url: issueUrl }, message).catch(() => {})
    res.status(502).json({ error: 'No se completó el envío a Jira. ' + message })
  }
})

app.post('/api/functional-labs', edit, async (req, res) => {
  const { project, cycle, allureUrl, jiraProjectUrl, teamId } = req.body ?? {}
  const id = randomUUID()
  const lab = [id, matrixText(project, 'Proyecto', 120, true), matrixText(cycle, 'Laboratorio', 120, true),
    externalLink(allureUrl, 'la URL de Allure')]
  const jira = externalLink(jiraProjectUrl, 'la URL del proyecto en Jira')
  await matrixChange(async db => {
    const projectId = await accessibleProjectId(db, req, lab[1], teamId)
    await db.execute('INSERT INTO qa_functional_labs (id,project,cycle,allure_url,project_id) VALUES (?,?,?,?,?)', [...lab, projectId])
    await db.execute('UPDATE qa_executions SET lab_id=? WHERE project_id=? AND cycle=? AND lab_id IS NULL',
      [id, projectId, lab[2]])
    if (jira) await saveJiraLink(db, 'lab', id, jira)
    await audit(db, req.user.id, 'functional.lab.create', id)
  }, 'Ya existe un laboratorio con ese nombre en el proyecto.')
  res.status(201).json({ id })
})

app.put('/api/functional-labs/:id/allure', edit, labAccess, async (req, res) => {
  const url = externalLink(req.body?.allureUrl, 'la URL de Allure')
  await transaction(async db => {
    const lab = await functionalLab(req.params.id, db)
    await db.execute('UPDATE qa_functional_labs SET allure_url=? WHERE id=?', [url, lab.id])
    await audit(db, req.user.id, 'functional.lab.allure', lab.id)
  })
  res.json({ id: req.params.id })
})

app.put('/api/functional-labs/:id', edit, labAccess, async (req, res) => {
  const { project, cycle, allureUrl, jiraProjectUrl } = req.body ?? {}
  const nextCycle = matrixText(cycle, 'Laboratorio', 120, true)
  const url = allureUrl === undefined ? undefined : externalLink(allureUrl, 'la URL de Allure')
  const jira = externalLink(jiraProjectUrl, 'la URL del proyecto en Jira')
  await matrixChange(async db => {
    const lab = await functionalLab(req.params.id, db)
    if (project !== undefined && project !== lab.project) {
      fail(409, 'El proyecto cambió o corresponde a otro laboratorio. Actualiza la página.')
    }
    await db.execute('UPDATE qa_functional_labs SET cycle=?,allure_url=? WHERE id=?', [nextCycle, url ?? lab.allureUrl, lab.id])
    if (nextCycle !== lab.cycle) {
      try {
        await db.execute('UPDATE qa_executions SET cycle=? WHERE lab_id=?', [nextCycle, lab.id])
      } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') fail(409, 'Ese nombre coincide con una ejecución existente en el proyecto.')
        throw error
      }
      await db.execute(`UPDATE qa_evidence e JOIN qa_executions x ON x.id=e.execution_id
        SET e.cycle=?,e.revision=e.revision+1 WHERE x.lab_id=?`, [nextCycle, lab.id])
    }
    if (jiraProjectUrl !== undefined) await saveJiraLink(db, 'lab', lab.id, jira)
    await audit(db, req.user.id, 'functional.lab.update', lab.id)
  }, 'Ya existe un laboratorio con ese nombre en el proyecto.')
  res.json({ id: req.params.id })
})

app.put('/api/projects/:id', edit, async (req, res) => {
  const { id } = req.params
  if (!uuid(id)) fail(404, 'Proyecto no encontrado.')
  const name = matrixText(req.body?.name, 'Proyecto', 120, true)
  await matrixChange(async db => {
    const project = await lockProject(db, id)
    if (!project) fail(404, 'Proyecto no encontrado.')
    await requireProjectAccess(req, id, db)
    if (project.name === name) return
    await db.execute('UPDATE qa_projects SET name=? WHERE id=?', [name, id])
    await db.execute('UPDATE qa_functional_labs SET project=? WHERE project_id=?', [name, id])
    await db.execute('UPDATE qa_test_records SET project=? WHERE project_id=?', [name, id])
    await db.execute(`UPDATE qa_evidence e JOIN qa_executions x ON x.id=e.execution_id
      SET e.project=?,e.revision=e.revision+1 WHERE x.project_id=?`, [name, id])
    await audit(db, req.user.id, 'project.rename', id)
  }, 'Ya existe un proyecto con ese nombre.')
  res.json({ id, name })
})

app.delete('/api/functional-labs/:id', edit, labAccess, async (req, res) => {
  await transaction(async db => {
    const lab = await functionalLab(req.params.id, db)
    await db.execute('DELETE FROM qa_functional_cases WHERE lab_id=?', [lab.id])
    await db.execute('DELETE FROM qa_functional_labs WHERE id=?', [lab.id])
    await audit(db, req.user.id, 'functional.lab.delete', lab.id)
  })
  res.status(204).end()
})

app.post('/api/functional-labs/:id/cases', edit, labAccess, async (req, res) => {
  const { caseId, variant = '', name, steps = '', expected = '', businessFunction = '', emailTemplate = '', channel = '' } = req.body ?? {}
  const id = randomUUID()
  const values = [matrixText(caseId, 'ID de caso', 120, true), matrixText(variant, 'Variante'),
    matrixText(name, 'Nombre', 120, true), matrixText(steps, 'Pasos', 4000), matrixText(expected, 'Resultado esperado', 4000),
    matrixText(businessFunction, 'Función de negocio', 160), matrixText(emailTemplate, 'Template de correo', 160),
    matrixText(channel, 'Canal', 120)]
  await matrixChange(async db => {
    const lab = await functionalLab(req.params.id, db)
    await db.execute(`INSERT INTO qa_functional_cases
      (id,lab_id,case_id,variant,name,steps,expected,business_function,email_template,channel) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [id, lab.id, ...values])
    await associateCase(db, lab, id, values[0], values[1])
    await audit(db, req.user.id, 'functional.case.create', id)
  }, 'Ese caso y variante ya existen en el laboratorio.')
  res.status(201).json({ id })
})

app.put('/api/functional-labs/:id/cases/:case', edit, labAccess, async (req, res) => {
  const id = req.params.case
  if (!uuid(id)) fail(404, 'Caso no encontrado.')
  const { caseId, variant, name, steps = '', expected = '', businessFunction, emailTemplate, channel } = req.body ?? {}
  const values = [matrixText(name, 'Nombre', 120, true), matrixText(steps, 'Pasos', 4000),
    matrixText(expected, 'Resultado esperado', 4000)]
  await matrixChange(async db => {
    const lab = await functionalLab(req.params.id, db)
    const [[item]] = await db.execute(`SELECT case_id AS caseId,variant,business_function AS businessFunction,
      email_template AS emailTemplate,channel FROM qa_functional_cases WHERE id=? AND lab_id=? FOR UPDATE`, [id, lab.id])
    if (!item) fail(404, 'Caso no encontrado.')
    const nextCase = caseId === undefined ? item.caseId : matrixText(caseId, 'ID de caso', 120, true)
    const nextVariant = variant === undefined ? item.variant : matrixText(variant, 'Variante')
    const nextBusinessFunction = businessFunction === undefined ? item.businessFunction : matrixText(businessFunction, 'Función de negocio', 160)
    const nextEmailTemplate = emailTemplate === undefined ? item.emailTemplate : matrixText(emailTemplate, 'Template de correo', 160)
    const nextChannel = channel === undefined ? item.channel : matrixText(channel, 'Canal', 120)
    if (nextCase !== item.caseId && await hasMatrixEvidence(db, id)) {
      fail(409, 'El ID de caso identifica las evidencias vinculadas y no se puede cambiar mientras tenga evidencias.')
    }
    if (nextCase === item.caseId && nextVariant !== item.variant) {
      await changeMatrixCaseEvidenceVariant(db, id, nextVariant)
    }
    await db.execute(`UPDATE qa_functional_cases SET name=?,steps=?,expected=?,case_id=?,variant=?,
      business_function=?,email_template=?,channel=? WHERE id=? AND lab_id=?`,
    [...values, nextCase, nextVariant, nextBusinessFunction, nextEmailTemplate, nextChannel, id, lab.id])
    if (nextVariant !== item.variant) await db.execute('DELETE FROM qa_case_jira_evidence_sync WHERE case_id=?', [id])
    await associateCase(db, lab, id, nextCase, nextVariant)
    await audit(db, req.user.id, 'functional.case.update', id)
  }, 'Ese caso y variante ya existen en el laboratorio.')
  res.json({ id })
})

app.delete('/api/functional-labs/:id/cases/:case', edit, labAccess, async (req, res) => {
  const id = req.params.case
  if (!uuid(id)) fail(404, 'Caso no encontrado.')
  await transaction(async db => {
    const lab = await functionalLab(req.params.id, db)
    const [result] = await db.execute('DELETE FROM qa_functional_cases WHERE id=? AND lab_id=?', [id, lab.id])
    if (!result.affectedRows) fail(404, 'Caso no encontrado.')
    await audit(db, req.user.id, 'functional.case.delete', id)
  })
  res.status(204).end()
})

async function prepareBatch(files, adjustments = new Map()) {
  if (!files?.length) fail(400, 'Selecciona las imágenes de evidencia.')
  const images = []
  for (const [index, { buffer }] of files.entries()) {
    const image = await prepare(buffer)
    const adjusted = adjustments.get(index)
    if (adjusted) image.jpeg = (await prepare(adjusted)).jpeg
    images.push({ id: randomUUID(), buffer, ...image })
  }
  return images
}

async function insertBatch(db, userId, item, images, matrixCaseId, documents = []) {
  for (const [index, image] of images.entries()) {
    const suffix = images.length > 1 ? ' (' + (index + 1) + '/' + images.length + ')' : ''
    const name = item.name.slice(0, 120 - suffix.length) + suffix
    await insertEvidence(db, image.id, userId, { ...item, ...documents[index], name }, image.buffer, image.jpeg, image.mime, matrixCaseId)
    await audit(db, userId, 'evidence.create.image', image.id)
  }
  await notify(db, userId, 'Imágenes guardadas: ' + images.length + ' · ' + item.status)
  return images.map(image => image.id)
}

app.post('/api/functional-labs/:id/cases/:case/evidences', edit, labAccess, matrixImages, async (req, res) => {
  const caseKey = req.params.case
  if (!uuid(caseKey)) fail(404, 'Caso no encontrado.')
  const body = readEvidenceData(req)
  const images = await prepareBatch(req.files)
  let transitions = []
  await transaction(async db => {
    const lab = await functionalLab(req.params.id, db)
    const [[candidate]] = await db.execute('SELECT case_id AS caseId,variant FROM qa_functional_cases WHERE id=? AND lab_id=? FOR UPDATE',
      [caseKey, lab.id])
    if (!candidate) fail(404, 'Caso no encontrado.')
    const previous = await lockCaseOutcomes(db, [caseKey])
    const item = normalize({ ...body, ...candidate, project: lab.project, cycle: lab.cycle, masks: [] })
    await insertBatch(db, req.user.id, item, images, caseKey)
    transitions = await changedCompletedCases(db, previous)
  })
  await sendCaseOutcomePushes(transitions)
  res.status(201).json({ ids: images.map(image => image.id) })
})

app.post('/api/mobile/evidences', mobileImages, async (req, res) => {
  const body = readEvidenceData(req)
  const captureId = body?.captureId
  if (typeof captureId !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(captureId)) {
    fail(400, 'Identificador de captura inválido.')
  }
  const item = normalize({ ...body, result: 'Pendiente', status: 'Pendiente', masks: [] })
  const files = req.files?.images
  if (!files?.length) fail(400, 'Selecciona las imágenes de evidencia.')
  const documentKeys = ['type', ...templateFields]
  const inputDocuments = body.documents ?? []
  if (!Array.isArray(inputDocuments) || (inputDocuments.length && inputDocuments.length !== files.length)
    || inputDocuments.some(document => !document || typeof document !== 'object' || Array.isArray(document)
      || Object.keys(document).some(key => !documentKeys.includes(key)))) fail(400, 'Revisa los datos de cada documento.')
  const documents = inputDocuments.map(document => {
    const validated = normalize({ ...item, ...document })
    return Object.fromEntries(documentKeys.filter(key => Object.hasOwn(document, key)).map(key => [key, validated[key]]))
  })
  const adjustments = new Map()
  for (const { buffer, originalname } of req.files.adjusted ?? []) {
    const match = /^([1-5])\.jpg$/.exec(originalname)
    const index = match ? Number(match[1]) - 1 : -1
    if (index < 0 || index >= files.length || adjustments.has(index)) fail(400, 'La foto ajustada no corresponde a una imagen original.')
    adjustments.set(index, buffer)
  }
  const fingerprint = hash(JSON.stringify([item, files.map(file => hash(file.buffer)),
    ...(body.matrixCaseId ? [body.matrixCaseId] : []),
    ...(adjustments.size ? [files.map((_, index) => adjustments.has(index) ? hash(adjustments.get(index)) : null)] : []),
    ...(documents.some(document => Object.keys(document).length) ? [{ documents }] : [])]))
  const userId = req.user.id
  const [[existing]] = await pool.execute('SELECT fingerprint,evidence_ids FROM qa_mobile_captures WHERE user_id=? AND capture_id=?',
    [userId, captureId])
  if (existing) {
    if (existing.fingerprint !== fingerprint) fail(409, 'La captura ya se registró con datos distintos.')
    const ids = readDatabaseJson(existing.evidence_ids)
    for (const id of ids) await requireEvidenceAccess(req, id)
    res.json({ ids })
    return
  }
  const images = await prepareBatch(files, adjustments)
  const saved = await transaction(async db => {
    await db.execute(`INSERT INTO qa_mobile_captures (user_id,capture_id,fingerprint) VALUES (?,?,?)
      ON DUPLICATE KEY UPDATE fingerprint=fingerprint`, [userId, captureId, fingerprint])
    const [[receipt]] = await db.execute(`SELECT fingerprint,evidence_ids FROM qa_mobile_captures
      WHERE user_id=? AND capture_id=? FOR UPDATE`, [userId, captureId])
    if (receipt.fingerprint !== fingerprint) fail(409, 'La captura ya se registró con datos distintos.')
    if (receipt.evidence_ids) {
      const ids = readDatabaseJson(receipt.evidence_ids)
      for (const id of ids) await requireEvidenceAccess(req, id, db)
      return { ids, created: false }
    }
    let matrixCaseId = body.matrixCaseId
    if (matrixCaseId == null) {
      const [[matrixCase]] = await db.execute(`SELECT c.id FROM qa_functional_labs l
        JOIN qa_functional_cases c ON c.lab_id=l.id WHERE l.project=? AND l.cycle=? AND c.case_id=? AND c.variant=?`,
      [item.project, item.cycle, item.caseId, item.variant])
      if (!matrixCase) fail(400, 'Selecciona un proyecto, laboratorio y caso existentes en la matriz.')
      matrixCaseId = matrixCase.id
    }
    const [[project]] = await db.execute(`SELECT l.project_id AS projectId FROM qa_functional_cases c
      JOIN qa_functional_labs l ON l.id=c.lab_id WHERE c.id=?`, [matrixCaseId])
    if (!project) fail(400, 'Selecciona un caso existente en la matriz.')
    await requireProjectAccess(req, project.projectId, db)
    const ids = await insertBatch(db, userId, item, images, matrixCaseId, documents)
    await db.execute('UPDATE qa_mobile_captures SET evidence_ids=? WHERE user_id=? AND capture_id=?',
      [JSON.stringify(ids), userId, captureId])
    return { ids, created: true }
  })
  res.status(saved.created ? 201 : 200).json({ ids: saved.ids })
})

const testSections = {
  'non-functional': ['No funcional'],
  security: ['Inspección de código', 'Detección de secretos', 'Pentest', 'Análisis de dependencias']
}
const nonFunctionalResults = ['Pendiente', 'Ejecutado', 'Fallado']

function recordCategories(section) {
  if (!Object.hasOwn(testSections, section)) fail(404, 'Sección de pruebas no encontrada.')
  return testSections[section]
}

function sealTestReport(file, id) {
  if (!file) return null
  if (!/\.html?$/i.test(file.originalname) || !file.size || file.buffer.includes(0)) {
    fail(400, 'Adjunta un archivo HTML válido.')
  }
  return seal(file.buffer, id + ':test-report')
}

app.get('/api/test-records/:section', async (req, res) => {
  const { section } = req.params
  const categories = recordCategories(section)
  const access = projectScope(req.user, 'project_id')
  const [[count]] = await pool.execute(`SELECT COUNT(*) AS total FROM qa_test_records
    WHERE section=? AND ${access.sql}`, [section, ...access.params])
  const total = Number(count.total)
  const paging = pagination(req, total)
  const [items] = await pool.execute(`SELECT id,project,project_id AS projectId,name,category,result,created,
    (report IS NOT NULL) AS hasReport${section === 'non-functional' ? ',tool' : ''}
    FROM qa_test_records WHERE section=? AND ${access.sql} ORDER BY created DESC,id DESC LIMIT ? OFFSET ?`,
  [section, ...access.params, paging.pageSize, paging.offset])
  res.json({ categories, items, total, page: paging.page, pageSize: paging.pageSize })
})

app.post('/api/test-records/:section', edit, htmlReport, async (req, res) => {
  const { section } = req.params
  const categories = recordCategories(section)
  let data
  try { data = JSON.parse(req.body?.data) } catch { fail(400, 'Faltan los datos de la prueba.') }
  const { name, project, category, result, tool, observations, teamId } = data ?? {}
  const nonFunctional = section === 'non-functional'
  if (!categories.includes(category) || (!nonFunctional && !results.includes(result))) fail(400, 'Revisa el tipo y el resultado de la prueba.')
  if (nonFunctional && ((result !== undefined && result !== 'Pendiente') || (tool !== undefined && tool !== 'k6'))) {
    fail(400, 'La prueba no funcional comienza como Pendiente y usa k6.')
  }
  const id = randomUUID()
  const projectName = matrixText(project, 'Proyecto', 120, true)
  const testName = matrixText(name, 'Nombre', 120, true)
  const notes = nonFunctional ? matrixText(observations ?? '', 'Observaciones', 4000) : ''
  const report = sealTestReport(req.file, id)
  await transaction(async db => {
    const projectId = await accessibleProjectId(db, req, projectName, teamId, { allowCreate: nonFunctional })
    if (nonFunctional) {
      const [[existing]] = await db.execute(`SELECT id FROM qa_test_records
        WHERE section='non-functional' AND project_id=? AND name=? LIMIT 1 FOR UPDATE`, [projectId, testName])
      if (existing) fail(409, 'Ya existe una prueba no funcional con ese nombre en el proyecto.')
    }
    await db.execute(`INSERT INTO qa_test_records (id,owner,section,project,name,category,result,report,project_id,tool,observations)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [id, req.user.id, section, projectName, testName, category,
      nonFunctional ? 'Pendiente' : result, report, projectId, nonFunctional ? 'k6' : null,
      notes ? seal(notes, id + ':test-observations') : null])
    await audit(db, req.user.id, 'test.record.create', id)
  })
  res.status(201).json({ id })
})

app.get('/api/test-records/non-functional/:id', async (req, res) => {
  const { id } = req.params
  if (!uuid(id)) fail(404, 'Prueba no funcional no encontrada.')
  await requireTestRecordAccess(req, id)
  const access = projectScope(req.user, 'project_id')
  const [[record]] = await pool.execute(`SELECT id,name,project,tool,result,observations,created,(report IS NOT NULL) AS hasReport
    FROM qa_test_records WHERE section='non-functional' AND id=? AND ${access.sql}`, [id, ...access.params])
  if (!record) fail(404, 'Prueba no funcional no encontrada.')
  res.json({ ...record, observations: record.observations ? open(record.observations, id + ':test-observations').toString('utf8') : '' })
})

app.patch('/api/test-records/non-functional/:id', edit, htmlReport, async (req, res) => {
  const { id } = req.params
  if (!uuid(id)) fail(404, 'Prueba no funcional no encontrada.')
  let data = req.body
  if (req.is('multipart/form-data')) {
    try { data = JSON.parse(req.body?.data ?? '{}') } catch { fail(400, 'Revisa los datos de la prueba.') }
  }
  const { result, observations } = data ?? {}
  if (result !== undefined && !nonFunctionalResults.includes(result)) fail(400, 'Selecciona un estado válido.')
  const notes = observations === undefined ? undefined : matrixText(observations, 'Observaciones', 4000)
  const report = sealTestReport(req.file, id)
  if (result === undefined && notes === undefined && !report) fail(400, 'Indica un estado, observaciones o un reporte.')
  await transaction(async db => {
    await requireTestRecordAccess(req, id, db)
    const access = projectScope(req.user, 'project_id')
    const [[record]] = await db.execute(`SELECT result,observations,(report IS NOT NULL) AS hasReport FROM qa_test_records
      WHERE section='non-functional' AND id=? AND ${access.sql} FOR UPDATE`, [id, ...access.params])
    if (!record) fail(404, 'Prueba no funcional no encontrada.')
    if (result && result !== record.result && record.result !== 'Pendiente') fail(409, 'Esta prueba ya tiene un resultado final.')
    if (report && record.hasReport) fail(409, 'Esta prueba ya tiene un reporte HTML original.')
    await db.execute('UPDATE qa_test_records SET result=?,observations=?,report=COALESCE(?,report) WHERE id=?',
      [result ?? record.result, notes === undefined ? record.observations : notes ? seal(notes, id + ':test-observations') : null, report, id])
    await audit(db, req.user.id, 'test.record.update', id)
  })
  res.sendStatus(204)
})

app.get('/api/test-records/:section/:id/report', async (req, res) => {
  const { section, id } = req.params
  recordCategories(section)
  if (!uuid(id)) fail(404, 'Reporte HTML no encontrado.')
  await requireTestRecordAccess(req, id)
  const access = projectScope(req.user, 'project_id')
  const [[row]] = await pool.execute(`SELECT report FROM qa_test_records WHERE section=? AND id=? AND ${access.sql}`,
    [section, id, ...access.params])
  if (!row?.report) fail(404, 'Reporte HTML no encontrado.')
  const originalBytes = open(row.report, id + ':test-report')
  if (req.query.view === 'download') {
    if (section !== 'non-functional') fail(404, 'Descarga no disponible.')
    if (req.method !== 'HEAD') await audit(pool, req.user.id, 'test.record.report.download', id)
    res.attachment('reporte-original.html').type('application/octet-stream').send(originalBytes)
    return
  }
  const source = originalBytes.toString('utf8')
  if (req.query.view === 'original') {
    const original = renderOriginalK6Report(source)
    if (!original) fail(404, 'La vista original de k6 no está disponible para este archivo.')
    if (req.method === 'HEAD') return res.status(204).end()
    await audit(pool, req.user.id, 'test.record.report.original', id)
    res.set('Content-Security-Policy', k6OriginalPolicy).type('html').send(original)
    return
  }
  const report = renderK6Report(source) || sanitizeHtml(source, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img', 'caption', 'details', 'summary'],
    allowedAttributes: { '*': ['title'], th: ['scope', 'colspan', 'rowspan'], td: ['colspan', 'rowspan'],
      img: ['src', 'alt', 'width', 'height'] },
    allowedSchemes: [],
    allowedSchemesByTag: { img: ['data'] },
    allowProtocolRelative: false,
    exclusiveFilter: frame => frame.tag === 'img' && !/^data:image\/(png|jpeg|webp|gif);base64,/i.test(frame.attribs.src ?? '')
  })
  await audit(pool, req.user.id, 'test.record.report.view', id)
  res.set('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'; form-action 'none'; base-uri 'none'")
  res.type('html').send(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
    <title>Reporte de prueba</title><style>
      body { font: 15px/1.5 system-ui, sans-serif; padding: 12px; margin: 0; overflow-wrap: anywhere; }
      table { border-collapse: collapse; } td, th { border: 1px solid #cdd8d0; padding: .4rem .6rem; text-align: left; }
      img { max-width: 100%; height: auto; } pre { white-space: pre-wrap; }
      .k6-stats, .k6-charts { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); }
      .k6-stats div, .k6-chart { margin: 0; padding: 12px; border: 1px solid #dbe5df; border-radius: 8px; }
      .k6-stats strong { display: block; font-size: 1.45rem; } .k6-chart svg { display: block; width: 100%; }
      .k6-chart figcaption, .k6-axis { display: flex; flex-wrap: wrap; gap: 4px 12px; justify-content: space-between; }
      .k6-chart span { color: #4c6055; font-size: .85rem; }
    </style><body>${report || '<p>El reporte no contiene información estática para mostrar.</p>'}</body></html>`)
})

app.get('/api/evidences', async (req, res) => {
  const { clauses, params } = evidenceConditions(req.query)
  const access = projectScope(req.user, 'x.project_id')
  clauses.push(`execution_id IN (SELECT x.id FROM qa_executions x WHERE ${access.sql})`)
  params.push(...access.params)
  const pageSize = 24
  const requestedPage = Math.max(1, Math.min(10000, parseInt(req.query.page, 10) || 1))
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : ''
  const payloadFilterActive = payloadSearchFields.some(field => typeof req.query[field] === 'string' && req.query[field].trim())
  let rows
  let total
  let page
  if (query || payloadFilterActive) {
    const batchSize = 300
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : ''
    let cursor
    total = 0
    const requestedItems = []
    const lastPageItems = []
    do {
      const seekPrefix = clauses.length ? ' AND ' : ' WHERE '
      const seek = cursor ? cursor.created == null
        ? seekPrefix + '(created IS NULL AND id<?)'
        : seekPrefix + '(created<? OR (created=? AND id<?) OR created IS NULL)' : ''
      const seekParams = cursor ? cursor.created == null ? [cursor.id] : [cursor.created, cursor.created, cursor.id] : []
      const [candidates] = await pool.execute('SELECT ' + publicFields + ' FROM qa_evidence' + where + seek
        + ' ORDER BY created DESC,id DESC LIMIT ?', [...params, ...seekParams, batchSize])
      for (const row of candidates) {
        const item = unpack(row)
        if (!fuzzyMatch(item, query, req.query)) continue
        total++
        if (total > (requestedPage - 1) * pageSize && total <= requestedPage * pageSize) requestedItems.push(item)
        lastPageItems.push(item)
        if (lastPageItems.length > pageSize) lastPageItems.shift()
      }
      cursor = candidates.length ? candidates[candidates.length - 1] : undefined
      if (candidates.length < batchSize) break
    } while (cursor)
    page = Math.min(requestedPage, Math.ceil(total / pageSize) || 1)
    rows = page === requestedPage ? requestedItems : lastPageItems
  } else {
    const [countRows] = await pool.execute('SELECT COUNT(*) AS total FROM qa_evidence'
      + (clauses.length ? ' WHERE ' + clauses.join(' AND ') : ''), params)
    total = Number(countRows[0].total)
    page = Math.min(requestedPage, Math.ceil(total / pageSize) || 1)
    const [items] = await pool.execute('SELECT ' + publicFields + ' FROM qa_evidence'
      + (clauses.length ? ' WHERE ' + clauses.join(' AND ') : '')
      + ' ORDER BY created DESC,id DESC LIMIT ? OFFSET ?', [...params, pageSize, (page - 1) * pageSize])
    rows = items.map(unpack)
  }
  if (rows.length) {
    const ids = rows.map(row => row.id)
    const placeholders = ids.map(() => '?').join(',')
    const [attachments] = await pool.execute(`SELECT evidence_id AS evidenceId,file_name AS fileName,
      mime_type AS mimeType,OCTET_LENGTH(content)-28 AS size FROM qa_evidence_attachments WHERE evidence_id IN (${placeholders})`, ids)
    const byEvidence = new Map(attachments.map(item => [item.evidenceId, item]))
    rows = rows.map(item => ({ ...item, attachment: byEvidence.get(item.id) ?? null }))
  }
  await audit(pool, req.user.id, 'evidence.search')
  res.json({ total, page, pageSize, items: rows })
})

app.get('/api/evidences/:id', async (req, res) => {
  await requireEvidenceAccess(req, req.params.id)
  const row = await evidence(req.params.id)
  const [[image]] = await pool.execute(`SELECT original IS NOT NULL AS hasPrimaryImage, original IS NOT NULL OR EXISTS (
    SELECT 1 FROM qa_evidence_images WHERE evidence_id=qa_evidence.id) AS hasImage
    FROM qa_evidence WHERE id=?`, [row.id])
  const [[attachment]] = await pool.execute(`SELECT file_name AS fileName,mime_type AS mimeType,
    OCTET_LENGTH(content)-28 AS size FROM qa_evidence_attachments WHERE evidence_id=?`, [row.id])
  const [images] = await pool.execute(`SELECT id,position,mime,masks FROM qa_evidence_images
    WHERE evidence_id=? ORDER BY position`, [row.id])
  await audit(pool, req.user.id, 'evidence.view', row.id)
  res.json({ ...unpack(row), hasImage: Boolean(image.hasImage), hasPrimaryImage: Boolean(image.hasPrimaryImage), attachment: attachment ?? null,
    images: images.map(item => ({ ...item, masks: JSON.parse(open(item.masks, item.id + ':masks')) })) })
})

app.get('/api/evidences/:id/image/:version', async (req, res) => {
  const version = req.params.version
  if (!['original', 'adjusted'].includes(version)) fail(404, 'Imagen no encontrada.')
  await requireEvidenceAccess(req, req.params.id)
  const row = await evidence(req.params.id, 'id,mime,' + version)
  if (!row[version]) fail(404, 'Imagen no encontrada.')
  await audit(pool, req.user.id, 'evidence.image.' + version, row.id)
  res.type(version === 'original' ? row.mime : 'image/jpeg').send(open(row[version], row.id + ':' + version))
})

app.get('/api/evidences/:id/images/:imageId/:version', async (req, res) => {
  const { id, imageId, version } = req.params
  if (!uuid(imageId) || !['original', 'adjusted'].includes(version)) fail(404, 'Imagen no encontrada.')
  await requireEvidenceAccess(req, id)
  const [[row]] = await pool.execute(`SELECT id,mime,${version} AS content FROM qa_evidence_images
    WHERE id=? AND evidence_id=?`, [imageId, id])
  if (!row) fail(404, 'Imagen no encontrada.')
  await audit(pool, req.user.id, 'evidence.image.' + version, id)
  res.type(version === 'original' ? row.mime : 'image/jpeg').send(open(row.content, imageId + ':' + version))
})

app.delete('/api/evidences/:id/image', edit, async (req, res) => {
  const { id } = req.params
  if (!uuid(id)) fail(404, 'Imagen no encontrada.')
  const revision = await transaction(async db => {
    await requireEvidenceAccess(req, id, db)
    const [[row]] = await db.execute('SELECT original,payload,revision FROM qa_evidence WHERE id=? FOR UPDATE', [id])
    if (!row?.original) fail(404, 'Imagen no encontrada.')
    const payload = JSON.parse(open(row.payload, id + ':payload'))
    payload.masks = []
    const nextRevision = Number(row.revision) + 1
    await db.execute('UPDATE qa_evidence SET original=NULL,adjusted=NULL,mime=NULL,payload=?,revision=? WHERE id=?',
      [seal(JSON.stringify(payload), id + ':payload'), nextRevision, id])
    await audit(db, req.user.id, 'evidence.image.delete', id)
    await notify(db, req.user.id, 'Foto eliminada de la evidencia')
    return nextRevision
  })
  res.json({ revision })
})

app.delete('/api/evidences/:id/images/:imageId', edit, async (req, res) => {
  const { id, imageId } = req.params
  if (!uuid(id) || !uuid(imageId)) fail(404, 'Imagen no encontrada.')
  const revision = await transaction(async db => {
    await requireEvidenceAccess(req, id, db)
    const [[evidenceRow]] = await db.execute('SELECT revision FROM qa_evidence WHERE id=? FOR UPDATE', [id])
    if (!evidenceRow) fail(404, 'Evidencia no encontrada.')
    const [[row]] = await db.execute('SELECT position FROM qa_evidence_images WHERE id=? AND evidence_id=? FOR UPDATE',
      [imageId, id])
    if (!row) fail(404, 'Imagen no encontrada.')
    await db.execute('DELETE FROM qa_evidence_images WHERE id=? AND evidence_id=?', [imageId, id])
    await db.execute('UPDATE qa_evidence_images SET position=position+10 WHERE evidence_id=?', [id])
    const [remaining] = await db.execute('SELECT id FROM qa_evidence_images WHERE evidence_id=? ORDER BY position', [id])
    for (const [index, image] of remaining.entries()) {
      await db.execute('UPDATE qa_evidence_images SET position=? WHERE id=?', [index + 1, image.id])
    }
    const nextRevision = Number(evidenceRow.revision) + 1
    await db.execute('UPDATE qa_evidence SET revision=? WHERE id=?', [nextRevision, id])
    await audit(db, req.user.id, 'evidence.image.delete', id)
    await notify(db, req.user.id, 'Foto eliminada de la evidencia')
    return nextRevision
  })
  res.json({ revision })
})

app.get('/api/evidences/:id/attachment', async (req, res) => {
  const id = req.params.id
  if (!uuid(id)) fail(404, 'Adjunto no encontrado.')
  await requireEvidenceAccess(req, id)
  const [[row]] = await pool.execute('SELECT file_name AS fileName,content FROM qa_evidence_attachments WHERE evidence_id=?', [id])
  if (!row) fail(404, 'Adjunto no encontrado.')
  await audit(pool, req.user.id, 'evidence.attachment.download', id)
  res.set('X-Content-Type-Options', 'nosniff')
  res.attachment(row.fileName).type('application/octet-stream').send(open(row.content, id + ':attachment'))
})

app.post('/api/evidences', edit, pictures, async (req, res) => {
  const { item, original, adjusted, matrixCaseId } = readUpload(req)
  const attachment = req.files?.attachment?.[0]
  const extraImages = await prepareEvidenceImages(req.files?.extraImages)
  if (attachment) validateEvidenceAttachment(attachment)
  if (!original && !extraImages.length && !attachment) fail(400, 'Adjunta una imagen o un archivo PDF/Word.')
  const source = original ? await prepare(original) : undefined
  const image = adjusted ? await prepare(adjusted) : source
  const id = randomUUID()
  let transitions = []
  await transaction(async db => {
    if (matrixCaseId != null) {
      const [[project]] = await db.execute(`SELECT l.project_id AS projectId FROM qa_functional_cases c
        JOIN qa_functional_labs l ON l.id=c.lab_id WHERE c.id=?`, [matrixCaseId])
      if (!project) fail(404, 'Caso de matriz no encontrado.')
      await requireProjectAccess(req, project.projectId, db)
    } else await requireProjectNameAccess(req, item.project, db)
    const linkedCaseId = await findMatrixCase(db, item, matrixCaseId)
    const previous = await lockCaseOutcomes(db, [linkedCaseId])
    await insertEvidence(db, id, req.user.id, item, original, image?.jpeg, source?.mime, matrixCaseId)
    await saveEvidenceImages(db, id, extraImages)
    await saveEvidenceAttachment(db, id, attachment)
    await audit(db, req.user.id, 'evidence.create.' + (original && attachment ? 'image_file' : original ? 'image' : 'file'), id)
    await notify(db, req.user.id, 'Evidencia guardada · ' + item.status)
    transitions = await changedCompletedCases(db, previous)
  })
  await sendCaseOutcomePushes(transitions)
  res.status(201).json({ id })
})

function readEvidenceData(req) {
  try { return JSON.parse(req.body?.data) } catch { fail(400, 'Faltan los datos de la evidencia.') }
}

function readUpload(req) {
  const body = readEvidenceData(req)
  return { item: normalize(body), revision: body.revision, matrixCaseId: body.matrixCaseId, original: req.files?.original?.[0]?.buffer,
    adjusted: req.files?.adjusted?.[0]?.buffer, extraImages: req.files?.extraImages ?? [] }
}

function validateEvidenceAttachment(file) {
  if (!file) return undefined
  if (file.size > 10 * 1024 * 1024) fail(413, 'El adjunto no puede superar 10 MB.')
  const fileName = String(file.originalname ?? '').split(/[\\/]/).pop()
    .replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 255)
  const extension = fileName.toLowerCase().split('.').pop()
  const bytes = file.buffer
  const pdf = extension === 'pdf' && bytes.indexOf(Buffer.from('%PDF-')) >= 0
    && bytes.indexOf(Buffer.from('%PDF-')) < 1024
  const docx = extension === 'docx' && bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))
    && bytes.includes(Buffer.from('[Content_Types].xml')) && bytes.includes(Buffer.from('word/document.xml'))
    && bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) >= 0
    && !bytes.includes(Buffer.from('vbaProject.bin'))
    && !bytes.includes(Buffer.from('macroEnabled.main+xml'))
  if (!fileName || (!pdf && !docx)) fail(400, 'Adjunta un PDF o DOCX válido. Los documentos DOCM y DOC no están permitidos.')
  return { fileName, mimeType: pdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes }
}

async function saveEvidenceAttachment(db, evidenceId, file) {
  if (!file) return
  const attachment = validateEvidenceAttachment(file)
  await db.execute(`INSERT INTO qa_evidence_attachments (evidence_id,file_name,mime_type,content)
    VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE file_name=VALUES(file_name),mime_type=VALUES(mime_type),content=VALUES(content)`,
  [evidenceId, attachment.fileName, attachment.mimeType, seal(attachment.bytes, evidenceId + ':attachment')])
}

app.put('/api/evidences/:id', edit, pictures, async (req, res) => {
  const { id } = req.params
  const { item, revision, original, adjusted, matrixCaseId } = readUpload(req)
  const attachment = req.files?.attachment?.[0]
  const extraImages = await prepareEvidenceImages(req.files?.extraImages)
  if (attachment) validateEvidenceAttachment(attachment)
  if (original) fail(400, 'La imagen original se conserva al editar.')
  const alternatives = adjusted ? ',adjusted=?' : ''
  const image = adjusted ? await prepare(adjusted) : null
  if (!uuid(id) || !Number.isInteger(revision)) fail(400, 'Revisión de evidencia inválida.')
  let transitions = []
  await transaction(async db => {
    await requireEvidenceAccess(req, id, db)
    if (matrixCaseId != null) {
      const [[project]] = await db.execute(`SELECT l.project_id AS projectId FROM qa_functional_cases c
        JOIN qa_functional_labs l ON l.id=c.lab_id WHERE c.id=?`, [matrixCaseId])
      if (!project) fail(404, 'Caso de matriz no encontrado.')
      await requireProjectAccess(req, project.projectId, db)
    } else await requireProjectNameAccess(req, item.project, db)
    const execution = await evidenceExecution(db, item, matrixCaseId)
    const [[previous]] = await db.execute('SELECT execution_id FROM qa_evidence WHERE id=? AND revision=? FOR UPDATE', [id, revision])
    if (!previous) fail(409, 'La evidencia cambió. Vuelve a abrirla antes de editar.')
    const [[previousExecution]] = await db.execute('SELECT matrix_case_id AS matrixCaseId FROM qa_executions WHERE id=?', [previous.execution_id])
    const linkedCaseId = await findMatrixCase(db, execution.item, matrixCaseId)
    const previousOutcomes = await lockCaseOutcomes(db, [previousExecution?.matrixCaseId, linkedCaseId])
    const [[imageCount]] = await db.execute(`SELECT
      (SELECT COUNT(*) FROM qa_evidence_images WHERE evidence_id=?)
      + (SELECT original IS NOT NULL FROM qa_evidence WHERE id=?) AS total`, [id, id])
    if (Number(imageCount.total) + extraImages.length > 5) fail(400, 'Una evidencia puede tener hasta 5 imágenes en total.')
    const executionId = execution.id
    const args = [seal(JSON.stringify(execution.item), id + ':payload'), ...indexValues(execution.item)]
    if (image) args.push(seal(image.jpeg, id + ':adjusted'))
    await db.execute('UPDATE qa_evidence SET execution_id=?,payload=?,'
      + indexes.map(column => column + '=?').join(',') + alternatives
      + ',revision=revision+1 WHERE id=? AND revision=?', [executionId, ...args, id, revision])
    await refreshExecutionResult(db, executionId)
    if (previous.execution_id !== executionId) await refreshExecutionResult(db, previous.execution_id)
    await saveEvidenceImages(db, id, extraImages)
    if (extraImages.length) await db.execute('DELETE FROM qa_case_jira_evidence_sync WHERE evidence_id=?', [id])
    await saveEvidenceAttachment(db, id, attachment)
    if (attachment) await audit(db, req.user.id, 'evidence.attachment.upload', id)
    await audit(db, req.user.id, 'evidence.edit', id)
    await notify(db, req.user.id, 'Evidencia actualizada · ' + item.status)
    transitions = await changedCompletedCases(db, previousOutcomes)
  })
  await sendCaseOutcomePushes(transitions)
  res.json({ id })
})

app.delete('/api/evidences/:id', admin, async (req, res) => {
  const { id } = req.params
  let transitions = []
  await transaction(async db => {
    const [[previous]] = await db.execute('SELECT execution_id FROM qa_evidence WHERE id=? FOR UPDATE', [id])
    if (!previous) fail(404, 'Evidencia no encontrada.')
    const [[execution]] = await db.execute('SELECT matrix_case_id AS matrixCaseId FROM qa_executions WHERE id=?', [previous.execution_id])
    const previousOutcomes = await lockCaseOutcomes(db, [execution?.matrixCaseId])
    await db.execute('DELETE FROM qa_evidence WHERE id=?', [id])
    await refreshExecutionResult(db, previous.execution_id)
    await audit(db, req.user.id, 'evidence.delete', id)
    await notify(db, req.user.id, 'Evidencia eliminada')
    transitions = await changedCompletedCases(db, previousOutcomes)
  })
  await sendCaseOutcomePushes(transitions)
  res.sendStatus(204)
})

let activeReport = false
app.post('/api/reports', edit, async (req, res) => {
  const { format, group, privacy, filters, ids, name, summary = false } = req.body ?? {}
  if (!['xlsx', 'docx'].includes(format) || (summary !== true && summary !== false)
    || (!summary && (!['caseId', 'type', 'date'].includes(group) || !['masked', 'omit', 'adjusted'].includes(privacy)))
    || (ids !== undefined && (!Array.isArray(ids) || !ids.length || ids.length > 100 || !ids.every(uuid)))
    || typeof name !== 'string' || !name.trim() || name.length > 120) fail(400, 'Configuración de reporte inválida.')
  if (summary && (ids !== undefined || !filters || typeof filters !== 'object'
    || Array.isArray(filters) || !uuid(filters.projectId) || (filters.labId && !uuid(filters.labId)))) {
    fail(400, 'Selecciona un proyecto o laboratorio válido para el resumen.')
  }
  if (activeReport) fail(429, 'Hay un reporte en curso. Reintenta en unos segundos.')
  activeReport = true
  const id = randomUUID()
  try {
    let rows
    let projectIds = []
    let reportGroup = group
    let data
    if (summary) {
      const summaryArgs = [filters.projectId]
      const labClause = filters.labId ? ' AND l.id=?' : ''
      if (filters.labId) summaryArgs.push(filters.labId)
      rows = (await pool.execute(`${matrixCaseResults()}
        SELECT l.project,l.cycle,c.case_id AS caseId,c.variant,c.name,r.evidenceCount,r.outcome,s.url AS jiraTicketUrl
        FROM case_results r JOIN qa_functional_cases c ON c.id=r.id
        JOIN qa_functional_labs l ON l.id=c.lab_id
        LEFT JOIN qa_case_jira_sync s ON s.case_id=c.id
        WHERE l.project_id=?${labClause}
        ORDER BY FIELD(r.outcome,'Aprobado','Fallido','Bloqueado','Pendiente'),l.cycle,c.case_id,c.variant`, summaryArgs))[0]
      if (filters.labId && !rows.length) {
        const [[lab]] = await pool.execute('SELECT id FROM qa_functional_labs WHERE id=? AND project_id=?', [filters.labId, filters.projectId])
        if (!lab) fail(400, 'El laboratorio no pertenece al proyecto seleccionado.')
      }
      const [[project]] = await pool.execute('SELECT name FROM qa_projects WHERE id=?', [filters.projectId])
      const [[lab]] = filters.labId
        ? await pool.execute('SELECT cycle AS name FROM qa_functional_labs WHERE id=? AND project_id=?', [filters.labId, filters.projectId])
        : [[null]]
      if (!project || (filters.labId && !lab)) fail(400, 'Selecciona un proyecto o laboratorio válido para el resumen.')
      await requireProjectAccess(req, filters.projectId)
      data = await makeExecutionSummaryReport(rows, format, { project: project.name, lab: lab?.name })
      projectIds = [filters.projectId]
      reportGroup = 'status'
    } else {
      rows = await search(filters, ids, req)
      if (!rows.length) fail(400, 'No hay evidencias para exportar.')
      if (ids && rows.length !== new Set(ids).size) fail(409, 'Cambió la selección. Vuelve a seleccionar las evidencias.')
      if (rows.length > 100) fail(400, 'Acota la selección a un máximo de 100 evidencias por reporte.')
      const rowIds = rows.map(row => row.id)
      const [projectRows] = await pool.execute(`SELECT DISTINCT x.project_id AS projectId FROM qa_evidence e
        JOIN qa_executions x ON x.id=e.execution_id WHERE e.id IN (${rowIds.map(() => '?').join(',')})`, rowIds)
      projectIds = projectRows.map(row => row.projectId)
      data = await makeReport(rows, format, group, origin.origin, async item => {
        if (privacy === 'omit') return []
        const row = await evidence(item.id, 'id,adjusted,revision')
        if (row.revision !== item.revision) fail(409, 'Cambió una evidencia. Vuelve a generar el reporte.')
        const images = []
        if (row.adjusted && (privacy === 'adjusted' || item.masks.length)) {
          images.push(await exportImage(open(row.adjusted, row.id + ':adjusted'), item.masks))
        }
        const [extraImages] = await pool.execute(`SELECT id,adjusted,masks FROM qa_evidence_images
          WHERE evidence_id=? ORDER BY position`, [item.id])
        for (const image of extraImages) {
          const masks = JSON.parse(open(image.masks, image.id + ':masks'))
          if (privacy === 'adjusted' || masks.length) {
            images.push(await exportImage(open(image.adjusted, image.id + ':adjusted'), masks))
          }
        }
        return images
      })
    }
    if (data.length > 28 * 1024 * 1024) fail(413, 'El reporte es demasiado grande. Reduce la selección.')
    await transaction(async db => {
      await db.execute('INSERT INTO qa_reports (id,owner,name,format,group_by,items,content) VALUES (?,?,?,?,?,?,?)',
        [id, req.user.id, scrub(name.trim()), format, reportGroup, rows.length, seal(data, id + ':report')])
      for (const projectId of projectIds) await db.execute('INSERT INTO qa_report_projects (report_id,project_id) VALUES (?,?)', [id, projectId])
      await audit(db, req.user.id, 'report.create', id)
      await notify(db, req.user.id, 'Reporte ' + format.toUpperCase() + ' listo')
    })
    res.status(201).json({ id })
  } catch (error) {
    await audit(pool, req.user.id, 'report.failed', id)
    await notify(pool, req.user.id, 'El reporte no se pudo generar')
    throw error
  } finally {
    activeReport = false
  }
})

app.get('/api/reports', async (req, res) => {
  const { q, format, group, from, to } = req.query
  const access = reportAccess(req.user)
  const conditions = [access.sql]
  const args = [...access.params]
  if (typeof q === 'string' && q.trim()) { conditions.push('LOCATE(?,r.name)>0'); args.push(q.trim()) }
  if (['xlsx', 'docx'].includes(format)) { conditions.push('r.format=?'); args.push(format) }
  if (['caseId', 'type', 'date', 'status'].includes(group)) { conditions.push('r.group_by=?'); args.push(group) }
  if (dateOK(from)) { conditions.push('r.created>=?'); args.push(from + ' 00:00:00') }
  if (dateOK(to)) { conditions.push('r.created<DATE_ADD(?,INTERVAL 1 DAY)'); args.push(to) }
  const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : ''
  const [[count]] = await pool.execute('SELECT COUNT(*) AS total FROM qa_reports r' + where, args)
  const total = Number(count.total)
  const paging = pagination(req, total)
  const [rows] = await pool.execute('SELECT r.id,r.name,r.format,r.group_by,r.items,r.created FROM qa_reports r'
    + where + ' ORDER BY r.created DESC,r.id DESC LIMIT ? OFFSET ?', [...args, paging.pageSize, paging.offset])
  await audit(pool, req.user.id, 'report.search')
  setPaginationHeaders(res, paging, total)
  res.json(rows)
})

app.get('/api/reports/:id/file', async (req, res) => {
  await requireReportAccess(req, req.params.id)
  const [[row]] = await pool.execute('SELECT id,format,content FROM qa_reports WHERE id=?', [req.params.id])
  if (!row) fail(404, 'Reporte no encontrado.')
  await audit(pool, req.user.id, 'report.download', row.id)
  res.attachment('evidencias-' + row.id.slice(0, 8) + '.' + row.format).send(open(row.content, row.id + ':report'))
})

app.patch('/api/reports/:id', edit, async (req, res) => {
  const { id } = req.params
  const name = req.body?.name
  if (!uuid(id) || typeof name !== 'string' || !name.trim() || name.length > 120) {
    fail(400, 'Ingresa un nombre de reporte válido.')
  }
  await transaction(async db => {
    await requireReportAccess(req, id, db)
    const [updated] = await db.execute('UPDATE qa_reports SET name=? WHERE id=?', [scrub(name.trim()), id])
    if (!updated.affectedRows) fail(404, 'Reporte no encontrado.')
    await audit(db, req.user.id, 'report.edit', id)
    await notify(db, req.user.id, 'Nombre del reporte actualizado')
  })
  res.sendStatus(204)
})

app.delete('/api/reports/:id', admin, async (req, res) => {
  const { id } = req.params
  await transaction(async db => {
    const [deleted] = await db.execute('DELETE FROM qa_reports WHERE id=?', [id])
    if (!deleted.affectedRows) fail(404, 'Reporte no encontrado.')
    await audit(db, req.user.id, 'report.delete', id)
    await notify(db, req.user.id, 'Reporte eliminado')
  })
  res.sendStatus(204)
})

app.get('/api/notifications', async (req, res) => {
  const [items] = await pool.execute(
    'SELECT id,message,seen,created FROM qa_notifications WHERE user_id=? ORDER BY id DESC LIMIT 30', [req.user.id])
  const [[{ unread }]] = await pool.execute(
    'SELECT COUNT(*) AS unread FROM qa_notifications WHERE user_id=? AND seen=FALSE', [req.user.id])
  const onlineCount = req.user.role === 'admin' ? onlineUserCount() : undefined
  res.json({ items, unread, onlineCount })
})

app.post('/api/notifications/read', async (req, res) => {
  await transaction(async db => {
    await db.execute('UPDATE qa_notifications SET seen=TRUE WHERE user_id=? AND seen=FALSE', [req.user.id])
    await audit(db, req.user.id, 'notifications.read')
  })
  res.sendStatus(204)
})

app.get('/api/audit', admin, async (req, res) => {
  const [[count]] = await pool.query('SELECT COUNT(*) AS total FROM qa_audit')
  const total = Number(count.total)
  const paging = pagination(req, total)
  const [rows] = await pool.execute(`SELECT a.id,u.email,
    CASE WHEN a.action='evidence.create' THEN CASE
      WHEN e.original IS NOT NULL AND ea.evidence_id IS NOT NULL THEN 'evidence.create.image_file'
      WHEN e.original IS NOT NULL THEN 'evidence.create.image'
      WHEN ea.evidence_id IS NOT NULL THEN 'evidence.create.file'
      ELSE a.action END ELSE a.action END AS action,
    a.entity,a.created,a.source FROM qa_audit a LEFT JOIN qa_users u ON a.user_id=u.id
    LEFT JOIN qa_evidence e ON a.action='evidence.create' AND e.id=a.entity
    LEFT JOIN qa_evidence_attachments ea ON ea.evidence_id=e.id
    ORDER BY a.id DESC LIMIT ? OFFSET ?`,
    [paging.pageSize, paging.offset])
  if (!databaseMetricsCache || Date.now() - databaseMetricsCache.updatedAt > 60_000) {
    const [tables] = await pool.query(`SELECT TABLE_NAME AS name, TABLE_ROWS AS rowCount,
      DATA_LENGTH AS dataBytes, INDEX_LENGTH AS indexBytes,
      DATA_LENGTH + INDEX_LENGTH AS totalBytes FROM information_schema.TABLES
      WHERE TABLE_SCHEMA=DATABASE() ORDER BY totalBytes DESC`)
    const metricsTables = tables.map(table => ({ ...table,
      rowCount: Number(table.rowCount || 0), dataBytes: Number(table.dataBytes || 0),
      indexBytes: Number(table.indexBytes || 0), totalBytes: Number(table.totalBytes || 0) }))
    databaseMetricsCache = {
      updatedAt: Date.now(),
      totalBytes: metricsTables.reduce((sum, table) => sum + table.totalBytes, 0),
      tables: metricsTables
    }
  }
  await audit(pool, req.user.id, 'audit.view')
  setPaginationHeaders(res, paging, total)
  res.json({ items: rows, total, page: paging.page, pageSize: paging.pageSize,
    metrics: { totalBytes: databaseMetricsCache.totalBytes, tables: databaseMetricsCache.tables,
      liveLogsEnabled: runtimeLoggingEnabled } })
})

app.get('/api/teams', async (req, res) => {
  const args = req.user.role === 'admin' ? [] : [req.user.id]
  const membershipWhere = req.user.role === 'admin' ? '' : ' WHERE ut.user_id=?'
  const [teams] = await pool.execute(`SELECT DISTINCT t.id,t.name FROM qa_teams t
    ${req.user.role === 'admin' ? '' : 'JOIN qa_user_teams ut ON ut.team_id=t.id' + membershipWhere}
    ORDER BY t.name`, args)
  if (req.user.role !== 'admin') {
    res.json(teams)
    return
  }
  const [members] = await pool.query(`SELECT u.id,u.email,ut.team_id AS teamId
    FROM qa_user_teams ut JOIN qa_users u ON u.id=ut.user_id ORDER BY u.email`)
  const usersByTeam = new Map(teams.map(team => [team.id, []]))
  for (const member of members) usersByTeam.get(member.teamId)?.push({ id: member.id, email: member.email })
  res.json(teams.map(team => ({ ...team, users: usersByTeam.get(team.id) })))
})

app.post('/api/teams', admin, async (req, res) => {
  const name = matrixText(req.body?.name, 'Equipo', 120, true)
  const id = randomUUID()
  try {
    await transaction(async db => {
      await db.execute('INSERT INTO qa_teams (id,name) VALUES (?,?)', [id, name])
      await audit(db, req.user.id, 'team.create', id)
    })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') fail(409, 'Ya existe un equipo con ese nombre.')
    throw error
  }
  res.status(201).json({ id, name })
})

app.delete('/api/teams/:id', admin, async (req, res) => {
  fail(409, 'Los equipos no se pueden eliminar.')
})

app.put('/api/users/:id/teams', admin, async (req, res) => {
  const { id } = req.params
  const teamIds = req.body?.teamIds
  if (!uuid(id) || !Array.isArray(teamIds) || teamIds.length > 100
    || teamIds.some(teamId => !uuid(teamId)) || new Set(teamIds).size !== teamIds.length) {
    fail(400, 'Revisa los equipos asignados al usuario.')
  }
  await transaction(async db => {
    const [[account]] = await db.execute('SELECT id FROM qa_users WHERE id=? FOR UPDATE', [id])
    if (!account) fail(404, 'Usuario no encontrado.')
    if (teamIds.length) {
      const [[count]] = await db.execute('SELECT COUNT(*) AS total FROM qa_teams WHERE id IN ('
        + teamIds.map(() => '?').join(',') + ')', teamIds)
      if (Number(count.total) !== teamIds.length) fail(400, 'Uno de los equipos ya no existe.')
    }
    await db.execute('DELETE FROM qa_user_teams WHERE user_id=?', [id])
    for (const teamId of teamIds) await db.execute('INSERT INTO qa_user_teams (user_id,team_id) VALUES (?,?)', [id, teamId])
    await audit(db, req.user.id, 'user.teams.update', id)
  })
  res.sendStatus(204)
})

app.get('/api/users/presence', admin, (_req, res) => {
  res.json({ onlineIds: [...onlineUserIds()] })
})

app.get('/api/users', admin, async (req, res) => {
  const [[count]] = await pool.query('SELECT COUNT(*) AS total FROM qa_users')
  const total = Number(count.total)
  const paging = pagination(req, total)
  const [rows] = await pool.execute('SELECT id,email,role,enabled FROM qa_users ORDER BY email LIMIT ? OFFSET ?',
    [paging.pageSize, paging.offset])
  const teamIdsByUser = new Map(rows.map(row => [row.id, []]))
  if (rows.length) {
    const ids = rows.map(row => row.id)
    const [memberships] = await pool.execute(`SELECT user_id AS userId,team_id AS teamId FROM qa_user_teams
      WHERE user_id IN (${ids.map(() => '?').join(',')})`, ids)
    for (const membership of memberships) teamIdsByUser.get(membership.userId)?.push(membership.teamId)
  }
  const online = onlineUserIds()
  await audit(pool, req.user.id, 'user.list')
  setPaginationHeaders(res, paging, total)
  res.json(rows.map(row => ({ ...row, teamIds: teamIdsByUser.get(row.id), online: online.has(row.id) })))
})

function checkAccount(email, password, role) {
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || typeof password !== 'string' || password.length < 12 || password.length > 200
    || !['admin', 'editor', 'viewer'].includes(role)) fail(400, 'Usa un correo válido, un rol válido y una contraseña de 12 a 200 caracteres.')
}
function encodePassword(password) {
  const salt = randomBytes(16).toString('hex')
  return salt + ':' + passwordHash(password, salt)
}

app.post('/api/users', admin, async (req, res) => {
  const { email, password, role } = req.body ?? {}
  checkAccount(email, password, role)
  const id = randomUUID()
  await transaction(async db => {
    await db.execute('INSERT INTO qa_users (id,email,password,role) VALUES (?,?,?,?)',
      [id, email.toLowerCase(), encodePassword(password), role])
    await audit(db, req.user.id, 'user.create', id)
  })
  res.status(201).json({ id })
})

app.patch('/api/users/:id', admin, async (req, res) => {
  const { id } = req.params
  const { role, enabled, password } = req.body ?? {}
  if (!uuid(id) || id === req.user.id || !['admin', 'editor', 'viewer'].includes(role) || typeof enabled !== 'boolean'
    || (password !== undefined && (typeof password !== 'string' || password.length < 12 || password.length > 200))) {
    fail(400, 'Revisa los cambios de usuario. Tu propia cuenta se administra desde otra cuenta administradora.')
  }
  await transaction(async db => {
    const args = [role, enabled]
    if (password) args.push(encodePassword(password))
    const [updated] = await db.execute('UPDATE qa_users SET role=?,enabled=?' + (password ? ',password=?' : '') + ' WHERE id=?', [...args, id])
    if (!updated.affectedRows) fail(404, 'Usuario no encontrado.')
    await db.execute('DELETE FROM qa_sessions WHERE user_id=?', [id])
    await audit(db, req.user.id, 'user.edit', id)
  })
  for (const [token, session] of activeSessions) {
    if (session.userId === id) activeSessions.delete(token)
  }
  res.sendStatus(204)
})

app.use('/api', (_req, _res) => fail(404, 'Ruta no encontrada.'))
if (env.SERVE_FRONTEND !== '0') app.use(express.static(fileURLToPath(new URL('../frontend', import.meta.url))))
app.use((error, req, res, _next) => {
  if (error instanceof multer.MulterError && req.route?.path === '/api/functional-labs/:id/allure-runs') {
    return res.status(400).json({ error: 'Selecciona un ZIP Allure de hasta 128 MB.' })
  }
  if (error instanceof multer.MulterError && ['/api/test-records/:section', '/api/test-records/non-functional/:id'].includes(req.route?.path)) {
    return res.status(400).json({ error: 'Adjunta un archivo HTML de hasta 2 MB.' })
  }
  if (error instanceof multer.MulterError && ['/api/mobile/evidences', '/api/functional-labs/:id/cases/:case/evidences'].includes(req.route?.path)) {
    return res.status(400).json({ error: 'Selecciona hasta ' + maxMatrixImages + ' imágenes de 8 MB cada una.' })
  }
  if (error instanceof multer.MulterError && ['/api/evidences', '/api/evidences/:id'].includes(req.route?.path)) {
    return res.status(400).json({ error: 'Una evidencia puede tener hasta 5 imágenes de 8 MB cada una.' })
  }
  if (error instanceof multer.MulterError) return res.status(400).json({ error: 'Revisa el tamaño y número de imágenes (14 MB por archivo).' })
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ya existe un usuario con ese correo.' })
  const status = error.status >= 400 && error.status < 600 ? error.status : 500
  if (status === 500) console.error('Error interno:', error.code || error.name)
  res.status(status).json({ error: status === 500 ? 'No se pudo completar la operación.' : error.message })
})

async function initialize() {
  if (env.DB_INIT !== '0') await migrate(pool)
  else await requireMigrations(pool)
  if (production && env.DEMO_MODE === '1') throw new Error('Desactiva DEMO_MODE en producción.')
  const demo = env.DEMO_MODE === '1'
  const email = env.ADMIN_EMAIL || (demo ? 'admin@evitest.test' : '')
  const password = env.ADMIN_PASSWORD || (demo ? 'EvitestDemo2026!' : '')
  if (!email && !password) return
  checkAccount(email, password, 'admin')
  const [[existing]] = await pool.execute('SELECT id FROM qa_users WHERE email=?', [email.toLowerCase()])
  if (existing) return
  const user = randomUUID()
  await transaction(async db => {
    await db.execute("INSERT INTO qa_users (id,email,password,role) VALUES (?,?,?,'admin')",
      [user, email.toLowerCase(), encodePassword(password)])
    await audit(db, user, 'user.bootstrap', user)
    if (!demo) return
    const [[defaultTeam]] = await db.execute("SELECT id FROM qa_teams WHERE name='Fidelidad'")
    await db.execute(`INSERT INTO qa_projects (id,name,team_id) VALUES (UUID(),'POS Retail',?)
      ON DUPLICATE KEY UPDATE name=VALUES(name)`, [defaultTeam.id])
    for (const [type, folio, status] of [['Boleta', '004582', 'Confirmada'], ['Nota de crédito', '004591', 'Pendiente']]) {
      const id = randomUUID()
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="585">
        <rect width="520" height="585" fill="#faf8f0"/>
        <text x="45" y="75" font-family="sans-serif" font-size="29" fill="#252822">
          <tspan x="45">TIENDA DEMO</tspan><tspan x="45" dy="59">${type.toUpperCase()}</tspan>
          <tspan x="45" dy="47">Folio: ${folio}</tspan><tspan x="45" dy="44">Fecha: 20/11/2026</tspan>
          <tspan x="45" dy="44">Hora: 10:24</tspan><tspan x="45" dy="44">Caja: 03</tspan>
          <tspan x="45" dy="58">Total: $12.990</tspan><tspan x="45" dy="44">Medio de pago: Débito</tspan>
        </text></svg>`
      const photo = await sharp(Buffer.from(svg)).jpeg().toBuffer()
      const item = normalize({ name: type === 'Boleta' ? 'Venta con débito' : 'Devolución de venta',
        type, folio, date: '2026-11-20', time: '10:24', total: '12.990', store: 'Tienda Demo', terminal: '03',
        payment: 'Débito', originalFolio: type === 'Boleta' ? '' : '004582', project: 'POS Retail',
        cycle: 'Regresión POS', caseId: 'TC-002', variant: 'P04-A', result: 'Aprobado', status,
        environment: 'QA', testUser: 'cajero.demo', observations: 'Dato de ejemplo para probar el flujo.',
        masks: [{ x: 0.08, y: 0.66, w: 0.77, h: 0.08 }] })
      await insertEvidence(db, id, user, item, photo, photo, 'image/jpeg')
      await audit(db, user, 'evidence.create', id)
    }
    await notify(db, user, 'Las evidencias de ejemplo están disponibles.')
  })
}

await initialize()
app.listen(Number(env.PORT || 8787), env.HOST || '0.0.0.0', () => console.log('EviTest disponible en ' + origin.origin))
