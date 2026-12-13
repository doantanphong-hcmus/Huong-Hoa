import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const server = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const { splitByStatus } = await server.ssrLoadModule('/src/data/preparation.ts')

  // Fixture matching GET /api/family/memorials MemorialEvent contract
  const occasion = {
    id: 'mem-1:2026:regular',
    date: '2026-11-29',
    title: 'Giỗ Cụ Nguyễn Văn An',
    lunar: '20/10/2026 âm lịch',
    place: 'Từ đường',
    tasks: [
      { id: 't-1', title: 'Xác nhận số người tham dự', due: '22/11', done: false },
      { id: 't-2', title: 'Đặt trái cây cúng', due: '25/11', done: false },
      { id: 't-3', title: 'Gọi mời cô Ba', due: '27/11', done: false },
      { id: 't-4', title: 'Chốt giờ cúng', due: '', done: true },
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

  console.log('preparation data check passed')
} finally {
  await server.close()
}
