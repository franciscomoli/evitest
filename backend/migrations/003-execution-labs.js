export const version = '003-execution-labs'

export async function prepare(db) {
  const [[existing]] = await db.execute(`SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='qa_executions' AND COLUMN_NAME='lab_id'`)
  if (existing) return
  await db.query(`ALTER TABLE qa_executions ADD COLUMN lab_id CHAR(36) NULL,
    ADD FOREIGN KEY (lab_id) REFERENCES qa_functional_labs(id) ON DELETE SET NULL`)
}

export async function backfill(db) {
  await db.query(`UPDATE qa_executions x
    LEFT JOIN qa_functional_cases linked ON linked.id=x.matrix_case_id
    LEFT JOIN qa_functional_labs l ON l.project_id=x.project_id AND l.cycle=x.cycle
    LEFT JOIN qa_functional_cases matched ON matched.lab_id=l.id AND matched.case_id=x.case_code AND matched.variant=x.variant
    SET x.lab_id=COALESCE(linked.lab_id,l.id), x.matrix_case_id=COALESCE(x.matrix_case_id,matched.id)
    WHERE x.lab_id IS NULL`)
}
