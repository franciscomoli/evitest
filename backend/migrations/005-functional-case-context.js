export const version = '005-functional-case-context'

export async function prepare(db) {
  const [columns] = await db.query(`SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='qa_functional_cases'`)
  for (const [name, definition] of [
    ['business_function', "VARCHAR(160) NOT NULL DEFAULT ''"],
    ['email_template', "VARCHAR(160) NOT NULL DEFAULT ''"],
    ['channel', "VARCHAR(120) NOT NULL DEFAULT ''"]
  ]) {
    if (!columns.some(column => column.name === name)) {
      await db.query(`ALTER TABLE qa_functional_cases ADD COLUMN ${name} ${definition}`)
    }
  }
}
