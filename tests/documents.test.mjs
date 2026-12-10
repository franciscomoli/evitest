import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import ExcelJS from 'exceljs'
import sharp from 'sharp'
import { exportImage, extract, makeExecutionSummaryReport, makeReport, mapMobileRecognition, recognizableImage, recognize, scrub } from '../backend/documents.js'

test('una plantilla desde texto vuelve a extraer valores nuevos y deja ambigüedades para revisión', async () => {
  const template = { type: 'Boleta', regions: [
    { mode: 'text', field: 'total', before: 'TOTAL A PAGAR', after: 'CLP', previous: '' },
    { mode: 'text', field: 'store', before: '', after: '', previous: 'Tienda' },
    { mode: 'text', field: 'terminal', before: '', after: 'Terminal', previous: '' }
  ] }
  const read = text => mapMobileRecognition(template, { text, lines: [], crops: {} })
  const result = await read('TOTAL A PAGAR $12.490 clp\nTIENDA\nSucursal Centro\n03 Terminal')
  assert.deepEqual(result.fields, { type: 'Boleta', total: '12.490', store: 'Sucursal Centro', terminal: '03' })
  const ambiguous = await read('TOTAL A PAGAR $12.490 CLP\nTOTAL A PAGAR $19.490 CLP')
  assert.equal(ambiguous.fields.total, '')
  assert.equal(ambiguous.readings[0].review, true)
})

test('extrae fecha corta y hora de las columnas de la boleta bajo FECHA HORA', async () => {
  const previous = 'FECHA HORA LOCAL CA: TRX ID'
  const template = { type: 'Boleta', regions: [
    { mode: 'text', field: 'date', before: '', after: '', previous, column: 0 },
    { mode: 'text', field: 'time', before: '', after: '', previous, column: 1 }
  ] }
  const read = async row => mapMobileRecognition(template, {
    text: 'SALDO DE PUNTOS al. 06-11-2026: 5193\n' + previous + '\n' + row + '\nATENDIDO POR: 0012',
    lines: [], crops: {}
  })
  const result = await read('03/12/26 :15:03 1501:03 007040')
  assert.deepEqual(result.fields, { type: 'Boleta', date: '2026-12-03', time: '15:03' })
  assert.equal(result.readings[1].review, true)
  const next = await read('04/12/26 17:41:02 1501:04 007041')
  assert.deepEqual(next.fields, { type: 'Boleta', date: '2026-12-04', time: '17:41' })
  assert.equal(next.readings[1].review, undefined)
  assert.equal((await read('31/02/26 17:41:02 1501:04 007041')).fields.date, '')
})

test('las palabras clave recuperan fecha y hora flexibles y descartan otros montos', async () => {
  const template = { type: 'Boleta', regions: [
    { mode: 'text', field: 'date', keywords: ['FECHA HORA'] },
    { mode: 'text', field: 'time', keywords: ['FECHA HORA'] },
    { mode: 'text', field: 'total', keywords: ['TOTAL A PAGAR', 'TOTAL'] }
  ] }
  const read = text => mapMobileRecognition(template, { text, lines: [], crops: {} })
  const heading = 'SALDO DE PUNTOS 06-11-2026\nFECHA.  HORA LOCAL CA: TRX ID'
  const captured = await read(heading + '\n03/12/26 :15:03 1501:03 007040\nSUB TOTAL $1.398\nTOTAL. IVA 19,00% $254\nTOTAL: $1.590')
  assert.deepEqual(captured.fields, { type: 'Boleta', date: '2026-12-03', time: '15:03', total: '1.590' })
  assert.equal(captured.readings[1].review, true)
  const changed = await read('FECHA HORA 04/12/26 17:20:58\nTOTAL $999\nTOTAL A PAGAR\n$2.490')
  assert.deepEqual(changed.fields, { type: 'Boleta', date: '2026-12-04', time: '17:20', total: '2.490' })
  assert.equal((await read('TOTAL $1.590\nTOTAL $2.590')).readings[2].review, true)
})

test('el mapeo Regex usa capturas y descarta valores distintos para el mismo campo', async () => {
  const template = { type: 'Comprobante de pago', regions: [
    { field: 'total', mode: 'regex', pattern: String.raw`^TOTAL[ \t]*\$(?<valor>[\d.]+)` },
    { field: 'date', mode: 'regex', pattern: String.raw`^FECHA[ \t]*(\d{2}/\d{2}/\d{2})` }
  ] }
  const read = text => mapMobileRecognition(template, { text, lines: [], crops: {} })
  const result = await read('SUBTOTAL $200\nTOTAL $12.490\nFECHA 03/12/26')
  assert.deepEqual(result.fields, { type: 'Comprobante de pago', total: '12.490', date: '2026-12-03' })
  const ambiguous = await read('TOTAL $12.490\nTOTAL $15.490')
  assert.equal(ambiguous.fields.total, '')
  assert.equal(ambiguous.readings[0].review, true)
})

test('el mapeo Regex cancela expresiones que exceden el tiempo disponible', async () => {
  const template = { type: 'Boleta', regions: [{ field: 'store', mode: 'regex', pattern: '^(a+)+$' }] }
  await assert.rejects(mapMobileRecognition(template, { text: 'a'.repeat(45) + '!', lines: [], crops: {} }),
    { status: 422 })
})

test('distingue el folio de la nota de crédito del folio de la venta original', () => {
  const fields = extract('NOTA DE CRÉDITO\nFolio de venta original: 40971\nFolio: 20458\nFecha: 3/5/2026 13:07\nTotal: $9.990')
  assert.equal(fields.type, 'Nota de crédito')
  assert.equal(fields.folio, '20458')
  assert.equal(fields.originalFolio, '40971')
  assert.equal(fields.date, '2026-05-03')
  assert.equal(fields.time, '13:07')
  assert.equal(fields.total, '9.990')
})

test('una referencia de venta sola no se asigna como folio del documento', () => {
  const fields = extract('NOTA DE CRÉDITO\nFolio de venta original: 40971')
  assert.equal(fields.folio, '')
  assert.equal(fields.originalFolio, '40971')
  assert.equal(fields.total, '')
})

test('acepta los prefijos de folio de boletas y comprobantes', () => {
  assert.equal(extract('BOLETA N°20458').folio, '20458')
  assert.equal(extract('COMPROBANTE No. 20458').folio, '20458')
})

test('reconoce tipos de documento y deja vacíos los campos ausentes', () => {
  assert.equal(extract('BOLETA ELECTRÓNICA').type, 'Boleta')
  assert.equal(extract('COMPROBANTE DE PAGO').type, 'Comprobante de pago')
  assert.deepEqual(extract(''), {
    type: 'Otro', folio: '', date: '', time: '', total: '', store: '', terminal: '', payment: '', originalFolio: ''
  })
})

test('oculta números largos con separadores antes de devolver texto o campos', () => {
  assert.equal(scrub('Tarjeta 4111 1111-1111.1111 / folio 20458'), 'Tarjeta [dato oculto] / folio 20458')
  assert.equal(extract('Folio: 1234567890123').folio, '')
})

test('valida imágenes y convierte PNG a JPEG para el OCR', async () => {
  const png = await sharp({
    create: { width: 25, height: 10, channels: 4, background: '#00000000' }
  }).png().toBuffer()
  const { mime, jpeg } = await recognizableImage(png)
  assert.equal(mime, 'image/png')
  const { width, height, format } = await sharp(jpeg).metadata()
  assert.deepEqual({ width, height, format }, { width: 25, height: 10, format: 'jpeg' })
  await assert.rejects(recognizableImage(Buffer.from('archivo inválido')), /JPG, PNG o WebP/)
})

test('acepta formatos JPEG y WebP de una sola imagen', async () => {
  const options = { create: { width: 12, height: 10, channels: 3, background: 'white' } }
  for (const format of ['jpeg', 'webp']) {
    const buffer = await sharp(options).toFormat(format).toBuffer()
    assert.equal((await recognizableImage(buffer)).mime, 'image/' + format)
  }
  const animatedWebp = Buffer.from('UklGRoQAAABXRUJQVlA4WAoAAAACAAAAAQAAAQAAQU5JTQYAAAD/////AABBTk1GKAAAAAAAAAAAAAEAAAEAAGQAAAJWUDhMDwAAAC8BQAAABxD9j/4HIqL/AQBBTk1GKAAAAAAAAAAAAAEAAAEAAGQAAABWUDhMDwAAAC8BQAAAB9D/iP4HIqL/AQA=', 'base64')
  await assert.rejects(recognizableImage(animatedWebp), /JPG, PNG o WebP/)
})

test('aplica la máscara de privacidad solo sobre el área elegida al exportar', async () => {
  const original = await sharp({
    create: { width: 100, height: 100, channels: 3, background: '#ffffff' }
  }).png().toBuffer()
  const result = await exportImage(original, [{ x: .25, y: .25, w: .5, h: .5 }])
  const { data, info } = await sharp(result.data).raw().toBuffer({ resolveWithObject: true })
  const pixel = (x, y) => data[(y * info.width + x) * info.channels]
  assert.ok(pixel(50, 50) < 15)
  assert.ok(pixel(5, 5) > 240)
})

test('el Excel agrupa por caso, conserva el folio y enlaza la evidencia', async () => {
  const rows = [{ id: 'pos-1', name: 'Venta', caseId: 'Caja/01', folio: '00204' }]
  const file = await makeReport(rows, 'xlsx', 'caseId', 'https://evitest.test', () => assert.fail('Excel no solicita imágenes'))
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(file)
  const sheet = workbook.getWorksheet(1)
  assert.equal(sheet.name, '1 Caja 01')
  const headers = sheet.getRow(1).values
  assert.equal(sheet.getRow(2).getCell(headers.indexOf('Folio')).value, '00204')
  assert.deepEqual(sheet.getRow(2).getCell(headers.indexOf('Evidencia')).value, {
    text: 'Abrir evidencia', hyperlink: 'https://evitest.test/?evidence=pos-1'
  })
})

test('el Excel de resumen cuenta estados y ordena la matriz por resultado y caso', async () => {
  const cases = [
    { outcome: 'Pendiente', caseId: 'TC-3', variant: '', name: '', evidenceCount: 0 },
    { outcome: 'Aprobado', caseId: 'TC-9', variant: 'POS', name: 'Caso Z', evidenceCount: 1 },
    { outcome: 'Fallido', caseId: 'TC-2', variant: '', name: 'Caso fallido', evidenceCount: 2 },
    { outcome: 'Aprobado', caseId: 'TC-1', variant: '', name: 'Caso A', evidenceCount: 3 }
  ]
  const bytes = await makeExecutionSummaryReport(cases, 'xlsx', { project: 'Salesforce', lab: 'REGRESION' })
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(bytes)
  const sheet = workbook.getWorksheet('Resumen de ejecución')
  assert.equal(sheet.getCell('A1').value, 'Resumen de ejecución de pruebas')
  assert.deepEqual([sheet.getCell('B2').value, sheet.getCell('B3').value], ['Salesforce', 'REGRESION'])
  assert.deepEqual([sheet.getCell('A8').value, sheet.getCell('B8').value,
    sheet.getCell('A9').value, sheet.getCell('B9').value,
    sheet.getCell('A10').value, sheet.getCell('B10').value,
    sheet.getCell('A11').value, sheet.getCell('B11').value],
  ['Aprobado', 2, 'Fallido', 1, 'Pendiente', 1, 'Total', 4])
  assert.deepEqual([sheet.getCell('A15').value, sheet.getCell('B15').value, sheet.getCell('C15').value,
    sheet.getCell('D15').value, sheet.getCell('E15').value], ['Aprobado', 'TC-1', '—', 'Caso A', 3])
  assert.deepEqual([sheet.getCell('A16').value, sheet.getCell('B16').value], ['Aprobado', 'TC-9'])
  assert.deepEqual([sheet.getCell('A17').value, sheet.getCell('A18').value], ['Fallido', 'Pendiente'])
})

test('el Word de resumen incluye la matriz y admite un proyecto sin laboratorio específico', async () => {
  const bytes = await makeExecutionSummaryReport([
    { outcome: 'Aprobado', caseId: 'TC-1', variant: '', name: 'Caso aprobado', evidenceCount: 1 }
  ], 'docx', { project: 'Salesforce' })
  assert.equal(bytes.subarray(0, 4).toString('hex'), '504b0304')
  assert.ok(bytes.length > 1000)
})

test('Word incluye la imagen disponible y omite la imagen según la configuración de privacidad', async () => {
  const rows = [{ id: 'pos-1', name: 'Venta', caseId: 'TC-01', folio: '204' }]
  const source = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'white' } }).jpeg().toBuffer()
  const withImage = await makeReport(rows, 'docx', 'caseId', 'https://evitest.test', () => exportImage(source, []))
  const withoutImage = await makeReport(rows, 'docx', 'caseId', 'https://evitest.test', () => null)
  assert.ok(withImage.includes(Buffer.from('word/media/')))
  assert.ok(!withoutImage.includes(Buffer.from('word/media/')))
})

async function ocrFixture(t, { document = '', crop, tsv = '', failDocument = false, failTsv = false } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'evitest-test-ocr-'))
  const bin = join(directory, 'ocr-fixture.cjs')
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(bin, `#!/usr/bin/env node
const mode = process.argv.at(-1)
const cropMode = mode === '7'
if (mode === 'tsv' ? ${failTsv} : cropMode ? ${crop === undefined} : ${failDocument}) process.exit(1)
process.stdout.write(mode === 'tsv' ? ${JSON.stringify(tsv)}
  : cropMode ? ${JSON.stringify(crop ?? '')} : ${JSON.stringify(document)})
`, { mode: 0o700 })
  const previousBin = process.env.OCR_BIN
  const previousLang = process.env.OCR_LANG
  process.env.OCR_BIN = bin
  process.env.OCR_LANG = 'spa'
  t.after(() => {
    if (previousBin === undefined) delete process.env.OCR_BIN
    else process.env.OCR_BIN = previousBin
    if (previousLang === undefined) delete process.env.OCR_LANG
    else process.env.OCR_LANG = previousLang
  })
  return sharp({ create: { width: 40, height: 30, channels: 3, background: 'white' } }).jpeg().toBuffer()
}

test('el OCR por plantilla combina recuadros y etiquetas y devuelve campos sin lectura', async t => {
  const image = await ocrFixture(t, {
    document: 'BOLETA\nFolio: 900\nFECHA: 29/2/2024\nHora: 13:05:57\nTotal: $500\nTOTAL: $400\nTienda: Centro\nCAJA: 4111 1111 1111 1111\nORIGINALIDAD: 555',
    crop: '00204'
  })
  const result = await recognize(image, { type: 'Nota de crédito', regions: [
    { field: 'folio', mode: 'crop', x: .75, y: .6, w: .25, h: .4 },
    ...Object.entries({ date: 'fecha', time: 'hora', total: 'total', store: 'tienda', terminal: 'caja', originalFolio: 'original' })
      .map(([field, label]) => ({ field, mode: 'label', label }))
  ] })
  assert.equal(result.fields.type, 'Nota de crédito')
  assert.deepEqual(Object.fromEntries(result.readings.map(({ field, value }) => [field, value])), {
    folio: '00204', date: '2024-02-29', time: '13:05', total: '', store: 'Centro', terminal: '', originalFolio: ''
  })
  assert.ok(result.text.includes('[dato oculto]'))
})

test('un recuadro fallido conserva una lectura general inequívoca y la marca para revisión', async t => {
  const image = await ocrFixture(t, { document: 'BOLETA\nFolio: 900\nFecha: 29/2/2025\nTotal: $500' })
  const result = await recognize(image, { type: 'Boleta', regions: [
    { field: 'folio', mode: 'crop', x: .1, y: .1, w: .5, h: .5 },
    { field: 'date', mode: 'label', label: 'fecha' }
  ] })
  assert.equal(result.fields.total, '500')
  assert.deepEqual(result.readings, [
    { field: 'folio', raw: '', value: '900', fallback: true },
    { field: 'date', raw: '29/2/2025', value: '' }
  ])
})

test('el OCR limita las lecturas simultáneas y libera capacidad tras un fallo del proceso', async t => {
  const image = await ocrFixture(t, { failDocument: true })
  const first = recognize(image)
  const second = recognize(image)
  const failures = Promise.allSettled([first, second])
  await assert.rejects(recognize(image), /OCR está ocupado/)
  for (const failure of await failures) {
    assert.equal(failure.status, 'rejected')
    assert.equal(failure.reason.code, 1)
  }
  await assert.rejects(recognize(image), { code: 1 })
})

test('el modo general produce texto y campos sin necesitar una plantilla', async t => {
  const image = await ocrFixture(t, { document: 'BOLETA\nFolio: 00204' })
  const result = await recognize(image)
  assert.equal(result.fields.folio, '00204')
  assert.equal(result.text, 'BOLETA\nFolio: 00204')
  assert.equal(result.readings, undefined)
})

test('las etiquetas recuperan montos y rechazan fechas fuera del rango admitido y texto demasiado largo', async t => {
  const image = await ocrFixture(t, {
    document: 'Total a pagar: $9.990\nFecha: 0999-01-01\nTienda: ' + 'A'.repeat(121)
  })
  const fields = await recognize(image, { type: 'Boleta', regions: [
    { field: 'total', mode: 'label', label: 'total a pagar' },
    { field: 'date', mode: 'label', label: 'fecha' },
    { field: 'store', mode: 'label', label: 'tienda' }
  ] })
  assert.equal(fields.fields.total, '9.990')
  assert.equal(fields.fields.date, '')
  assert.equal(fields.fields.store, '')
})

test('las etiquetas toleran tildes y espacios y leen un total en la línea siguiente', async t => {
  const image = await ocrFixture(t, { document: 'FÓLIO   ORIGINAL: 40971\nTOTAL  A PAGAR:\n$9.990' })
  const result = await recognize(image, { type: 'Nota de crédito', regions: [
    { field: 'originalFolio', mode: 'label', label: 'folio original' },
    { field: 'total', mode: 'label', label: 'total a pagar' }
  ] })
  assert.equal(result.fields.originalFolio, '40971')
  assert.equal(result.fields.total, '9.990')
})

test('un recuadro sin lectura no sugiere un folio general ambiguo', async t => {
  const image = await ocrFixture(t, { document: 'BOLETA\nFolio: 900\nFolio: 901' })
  const result = await recognize(image, { type: 'Boleta', regions: [
    { field: 'folio', mode: 'crop', x: .1, y: .1, w: .5, h: .5 }
  ] })
  assert.deepEqual(result.readings, [{ field: 'folio', raw: '', value: '' }])
})

test('la búsqueda por posición ignora SUBTOTAL, marca baja confianza y rechaza un empate', async t => {
  const tsv = [
    [1, 1, 1, 1, 3, 9, 5, 98, 'SUBTOTAL:'],
    [1, 1, 2, 20, 3, 8, 5, 98, '1.000'],
    [1, 2, 1, 1, 10, 9, 5, 98, 'TOTAL:'],
    [1, 2, 2, 20, 10, 8, 5, 61, '9.990'],
    [1, 3, 1, 1, 20, 9, 5, 98, 'FOLIO:'],
    [1, 3, 2, 20, 20, 8, 5, 95, '20458'],
    [1, 4, 1, 1, 26, 9, 4, 98, 'FOLIO:'],
    [1, 4, 2, 20, 26, 8, 4, 95, '20955']
  ].map(([block, ...row]) => [5, 1, block, 1, ...row].join('\t')).join('\n')
  const image = await ocrFixture(t, { tsv })
  const result = await recognize(image, { type: 'Boleta', regions: [
    { field: 'total', mode: 'position', aliases: ['TOTAL'], direction: 'right', zone: 'any' },
    { field: 'folio', mode: 'position', aliases: ['FOLIO'], direction: 'right', zone: 'any' }
  ] })
  assert.equal(result.fields.total, '9.990')
  assert.equal(result.readings[0].review, true)
  assert.equal(result.readings[0].box.x, .5)
  assert.equal(result.fields.folio, '')
})

test('la posición debajo de la etiqueta se conserva si falla la lectura TSV auxiliar', async t => {
  const image = await ocrFixture(t, { document: 'BOLETA\nFolio: 900', failTsv: true })
  const result = await recognize(image, { type: 'Boleta', regions: [
    { field: 'total', mode: 'position', aliases: ['TOTAL'], direction: 'below', zone: 'any' }
  ] })
  assert.equal(result.fields.folio, '900')
})

test('la posición debajo reconoce un monto alineado con su etiqueta', async t => {
  const tsv = [
    [1, 1, 1, 10, 10, 4, 4, 98, 'TOTAL:'],
    [1, 2, 1, 10, 18, 7, 4, 98, '9.990']
  ].map(([block, ...row]) => [5, 1, block, 1, ...row].join('\t')).join('\n')
  const image = await ocrFixture(t, { document: 'TOTAL\n9.990', tsv })
  const result = await recognize(image, { type: 'Boleta', regions: [
    { field: 'total', mode: 'position', aliases: ['TOTAL'], direction: 'below', zone: 'any' }
  ] })
  assert.equal(result.fields.total, '9.990')
})
