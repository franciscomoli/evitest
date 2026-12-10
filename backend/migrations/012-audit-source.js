export const version = '012-audit-source'

export async function prepare(db) {
  const [[column]] = await db.execute(`SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='qa_audit' AND COLUMN_NAME='source'`)
  if (!column) await db.query("ALTER TABLE qa_audit ADD COLUMN source VARCHAR(12) NOT NULL DEFAULT 'unknown'")
}
