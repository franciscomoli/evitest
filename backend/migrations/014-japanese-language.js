export const version = '014-japanese-language'

export async function prepare(db) {
  await db.query("ALTER TABLE qa_users MODIFY COLUMN language ENUM('es','en','ja') NOT NULL DEFAULT 'es'")
}
