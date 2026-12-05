export const version = '004-non-functional-detail'

export async function prepare(db) {
  const [columns] = await db.query(`SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='qa_test_records'`)
  for (const [name, definition] of [['tool', 'VARCHAR(40) NULL'], ['observations', 'BLOB NULL']]) {
    if (!columns.some(column => column.name === name)) {
      await db.query(`ALTER TABLE qa_test_records ADD COLUMN ${name} ${definition}`)
    }
  }
}

export async function backfill(db) {
  await db.query(`UPDATE qa_test_records
    SET tool='k6', result=CASE result WHEN 'Aprobado' THEN 'Ejecutado' WHEN 'Fallido' THEN 'Fallado'
      WHEN 'Ejecutado' THEN 'Ejecutado' WHEN 'Fallado' THEN 'Fallado' ELSE 'Pendiente' END
    WHERE section='non-functional'`)
}
