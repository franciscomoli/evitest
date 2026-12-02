import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import multer from 'multer'
import mysql from 'mysql2/promise'
import sharp from 'sharp'
import { exportImage, labels, makeReport, recognizableImage, recognize, results, scrub, templateFields, types } from './documents.js'

const env = process.env
const production = env.NODE_ENV === 'production'
const key = Buffer.from(env.DATA_KEY || '', 'hex')
if (key.length !== 32 || !/^[0-9a-f]{64}$/i.test(env.DATA_KEY)) {
  throw new Error('DATA_KEY debe contener 32 bytes en hexadecimal.')
}
const origin = new URL(env.PUBLIC_ORIGIN || 'http://localhost:8787')
if (production && origin.protocol !== 'https:') throw new Error('PUBLIC_ORIGIN requiere HTTPS en producción.')
const secureCookie = origin.protocol === 'https:'
const cookieName = secureCookie ? '__Host-evitest' : 'evitest'
const cookie = { httpOnly: true, secure: secureCookie, sameSite: 'strict', path: '/' }
const dbTls = env.DB_TLS === '1' || Boolean(env.DB_TLS_CA_FILE)
const pool = mysql.createPool({
  host: env.DB_HOST || '127.0.0.1', port: Number(env.DB_PORT || 3306),
  database: env.DB_NAME || 'evitest', user: env.DB_USER || 'evitest', password: env.DB_PASSWORD,
  connectionLimit: 6, dateStrings: true, timezone: 'Z',
  ...(dbTls ? { ssl: {
    ...(env.DB_TLS_CA_FILE ? { ca: await readFile(env.DB_TLS_CA_FILE) } : {}),
    rejectUnauthorized: true, verifyIdentity: true
  } } : {})
})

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
  db.execute('INSERT INTO qa_audit (user_id,action,entity) VALUES (?,?,?)', [user, action, entity])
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

function normalize(body) {
  if (!body || typeof body !== 'object') fail(400, 'Datos de evidencia inválidos.')
  const values = {}
  for (const name of Object.keys(labels)) {
    const value = body[name] ?? ''
    const max = name === 'observations' ? 4000 : 120
    if (typeof value !== 'string' || value.length > max) fail(400, 'Revisa el campo ' + labels[name] + '.')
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
  ...JSON.parse(open(row.payload, row.id + ':payload')), id: row.id, created: row.created, revision: row.revision
})

async function prepare(buffer) {
  try {
    return await recognizableImage(buffer)
  } catch {
    fail(400, 'La imagen debe ser un JPG, PNG o WebP válido de hasta 36 megapíxeles.')
  }
}

async function insertEvidence(db, id, user, item, original, adjusted, mime) {
  const encoded = seal(JSON.stringify(item), id + ':payload')
  await db.execute(
    'INSERT INTO qa_evidence (id,owner,payload,original,adjusted,mime,' + indexes.join(',') + ') VALUES (' +
    Array(15).fill('?').join(',') + ')',
    [id, user, encoded, seal(original, id + ':original'), seal(adjusted, id + ':adjusted'), mime, ...indexValues(item)])
}

const publicFields = 'id,payload,created,revision'
async function evidence(id, columns = publicFields) {
  if (!uuid(id)) fail(404, 'Evidencia no encontrada.')
  const [[row]] = await pool.execute('SELECT ' + columns + ' FROM qa_evidence WHERE id=?', [id])
  if (!row) fail(404, 'Evidencia no encontrada.')
  return row
}

async function search(filters = {}, ids) {
  if (!filters || typeof filters !== 'object') fail(400, 'Filtros inválidos.')
  const clauses = []
  const params = []
  const add = (condition, value) => { clauses.push(condition); params.push(value) }
  for (const [field, column] of Object.entries({
    project: 'project', cycle: 'cycle', caseId: 'case_id', variant: 'variant',
    execution: 'execution_code', type: 'document_type', result: 'result', status: 'status'
  })) {
    if (typeof filters[field] === 'string' && filters[field].trim()) add(column + '=?', filters[field].trim())
  }
  if (dateOK(filters.from)) add('document_date>=?', filters.from)
  if (dateOK(filters.to)) add('document_date<=?', filters.to)
  if (ids) {
    clauses.push('id IN (' + ids.map(() => '?').join(',') + ')')
    params.push(...ids)
  }
  const [rows] = await pool.execute('SELECT ' + publicFields + ' FROM qa_evidence'
    + (clauses.length ? ' WHERE ' + clauses.join(' AND ') : '') + ' ORDER BY created DESC,id', params)
  const query = typeof filters.q === 'string' ? filters.q.trim().toLocaleLowerCase('es') : ''
  return rows.map(unpack).filter(item => !query ||
    ['folio', 'originalFolio', 'name', 'store', 'caseId', 'variant', 'environment', 'testUser', 'observations'].some(
      name => item[name].toLocaleLowerCase('es').includes(query)))
}

const app = express()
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
    if (!['GET', 'HEAD'].includes(req.method) && req.get('origin') !== origin.origin) {
      fail(403, 'Origen de solicitud inválido. Abre la aplicación desde PUBLIC_ORIGIN.')
    }
  }
  next()
})
app.use(express.json({ limit: '64kb' }))
const upload = multer({ limits: { fileSize: 14 * 1024 * 1024, files: 2, fields: 1, fieldSize: 36_000 } })
const pictures = upload.fields([{ name: 'original', maxCount: 1 }, { name: 'adjusted', maxCount: 1 }])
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
  await transaction(async db => {
    await db.execute('DELETE FROM qa_sessions WHERE expires<=UTC_TIMESTAMP()')
    const previous = sessionToken(req)
    if (previous) await db.execute('DELETE FROM qa_sessions WHERE token=?', [hash(previous)])
    await db.execute('INSERT INTO qa_sessions VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 12 HOUR))', [hash(token), user.id])
    await audit(db, user.id, 'login')
  })
  res.cookie(cookieName, token, { ...cookie, maxAge: 43_200_000 })
    .json({ id: user.id, email: user.email, role: user.role })
})

function sessionToken(req) {
  const token = req.headers.cookie?.split(/;\s*/).find(part => part.startsWith(cookieName + '='))?.split('=')[1]
  return /^[0-9a-f]{64}$/.test(token ?? '') ? token : ''
}

app.use('/api', async (req, _res, next) => {
  const token = sessionToken(req)
  if (!token) fail(401, 'Inicia sesión.')
  const [[user]] = await pool.execute(
    'SELECT u.id,u.email,u.role FROM qa_sessions s JOIN qa_users u ON u.id=s.user_id WHERE s.token=? AND s.expires>UTC_TIMESTAMP() AND u.enabled=TRUE',
    [hash(token)])
  if (!user) fail(401, 'La sesión expiró. Inicia sesión.')
  req.user = user
  req.token = token
  next()
})

const allow = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) fail(403, 'Tu rol no tiene permiso para esta acción.')
  next()
}
const edit = allow('admin', 'editor')
const admin = allow('admin')

app.get('/api/me', (req, res) => res.json(req.user))
app.post('/api/logout', async (req, res) => {
  await transaction(async db => {
    await db.execute('DELETE FROM qa_sessions WHERE token=?', [hash(req.token)])
    await audit(db, req.user.id, 'logout')
  })
  res.clearCookie(cookieName, cookie).sendStatus(204)
})

function validateTemplate(body) {
  const name = typeof body?.name === 'string' ? scrub(body.name.trim()) : ''
  const { type, regions, active } = body ?? {}
  if (!name || name.length > 120 || ![types[0], types[2]].includes(type)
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
    if (mode !== 'crop' || ![x, y, w, h].every(Number.isFinite)
      || x < 0 || y < 0 || w < .005 || h < .005 || x + w > 1.000001 || y + h > 1.000001) {
      fail(400, 'Marca un recuadro válido para cada campo por zona.')
    }
    return { field, mode, x, y, w, h }
  })
  return { name, type, regions: clean, active }
}

const readDatabaseJson = value => typeof value === 'string' ? JSON.parse(value) : value

app.get('/api/ocr-templates', edit, async (req, res) => {
  const [rows] = await pool.query(`SELECT id, name, document_type AS type, regions, active
    FROM qa_ocr_templates ${req.user.role === 'admin' ? '' : 'WHERE active = TRUE'} ORDER BY name, id`)
  res.json(rows.map(row => ({ ...row, regions: readDatabaseJson(row.regions), active: Boolean(row.active) })))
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

app.post('/api/ocr', edit, throttle(25, 5), upload.single('adjusted'), async (req, res) => {
  if (!req.file) fail(400, 'Selecciona una imagen.')
  let template
  if (req.body.draft !== undefined) {
    if (req.user.role !== 'admin') fail(403, 'Solo un administrador puede probar borradores.')
    let draft
    try { draft = JSON.parse(req.body.draft) } catch { fail(400, 'Plantilla inválida.') }
    template = validateTemplate(draft)
  } else if (req.body.templateId) {
    const id = req.body.templateId
    if (!uuid(id)) fail(400, 'Plantilla inválida.')
    const [[row]] = await pool.execute('SELECT document_type AS type, regions FROM qa_ocr_templates WHERE id=? AND active=TRUE', [id])
    if (!row) fail(404, 'Esta plantilla ya no está activa. Puedes usar la lectura general.')
    template = { ...row, regions: readDatabaseJson(row.regions) }
  }
  const image = await prepare(req.file.buffer)
  try {
    const result = await recognize(image.jpeg, template)
    await audit(pool, req.user.id, 'ocr.completed')
    res.json(result)
  } catch {
    await audit(pool, req.user.id, 'ocr.failed')
    fail(503, 'No se pudo leer la imagen. Puedes completar los campos manualmente.')
  }
})

app.get('/api/evidences', async (req, res) => {
  const rows = await search(req.query)
  const page = Math.max(1, Math.min(100000, parseInt(req.query.page, 10) || 1))
  await audit(pool, req.user.id, 'evidence.search')
  res.json({ total: rows.length, items: rows.slice((page - 1) * 24, page * 24) })
})

app.get('/api/evidences/:id', async (req, res) => {
  const row = await evidence(req.params.id)
  await audit(pool, req.user.id, 'evidence.view', row.id)
  res.json(unpack(row))
})

app.get('/api/evidences/:id/image/:version', async (req, res) => {
  const version = req.params.version
  if (!['original', 'adjusted'].includes(version)) fail(404, 'Imagen no encontrada.')
  const row = await evidence(req.params.id, 'id,mime,' + version)
  await audit(pool, req.user.id, 'evidence.image.' + version, row.id)
  res.type(version === 'original' ? row.mime : 'image/jpeg').send(open(row[version], row.id + ':' + version))
})

app.post('/api/evidences', edit, pictures, async (req, res) => {
  const { item, original, adjusted } = readUpload(req)
  if (!original) fail(400, 'Adjunta una imagen de evidencia.')
  const source = await prepare(original)
  const image = adjusted ? await prepare(adjusted) : source
  const id = randomUUID()
  await transaction(async db => {
    await insertEvidence(db, id, req.user.id, item, original, image.jpeg, source.mime)
    await audit(db, req.user.id, 'evidence.create', id)
    await notify(db, req.user.id, 'Evidencia guardada · ' + item.status)
  })
  res.status(201).json({ id })
})

function readUpload(req) {
  let body
  try { body = JSON.parse(req.body?.data) } catch { fail(400, 'Faltan los datos de la evidencia.') }
  return { item: normalize(body), revision: body.revision, original: req.files?.original?.[0]?.buffer,
    adjusted: req.files?.adjusted?.[0]?.buffer }
}

app.put('/api/evidences/:id', edit, pictures, async (req, res) => {
  const { id } = req.params
  const { item, revision, original, adjusted } = readUpload(req)
  if (original) fail(400, 'La imagen original se conserva al editar.')
  const alternatives = adjusted ? ',adjusted=?' : ''
  const image = adjusted ? await prepare(adjusted) : null
  const args = [seal(JSON.stringify(item), id + ':payload'), ...indexValues(item)]
  if (image) args.push(seal(image.jpeg, id + ':adjusted'))
  if (!uuid(id) || !Number.isInteger(revision)) fail(400, 'Revisión de evidencia inválida.')
  await transaction(async db => {
    const [updated] = await db.execute('UPDATE qa_evidence SET payload=?,'
      + indexes.map(column => column + '=?').join(',') + alternatives
      + ',revision=revision+1 WHERE id=? AND revision=?', [...args, id, revision])
    if (!updated.affectedRows) fail(409, 'La evidencia cambió. Vuelve a abrirla antes de editar.')
    await audit(db, req.user.id, 'evidence.edit', id)
    await notify(db, req.user.id, 'Evidencia actualizada · ' + item.status)
  })
  res.json({ id })
})

app.delete('/api/evidences/:id', admin, async (req, res) => {
  const { id } = req.params
  await transaction(async db => {
    const [deleted] = await db.execute('DELETE FROM qa_evidence WHERE id=?', [id])
    if (!deleted.affectedRows) fail(404, 'Evidencia no encontrada.')
    await audit(db, req.user.id, 'evidence.delete', id)
    await notify(db, req.user.id, 'Evidencia eliminada')
  })
  res.sendStatus(204)
})

let activeReport = false
app.post('/api/reports', edit, async (req, res) => {
  const { format, group, privacy, filters, ids, name } = req.body ?? {}
  if (!['xlsx', 'docx'].includes(format) || !['caseId', 'type', 'date'].includes(group)
    || !['masked', 'omit', 'adjusted'].includes(privacy)
    || (ids !== undefined && (!Array.isArray(ids) || !ids.length || ids.length > 100 || !ids.every(uuid)))
    || typeof name !== 'string' || !name.trim() || name.length > 120) fail(400, 'Configuración de reporte inválida.')
  if (activeReport) fail(429, 'Hay un reporte en curso. Reintenta en unos segundos.')
  activeReport = true
  const id = randomUUID()
  try {
    const rows = await search(filters, ids)
    if (!rows.length) fail(400, 'No hay evidencias para exportar.')
    if (ids && rows.length !== new Set(ids).size) fail(409, 'Cambió la selección. Vuelve a seleccionar las evidencias.')
    if (rows.length > 100) fail(400, 'Acota la selección a un máximo de 100 evidencias por reporte.')
    const data = await makeReport(rows, format, group, origin.origin, async item => {
      if (privacy === 'omit' || (privacy === 'masked' && !item.masks.length)) return null
      const row = await evidence(item.id, 'id,adjusted,revision')
      if (row.revision !== item.revision) fail(409, 'Cambió una evidencia. Vuelve a generar el reporte.')
      return exportImage(open(row.adjusted, row.id + ':adjusted'), item.masks)
    })
    if (data.length > 28 * 1024 * 1024) fail(413, 'El reporte es demasiado grande. Reduce la selección.')
    await transaction(async db => {
      await db.execute('INSERT INTO qa_reports (id,owner,name,format,group_by,items,content) VALUES (?,?,?,?,?,?,?)',
        [id, req.user.id, scrub(name.trim()), format, group, rows.length, seal(data, id + ':report')])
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
  const conditions = []
  const args = []
  if (typeof q === 'string' && q.trim()) { conditions.push('LOCATE(?,name)>0'); args.push(q.trim()) }
  if (['xlsx', 'docx'].includes(format)) { conditions.push('format=?'); args.push(format) }
  if (['caseId', 'type', 'date'].includes(group)) { conditions.push('group_by=?'); args.push(group) }
  if (dateOK(from)) { conditions.push('DATE(created)>=?'); args.push(from) }
  if (dateOK(to)) { conditions.push('DATE(created)<=?'); args.push(to) }
  const [rows] = await pool.execute('SELECT id,name,format,group_by,items,created FROM qa_reports'
    + (conditions.length ? ' WHERE ' + conditions.join(' AND ') : '') + ' ORDER BY created DESC,id LIMIT 200', args)
  await audit(pool, req.user.id, 'report.search')
  res.json(rows)
})

app.get('/api/reports/:id/file', async (req, res) => {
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
  res.json({ items, unread })
})

app.post('/api/notifications/read', async (req, res) => {
  await transaction(async db => {
    await db.execute('UPDATE qa_notifications SET seen=TRUE WHERE user_id=? AND seen=FALSE', [req.user.id])
    await audit(db, req.user.id, 'notifications.read')
  })
  res.sendStatus(204)
})

app.get('/api/audit', admin, async (req, res) => {
  const [rows] = await pool.execute('SELECT a.id,u.email,a.action,a.entity,a.created FROM qa_audit a LEFT JOIN qa_users u ON a.user_id=u.id ORDER BY a.id DESC LIMIT 200')
  await audit(pool, req.user.id, 'audit.view')
  res.json(rows)
})

app.get('/api/users', admin, async (req, res) => {
  const [rows] = await pool.execute('SELECT id,email,role,enabled FROM qa_users ORDER BY email')
  await audit(pool, req.user.id, 'user.list')
  res.json(rows)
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
  res.sendStatus(204)
})

app.use('/api', (_req, _res) => fail(404, 'Ruta no encontrada.'))
if (env.SERVE_FRONTEND !== '0') app.use(express.static(fileURLToPath(new URL('../frontend', import.meta.url))))
app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) return res.status(400).json({ error: 'Revisa el tamaño y número de imágenes (14 MB por archivo).' })
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ya existe un usuario con ese correo.' })
  const status = error.status >= 400 && error.status < 600 ? error.status : 500
  if (status === 500) console.error('Error interno:', error.code || error.name)
  res.status(status).json({ error: status === 500 ? 'No se pudo completar la operación.' : error.message })
})

async function initialize() {
  if (env.DB_INIT !== '0') {
    const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8')
    for (const statement of schema.split(';').map(value => value.trim()).filter(Boolean)) await pool.query(statement)
  }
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
