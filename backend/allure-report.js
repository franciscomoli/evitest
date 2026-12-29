import { inflateRawSync } from 'node:zlib'

const maxArchiveEntries = 5000
const maxExpandedBytes = 300 * 1024 * 1024
const maxEntryBytes = 48 * 1024 * 1024

function invalid(message = 'El ZIP no contiene un reporte Allure válido.') {
  throw Object.assign(new Error(message), { status: 400 })
}

function safePath(value) {
  if (typeof value !== 'string' || !value || value.length > 512 || value.includes('\0') || value.includes('\\')
    || value.startsWith('/') || /^[a-z]:/i.test(value)) return false
  return value.split('/').every(part => part && part !== '.' && part !== '..')
}

function zipEntries(archive) {
  if (!Buffer.isBuffer(archive) || archive.length < 22) invalid('El archivo no parece ser un ZIP válido.')
  const min = Math.max(0, archive.length - 65_557)
  let end = -1
  for (let i = archive.length - 22; i >= min; i--) {
    if (archive.readUInt32LE(i) === 0x06054b50) { end = i; break }
  }
  if (end < 0) invalid('No se pudo leer el índice del ZIP.')
  const count = archive.readUInt16LE(end + 10)
  const centralSize = archive.readUInt32LE(end + 12)
  const centralOffset = archive.readUInt32LE(end + 16)
  if (count === 0xffff || centralOffset === 0xffffffff || centralSize === 0xffffffff
    || count > maxArchiveEntries || centralOffset + centralSize > end) {
    invalid('El ZIP supera los límites admitidos o usa un formato no compatible.')
  }
  const entries = new Map()
  let offset = centralOffset
  let expanded = 0
  for (let index = 0; index < count; index++) {
    if (offset + 46 > archive.length || archive.readUInt32LE(offset) !== 0x02014b50) invalid('El ZIP está incompleto o dañado.')
    const flags = archive.readUInt16LE(offset + 8)
    const method = archive.readUInt16LE(offset + 10)
    const compressedSize = archive.readUInt32LE(offset + 20)
    const size = archive.readUInt32LE(offset + 24)
    const nameLength = archive.readUInt16LE(offset + 28)
    const extraLength = archive.readUInt16LE(offset + 30)
    const commentLength = archive.readUInt16LE(offset + 32)
    const localOffset = archive.readUInt32LE(offset + 42)
    const endOffset = offset + 46 + nameLength + extraLength + commentLength
    if (endOffset > archive.length || compressedSize === 0xffffffff || size === 0xffffffff || localOffset === 0xffffffff) {
      invalid('El ZIP supera los límites admitidos o está dañado.')
    }
    const name = archive.subarray(offset + 46, offset + 46 + nameLength).toString('utf8')
    offset = endOffset
    if (name.endsWith('/')) continue
    if (!safePath(name) || (flags & 1) || ![0, 8].includes(method) || size > maxEntryBytes) {
      invalid('El ZIP contiene una ruta, compresión o archivo no admitido.')
    }
    expanded += size
    if (expanded > maxExpandedBytes) invalid('El contenido descomprimido supera el límite de 300 MB.')
    if (entries.has(name)) invalid('El ZIP contiene rutas duplicadas.')
    entries.set(name, { name, method, compressedSize, size, localOffset })
  }
  return entries
}

function unzipEntry(archive, entry) {
  const offset = entry.localOffset
  if (offset + 30 > archive.length || archive.readUInt32LE(offset) !== 0x04034b50) invalid('El ZIP está incompleto o dañado.')
  const nameLength = archive.readUInt16LE(offset + 26)
  const extraLength = archive.readUInt16LE(offset + 28)
  const start = offset + 30 + nameLength + extraLength
  const end = start + entry.compressedSize
  if (end > archive.length) invalid('El ZIP está incompleto o dañado.')
  const data = archive.subarray(start, end)
  try {
    const content = entry.method === 0 ? Buffer.from(data) : inflateRawSync(data, { maxOutputLength: maxEntryBytes })
    if (content.length !== entry.size) invalid('El ZIP contiene un archivo con tamaño inconsistente.')
    return content
  } catch (error) {
    if (error.status) throw error
    invalid('No se pudo descomprimir el reporte Allure.')
  }
}

function number(value) {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0
}

function collectAttachments(value, sources = new Set()) {
  if (!value || typeof value !== 'object') return sources
  if (Array.isArray(value)) {
    for (const item of value) collectAttachments(item, sources)
    return sources
  }
  if (Array.isArray(value.attachments)) {
    for (const item of value.attachments) {
      if (typeof item?.source === 'string' && safePath(item.source)) sources.add(item.source)
    }
  }
  for (const [key, item] of Object.entries(value)) if (key !== 'attachments') collectAttachments(item, sources)
  return sources
}

export function parseAllureReport(archive) {
  const entries = zipEntries(archive)
  const summaryPath = [...entries.keys()].find(path => path.endsWith('widgets/summary.json'))
  if (!summaryPath) invalid('El ZIP debe incluir widgets/summary.json de un reporte Allure generado.')
  const root = summaryPath.slice(0, -'widgets/summary.json'.length)
  const relativeEntries = new Map()
  for (const [path, entry] of entries) {
    if (path.startsWith(root)) relativeEntries.set(path.slice(root.length), entry)
  }
  let summary
  try { summary = JSON.parse(unzipEntry(archive, relativeEntries.get('widgets/summary.json')).toString('utf8')) } catch (error) {
    if (error.status) throw error
    invalid('El resumen Allure no contiene JSON válido.')
  }
  const statistic = summary?.statistic
  if (!statistic || !Number.isSafeInteger(Number(statistic.total)) || Number(statistic.total) < 0) {
    invalid('El resumen Allure no contiene conteos de pruebas válidos.')
  }
  const tests = []
  const testPrefix = 'data/test-cases/'
  for (const [path, entry] of relativeEntries) {
    if (!path.startsWith(testPrefix) || !path.endsWith('.json')) continue
    let result
    try { result = JSON.parse(unzipEntry(archive, entry).toString('utf8')) } catch (error) {
      if (error.status) throw error
      invalid('El ZIP contiene un resultado de prueba Allure inválido.')
    }
    if (!result || typeof result !== 'object' || typeof result.name !== 'string' || typeof result.status !== 'string') continue
    if (result.hidden === true) continue
    const uid = String(result.uid || path.slice(testPrefix.length, -5))
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(uid)) invalid('El reporte contiene un identificador de prueba no válido.')
    tests.push({ uid, result })
  }
  if (!tests.length || tests.length > 100_000) invalid('El reporte Allure no contiene resultados de pruebas utilizables.')
  const sources = new Set()
  for (const test of tests) collectAttachments(test.result, sources)
  if (sources.size > maxArchiveEntries) invalid('El reporte contiene demasiados adjuntos.')
  const attachments = []
  for (const source of sources) {
    const entry = relativeEntries.get('data/attachments/' + source)
    if (!entry) continue
    attachments.push({ source, content: unzipEntry(archive, entry) })
  }
  return {
    reportName: String(summary.reportName || 'Allure Report').slice(0, 120),
    start: number(summary.time?.start),
    stop: number(summary.time?.stop),
    duration: number(summary.time?.duration),
    statistic: {
      total: number(statistic.total), passed: number(statistic.passed), failed: number(statistic.failed),
      broken: number(statistic.broken), skipped: number(statistic.skipped), unknown: number(statistic.unknown)
    },
    tests,
    attachments
  }
}

export function allureMime(source) {
  const ext = source.toLowerCase().split('.').at(-1)
  return ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
    mp4: 'video/mp4', webm: 'video/webm', txt: 'text/plain; charset=utf-8', log: 'text/plain; charset=utf-8',
    json: 'application/json; charset=utf-8', xml: 'application/xml; charset=utf-8', pdf: 'application/pdf' })[ext] || 'application/octet-stream'
}
