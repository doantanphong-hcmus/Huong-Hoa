import type { MemorialEvent } from '../types/app'
import type { FamilyMemberRecord } from './familyStore'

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

export const DEFAULT_TIEN_THUONG_TIME = '17:00'
export const DEFAULT_CHINH_GIO_TIME = '10:00'

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy']
const pad = (n: number) => String(n).padStart(2, '0')

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

export function parseIsoDate(iso?: string): Date | null {
  if (!iso) return null
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isNaN(date.getTime()) ? null : date
}

export const formatShortDate = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
export const formatFullDate = (d: Date) => `${WEEKDAYS[d.getDay()]}, ${formatShortDate(d)}/${d.getFullYear()}`

export function countdownLabel(daysLeft: number): string {
  if (daysLeft < 0) return 'Đã qua'
  if (daysLeft === 0) return 'Hôm nay'
  if (daysLeft === 1) return 'Ngày mai'
  return `Còn ${daysLeft} ngày`
}

export function extractMemberIdFromOccasion(occasion: Pick<MemorialEvent, 'id'>): string | null {
  if (!occasion.id) return null
  const [memberId] = occasion.id.split(':')
  return memberId || null
}

export interface UpcomingOccasionItem {
  id: string
  title: string
  kind?: string
  lunarLabel: string
  place: string
  solar: Date
  eveSolar: Date
  eveTime: string
  chinhGioTime: string
  daysLeft: number
}

/** Lọc các ngày giỗ từ payload `/api/family/memorials` trong `withinDays` ngày tới (kể cả hôm nay). */
export function getUpcomingOccasions(
  occasions: MemorialEvent[],
  withinDays: number,
  today = new Date(),
): UpcomingOccasionItem[] {
  const base = startOfDay(today).getTime()
  const items: UpcomingOccasionItem[] = []
  for (const event of occasions) {
    const solar = parseIsoDate(event.date)
    if (!solar) continue
    const daysLeft = Math.round((solar.getTime() - base) / 86400000)
    if (daysLeft < 0 || daysLeft > withinDays) continue
    const eveSolar = parseIsoDate(event.eve_date) ?? new Date(solar.getFullYear(), solar.getMonth(), solar.getDate() - 1)
    items.push({
      id: event.id ?? `${event.date}:${event.title}`,
      title: event.title,
      kind: event.kind,
      lunarLabel: event.lunar,
      place: event.place,
      solar,
      eveSolar,
      eveTime: event.eve_time || DEFAULT_TIEN_THUONG_TIME,
      chinhGioTime: event.time || DEFAULT_CHINH_GIO_TIME,
      daysLeft,
    })
  }
  return items.sort((a, b) => a.solar.getTime() - b.solar.getTime() || a.title.localeCompare(b.title, 'vi'))
}

export interface AnnualOccasionRow {
  id: string
  memberId: string | null
  title: string
  kind?: string
  note?: string
  generation: number | null
  yearsSinceDeath: number | null
  lunarLabel: string
  solar: Date
  eveSolar: Date
  eveTime: string
  chinhGioTime: string
  daysLeft: number
}

/** Tổng hợp bảng giỗ cả năm `solarYear` trực tiếp từ `/api/family/memorials` mà không lặp lại logic âm lịch. */
export function buildOccasionRows(
  occasions: MemorialEvent[],
  family: Array<Pick<FamilyMemberRecord, 'id' | 'generation' | 'death_year' | 'is_hidden'>>,
  solarYear: number,
  today = new Date(),
): AnnualOccasionRow[] {
  const base = startOfDay(today).getTime()
  const familyById = new Map(family.map((m) => [m.id, m]))
  const rows: AnnualOccasionRow[] = []

  for (const event of occasions) {
    const solar = parseIsoDate(event.date)
    if (!solar || solar.getFullYear() !== solarYear) continue
    const memberId = extractMemberIdFromOccasion(event)
    const member = memberId ? familyById.get(memberId) : undefined
    if (member?.is_hidden) continue
    const eveSolar = parseIsoDate(event.eve_date) ?? new Date(solar.getFullYear(), solar.getMonth(), solar.getDate() - 1)
    const yearsSinceDeath = member?.death_year != null && solarYear > member.death_year
      ? solarYear - member.death_year
      : null

    rows.push({
      id: event.id ?? `${event.date}:${event.title}`,
      memberId,
      title: event.title,
      kind: event.kind,
      note: event.note,
      generation: member?.generation ?? null,
      yearsSinceDeath,
      lunarLabel: event.lunar,
      solar,
      eveSolar,
      eveTime: event.eve_time || DEFAULT_TIEN_THUONG_TIME,
      chinhGioTime: event.time || DEFAULT_CHINH_GIO_TIME,
      daysLeft: Math.round((solar.getTime() - base) / 86400000),
    })
  }
  return rows.sort((a, b) => a.solar.getTime() - b.solar.getTime() || a.title.localeCompare(b.title, 'vi'))
}
