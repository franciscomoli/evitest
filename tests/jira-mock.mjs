import { createServer } from 'node:http'

const issues = new Map()
let createCount = 0
let projectReads = 0
let transitionCount = 0
const port = Number(process.env.PORT || 8788)

async function bodyOf(request) {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  return Buffer.concat(chunks)
}

function reply(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify(value))
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost')
  if (url.pathname === '/health') return reply(response, 200, { status: 'ok' })
  if (url.pathname === '/__reset' && request.method === 'POST') {
    issues.clear()
    createCount = 0
    projectReads = 0
    transitionCount = 0
    return reply(response, 200, { status: 'reset' })
  }
  if (url.pathname === '/__state') {
    return reply(response, 200, { createCount, projectReads, transitionCount, issues: [...issues.values()] })
  }

  const prefix = '/rest/api/3/'
  if (!url.pathname.startsWith(prefix)) return reply(response, 404, { errorMessages: ['Not found'] })
  const path = url.pathname.slice(prefix.length)

  if (path === 'myself' && request.method === 'GET') {
    return reply(response, 200, { accountId: 'jira-self-account', displayName: 'QA owner' })
  }
  if (path.startsWith('project/') && request.method === 'GET') {
    projectReads++
    const key = decodeURIComponent(path.slice('project/'.length))
    if (key === 'MISSING') return reply(response, 404, { errorMessages: ['No project could be found with key MISSING.'] })
    return reply(response, 200, { key, name: 'Project ' + key, issueTypes: [
      { id: '10001', name: 'Task', subtask: false }, { id: '10002', name: 'Sub-task', subtask: true }
    ] })
  }
  if (path === 'search/jql' && request.method === 'POST') {
    const query = JSON.parse((await bodyOf(request)).toString() || '{}').jql || ''
    const match = query.match(/labels\s*=\s*"([A-Za-z0-9_-]+)"/)
    const found = match && [...issues.values()].find(issue => issue.fields.labels.includes(match[1]))
    return reply(response, 200, { issues: found ? [{ id: found.id, key: found.key, fields: { summary: found.fields.summary } }] : [] })
  }
  if (path === 'issue' && request.method === 'POST') {
    const data = JSON.parse((await bodyOf(request)).toString() || '{}')
    createCount++
    const key = data.fields.project.key + '-' + (1000 + createCount)
    const issue = { id: String(2000 + createCount), key, fields: data.fields, attachments: [], comments: [], status: 'Abierto' }
    issues.set(key, issue)
    return reply(response, 201, { id: issue.id, key })
  }
  if (path.startsWith('issue/') && path.endsWith('/comment') && request.method === 'GET') {
    const key = decodeURIComponent(path.split('/')[1])
    const issue = issues.get(key)
    if (!issue) return reply(response, 404, { errorMessages: ['Issue not found'] })
    const startAt = Number(url.searchParams.get('startAt') || 0)
    const maxResults = Number(url.searchParams.get('maxResults') || 100)
    return reply(response, 200, {
      comments: issue.comments.slice(startAt, startAt + maxResults), startAt, maxResults, total: issue.comments.length
    })
  }
  if (path.startsWith('issue/') && path.endsWith('/comment') && request.method === 'POST') {
    const key = decodeURIComponent(path.split('/')[1])
    const issue = issues.get(key)
    if (!issue) return reply(response, 404, { errorMessages: ['Issue not found'] })
    const data = JSON.parse((await bodyOf(request)).toString() || '{}')
    const comment = { id: String(issue.comments.length + 1), body: data.body }
    issue.comments.push(comment)
    return reply(response, 201, comment)
  }
  if (path.startsWith('issue/') && path.endsWith('/transitions') && request.method === 'GET') {
    const key = decodeURIComponent(path.split('/')[1])
    const issue = issues.get(key)
    return issue ? reply(response, 200, { transitions: [
      { id: '31', name: 'Marcar como realizado', to: { id: '10002', name: 'Realizado' } }
    ] }) : reply(response, 404, { errorMessages: ['Issue not found'] })
  }
  if (path.startsWith('issue/') && path.endsWith('/transitions') && request.method === 'POST') {
    const key = decodeURIComponent(path.split('/')[1])
    const issue = issues.get(key)
    if (!issue) return reply(response, 404, { errorMessages: ['Issue not found'] })
    const data = JSON.parse((await bodyOf(request)).toString() || '{}')
    if (data.transition?.id !== '31') return reply(response, 400, { errorMessages: ['Invalid transition'] })
    issue.status = 'Realizado'
    transitionCount++
    response.writeHead(204)
    return response.end()
  }
  if (path.startsWith('issue/') && request.method === 'PUT') {
    const key = decodeURIComponent(path.split('/')[1])
    const issue = issues.get(key)
    if (!issue) return reply(response, 404, { errorMessages: ['Issue not found'] })
    const data = JSON.parse((await bodyOf(request)).toString() || '{}')
    issue.fields = { ...issue.fields, ...data.fields }
    response.writeHead(204)
    return response.end()
  }
  if (path.startsWith('issue/') && request.method === 'GET') {
    const key = decodeURIComponent(path.split('/')[1])
    const issue = issues.get(key)
    const fields = url.searchParams.get('fields')
    return issue ? reply(response, 200, { id: issue.id, key, fields: {
      ...(fields?.includes('status') ? { status: { name: issue.status } } : {}),
      ...(fields?.includes('attachment') ? { attachment: issue.attachments } : {})
    } })
      : reply(response, 404, { errorMessages: ['Issue not found'] })
  }
  if (path.startsWith('issue/') && path.endsWith('/attachments') && request.method === 'POST') {
    const key = decodeURIComponent(path.split('/')[1])
    const issue = issues.get(key)
    if (!issue) return reply(response, 404, { errorMessages: ['Issue not found'] })
    const content = (await bodyOf(request)).toString('latin1')
    const filename = content.match(/filename="([^"]+)"/)?.[1] || 'attachment.bin'
    const id = String(issue.attachments.length + 1)
    issue.attachments.push({ filename, id, content: 'https://jira.example.test/secure/attachment/' + id + '/' + encodeURIComponent(filename) })
    return reply(response, 200, issue.attachments)
  }
  reply(response, 404, { errorMessages: ['Not found'] })
})

server.listen(port, '0.0.0.0')
