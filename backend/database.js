import { readFile } from 'node:fs/promises'
import mysql from 'mysql2/promise'

export async function createDatabase(env = process.env) {
  const tls = env.DB_TLS === '1' || Boolean(env.DB_TLS_CA_FILE)
  return mysql.createPool({
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    database: env.DB_NAME || 'evitest',
    user: env.DB_USER || 'evitest',
    password: env.DB_PASSWORD,
    connectionLimit: 6,
    dateStrings: true,
    timezone: 'Z',
    ...(tls ? { ssl: {
      ...(env.DB_TLS_CA_FILE ? { ca: await readFile(env.DB_TLS_CA_FILE) } : {}),
      rejectUnauthorized: true,
      verifyIdentity: true
    } } : {})
  })
}
