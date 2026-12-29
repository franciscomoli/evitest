import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createDatabase } from './database.js'
import * as projectsExecutions from './migrations/001-projects-executions.js'
import * as mobileCaptures from './migrations/002-mobile-captures.js'
import * as executionLabs from './migrations/003-execution-labs.js'
import * as nonFunctionalDetail from './migrations/004-non-functional-detail.js'
import * as functionalCaseContext from './migrations/005-functional-case-context.js'
import * as highVolumeIndexes from './migrations/006-high-volume-indexes.js'
import * as evidenceAttachments from './migrations/007-evidence-attachments.js'
import * as documentOnlyEvidence from './migrations/008-document-only-evidence.js'
import * as functionalLabCreated from './migrations/009-functional-lab-created.js'
import * as userLanguage from './migrations/010-user-language.js'
import * as teams from './migrations/011-teams.js'
import * as auditSource from './migrations/012-audit-source.js'
import * as jiraCaseSync from './migrations/013-jira-case-sync.js'
import * as japaneseLanguage from './migrations/014-japanese-language.js'
import * as jiraEvidenceSync from './migrations/015-jira-evidence-sync.js'
import * as evidenceImages from './migrations/016-evidence-images.js'
import * as jiraCompletionStatus from './migrations/017-jira-completion-status.js'
import * as pushDevices from './migrations/018-push-devices.js'
import * as allureRuns from './migrations/019-allure-runs.js'

const migrations = [projectsExecutions, mobileCaptures, executionLabs, nonFunctionalDetail, functionalCaseContext,
  highVolumeIndexes, evidenceAttachments, documentOnlyEvidence, functionalLabCreated, userLanguage, teams, auditSource,
  jiraCaseSync, japaneseLanguage, jiraEvidenceSync, evidenceImages, jiraCompletionStatus, pushDevices, allureRuns]

export async function migrate(pool) {
  const db = await pool.getConnection()
  let locked = false
  try {
    const [[lock]] = await db.query("SELECT GET_LOCK(CONCAT('evitest:', SHA1(DATABASE())), 30) AS acquired")
    if (lock.acquired !== 1) throw new Error('No se pudo obtener el bloqueo de migraciones de EviTest.')
    locked = true
    const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8')
    for (const statement of schema.split(';').map(value => value.trim()).filter(Boolean)) await db.query(statement)
    await db.query(`CREATE TABLE IF NOT EXISTS qa_schema_migrations (
      version VARCHAR(100) PRIMARY KEY, applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    )`)
    const [rows] = await db.query('SELECT version FROM qa_schema_migrations')
    const applied = new Set(rows.map(row => row.version))
    for (const migration of migrations) {
      if (applied.has(migration.version)) continue
      await migration.prepare(db)
      await db.beginTransaction()
      try {
        await migration.backfill?.(db)
        await db.execute('INSERT INTO qa_schema_migrations (version) VALUES (?)', [migration.version])
        await db.commit()
      } catch (error) {
        await db.rollback()
        throw error
      }
    }
  } finally {
    try {
      if (locked) await db.query("SELECT RELEASE_LOCK(CONCAT('evitest:', SHA1(DATABASE())))")
    } finally {
      db.release()
    }
  }
}

export async function requireMigrations(pool) {
  const [rows] = await pool.query('SELECT version FROM qa_schema_migrations').catch(error => {
    if (error.code === 'ER_NO_SUCH_TABLE') return [[]]
    throw error
  })
  const applied = new Set(rows.map(row => row.version))
  const pending = migrations.filter(migration => !applied.has(migration.version))
  if (pending.length) throw new Error('Migraciones pendientes: ' + pending.map(migration => migration.version).join(', ')
    + '. Ejecuta node backend/migrate.js con el usuario de migraciones.')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pool = await createDatabase()
  try {
    await migrate(pool)
    console.log('Migraciones de EviTest al día.')
  } finally {
    await pool.end()
  }
}
