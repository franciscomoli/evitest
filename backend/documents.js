import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { Document, HeadingLevel, ImageRun, Packer, Paragraph } from 'docx'
import ExcelJS from 'exceljs'
import sharp from 'sharp'

export const types = ['Boleta', 'Comprobante de pago', 'Nota de crédito', 'Otro']
export const results = ['Pendiente', 'Aprobado', 'Fallido', 'Bloqueado']
export const labels = {
  name: 'Nombre de la evidencia', type: 'Tipo de documento', folio: 'Folio', date: 'Fecha del documento',
  time: 'Hora', total: 'Total', store: 'Tienda', terminal: 'Caja o terminal', payment: 'Medio de pago',
  originalFolio: 'Folio de venta original', project: 'Proyecto', cycle: 'Ciclo', caseId: 'ID de caso',
  variant: 'Variante', execution: 'Ejecución', result: 'Resultado', environment: 'Ambiente',
  testUser: 'Usuario de prueba', observations: 'Observaciones', status: 'Revisión'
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

export async function recognizableImage(buffer) {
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
      .flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toBuffer()
  }
}

export const templateFields = ['folio', 'date', 'time', 'total', 'store', 'terminal', 'payment', 'originalFolio']

const regionPatterns = {
  folio: /^[\s#:]*(\d[\d-]*)\s*$/,
  originalFolio: /^[\s#:]*(\d[\d-]*)\s*$/,
  total: /^\s*\$?\s*(\d+(?:[.,]\d+)*)\s*$/,
  date: /^\s*(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4}|\d{4}-\d{2}-\d{2})\s*$/,
  time: /^\s*((?:[01]\d|2[0-3]):[0-5]\d)(?::[0-5]\d)?\s*$/
}

function regionValue(field, raw) {
  const pattern = regionPatterns[field]
  if (!pattern) return raw.length <= 120 && !raw.includes('[dato oculto]') ? raw : ''
  const match = raw.match(pattern)?.[1]
  if (!match) return ''
  if (field !== 'date') return match
  const value = extract(match).date
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && value >= '1000' ? value : ''
}

let activeOcr = 0
export async function recognize(buffer, template) {
  if (activeOcr >= 2) throw new Error('El OCR está ocupado. Puedes reintentar o ingresar los datos.')
  activeOcr++
  let directory
  try {
    directory = await mkdtemp(join(tmpdir(), 'evitest-'))
    const input = join(directory, 'input.jpg')
    const deadline = Date.now() + 25_000
    async function read(image, mode) {
      const timeout = deadline - Date.now()
      if (timeout <= 0) throw new Error('Se agotó el tiempo de OCR.')
      await writeFile(input, image, { mode: 0o600 })
      const { stdout } = await promisify(execFile)(process.env.OCR_BIN || 'tesseract',
        [input, 'stdout', '-l', process.env.OCR_LANG || 'spa', '--psm', mode],
        { timeout, maxBuffer: 512_000, env: { ...process.env, OMP_THREAD_LIMIT: '1' } })
      return scrub(stdout.trim())
    }
    const text = await read(buffer, '6')
    const fields = extract(text)
    if (!template) return { fields, text }

    fields.type = template.type
    const { width, height } = await sharp(buffer).metadata()
    const readings = []
    for (const region of template.regions) {
      let raw = ''
      let value = ''
      if (region.mode === 'label') {
        const prefix = region.label.toLocaleLowerCase('es')
        const candidates = text.split(/\r?\n/).map(line => line.trim()).filter(line =>
          line.toLocaleLowerCase('es').startsWith(prefix) && /^[\s:$#]|^$/.test(line.slice(prefix.length)))
        raw = candidates.length === 1 ? candidates[0].slice(prefix.length).replace(/^\s*[:#]?\s*/, '') : ''
        value = regionValue(region.field, raw)
      } else {
        const left = Math.min(width - 1, Math.floor(region.x * width))
        const top = Math.min(height - 1, Math.floor(region.y * height))
        const crop = await sharp(buffer).extract({
          left, top,
          width: Math.min(width - left, Math.max(1, Math.ceil(region.w * width))),
          height: Math.min(height - top, Math.max(1, Math.ceil(region.h * height)))
        }).extend({ top: 10, bottom: 10, left: 10, right: 10, background: '#ffffff' }).jpeg().toBuffer()
        try {
          raw = await read(crop, '7')
          value = regionValue(region.field, raw)
        } catch {
          // Keep the general OCR result available for the other fields when a region fails.
        }
      }
      fields[region.field] = value
      readings.push({ field: region.field, raw, value })
    }
    return { fields, text, readings }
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
      const image = await imageFor(item)
      if (image) {
        const scale = Math.min(1, 480 / image.info.width, 580 / image.info.height)
        children.push(new Paragraph({ children: [new ImageRun({
          data: image.data, type: 'jpg', transformation: {
            width: Math.max(1, Math.round(image.info.width * scale)),
            height: Math.max(1, Math.round(image.info.height * scale))
          }
        })] }))
      } else {
        children.push(new Paragraph('Imagen omitida por configuración de privacidad.'))
      }
    }
  }
  return Packer.toBuffer(new Document({ sections: [{ children }] }))
}
