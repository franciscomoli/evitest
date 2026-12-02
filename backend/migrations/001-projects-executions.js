export const version = '001-projects-executions'

async function addReference(db, table, column, target) {
  const [[existing]] = await db.execute(`SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`, [table, column])
  if (existing) return
  await db.query(`ALTER TABLE ${table} ADD COLUMN ${column} CHAR(36) NULL,
    ADD FOREIGN KEY (${column}) REFERENCES ${target}(id)`)
}

export async function prepare(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS qa_projects (
    id CHAR(36) PRIMARY KEY, name VARCHAR(120) NOT NULL UNIQUE
  )`)
  await db.query(`CREATE TABLE IF NOT EXISTS qa_executions (
    id CHAR(36) PRIMARY KEY,
    project_id CHAR(36) NOT NULL,
    matrix_case_id CHAR(36) NULL,
    cycle VARCHAR(120) NOT NULL,
    case_code VARCHAR(120) NOT NULL,
    variant VARCHAR(120) NOT NULL,
    execution_code VARCHAR(120) NOT NULL,
    executed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    result VARCHAR(40) NOT NULL,
    UNIQUE (project_id,cycle,case_code,variant,execution_code),
    INDEX (project_id,executed_at),
    FOREIGN KEY (project_id) REFERENCES qa_projects(id),
    FOREIGN KEY (matrix_case_id) REFERENCES qa_functional_cases(id) ON DELETE SET NULL
  )`)
  await addReference(db, 'qa_functional_labs', 'project_id', 'qa_projects')
  await addReference(db, 'qa_test_records', 'project_id', 'qa_projects')
  await addReference(db, 'qa_evidence', 'execution_id', 'qa_executions')
}

export async function backfill(db) {
  await db.query(`INSERT INTO qa_projects (id,name)
    SELECT UUID(), project FROM (
      SELECT project FROM qa_evidence
      UNION SELECT project FROM qa_functional_labs
      UNION SELECT project FROM qa_test_records
    ) AS existing_projects
    ON DUPLICATE KEY UPDATE id=qa_projects.id`)
  await db.query(`UPDATE qa_functional_labs l JOIN qa_projects p ON p.name=l.project
    SET l.project_id=p.id WHERE l.project_id IS NULL`)
  await db.query(`UPDATE qa_test_records t JOIN qa_projects p ON p.name=t.project
    SET t.project_id=p.id WHERE t.project_id IS NULL`)
  await db.query(`INSERT INTO qa_executions (id,project_id,matrix_case_id,cycle,case_code,variant,execution_code,executed_at,result)
    SELECT UUID(),p.id,MIN(c.id),e.cycle,e.case_id,e.variant,e.execution_code,
      COALESCE(MIN(e.created),CURRENT_TIMESTAMP(3)),IF(COUNT(DISTINCT e.result)=1,MIN(e.result),'Mixto')
    FROM qa_evidence e
    JOIN qa_projects p ON p.name=e.project
    LEFT JOIN qa_functional_labs l ON l.project_id=p.id AND l.cycle=e.cycle
    LEFT JOIN qa_functional_cases c ON c.lab_id=l.id AND c.case_id=e.case_id AND c.variant=e.variant
    WHERE e.execution_id IS NULL
    GROUP BY p.id,e.cycle,e.case_id,e.variant,e.execution_code
    ON DUPLICATE KEY UPDATE id=qa_executions.id`)
  await db.query(`UPDATE qa_evidence e JOIN qa_projects p ON p.name=e.project
    JOIN qa_executions x ON x.project_id=p.id AND x.cycle=e.cycle AND x.case_code=e.case_id
      AND x.variant=e.variant AND x.execution_code=e.execution_code
    SET e.execution_id=x.id WHERE e.execution_id IS NULL`)
}
