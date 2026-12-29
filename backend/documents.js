import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { Worker } from 'node:worker_threads'
import { BorderStyle, Document, HeadingLevel, ImageRun, PageOrientation, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx'
import ExcelJS from 'exceljs'
import sharp from 'sharp'

export const types = ['Boleta', 'Comprobante de pago', 'Nota de crédito', 'Otro', 'Loyalty members view', 'transaction amount view']
export const results = ['Pendiente', 'Aprobado', 'Fallido', 'Bloqueado']
export const labels = {
  name: 'Nombre de la evidencia', type: 'Tipo de documento', folio: 'Folio', date: 'Fecha del documento',
  time: 'Hora', total: 'Total', store: 'Tienda', terminal: 'Caja o terminal', payment: 'Medio de pago',
  originalFolio: 'Folio de venta original', project: 'Proyecto', cycle: 'Ciclo', caseId: 'ID de caso',
  variant: 'Variante', execution: 'Ejecución', result: 'Resultado', environment: 'Ambiente',
  testUser: 'Usuario de prueba', observations: 'Observaciones', status: 'Revisión', memberid: 'Member ID'
}

export function scrub(text) {
  return text.replace(/(?:\p{Nd}[\s.\-–—]*){12,}\p{Nd}/gu, '[dato oculto]')
}

export function extract(text) {
  const plain = scrub(text).normalize('NFC')
  const find = expression => plain.match(expression)?.[1].trim() ?? ''
  const date = find(/\b(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4})\b/)
  const [day, month, year] = date.split(/[\/.-]/)
  return {
    type: /nota\s+de\s+cr[eé]dito/i.test(plain) ? types[2]
      : /comprobante|voucher|copia\s+cliente/i.test(plain) ? types[1]
        : /boleta/i.test(plain) ? types[0] : types[3],
    folio: find(/^[ \t]*(?:folio\b(?![ \t]+(?:de|venta|original)\b)|(?:(?:boleta|comprobante)[ \t]+)?n(?:[°º.]|o\b\.?))[ \t]*[:#]?[ \t]*([\w-]+)/im),
    date: date ? [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-') : find(/\b(\d{4}-\d{2}-\d{2})\b/),
    time: find(/\b([01]\d:[0-5]\d|2[0-3]:[0-5]\d)\b/),
    total: find(/^\s*total(?:\s+(?:a pagar|venta))?\s*[:$ ]*([\d.,]+)/im),
    store: find(/^\s*(?:tienda|sucursal|local)\s*[:#]?\s*([^\r\n]+)/im),
    terminal: find(/^\s*(?:caja|terminal)\s*[:#]?\s*([^\r\n]+)/im),
    payment: find(/^\s*(?:medio de pago|forma de pago)\s*[:#]?\s*([^\r\n]+)/im)
      || find(/\b(efectivo|d[eé]bito|cr[eé]dito)\b(?<!nota de cr[eé]dito)/i),
    originalFolio: find(/^\s*(?:folio (?:de )?(?:venta )?original|venta original)\s*[:#]?\s*([\w-]+)/im)
  }
}

export async function recognizableImage(buffer, quality = 78) {
  const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  const png = buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
  const webp = buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'
  if (!jpeg && !png && !webp) throw new Error('Usa una imagen JPG, PNG o WebP.')
  const pipeline = sharp(buffer, { limitInputPixels: 36_000_000 })
  const metadata = await pipeline.metadata()
  if (!['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages ?? 1) !== 1) {
    throw new Error('Usa una imagen JPG, PNG o WebP.')
  }
  return {
    mime: 'image/' + metadata.format,
    jpeg: await pipeline.rotate().resize({ width: 2200, height: 2800, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).jpeg({ quality }).toBuffer()
  }
}

export const templateFields = ['folio', 'date', 'time', 'total', 'store', 'terminal', 'payment', 'originalFolio']

const regionPatterns = {
  folio: /^[\s#:]*(\d[\d-]*)\s*$/,
  originalFolio: /^[\s#:]*(\d[\d-]*)\s*$/,
  total: /^\s*\$?\s*(\d+(?:[.,]\d+)*)\s*$/,
  date: /^\s*(\d{1,2}[\/.-]\d{1,2}[\/.-](?:\d{2}|\d{4})|\d{4}-\d{2}-\d{2})\s*$/,
  time: /^\s*((?:[01]\d|2[0-3]):[0-5]\d)(?::[0-5]\d)?\s*$/
}

function regionValue(field, raw) {
  const pattern = regionPatterns[field]
  if (!pattern) return raw.length <= 120 && !raw.includes('[dato oculto]') ? raw : ''
  const match = raw.match(pattern)?.[1]
  if (!match) return ''
  if (field !== 'date') return match
  const short = match.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2})$/)
  const value = short ? '20' + short[3] + '-' + short[2].padStart(2, '0') + '-' + short[1].padStart(2, '0') : extract(match).date
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && value >= '1000' ? value : ''
}

function normalizeLabel(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es').replace(/[ \t]+/g, ' ')
}

function readLabel(lines, field, label) {
  const prefix = normalizeLabel(label)
  if (!prefix) return { raw: '', value: '' }
  const candidates = new Map()
  const matches = []
  for (const [index, line] of lines.entries()) {
    const normalized = normalizeLabel(line)
    if (!normalized.startsWith(prefix) || !/^[\s:$#]|^$/.test(normalized.slice(prefix.length))) continue
    // Match against normalized text, but retain accents and original characters in the value.
    let end = 0
    while (end < line.length && normalizeLabel(line.slice(0, end)).length < prefix.length) end++
    while (/^\p{M}/u.test(line.slice(end))) end++
    let raw = line.slice(end).replace(/^\s*[:#]?\s*/, '')
    if (regionPatterns[field] && /^\$?$/.test(raw)) raw = lines[index + 1] ?? ''
    matches.push(raw)
    const value = regionValue(field, raw)
    if (value) candidates.set(value, raw)
  }
  if (candidates.size !== 1) return { raw: matches.length === 1 ? matches[0] : '', value: '' }
  const [[value, raw]] = candidates
  return { raw, value }
}

function fallbackValue(lines, field) {
  if (!regionPatterns[field]) return ''
  const candidates = new Set(lines.map(line => regionValue(field, extract(line)[field])).filter(Boolean))
  return candidates.size === 1 ? [...candidates][0] : ''
}

function stripTextAnchor(line, anchor, fromEnd = false) {
  if (!anchor) return line
  const expected = normalizeLabel(anchor)
  const normalized = normalizeLabel(line)
  if (!(fromEnd ? normalized.endsWith(expected) : normalized.startsWith(expected))) return null
  let length = 1
  while (length < line.length && normalizeLabel(fromEnd ? line.slice(-length) : line.slice(0, length)).length < expected.length) length++
  if (!fromEnd) {
    while (/^\p{M}/u.test(line.slice(length))) length++
    if (/\p{L}$/u.test(anchor) && /^\p{L}/u.test(line.slice(length))) return null
    return line.slice(length).replace(/^\s*[:#]?\s*/, '')
  }
  return line.slice(0, -length).trimEnd()
}

const keywordValues = {
  folio: /^\s*[:#°º.]*\s*(\d[\d-]*)(?![\d-])/,
  originalFolio: /^\s*[:#°º.]*\s*(\d[\d-]*)(?![\d-])/,
  total: /^\s*[:#.]?\s*\$?\s*(\d+(?:[.,]\d+)*)(?![\d.,%])/,
  date: /(?<![\d/.-])(?:\d{4}-\d{2}-\d{2}|\d{1,2}([/.-])\d{1,2}\1(?:\d{4}|\d{2}))(?![\d/.-])/,
  time: /(?<![\d:]):?(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?![\d:])/
}

function readKeyword(lines, { field, keywords }) {
  for (const keyword of keywords) {
    const words = normalizeLabel(keyword).match(/[\p{L}\p{N}]+/gu)
    const anchor = new RegExp('^' + words.join('[^\\p{L}\\p{N}]+') + '(?=$|[^\\p{L}\\p{N}])', 'u')
    const candidates = new Map()
    for (const [index, line] of lines.entries()) {
      const matched = normalizeLabel(line).match(anchor)?.[0]
      if (!matched) continue
      let end = 0
      while (end < line.length && normalizeLabel(line.slice(0, end)).length < matched.length) end++
      while (/^\p{M}/u.test(line.slice(end))) end++
      const tail = line.slice(end).trim()
      const pattern = keywordValues[field]
      const sources = [tail]
      if (!tail || /^[\s:#$°º.-]+$/.test(tail) || field === 'date' || field === 'time') {
        sources.push(lines[index + 1] ?? '')
      }
      for (const source of sources) {
        const match = pattern?.exec(source)
        const raw = pattern ? (field === 'date' || field === 'time' ? match?.[0] : match?.[1])
          : source.replace(/^\s*[:#]\s*/, '').trim()
        if (!raw) continue
        const review = field === 'time' && raw.startsWith(':')
        const value = regionValue(field, review ? raw.slice(1) : raw)
        if (value) {
          candidates.set(value, { raw, value, ...(review ? { review: true } : {}) })
          break
        }
      }
    }
    if (candidates.size === 1) return candidates.values().next().value
    if (candidates.size > 1) return { raw: '', value: '', review: true }
  }
  return { raw: '', value: '' }
}

function readTextSelection(lines, { field, before, after, previous, column, keywords }) {
  if (keywords?.length) return readKeyword(lines, { field, keywords })
  const candidates = new Map()
  const previousLabel = text => normalizeLabel(text.replace(/\s*[:#]+$/, '').trim())
  for (const [index, line] of lines.entries()) {
    if (previous && previousLabel(lines[index - 1] ?? '') !== previousLabel(previous)) continue
    const start = stripTextAnchor(line, before)
    if (start === null) continue
    const raw = column === undefined ? stripTextAnchor(start, after, true)?.trim() : start.split(/\s+/)[column]
    if (!raw) continue
    const review = field === 'time' && raw.startsWith(':')
    const value = regionValue(field, review ? raw.slice(1) : raw)
    if (value) candidates.set(value, { raw, value, ...(review ? { review: true } : {}) })
  }
  if (candidates.size !== 1) return { raw: '', value: '', ...(candidates.size > 1 ? { review: true } : {}) }
  return candidates.values().next().value
}

export const isTextTemplate = regions => regions.some(region => region.mode === 'text' || region.mode === 'regex')

let activeRegexWorkers = 0
async function regexReadings(text, regions) {
  const rules = regions.filter(region => region.mode === 'regex')
  if (!rules.length) return new Map()
  if (activeRegexWorkers >= 2) throw Object.assign(new Error('El mapeo está ocupado. Reintenta.'), { status: 503 })
  activeRegexWorkers++
  let worker
  let timeout
  try {
    worker = new Worker(new URL('./ocr-regex-worker.js', import.meta.url), {
      workerData: { text, rules }, execArgv: [], resourceLimits: { maxOldGenerationSizeMb: 24 }
    })
    const matches = await new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(Object.assign(
        new Error('La expresión regular tardó demasiado. Acótala a una etiqueta o a una línea.'), { status: 422 })), 600)
      worker.once('message', resolve)
      worker.once('error', reject)
      worker.once('exit', () => reject(new Error('No se pudo evaluar la expresión regular.')))
    })
    return new Map(matches.map(([field, values]) => {
      const candidates = new Map()
      for (const raw of values ?? []) {
        const value = regionValue(field, raw.trim())
        if (value) candidates.set(value, raw.trim())
      }
      if (candidates.size !== 1 || !values) {
        return [field, { raw: '', value: '', ...(candidates.size > 1 || !values ? { review: true } : {}) }]
      }
      const [[value, raw]] = candidates
      return [field, { value, raw }]
    }))
  } finally {
    clearTimeout(timeout)
    try { await worker?.terminate() } finally { activeRegexWorkers-- }
  }
}

function positionWords(tsv) {
  const lines = new Map()
  for (const row of tsv.split(/\r?\n/)) {
    const [level, page, block, paragraph, line, , x, y, w, h, confidence, text] = row.split('\t')
    if (level !== '5' || !text?.trim()) continue
    const key = [page, block, paragraph, line].join(':')
    if (!lines.has(key)) lines.set(key, [])
    lines.get(key).push({ text: text.trim(), x: Number(x), y: Number(y), w: Number(w), h: Number(h), confidence: Number(confidence) })
  }
  return [...lines.values()].map(line => line.sort((a, b) => a.x - b.x))
}

function readPosition(lines, region, width, height) {
  const tokens = label => normalizeLabel(label).replace(/[:#]+$/g, '').split(' ')
  const aliases = region.aliases.map(tokens)
  const candidates = new Map()
  const values = lines.flatMap(line => {
    const text = line.map(word => word.text).join(' ')
    if (scrub(text) !== text) return []
    return line.map(word => ({ ...word, value: regionValue(region.field, word.text) })).filter(word => word.value)
  })
  for (const line of lines) {
    for (const [index, word] of line.entries()) {
      if (region.zone === 'top' && word.y > height * .4) continue
      if (region.zone === 'bottom' && word.y < height * .6) continue
      const alias = aliases.filter(alias => alias.every((part, offset) =>
        tokens(line[index + offset]?.text ?? '')[0] === part)).sort((a, b) => b.length - a.length)[0]
      if (!alias) continue
      const end = line[index + alias.length - 1]
      const anchor = { x: word.x, y: Math.min(word.y, end.y), w: end.x + end.w - word.x, h: Math.max(word.h, end.h) }
      const unit = Math.max(anchor.h, 1)
      const center = anchor.y + anchor.h / 2
      for (const candidate of values) {
        const deltaY = (candidate.y + candidate.h / 2 - center) / unit
        const deltaX = (candidate.x - anchor.x - anchor.w) / unit
        const alignment = Math.abs(candidate.x - anchor.x) / unit
        let distance = Infinity
        if (region.direction !== 'below' && Math.abs(deltaY) <= .55 && deltaX >= -.15) {
          distance = deltaX * .12 + Math.abs(deltaY) * 2
        }
        if (region.direction !== 'right' && deltaY > .55 && deltaY <= 3 && alignment <= 5) {
          distance = Math.min(distance, deltaY + alignment * .25)
        }
        if (!Number.isFinite(distance)) continue
        const { text: raw, value } = candidate
        const score = distance + (100 - candidate.confidence) / 75 - (alias.length - 1) * .4
        const previous = candidates.get(value)
        if (!previous || score < previous.score) candidates.set(value, { score, raw, value, anchor, candidate })
      }
    }
  }
  const [best, next] = [...candidates.values()].sort((a, b) => a.score - b.score)
  if (!best || (next && next.score - best.score < .5)) return { raw: '', value: '' }
  const normalize = box => ({ x: box.x / width, y: box.y / height, w: box.w / width, h: box.h / height })
  return { raw: best.raw, value: best.value, anchor: normalize(best.anchor), box: normalize(best.candidate),
    ...(best.candidate.confidence < 65 ? { review: true } : {}) }
}

async function applyTemplate(text, template, positions, width, height, readCrop) {
  const fields = { type: template.type }
  const readings = []
  const lines = text.normalize('NFC').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const regex = await regexReadings(text, template.regions)
  for (const region of template.regions) {
    let reading
    if (region.mode === 'position') {
      reading = readPosition(positions, region, width, height)
    } else if (region.mode === 'label') {
      reading = readLabel(lines, region.field, region.label)
    } else if (region.mode === 'text') {
      reading = readTextSelection(lines, region)
    } else if (region.mode === 'regex') {
      reading = regex.get(region.field)
    } else {
      const raw = scrub(await readCrop(region))
      const value = regionValue(region.field, raw)
      const fallback = value ? '' : fallbackValue(lines, region.field)
      reading = { raw, value: value || fallback, ...(fallback ? { fallback: true } : {}) }
    }
    fields[region.field] = reading.value
    readings.push({ field: region.field, ...reading })
  }
  return { fields, text, readings }
}

export function mapMobileRecognition(template, { text, lines, crops }) {
  return applyTemplate(scrub(text), template, lines, 10_000, 10_000, region => crops[region.field] ?? '')
}

let activeOcr = 0
export async function recognize(buffer, template, adaptive = false) {
  if (activeOcr >= 2) throw new Error('El OCR está ocupado. Puedes reintentar o ingresar los datos.')
  activeOcr++
  let directory
  try {
    directory = await mkdtemp(join(tmpdir(), 'evitest-'))
    const input = join(directory, 'input.jpg')
    const deadline = Date.now() + 25_000
    async function read(image, mode, format) {
      const timeout = deadline - Date.now()
      if (timeout <= 0) throw new Error('Se agotó el tiempo de OCR.')
      await writeFile(input, image, { mode: 0o600 })
      const { stdout } = await promisify(execFile)(process.env.OCR_BIN || 'tesseract',
        [input, 'stdout', '-l', process.env.OCR_LANG || 'spa', '--psm', mode,
          ...(adaptive ? ['-c', 'thresholding_method=2'] : []), ...(format ? [format] : [])],
        { timeout, maxBuffer: 512_000, env: { ...process.env, OMP_THREAD_LIMIT: '1' } })
      return format ? stdout : scrub(stdout.trim())
    }
    const text = await read(buffer, '6')
    const fields = extract(text)
    if (!template) return { fields, text }

    const { width, height } = await sharp(buffer).metadata()
    let positions = []
    if (template.regions.some(region => region.mode === 'position')) {
      try { positions = positionWords(await read(buffer, '6', 'tsv')) } catch {
        // Keep the other template methods available if coordinates could not be read.
      }
    }
    const mapped = await applyTemplate(text, template, positions, width, height, async region => {
      const left = Math.min(width - 1, Math.floor(region.x * width))
      const top = Math.min(height - 1, Math.floor(region.y * height))
      const crop = await sharp(buffer).extract({
        left, top,
        width: Math.min(width - left, Math.max(1, Math.ceil(region.w * width))),
        height: Math.min(height - top, Math.max(1, Math.ceil(region.h * height)))
      }).extend({ top: 10, bottom: 10, left: 10, right: 10, background: '#ffffff' }).jpeg().toBuffer()
      try { return await read(crop, '7') } catch { return '' }
    })
    return isTextTemplate(template.regions) ? mapped : { ...mapped, fields: { ...fields, ...mapped.fields } }
  } finally {
    activeOcr--
    if (directory) await rm(directory, { recursive: true, force: true })
  }
}

export async function exportImage(buffer, masks) {
  const { width, height } = await sharp(buffer).metadata()
  const layers = masks.map(mask => {
    const left = Math.min(width - 1, Math.floor(mask.x * width))
    const top = Math.min(height - 1, Math.floor(mask.y * height))
    return { left, top, input: { create: {
      width: Math.min(width - left, Math.max(1, Math.ceil((mask.x + mask.w) * width) - left)),
      height: Math.min(height - top, Math.max(1, Math.ceil((mask.y + mask.h) * height) - top)),
      channels: 3, background: '#000000'
    } } }
  })
  const covered = layers.length ? await sharp(buffer).composite(layers).png().toBuffer() : buffer
  return sharp(covered).resize({ width: 950, height: 1150, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 80 }).toBuffer({ resolveWithObject: true })
}

export async function makeReport(rows, format, group, origin, imageFor) {
  const groups = Map.groupBy(rows, row => row[group] || 'Sin dato')
  const names = Object.entries(labels)
  if (format === 'xlsx') {
    const workbook = new ExcelJS.Workbook()
    let index = 1
    for (const [key, entries] of groups) {
      const prefix = String(index++) + ' '
      const sheet = workbook.addWorksheet(prefix + key.replace(/[\\/*?:\[\]']/g, ' ').slice(0, 31 - prefix.length))
      sheet.columns = [...names.map(([key, header]) => ({ key, header, width: key === 'observations' ? 38 : 22 })),
        { key: 'link', header: 'Evidencia', width: 22 }]
      sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
      sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF315844' } }
      sheet.views = [{ state: 'frozen', ySplit: 1 }]
      for (const item of entries) {
        sheet.addRow({ ...item, link: { text: 'Abrir evidencia', hyperlink: origin + '/?evidence=' + item.id } })
      }
    }
    return Buffer.from(await workbook.xlsx.writeBuffer())
  }
  const children = [new Paragraph({ text: 'Reporte de evidencias QA', heading: HeadingLevel.TITLE })]
  for (const [key, entries] of groups) {
    children.push(new Paragraph({ text: labels[group] + ' · ' + key, heading: HeadingLevel.HEADING_1 }))
    for (const item of entries) {
      children.push(new Paragraph({ text: item.name || item.folio || 'Evidencia', heading: HeadingLevel.HEADING_2 }))
      for (const [field, label] of names) {
        if (field !== 'name' && item[field]) children.push(new Paragraph(label + ' — ' + item[field]))
      }
      const selectedImages = await imageFor(item)
      const images = selectedImages == null ? [] : Array.isArray(selectedImages) ? selectedImages : [selectedImages]
      for (const image of images) {
        const scale = Math.min(1, 480 / image.info.width, 580 / image.info.height)
        children.push(new Paragraph({ children: [new ImageRun({
          data: image.data, type: 'jpg', transformation: {
            width: Math.max(1, Math.round(image.info.width * scale)),
            height: Math.max(1, Math.round(image.info.height * scale))
          }
        })] }))
      }
      if (!images.length) {
        children.push(new Paragraph('Imagen omitida por configuración de privacidad.'))
      }
    }
  }
  return Packer.toBuffer(new Document({ sections: [{ children }] }))
}

export async function makeExecutionSummaryReport(cases, format, { project, lab }) {
  const statuses = ['Aprobado', 'Fallido', 'Bloqueado', 'Pendiente']
  const counts = Object.fromEntries(statuses.map(status => [status, 0]))
  for (const item of cases) counts[item.outcome] = (counts[item.outcome] || 0) + 1
  const executedCount = cases.filter(item => Number(item.evidenceCount) > 0).length
  if (format === 'xlsx') {
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Resumen de ejecución')
    sheet.columns = [
      { key: 'status', header: 'Estado', width: 18 }, { key: 'caseId', header: 'ID de caso', width: 18 },
      { key: 'variant', header: 'Variante', width: 18 }, { key: 'name', header: 'Caso de prueba', width: 48 },
      { key: 'jiraTicketUrl', header: 'Ticket Jira', width: 48 }, { key: 'evidenceCount', header: 'Evidencias', width: 14 }
    ]
    sheet.mergeCells('A1:F1')
    sheet.getCell('A1').value = 'Resumen de ejecución de pruebas'
    sheet.getCell('A1').font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } }
    sheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF315844' } }
    sheet.addRow(['Proyecto', project])
    sheet.addRow(['Laboratorio', lab || 'Todos los laboratorios del proyecto'])
    sheet.addRow(['Generado', new Date().toLocaleString('es-CL')])
    sheet.addRow([])
    sheet.addRow(['Resumen por estado'])
    sheet.addRow(['Estado', 'Casos', '% del total'])
    for (const status of statuses) {
      const row = sheet.addRow([status, counts[status], cases.length ? counts[status] / cases.length : 0])
      row.getCell(3).numFmt = '0.0%'
    }
    const totalRow = sheet.addRow(['Total', cases.length, cases.length ? 1 : 0])
    totalRow.getCell(3).numFmt = '0.0%'
    const executedRow = sheet.addRow(['Casos ejecutados', executedCount, cases.length ? executedCount / cases.length : 0])
    executedRow.getCell(3).numFmt = '0.0%'
    sheet.addRow([])
    sheet.addRow(['Matriz por estado de ejecución'])
    const header = sheet.addRow(['Estado', 'ID de caso', 'Variante', 'Caso de prueba', 'Ticket Jira', 'Evidencias'])
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF315844' } }
    const order = new Map(statuses.map((status, index) => [status, index]))
    for (const item of [...cases].sort((a, b) => order.get(a.outcome) - order.get(b.outcome)
      || String(a.caseId).localeCompare(String(b.caseId), 'es'))) {
      sheet.addRow([item.outcome, item.caseId, item.variant || '—', item.name || '—',
        item.jiraTicketUrl ? { text: item.jiraTicketUrl, hyperlink: item.jiraTicketUrl } : '—', Number(item.evidenceCount)])
    }
    sheet.views = [{ state: 'frozen', ySplit: 16 }]
    return Buffer.from(await workbook.xlsx.writeBuffer())
  }

  const borders = { top: { style: BorderStyle.SINGLE, color: 'D8E2DA' }, bottom: { style: BorderStyle.SINGLE, color: 'D8E2DA' },
    left: { style: BorderStyle.SINGLE, color: 'D8E2DA' }, right: { style: BorderStyle.SINGLE, color: 'D8E2DA' } }
  const cell = (text, header = false) => new TableCell({
    borders,
    shading: header ? { fill: '315844' } : undefined,
    children: [new Paragraph({ children: [new TextRun({ text: String(text ?? '—'), ...(header ? { color: 'FFFFFF', bold: true } : {}) })] })]
  })
  const table = rows => new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows })
  const wordStatuses = ['Aprobado', 'Fallido', 'Pendiente']
  const summaryRows = [new TableRow({ children: [cell('Estado', true), cell('Casos', true)] }),
    ...wordStatuses.map(status => new TableRow({ children: [cell(status), cell(counts[status])] })),
    new TableRow({ children: [cell('Total', true), cell(cases.length, true)] })]
  const order = new Map(wordStatuses.map((status, index) => [status, index]))
  const matrixRows = [new TableRow({ tableHeader: true, children: ['Estado', 'ID de caso', 'Variante', 'Caso de prueba', 'Evidencias']
    .map(value => cell(value, true)) }), ...[...cases].sort((a, b) => order.get(a.outcome) - order.get(b.outcome)
      || String(a.caseId).localeCompare(String(b.caseId), 'es')).map(item => new TableRow({ children: [
        cell(item.outcome), cell(item.caseId), cell(item.variant || '—'), cell(item.name || '—'), cell(Number(item.evidenceCount))
      ] }))]
  const children = [new Paragraph({ text: 'Resumen de ejecución de pruebas', heading: HeadingLevel.TITLE }),
    new Paragraph('Proyecto: ' + project), new Paragraph('Laboratorio: ' + (lab || 'Todos los laboratorios del proyecto')),
    new Paragraph('Generado: ' + new Date().toLocaleString('es-CL')),
    new Paragraph({ text: 'Resumen por estado', heading: HeadingLevel.HEADING_1 }), table(summaryRows),
    new Paragraph({ text: 'Matriz por estado de ejecución', heading: HeadingLevel.HEADING_1 }), table(matrixRows)]
  return Packer.toBuffer(new Document({ sections: [{ properties: { page: { size: { orientation: PageOrientation.LANDSCAPE } } }, children }] }))
}
