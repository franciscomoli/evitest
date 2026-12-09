export const version = '010-user-language'

export async function prepare(db) {
  const [[column]] = await db.execute(`SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='qa_users' AND COLUMN_NAME='language'`)
  if (!column) await db.query("ALTER TABLE qa_users ADD COLUMN language ENUM('es','en') NOT NULL DEFAULT 'es'")
}
