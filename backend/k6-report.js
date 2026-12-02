import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'

const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const format = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 3 })
const metrics = [
  { metric: 'http_reqs', stat: 'count', label: 'Solicitudes HTTP', unit: '' },
  { metric: 'http_req_failed', stat: 'rate', label: 'Solicitudes fallidas', unit: '%', scale: 100 },
  { metric: 'http_req_duration', stat: 'p(95)', label: 'Latencia p95', unit: 'ms' },
  { metric: 'iterations', stat: 'count', label: 'Iteraciones', unit: '' }
]
const charts = [
  { metric: 'vus', stat: 'value', label: 'Usuarios virtuales', unit: 'VU' },
  { metric: 'http_reqs', stat: 'rate', label: 'Solicitudes por segundo', unit: 'req/s' },
  metrics[2], metrics[1]
]

const dataType = 'application/json; charset=utf-8; gzip; base64'
// Web Dashboard assets from k6 v1.7.1, verified against a fresh export from the installed binary.
const originalScriptHash = 'KI0/uwI6Xl9aoNCJgVB4WqhcE4+wx4JV7BuvdaCApz0='
const originalStyleHash = 'crtWXJBAyV1nl74ZUDt4pY10woug2aM36Rqy2J26RDE='
export const k6OriginalPolicy = "sandbox allow-scripts; default-src 'none'; script-src 'sha256-"
  + originalScriptHash + "'; style-src 'sha256-" + originalStyleHash
  + "'; style-src-attr 'unsafe-inline'; img-src data:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"

function encodedEvents(html) {
  for (const tag of html.matchAll(/<script\b([^<>]*)>/gi)) {
    const attributes = tag[1]
    if (!/\sid\s*=\s*(['"])data\1(?:\s|$)/i.test(attributes)
      || !/\stype\s*=\s*(['"])application\/json;\s*charset=utf-8;\s*gzip;\s*base64\1(?:\s|$)/i.test(attributes)) continue
    const body = html.slice(tag.index + tag[0].length)
    const end = body.search(/<\/script\s*>/i)
    if (end < 0) return
    const encoded = body.slice(0, end).replace(/\s/g, '')
    if (/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return encoded
    return
  }
}

function readEvents(encoded) {
  if (!encoded) return
  try {
    return gunzipSync(Buffer.from(encoded, 'base64'), { maxOutputLength: 8 * 1024 * 1024 })
      .toString('utf8').split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line))
  } catch {
    return
  }
}

function safeOriginalData(events) {
  if (!events?.length) return false
  const pending = [events]
  while (pending.length) {
    const value = pending.pop()
    if (typeof value === 'string' && /<\s*\/?\s*[a-z!]|javascript\s*:/i.test(value)) return false
    if (!value || typeof value !== 'object') continue
    for (const [key, item] of Object.entries(value)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) return false
      pending.push(key, item)
    }
  }
  return true
}

function verifiedAsset(html, opening, closing, expected) {
  const tag = opening.exec(html)
  if (!tag) return
  const start = tag.index + tag[0].length
  const end = html.indexOf(closing, start)
  if (end < 0) return
  const asset = html.slice(start, end).replace(/\r\n?/g, '\n')
  if (createHash('sha256').update(asset).digest('base64') === expected) return asset
}

export function renderOriginalK6Report(html) {
  const script = verifiedAsset(html, /<script\s+type="module"(?:\s+crossorigin)?>/i, '</script>', originalScriptHash)
  if (!script) return ''
  const style = verifiedAsset(html, /<style(?:\s+rel="stylesheet")?(?:\s+crossorigin)?>/i, '</style>', originalStyleHash)
  if (!style) return ''
  const encoded = encodedEvents(html)
  if (!safeOriginalData(readEvents(encoded))) return ''
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>k6 report</title><script type="module" crossorigin>${script}</script><style>${style}</style>
    <body><div id="root"></div><script id="data" type="${dataType}">${encoded}</script></body></html>`
}

function display(value, { scale = 1, unit }) {
  return Number.isFinite(value) ? format.format(value * scale) + (unit ? ' ' + unit : '') : '—'
}

function chart(spec, snapshots, start) {
  const points = snapshots.flatMap(snapshot => {
    const t = snapshot.time?.value
    const v = snapshot[spec.metric]?.[spec.stat]
    return Number.isFinite(t) && Number.isFinite(v) && v >= 0 ? [[t, v]] : []
  })
  if (points.length < 2) return ''
  const first = Number.isFinite(start) && start <= points[0][0] ? start : points[0][0]
  const last = points.at(-1)[0]
  if (last <= first) return ''
  const max = points.reduce((top, [, value]) => Math.max(top, value), 0)
  const coordinates = points.map(([time, value]) =>
    ((time - first) / (last - first) * 400).toFixed(2) + ',' + (90 - (max ? value / max : 0) * 80).toFixed(2)).join(' ')
  return `<figure class="k6-chart"><figcaption><strong>${spec.label}</strong><span>Máx. ${display(max, spec)}</span></figcaption>
    <svg viewBox="0 0 400 92" role="img" aria-label="${spec.label} durante la prueba">
      <path d="M0 90H400 M0 50H400 M0 10H400" stroke="#dbe5df" stroke-width="1" fill="none"/>
      <polyline points="${coordinates}" stroke="#277757" stroke-width="2" vector-effect="non-scaling-stroke" fill="none"/>
    </svg><div class="k6-axis"><span>0 s</span><span>${format.format((last - first) / 1000)} s</span></div></figure>`
}

export function renderK6Report(html) {
  const events = readEvents(encodedEvents(html))
  if (!events) return ''
  const definitions = new Map()
  const snapshots = []
  let aggregates
  let cumulative
  let start
  let threshold
  for (const { event, data } of events.filter(item => item && typeof item === 'object')) {
    if (event === 'param') aggregates = data?.aggregates
    if (event === 'start') start = data?.[0]?.[0]
    if (event === 'threshold') threshold = data
    if (event === 'metric' && data && typeof data === 'object') {
      for (const [name, definition] of Object.entries(data)) definitions.set(name, definition)
    }
    if (!aggregates || !Array.isArray(data) || !['snapshot', 'cumulative'].includes(event)) continue
    const names = [...definitions.keys()].sort()
    if (names.length !== data.length) continue
    const values = Object.create(null)
    for (const [index, name] of names.entries()) {
      const type = definitions.get(name)?.type
      if (typeof type !== 'string' || !Object.hasOwn(aggregates, type)) continue
      const stats = aggregates[type]
      if (!Array.isArray(stats) || !Array.isArray(data[index])) continue
      values[name] = Object.fromEntries(stats.flatMap((stat, i) =>
        typeof stat === 'string' && Number.isFinite(data[index][i]) ? [[stat, data[index][i]]] : []))
    }
    if (event === 'snapshot') snapshots.push(values)
    else cumulative = values
  }
  if ((!cumulative || !Object.keys(cumulative).length) && !snapshots.length) return ''
  const cards = metrics.flatMap(spec => {
    const value = cumulative?.[spec.metric]?.[spec.stat]
    return Number.isFinite(value) ? [`<div><span>${spec.label}</span><strong>${display(value, spec)}</strong></div>`] : []
  }).join('')
  const graph = charts.map(spec => chart(spec, snapshots, start)).join('')
  const rows = Object.entries(cumulative ?? {}).filter(([name]) => name !== 'time').map(([name, values]) => {
    const { type, contains } = definitions.get(name) ?? {}
    const unit = contains === 'time' ? 'ms' : contains === 'data' ? 'B' : ''
    const cells = Object.entries(values).map(([stat, value]) => {
      const spec = type === 'rate' ? { unit: '%', scale: 100 } : { unit: stat === 'rate' ? unit + '/s' : unit }
      return escape(stat) + ': ' + display(value, spec)
    }).join(' · ')
    return '<tr><th scope="row">' + escape(name) + '</th><td>' + cells + '</td></tr>'
  }).join('')
  const thresholds = threshold && !Array.isArray(threshold) && typeof threshold === 'object'
    ? Object.entries(threshold).flatMap(([name, values]) => Array.isArray(values)
      ? values.filter(value => typeof value === 'string').map(value => '<li><code>' + escape(name) + ' · ' + escape(value) + '</code></li>')
      : []).join('') : ''
  return '<h1>Reporte k6</h1>'
    + (cards ? '<section class="k6-stats">' + cards + '</section>' : '')
    + (graph ? '<h2>Evolución</h2><section class="k6-charts">' + graph + '</section>' : '')
    + (thresholds ? '<h2>Umbrales reportados</h2><ul>' + thresholds + '</ul>' : '')
    + (rows ? '<h2>Métricas acumuladas</h2><table><thead><tr><th>Métrica</th><th>Valores</th></tr></thead><tbody>' + rows + '</tbody></table>' : '')
}
