import type { MemorialEvent } from '../types/app'
import type { FamilyMemberRecord } from './familyStore'
import { lunarToSolar } from './lunar.ts'

export const memorialEvents: MemorialEvent[] = [
  { date: '2026-11-05', title: 'Giỗ cụ bà Nguyễn Thị Sen', lunar: '26/09 âm lịch', place: 'Từ đường họ Đoàn', tasks: [], households: [] },
  { date: '2026-11-18', title: 'Giỗ bác Cả', lunar: '09/10 âm lịch', place: 'Nhà cô Ba', tasks: [], households: [] },
  {
    date: '2026-11-29', title: 'Giỗ ông nội', lunar: '21/10 âm lịch', place: 'Nhà bác Hai',
    tasks: [
      { id: '29-1', title: 'Xác nhận số người tham dự', due: '22/11', done: false },
      { id: '29-2', title: 'Đặt trái cây cúng', due: '25/11', done: false },
      { id: '29-3', title: 'Gọi mời cô Ba', due: '27/11', done: false },
      { id: '29-4', title: 'Chốt giờ cúng', due: '', done: true },
    ],
    households: [
      { id: '29-h1', name: 'Nhà chú Tư', invited: false, response: '', people: '' },
      { id: '29-h2', name: 'Nhà dì Năm', invited: false, response: '', people: '' },
      { id: '29-h3', name: 'Nhà bác Hai', invited: true, response: 'Có về', people: 3 },
      { id: '29-h4', name: 'Nhà cô Ba', invited: true, response: '', people: '' },
    ],
  },
  {
    date: '2026-12-13', title: 'Giỗ bà nội', lunar: '05/11 âm lịch', place: 'Từ đường họ Đoàn',
    tasks: [
      { id: '13-1', title: 'Đặt bánh tét', due: '10/12', done: false },
      { id: '13-2', title: 'Mua trái cây', due: '12/12', done: false },
      { id: '13-3', title: 'Kiểm tra chén đũa', due: '', done: false },
      { id: '13-4', title: 'Chốt giờ cúng', due: '', done: true },
    ],
    households: [
      { id: '13-h1', name: 'Nhà chú Tư', invited: false, response: '', people: '' },
      { id: '13-h2', name: 'Nhà dì Năm', invited: false, response: '', people: '' },
      { id: '13-h3', name: 'Nhà bác Hai', invited: true, response: 'Có về', people: 3 },
      { id: '13-h4', name: 'Nhà cô Ba', invited: true, response: '', people: '' },
    ],
  },
]

export function formatDateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function getCalendarDays(year: number, month: number) {
  const firstDay = new Date(year, month, 1)
  const mondayOffset = (firstDay.getDay() + 6) % 7
  const start = new Date(year, month, 1 - mondayOffset)

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    return { date, key: formatDateKey(date), inMonth: date.getMonth() === month }
  })
}

// ===== Ngày giỗ tính từ gia phả =====

// Chưa có cột riêng trong DB nên dùng giá trị mặc định; sau này thêm cột thì đọc từ member.
export const DEFAULT_TIEN_THUONG_TIME = '17:00'
export const DEFAULT_CHINH_GIO_TIME = '09:00'

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy']
const pad = (n: number) => String(n).padStart(2, '0')

export interface Anniversary {
  key: string
  memberId: string
  name: string
  honorific: string | null
  generation: number
  yearsSinceDeath: number
  lunarLabel: string
  solar: Date
  tienThuong: Date
  tienThuongTime: string
  chinhGioTime: string
  daysLeft: number
}

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
export const formatShort = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
export const formatFull = (d: Date) => `${WEEKDAYS[d.getDay()]}, ${formatShort(d)}/${d.getFullYear()}`

/** Tất cả ngày giỗ rơi vào năm DƯƠNG `solarYear`, sắp theo ngày. */
export function buildAnniversaries(family: FamilyMemberRecord[], solarYear: number, today = new Date()): Anniversary[] {
  const base = startOfDay(today).getTime()
  const result: Anniversary[] = []

  for (const m of family) {
    if (m.is_hidden || m.death_year === null || m.lunar_day === null || m.lunar_month === null) continue
    if (solarYear <= m.death_year) continue

    // Giỗ tháng Chạp âm có thể rơi vào tháng 1-2 dương của năm sau, nên xét cả năm âm trước đó.
    for (const lunarYear of [solarYear - 1, solarYear]) {
      const solar = lunarToSolar(m.lunar_day, m.lunar_month, lunarYear)
      if (!solar || solar.getFullYear() !== solarYear) continue
      result.push({
        key: `${m.id}-${solarYear}`,
        memberId: m.id,
        name: m.name,
        honorific: m.honorific,
        generation: m.generation,
        yearsSinceDeath: solarYear - m.death_year,
        lunarLabel: `${pad(m.lunar_day)}/${pad(m.lunar_month)} âm lịch`,
        solar,
        tienThuong: new Date(solar.getFullYear(), solar.getMonth(), solar.getDate() - 1),
        tienThuongTime: DEFAULT_TIEN_THUONG_TIME,
        chinhGioTime: m.default_worship_time || DEFAULT_CHINH_GIO_TIME,
        daysLeft: Math.round((solar.getTime() - base) / 86400000),
      })
    }
  }
  return result.sort((a, b) => a.solar.getTime() - b.solar.getTime())
}

/** Các giỗ trong `withinDays` ngày tới (kể cả hôm nay), có xử lý qua năm. */
export function getUpcoming(family: FamilyMemberRecord[], withinDays: number, today = new Date()) {
  const y = today.getFullYear()
  return [...buildAnniversaries(family, y, today), ...buildAnniversaries(family, y + 1, today)]
    .filter((a) => a.daysLeft >= 0 && a.daysLeft <= withinDays)
}

export function countdownLabel(daysLeft: number) {
  if (daysLeft === 0) return 'Hôm nay'
  if (daysLeft === 1) return 'Ngày mai'
  return `Còn ${daysLeft} ngày`
}