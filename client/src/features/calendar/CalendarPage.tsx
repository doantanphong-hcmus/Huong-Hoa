import { useEffect, useMemo, useRef, useState } from 'react'
import AppHeader from '../../components/AppHeader'
import type { AuthUser } from '../../lib/api'
import { buildAnniversaries, countdownLabel, formatFull, formatShort, getCalendarDays } from '../../data/calendar'
import calendarScrollImage from '../../assets/images/calendar/calendar-scroll.webp'
import arrowRightIcon from '../../assets/images/home/icons/arrow-right.svg'
import type { MemorialEvent, Navigate } from '../../types/app'
import type { FamilyMemberRecord } from '../../data/familyStore'

const monthNames = ['THÁNG MỘT', 'THÁNG HAI', 'THÁNG BA', 'THÁNG TƯ', 'THÁNG NĂM', 'THÁNG SÁU', 'THÁNG BẢY', 'THÁNG TÁM', 'THÁNG CHÍN', 'THÁNG MƯỜI', 'THÁNG MƯỜI MỘT', 'THÁNG MƯỜI HAI']
const weekDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

interface CalendarPageProps {
  user: AuthUser
  occasions: MemorialEvent[]
  family: FamilyMemberRecord[]
  onNavigate: Navigate
  onLogout: () => void
}

export default function CalendarPage({ user, occasions, family, onNavigate, onLogout }: CalendarPageProps) {
  const [scale, setScale] = useState(() => window.innerWidth / 1672)
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(2026, 10, 1))
  const [selectedDate, setSelectedDate] = useState('2026-11-29')
  const canvasRef = useRef<HTMLDivElement>(null)
  const [canvasHeight, setCanvasHeight] = useState(1200)
  useEffect(() => {
     const el = canvasRef.current
  if (!el) return
  const observer = new ResizeObserver(() => setCanvasHeight(Math.max(1200, el.offsetHeight)))
  observer.observe(el)
  return () => observer.disconnect()
  }, [])
  useEffect(() => {
    document.documentElement.classList.add('home-is-open')
    window.scrollTo(0, 0)
    const updateScale = () => setScale(window.innerWidth / 1672)
    window.addEventListener('resize', updateScale)
    return () => {
      window.removeEventListener('resize', updateScale)
      document.documentElement.classList.remove('home-is-open')
    }
  }, [])

  const year = visibleMonth.getFullYear()
  const month = visibleMonth.getMonth()
  const days = getCalendarDays(year, month)
  const eventsByDate = new Map(occasions.map((event) => [event.date, event]))
  const monthEvents = occasions.filter((event) => {
    const date = new Date(`${event.date}T00:00:00`)
    return date.getFullYear() === year && date.getMonth() === month
  })
  const selectedEvent = eventsByDate.get(selectedDate) ?? monthEvents[0]

  const moveMonth = (amount: number) => {
    const next = new Date(year, month + amount, 1)
    setVisibleMonth(next)
    const prefix = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
    setSelectedDate(occasions.find((event) => event.date.startsWith(prefix))?.date ?? '')
  }

  return (
    <div className="calendar-page">
      <div className="calendar-stage" style={{ width: 1672 * scale, height: canvasHeight * scale }}>
        <div className="calendar-canvas" ref={canvasRef} style={{ transform: `scale(${scale})` }}>
          <AppHeader user={user} active="calendar" onNavigate={onNavigate} onLogout={onLogout} />
          <main className="calendar-content">
            <div className="calendar-heading">
              <div><p>GÌN GIỮ NGÀY ĐOÀN VIÊN</p><h1>Lịch giỗ gia đình</h1></div>
              <button type="button">+ Thêm ngày giỗ</button>
            </div>

            <section className="calendar-layout">
              <div className="calendar-bloc">
                <img src={calendarScrollImage} alt="" />
                <div className="calendar-sheet">
                  <div className="calendar-month-switcher">
                    <button type="button" onClick={() => moveMonth(-1)} aria-label="Tháng trước">‹</button>
                    <div><strong>{monthNames[month]}</strong><span>{year}</span></div>
                    <button type="button" onClick={() => moveMonth(1)} aria-label="Tháng sau">›</button>
                  </div>
                  <div className="calendar-weekdays">{weekDays.map((day) => <span key={day}>{day}</span>)}</div>
                  <div className="calendar-grid">
                    {days.map((day) => {
                      const event = eventsByDate.get(day.key)
                      return (
                        <button
                          className={`${day.inMonth ? '' : 'is-outside'} ${event ? 'has-event' : ''} ${selectedDate === day.key ? 'is-selected' : ''}`}
                          type="button"
                          key={day.key}
                          onClick={() => setSelectedDate(day.key)}
                          aria-label={`${day.date.getDate()}/${day.date.getMonth() + 1}/${day.date.getFullYear()}${event ? `, ${event.title}` : ''}`}
                        >
                          <span>{day.date.getDate()}</span>
                          {event && <i />}
                        </button>
                      )
                    })}
                  </div>
                  <p className="calendar-lunar-note">Ngày có dấu son là ngày giỗ trong gia đình</p>
                </div>
              </div>

              <aside className="calendar-events" aria-label="Ngày giỗ trong tháng">
                <p className="calendar-events__eyebrow">THÁNG {month + 1} · {year}</p>
                <h2>Ngày giỗ sắp tới</h2>
                <div className="calendar-event-list">
                  {monthEvents.length ? monthEvents.map((event) => {
                    const date = new Date(`${event.date}T00:00:00`)
                    return (
                      <button className={selectedDate === event.date ? 'is-active' : ''} type="button" key={event.date} onClick={() => setSelectedDate(event.date)}>
                        <span className="calendar-event-date"><strong>{date.getDate()}</strong><small>THÁNG {date.getMonth() + 1}</small></span>
                        <span className="calendar-event-copy"><strong>{event.title}</strong><small>{event.lunar}</small></span>
                      </button>
                    )
                  }) : <p className="calendar-events__empty">Tháng này chưa có ngày giỗ.</p>}
                </div>
                {selectedEvent && (
                  <div className="calendar-event-detail">
                    <span>NGÀY ĐƯỢC CHỌN</span>
                    <h3>{selectedEvent.title}</h3>
                    <p>{selectedEvent.lunar}</p>
                    <p>Địa điểm: {selectedEvent.place}</p>
                    <button type="button">Xem kế hoạch <img src={arrowRightIcon} alt="" /></button>
                  </div>
                )}
              </aside>
            </section>
          </main>
          <AnniversaryTable family={family} />
        </div>
      </div>
    </div>
  )
}

const MIN_YEAR = 1950
const MAX_YEAR = 2100

function AnniversaryTable({ family }: { family: FamilyMemberRecord[] }) {
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const [month, setMonth] = useState<'all' | number>('all')
  const [generation, setGeneration] = useState<'all' | number>('all')

  const all = useMemo(() => buildAnniversaries(family, year), [family, year])
  const generations = useMemo(
    () => [...new Set(family.filter((m) => !m.is_hidden && m.death_year !== null).map((m) => m.generation))].sort((a, b) => a - b),
    [family],
  )
  const rows = all.filter((a) =>
    (month === 'all' || a.solar.getMonth() + 1 === month) && (generation === 'all' || a.generation === generation))
  const setYearSafe = (y: number) => { if (y >= MIN_YEAR && y <= MAX_YEAR) setYear(y) }

  return (
    <section className="annual" aria-label="Lịch giỗ cả năm">
      <div className="annual__head">
        <div><p>TRA CỨU</p><h2>Lịch giỗ cả năm {year}</h2></div>
        <div className="annual__filters">
          <div className="annual__year">
            <button type="button" aria-label="Năm trước" onClick={() => setYearSafe(year - 1)}>‹</button>
            <input type="number" value={year} min={MIN_YEAR} max={MAX_YEAR} aria-label="Năm"
              onChange={(e) => setYearSafe(Number(e.target.value))} />
            <button type="button" aria-label="Năm sau" onClick={() => setYearSafe(year + 1)}>›</button>
            {year !== thisYear && <button type="button" className="annual__today" onClick={() => setYear(thisYear)}>Năm nay</button>}
          </div>
          <label>Tháng (dương)
            <select value={month} onChange={(e) => setMonth(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
              <option value="all">Tất cả</option>
              {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>)}
            </select>
          </label>
          <label>Đời thứ
            <select value={generation} onChange={(e) => setGeneration(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
              <option value="all">Tất cả</option>
              {generations.map((g) => <option key={g} value={g}>Đời {g}</option>)}
            </select>
          </label>
        </div>
      </div>

      <div className="annual__scroll">
        <table>
          <thead>
            <tr>
              <th>Ngày dương</th><th>Ngày âm</th><th>Người được giỗ</th><th>Đời</th>
              <th>Giỗ lần thứ</th><th>Tiên thường</th><th>Chính giỗ</th>{year === thisYear && <th>Còn lại</th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={8} className="annual__empty">Không có ngày giỗ phù hợp bộ lọc.</td></tr>
            ) : rows.map((a) => (
              <tr key={a.key} className={year === thisYear && a.daysLeft < 0 ? 'is-past' : ''}>
                <td>{formatFull(a.solar)}</td>
                <td>{a.lunarLabel.replace(' âm lịch', '')}</td>
                <td><strong>{a.honorific ? `${a.honorific} ` : ''}{a.name}</strong></td>
                <td>{a.generation}</td>
                <td>{a.yearsSinceDeath}</td>
                <td>{a.tienThuongTime} · {formatShort(a.tienThuong)}</td>
                <td>{a.chinhGioTime} · {formatShort(a.solar)}</td>
                {year === thisYear && <td>{a.daysLeft < 0 ? 'Đã qua' : countdownLabel(a.daysLeft)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="annual__note">Ngày dương được tính từ ngày giỗ âm lịch của từng người. Giỗ ngày 30 gặp tháng thiếu sẽ lấy ngày 29.</p>
    </section>
  )
}