import { randomUUID } from 'node:crypto'

export async function resolveProject(db, name) {
  const [[existing]] = await db.execute('SELECT id FROM qa_projects WHERE name=?', [name])
  if (!existing) {
    await db.execute('INSERT INTO qa_projects (id,name) VALUES (?,?) ON DUPLICATE KEY UPDATE id=id', [randomUUID(), name])
  }
  const [[project]] = await db.execute('SELECT id FROM qa_projects WHERE name=? FOR UPDATE', [name])
  if (!project) throw Object.assign(new Error('El proyecto cambió de nombre. Actualiza la página.'), { status: 409 })
  return project.id
}

export async function lockProject(db, projectId) {
  const [[project]] = await db.execute('SELECT id,name FROM qa_projects WHERE id=? FOR UPDATE', [projectId])
  return project
}

export async function resolveExecution(db, item, matrixCaseId) {
  let projectId
  let labId
  if (matrixCaseId) {
    const [[reference]] = await db.execute(`SELECT l.project_id AS projectId FROM qa_functional_cases c
      JOIN qa_functional_labs l ON l.id=c.lab_id WHERE c.id=?`, [matrixCaseId])
    if (!reference) return null
    const project = await lockProject(db, reference.projectId)
    const [[matrix]] = await db.execute(`SELECT l.id AS labId,l.cycle,c.case_id AS caseId,c.variant
      FROM qa_functional_cases c JOIN qa_functional_labs l ON l.id=c.lab_id
      WHERE c.id=? AND l.project_id=? FOR UPDATE`, [matrixCaseId, project.id])
    if (!matrix) return null
    projectId = project.id
    const { labId: id, ...coordinates } = matrix
    labId = id
    item = { ...item, ...coordinates, project: project.name }
  } else {
    projectId = await resolveProject(db, item.project)
    const [[matrix]] = await db.execute(`SELECT l.id AS labId,c.id AS matrixCaseId FROM qa_functional_labs l
      LEFT JOIN qa_functional_cases c ON c.lab_id=l.id AND c.case_id=? AND c.variant=?
      WHERE l.project_id=? AND l.cycle=? FOR UPDATE`, [item.caseId, item.variant, projectId, item.cycle])
    labId = matrix?.labId ?? null
    matrixCaseId = matrix?.matrixCaseId ?? null
  }
  const identity = [projectId, item.cycle, item.caseId, item.variant, item.execution]
  await db.execute(`INSERT INTO qa_executions (id,project_id,cycle,case_code,variant,execution_code,lab_id,matrix_case_id,result)
    VALUES (?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE lab_id=COALESCE(lab_id,?),matrix_case_id=COALESCE(matrix_case_id,?)`,
  [randomUUID(), ...identity, labId, matrixCaseId, item.result, labId, matrixCaseId])
  const [[execution]] = await db.execute(`SELECT id FROM qa_executions WHERE project_id=? AND cycle=?
    AND case_code=? AND variant=? AND execution_code=? FOR UPDATE`, identity)
  return { id: execution.id, item }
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
  await db.execute(`UPDATE qa_executions SET matrix_case_id=?,lab_id=?
    WHERE project_id=? AND cycle=? AND case_code=? AND variant=? AND matrix_case_id IS NULL`,
  [id, lab.id, lab.projectId, lab.cycle, caseCode, variant])
}
