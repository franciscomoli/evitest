import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveExecution } from '../backend/execution-model.js'

test('un caso elegido por ID usa los nombres vigentes y conserva la identidad de ejecución', async () => {
  const reads = [
    [{ projectId: 'project-id' }],
    [{ id: 'project-id', name: 'Proyecto renombrado' }],
    [{ labId: 'lab-id', cycle: 'Laboratorio renombrado', caseId: 'TC-1', variant: '' }],
    { affectedRows: 1 },
    [{ id: 'execution-id' }]
  ]
  const calls = []
  const db = { async execute(sql, args) {
    calls.push({ sql, args })
    return [reads.shift()]
  } }
  const draft = { project: 'Proyecto anterior', cycle: 'Laboratorio anterior', caseId: 'TC-1',
    variant: '', execution: '2', result: 'Aprobado' }
  const execution = await resolveExecution(db, draft, 'matrix-case-id')
  assert.equal(execution.id, 'execution-id')
  assert.deepEqual(execution.item, { ...draft, project: 'Proyecto renombrado', cycle: 'Laboratorio renombrado' })
  assert.deepEqual(calls[3].args.slice(1, 8),
    ['project-id', 'Laboratorio renombrado', 'TC-1', '', '2', 'lab-id', 'matrix-case-id'])
  assert.equal(draft.project, 'Proyecto anterior')
  assert.equal(draft.cycle, 'Laboratorio anterior')
  assert.equal(reads.length, 0)
})

test('un caso eliminado no se reasigna por coincidencia de nombres', async () => {
  let calls = 0
  const db = { async execute() { calls++; return [[]] } }
  assert.equal(await resolveExecution(db, { project: 'Anterior', cycle: 'Anterior' }, 'deleted-case-id'), null)
  assert.equal(calls, 1)
})

test('resuelve un proyecto nuevo y una ejecución sin caso de matriz', async () => {
  const reads = [[], { affectedRows: 1 }, [{ id: 'project-new' }],
    [{ labId: 'lab-new', matrixCaseId: null }], { affectedRows: 1 }, [{ id: 'execution-new' }]]
  const calls = []
  const db = { async execute(sql, args) { calls.push({ sql, args }); return [reads.shift()] } }
  const result = await resolveExecution(db, {
    project: 'Nuevo', cycle: 'REGRESION', caseId: 'TC-1', variant: '', execution: '1', result: 'Pendiente'
  })
  assert.equal(result.id, 'execution-new')
  assert.equal(result.item.project, 'Nuevo')
  assert.match(calls[1].sql, /ON DUPLICATE KEY UPDATE/)
  assert.deepEqual(calls[3].args, ['TC-1', '', 'project-new', 'REGRESION'])
  assert.equal(reads.length, 0)
})

test('resuelve una ejecución vinculada a caso y laboratorio existentes', async () => {
  const reads = [[{ id: 'project-existing' }], [{ id: 'project-existing' }],
    [{ labId: 'lab-existing', matrixCaseId: 'case-existing' }],
    { affectedRows: 1 }, [{ id: 'execution-existing' }]]
  const db = { async execute() { return [reads.shift()] } }
  const result = await resolveExecution(db, {
    project: 'Proyecto', cycle: 'REGRESION', caseId: 'TC-2', variant: 'POS', execution: '3', result: 'Aprobado'
  })
  assert.equal(result.id, 'execution-existing')
  assert.equal(result.item.project, 'Proyecto')
  assert.equal(reads.length, 0)
})

test('rechaza el cambio concurrente de nombre de proyecto y permite refrescar estados sin evidencias', async () => {
  const db = { async execute() { return [[]] } }
  await assert.rejects(resolveExecution(db, {
    project: 'Renombrado durante la operación', cycle: 'REGRESION', caseId: 'TC-1', variant: '', execution: '1', result: 'Pendiente'
  }), error => error.status === 409 && /cambió de nombre/.test(error.message))
  assert.equal(await (await import('../backend/execution-model.js')).lockProject(db, 'deleted'), undefined)
  let calls = 0
  const emptyEvidenceDb = { async execute() { calls++; return calls === 1 ? [[{ id: 'execution' }]] : [[]] } }
  assert.equal(await (await import('../backend/execution-model.js')).refreshExecutionResult(emptyEvidenceDb, null), undefined)
  assert.equal(await (await import('../backend/execution-model.js')).refreshExecutionResult(emptyEvidenceDb, 'execution'), undefined)
})

test('refresca el resultado como uniforme o mixto y asocia ejecuciones pendientes al caso', async () => {
  const { refreshExecutionResult, associateCase } = await import('../backend/execution-model.js')
  for (const [evidence, expected] of [
    [[{ result: 'Aprobado' }, { result: 'Aprobado' }], 'Aprobado'],
    [[{ result: 'Aprobado' }, { result: 'Fallido' }], 'Mixto']
  ]) {
    const updates = []
    let call = 0
    const db = { async execute(sql, args) {
      call++
      if (call === 1) return [[{ id: 'execution' }]]
      if (call === 2) return [evidence]
      updates.push({ sql, args })
      return [{ affectedRows: 1 }]
    } }
    await refreshExecutionResult(db, 'execution')
    assert.deepEqual(updates[0].args, [expected, 'execution'])
  }
  const db = { async execute(sql, args) {
    assert.match(sql, /matrix_case_id IS NULL/)
    assert.deepEqual(args, ['case', 'lab', 'project', 'REGRESION', 'TC-1', ''])
    return [{ affectedRows: 1 }]
  } }
  await associateCase(db, { id: 'lab', projectId: 'project', cycle: 'REGRESION' }, 'case', 'TC-1', '')
})
