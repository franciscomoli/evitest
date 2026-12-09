export const version = '009-functional-lab-created'

export async function prepare(db) {
  const [[column]] = await db.execute(`SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='qa_functional_labs' AND COLUMN_NAME='created'`)
  if (!column) await db.query('ALTER TABLE qa_functional_labs ADD COLUMN created DATETIME(3) NULL')

  await db.query(`UPDATE qa_functional_labs l
    LEFT JOIN (SELECT entity,MIN(created) AS created FROM qa_audit
      WHERE action='functional.lab.create' AND entity IS NOT NULL GROUP BY entity) a ON a.entity=l.id
    SET l.created=COALESCE(a.created,CURRENT_TIMESTAMP(3)) WHERE l.created IS NULL`)
  await db.query('ALTER TABLE qa_functional_labs MODIFY COLUMN created DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)')
}
