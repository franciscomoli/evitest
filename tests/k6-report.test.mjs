import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { test } from 'node:test'
import { k6OriginalPolicy, renderK6Report, renderOriginalK6Report } from '../backend/k6-report.js'

function report(events) {
  const payload = gzipSync(Buffer.from(events.map(event => JSON.stringify(event)).join('\n'))).toString('base64')
  return `<html><script id="data" type="application/json; charset=utf-8; gzip; base64">${payload}</script></html>`
}

test('renderiza métricas k6, gráficas y umbrales escapando valores controlados por el reporte', () => {
  const html = report([
    { event: 'param', data: { aggregates: { counter: ['count', 'rate'], trend: ['p(95)'], gauge: ['value'] } } },
    { event: 'start', data: [[1000]] },
    { event: 'metric', data: {
      http_reqs: { type: 'counter' }, http_req_duration: { type: 'trend', contains: 'time' },
      '<img src=x onerror=alert(1)>': { type: 'gauge' }, time: { type: 'gauge' }
    } },
    { event: 'snapshot', data: [[1], [12, 22.4], [0, 1], [1000]] },
    { event: 'snapshot', data: [[2], [22, 32.4], [10, 2], [11000]] },
    { event: 'cumulative', data: [[3], [25, 42.5], [20, 2], [11000]] },
    { event: 'threshold', data: { 'http_req_duration': ['p(95)<500', '<script>alert(1)</script>'] } }
  ])
  const output = renderK6Report(html)
  assert.match(output, /Reporte k6/)
  assert.match(output, /Solicitudes HTTP/)
  assert.match(output, /Latencia p95/)
  assert.match(output, /Evolución/)
  assert.match(output, /&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.match(output, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.doesNotMatch(output, /<img src=x/)
})

test('devuelve salida vacía para contenido malformado, métricas incompletas o eventos vacíos', () => {
  assert.equal(renderK6Report('<script id="data" type="application/json; charset=utf-8; gzip; base64">***</script>'), '')
  assert.equal(renderK6Report(report([{ event: 'snapshot', data: [] }])), '')
  assert.equal(renderK6Report(report([
    { event: 'param', data: { aggregates: { counter: ['count'] } } },
    { event: 'metric', data: { http_reqs: { type: 'counter' } } },
    { event: 'cumulative', data: [] }
  ])), '')
  assert.equal(renderK6Report(report([{ event: 'start', data: [] }])), '')
})

test('no muestra el HTML original k6 sin assets y datos que coincidan con la política de confianza', () => {
  assert.match(k6OriginalPolicy, /default-src 'none'/)
  assert.equal(renderOriginalK6Report('<html><script>inseguro</script></html>'), '')
  assert.equal(renderOriginalK6Report(report([{ event: 'cumulative', data: ['javascript:alert(1)'] }])), '')
})
