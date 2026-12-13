import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const server = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const {
    buildOccasionRows,
    countdownLabel,
    formatFullDate,
    formatShortDate,
    getCalendarDays,
    getUpcomingOccasions,
  } = await server.ssrLoadModule('/src/data/calendar.ts')

  const november = getCalendarDays(2026, 10)
  assert.equal(november.length, 42, 'Calendar must always contain six weeks')
  assert.equal(november[0].key, '2026-10-26')
  assert.equal(november[41].key, '2026-12-06')
  assert.equal(november.filter((day) => day.inMonth).length, 30, 'November 2026 must contain 30 days')

  const apiEvents = [
    {
      id: 'mem-1:2026:regular',
      date: '2026-12-13',
      title: 'Giỗ Cụ Nguyễn Văn An',
      kind: 'Cát kỵ',
      note: '',
      lunar: '05/11/2026 âm lịch',
      place: 'Từ đường họ Nguyễn',
      time: '09:30',
      eve_date: '2026-12-12',
      eve_lunar: '04/11/2026 âm lịch',
      eve_time: '17:00',
      tasks: [],
      households: [],
    },
    {
      id: 'mem-2:2026:regular',
      date: '2027-01-15',
      title: 'Giỗ Bà Trần Thị Mai',
      kind: 'Đại tường',
      note: '',
      lunar: '08/12/2026 âm lịch',
      place: 'Nhà thờ chi hai',
      time: '10:00',
      eve_date: '2027-01-14',
      eve_lunar: '07/12/2026 âm lịch',
      eve_time: '17:30',
      tasks: [],
      households: [],
    },
  ]

  const family = [
    { id: 'mem-1', generation: 1, death_year: 1996, is_hidden: false },
    { id: 'mem-2', generation: 2, death_year: 2025, is_hidden: false },
  ]

  const today = new Date(2026, 11, 13)
  const upcoming30 = getUpcomingOccasions(apiEvents, 30, today)
  assert.equal(upcoming30.length, 1)
  assert.equal(upcoming30[0].daysLeft, 0)
  assert.equal(countdownLabel(upcoming30[0].daysLeft), 'Hôm nay')
  assert.equal(formatShortDate(upcoming30[0].eveSolar), '12/12')

  const upcoming60 = getUpcomingOccasions(apiEvents, 60, today)
  assert.equal(upcoming60.length, 2)
  assert.equal(countdownLabel(upcoming60[1].daysLeft), 'Còn 33 ngày')
  assert.match(formatFullDate(upcoming60[1].solar), /15\/01\/2027$/)

  const rows2026 = buildOccasionRows(apiEvents, family, 2026, today)
  assert.equal(rows2026.length, 1)
  assert.equal(rows2026[0].generation, 1)
  assert.equal(rows2026[0].yearsSinceDeath, 30)

  console.log('calendar data check passed')
} finally {
  await server.close()
}
