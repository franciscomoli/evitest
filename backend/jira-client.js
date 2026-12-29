const defaultSite = 'https://cencosud.atlassian.net'

function cleanSite(value) {
  let url
  try { url = new URL(value || defaultSite) } catch { throw new Error('Revisa la URL configurada de Jira.') }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Revisa la URL configurada de Jira.')
  }
  return url.origin
}

function jiraKeyFromUrl(value) {
  if (typeof value !== 'string') return ''
  let path
  try { path = new URL(value).pathname } catch { return '' }
  const match = path.match(/\/(?:projects|project-config|browse)\/([A-Z][A-Z0-9_]{1,20})(?:\/|$)/i)
  return match?.[1]?.toUpperCase() || ''
}

export function createJiraClient({ env = process.env, fetchImpl = fetch } = {}) {
  const site = cleanSite(env.JIRA_SITE_URL)
  const token = env.TOKEN_JIRA || ''
  const email = env.JIRA_EMAIL || ''
  const testBase = env.JIRA_API_BASE_URL || ''
  let cloudIdPromise

  function credentials() {
    if (!token || !email) throw new Error('Configura TOKEN_JIRA y JIRA_EMAIL en el entorno del backend.')
    return { Authorization: 'Basic ' + Buffer.from(email + ':' + token).toString('base64') }
  }

  async function cloudId() {
    if (env.JIRA_CLOUD_ID) return env.JIRA_CLOUD_ID
    if (testBase && env.DEMO_MODE === '1') return 'functional-test-cloud'
    cloudIdPromise ??= (async () => {
      const response = await fetchImpl(site + '/_edge/tenant_info', { signal: AbortSignal.timeout(10_000) })
      if (!response.ok) throw new Error('No se pudo obtener el identificador de Jira Cloud.')
      const payload = await response.json().catch(() => null)
      if (typeof payload?.cloudId !== 'string' || !payload.cloudId) throw new Error('Jira no devolvió el identificador de Jira Cloud.')
      return payload.cloudId
    })()
    return cloudIdPromise
  }

  async function request(path, options = {}) {
    const auth = credentials()
    const base = testBase && env.DEMO_MODE === '1'
      ? new URL(testBase).origin
      : 'https://api.atlassian.com/ex/jira/' + encodeURIComponent(await cloudId())
    const response = await fetchImpl(base + '/rest/api/3/' + path.replace(/^\//, ''), {
      ...options,
      headers: { Accept: 'application/json', ...auth, ...(options.headers || {}) },
      signal: AbortSignal.timeout(30_000)
    })
    const text = await response.text()
    let payload
    try { payload = text ? JSON.parse(text) : undefined } catch { payload = undefined }
    if (!response.ok) {
      const messages = Array.isArray(payload?.errorMessages)
        ? payload.errorMessages.filter(message => typeof message === 'string') : []
      const fields = Object.entries(payload?.errors || {}).flatMap(([field, value]) =>
        (Array.isArray(value) ? value : [value]).filter(message => typeof message === 'string')
          .map(message => field + ': ' + message))
      const detail = [...messages, ...fields].join(' · ')
        || (typeof payload?.message === 'string' ? payload.message : '')
      const error = new Error(detail.slice(0, 800) || 'Jira rechazó la solicitud.')
      error.status = response.status
      throw error
    }
    return payload
  }

  return {
    site,
    projectKeyFromUrl: jiraKeyFromUrl,
    async currentUser() {
      const user = await request('myself')
      if (!user?.accountId) throw new Error('Jira no devolvió el usuario asociado al token.')
      return user
    },
    async project(projectKey) {
      return request('project/' + encodeURIComponent(projectKey))
    },
    async findByLabel(projectKey, label) {
      const jql = 'project = ' + projectKey.replace(/[^A-Z0-9_]/gi, '') + ' AND labels = "' + label.replace(/[^A-Z0-9_-]/gi, '') + '"'
      const found = await request('search/jql', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jql, fields: ['summary'], maxResults: 2 })
      })
      return found?.issues?.[0] ?? null
    },
    async createIssue(fields) {
      return request('issue', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields })
      })
    },
    async updateIssue(issueKey, fields) {
      return request('issue/' + encodeURIComponent(issueKey), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields })
      })
    },
    async issueComments(issueKey, startAt = 0, maxResults = 100) {
      const query = new URLSearchParams({ startAt: String(startAt), maxResults: String(maxResults) })
      return request('issue/' + encodeURIComponent(issueKey) + '/comment?' + query)
    },
    async addIssueComment(issueKey, body) {
      return request('issue/' + encodeURIComponent(issueKey) + '/comment', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body })
      })
    },
    async transitionToRealizado(issueKey) {
      const encodedKey = encodeURIComponent(issueKey)
      const issue = await request('issue/' + encodedKey + '?fields=status')
      const currentStatus = String(issue?.fields?.status?.name || '').normalize('NFD')
        .replace(/\p{M}/gu, '').toLocaleLowerCase()
      if (currentStatus === 'realizado') return 'Realizado'
      const available = await request('issue/' + encodedKey + '/transitions')
      const transition = (available?.transitions || []).find(item => {
        const target = String(item.to?.name || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()
        return target === 'realizado'
      })
      if (!transition?.id) throw new Error('Jira no ofrece una transición disponible al estado “Realizado” para esta tarea.')
      await request('issue/' + encodedKey + '/transitions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transition: { id: String(transition.id) } })
      })
      return String(transition.to.name)
    },
    async issueAttachments(issueKey) {
      const result = await request('issue/' + encodeURIComponent(issueKey) + '?fields=attachment')
      return result?.fields?.attachment ?? []
    },
    async uploadAttachment(issueKey, filename, bytes, mimeType) {
      const body = new FormData()
      body.append('file', new Blob([bytes], { type: mimeType || 'application/octet-stream' }), filename)
      return request('issue/' + encodeURIComponent(issueKey) + '/attachments', {
        method: 'POST', headers: { 'X-Atlassian-Token': 'no-check' }, body
      })
    }
  }
}

export function jiraTaskType(project) {
  const types = Array.isArray(project?.issueTypes) ? project.issueTypes : []
  return types.find(item => ['task', 'tarea'].includes(String(item.name || '').normalize('NFD')
    .replace(/\p{M}/gu, '').toLowerCase()) && !item.subtask)
}
