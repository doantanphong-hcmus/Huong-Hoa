import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const server = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const { financeMoney, financeDate } = await server.ssrLoadModule('/src/features/preparation/financeApi.ts')
  assert.equal(financeMoney('550000'), '550.000 đ')
  assert.equal(financeMoney('-200000'), '-200.000 đ')
  assert.equal(financeMoney('9007199254740993'), '9.007.199.254.740.993 đ', 'Ledger totals must not lose integer precision')
  assert.equal(financeDate('2026-08-19'), '19/08/2026')
  const { splitByStatus, canToggleMemorialTask, selectMyHomeTasks, formatTaskAssignee, validateHouseholdInput } = await server.ssrLoadModule('/src/data/preparation.ts')

  // Fixture matching GET /api/family/memorials MemorialEvent contract
  const occasion = {
    id: 'mem-1:2026:regular',
    date: '2026-11-29',
    title: 'Giỗ Cụ Nguyễn Văn An',
    lunar: '20/10/2026 âm lịch',
    place: 'Từ đường',
    tasks: [
      { id: 't-1', title: 'Xác nhận số người tham dự', due: '22/11', done: false, assigned_to: null },
      { id: 't-2', title: 'Đặt trái cây cúng', due: '25/11', done: false, assigned_to: 'user-2', assigned_to_name: 'Chú Tư' },
      { id: 't-3', title: 'Gọi mời cô Ba', due: '27/11', done: false, assigned_to: 'user-1', assigned_to_name: 'Minh Trường' },
      { id: 't-4', title: 'Chốt giờ cúng', due: '', done: true, assigned_to: null },
    ],
    households: [
      { id: 'h-1', name: 'Nhà chú Tư', invited: false, response: '', people: '' },
      { id: 'h-2', name: 'Nhà dì Năm', invited: false, response: '', people: '' },
      { id: 'h-3', name: 'Nhà bác Hai', invited: true, response: 'Có về', people: 3 },
      { id: 'h-4', name: 'Nhà cô Ba', invited: true, response: '', people: '' },
    ],
  }

  const [pendingTasks, doneTasks] = splitByStatus(occasion.tasks)
  const [pendingHomes, invitedHomes] = splitByStatus(occasion.households, 'invited')

  assert.equal(pendingTasks.length, 3, 'Pending task group count is incorrect')
  assert.equal(doneTasks.length, 1, 'Done task group count is incorrect')
  assert.equal(pendingHomes.length, 2, 'Pending household group count is incorrect')
  assert.equal(invitedHomes.length, 2, 'Invited household group count is incorrect')

  const [emptyPending, emptyDone] = splitByStatus([])
  assert.deepEqual([emptyPending.length, emptyDone.length], [0, 0])

  const adminUser = { id: 'admin-1', role: 'Admin' }
  const memberUser = { id: 'user-1', role: 'Member' }
  assert.equal(canToggleMemorialTask(occasion.tasks[1], adminUser), true)
  assert.equal(canToggleMemorialTask(occasion.tasks[0], memberUser), true)
  assert.equal(canToggleMemorialTask(occasion.tasks[2], memberUser), true)
  assert.equal(canToggleMemorialTask(occasion.tasks[1], memberUser), false)
  assert.equal(canToggleMemorialTask(occasion.tasks[0], null), false)

  const homeTasks = selectMyHomeTasks(occasion.tasks, memberUser, 3)
  assert.deepEqual(homeTasks.map((t) => t.id), ['t-3', 't-1'])
  assert.equal(formatTaskAssignee(occasion.tasks[0], [], memberUser.id), 'Chưa phân công')
  assert.equal(formatTaskAssignee(occasion.tasks[2], [], memberUser.id), 'Giao cho bạn')
  assert.equal(formatTaskAssignee(occasion.tasks[1], [], memberUser.id), 'Chú Tư')

  assert.deepEqual(validateHouseholdInput('Chưa trả lời', 5), { ok: true, response: '', people: null })
  assert.deepEqual(validateHouseholdInput('Không về', 2), { ok: true, response: 'Không về', people: null })
  assert.deepEqual(validateHouseholdInput('Có về', '4'), { ok: true, response: 'Có về', people: 4 })
  assert.equal(validateHouseholdInput('Có về', 0).ok, false)
  assert.equal(validateHouseholdInput('Có về', 51).ok, false)

  console.log('preparation data check passed')
} finally {
  await server.close()
}
