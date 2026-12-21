import { createSign } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { connect } from 'node:http2'

let cachedKey
let cachedProviderToken
let cachedProviderTokenExpires = 0

export function apnsConfigured(env = process.env) {
  return Boolean(env.APNS_KEY_ID && env.APNS_TEAM_ID && env.APNS_BUNDLE_ID
    && (env.APNS_PRIVATE_KEY || env.APNS_PRIVATE_KEY_PATH))
}

async function privateKey(env) {
  if (cachedKey) return cachedKey
  const value = env.APNS_PRIVATE_KEY_PATH
    ? await readFile(env.APNS_PRIVATE_KEY_PATH, 'utf8')
    : env.APNS_PRIVATE_KEY
  if (!value) throw new Error('Falta la clave privada APNs.')
  cachedKey = value.replaceAll('\\n', '\n')
  return cachedKey
}

async function providerToken(env) {
  const now = Math.floor(Date.now() / 1000)
  if (cachedProviderToken && cachedProviderTokenExpires > now + 60) return cachedProviderToken
  const header = Buffer.from(JSON.stringify({ alg: 'ES256', kid: env.APNS_KEY_ID })).toString('base64url')
  const claims = Buffer.from(JSON.stringify({ iss: env.APNS_TEAM_ID, iat: now })).toString('base64url')
  const unsigned = header + '.' + claims
  const signature = createSign('SHA256').update(unsigned).sign({ key: await privateKey(env), dsaEncoding: 'ieee-p1363' })
  cachedProviderToken = unsigned + '.' + signature.toString('base64url')
  cachedProviderTokenExpires = now + 45 * 60
  return cachedProviderToken
}

function sendOnConnection(client, device, payload, topic, authToken) {
  return new Promise((resolve, reject) => {
    let status
    let responseBody = ''
    const request = client.request({
      ':method': 'POST',
      ':path': '/3/device/' + device.token,
      'apns-topic': topic,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      authorization: 'bearer ' + authToken,
      'content-type': 'application/json'
    })
    request.setTimeout(8_000, () => request.destroy(new Error('APNs request timed out.')))
    request.on('response', headers => { status = Number(headers[':status']) })
    request.setEncoding('utf8')
    request.on('data', chunk => { responseBody += chunk })
    request.on('error', reject)
    request.on('end', () => {
      let reason = ''
      try { reason = responseBody ? JSON.parse(responseBody).reason || '' : '' } catch {}
      resolve({ status, reason })
    })
    request.end(JSON.stringify(payload))
  })
}

export async function sendAPNs(devices, payload, env = process.env) {
  if (!devices.length) return []
  if (!apnsConfigured(env)) throw new Error('APNs no está configurado.')
  const authToken = await providerToken(env)
  const topic = env.APNS_BUNDLE_ID
  const results = []
  for (const environment of ['development', 'production']) {
    const targets = devices.filter(device => device.environment === environment)
    if (!targets.length) continue
    const client = connect(environment === 'production'
      ? 'https://api.push.apple.com' : 'https://api.sandbox.push.apple.com')
    try {
      const sent = await Promise.all(targets.map(async device => {
        try { return { tokenHash: device.tokenHash, ...(await sendOnConnection(client, device, payload, topic, authToken)) } }
        catch (error) { return { tokenHash: device.tokenHash, error } }
      }))
      results.push(...sent)
    } finally {
      client.close()
    }
  }
  return results
}
