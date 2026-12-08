export const version = '006-high-volume-indexes'

async function addIndex(db, table, name, columns) {
  const [[existing]] = await db.execute(`SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=? LIMIT 1`, [table, name])
  if (!existing) await db.query(`ALTER TABLE ${table} ADD INDEX ${name} (${columns})`)
}

export async function prepare(db) {
  await addIndex(db, 'qa_evidence', 'idx_qa_evidence_project_created', 'project,created')
  await addIndex(db, 'qa_evidence', 'idx_qa_evidence_execution_created', 'execution_id,created')
  await addIndex(db, 'qa_executions', 'idx_qa_executions_lab_executed', 'lab_id,executed_at')
}
