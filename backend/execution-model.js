import { randomUUID } from 'node:crypto'

export async function resolveProject(db, name) {
  const [[existing]] = await db.execute('SELECT id FROM qa_projects WHERE name=?', [name])
  if (existing) return existing.id
  await db.execute('INSERT INTO qa_projects (id,name) VALUES (?,?) ON DUPLICATE KEY UPDATE id=id', [randomUUID(), name])
  const [[project]] = await db.execute('SELECT id FROM qa_projects WHERE name=? FOR UPDATE', [name])
  return project.id
}

export async function resolveExecution(db, item) {
  const projectId = await resolveProject(db, item.project)
  const [[matrixCase]] = await db.execute(`SELECT c.id FROM qa_functional_labs l
    JOIN qa_functional_cases c ON c.lab_id=l.id
    WHERE l.project_id=? AND l.cycle=? AND c.case_id=? AND c.variant=?`,
  [projectId, item.cycle, item.caseId, item.variant])
  const identity = [projectId, item.cycle, item.caseId, item.variant, item.execution]
  const matrixId = matrixCase?.id ?? null
  await db.execute(`INSERT INTO qa_executions (id,project_id,cycle,case_code,variant,execution_code,matrix_case_id,result)
    VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE matrix_case_id=COALESCE(matrix_case_id,?)`,
  [randomUUID(), ...identity, matrixId, item.result, matrixId])
  const [[execution]] = await db.execute(`SELECT id FROM qa_executions WHERE project_id=? AND cycle=?
    AND case_code=? AND variant=? AND execution_code=? FOR UPDATE`, identity)
  return execution.id
}

export async function refreshExecutionResult(db, executionId) {
  if (!executionId) return
  await db.execute('SELECT id FROM qa_executions WHERE id=? FOR UPDATE', [executionId])
  const [evidence] = await db.execute('SELECT result FROM qa_evidence WHERE execution_id=? FOR UPDATE', [executionId])
  if (!evidence.length) return
  const first = evidence[0].result
  const result = evidence.every(row => row.result === first) ? first : 'Mixto'
  await db.execute('UPDATE qa_executions SET result=? WHERE id=?', [result, executionId])
}

export async function associateCase(db, lab, id, caseCode, variant) {
  await db.execute(`UPDATE qa_executions SET matrix_case_id=?
    WHERE project_id=? AND cycle=? AND case_code=? AND variant=? AND matrix_case_id IS NULL`,
  [id, lab.projectId, lab.cycle, caseCode, variant])
}
