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
