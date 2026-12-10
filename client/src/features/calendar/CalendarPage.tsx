import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import AppHeader from '../../components/AppHeader'
import type { AuthUser } from '../../lib/api'
import { getCalendarDays } from '../../data/calendar'
import calendarScrollImage from '../../assets/images/calendar/calendar-scroll.webp'
import arrowRightIcon from '../../assets/images/home/icons/arrow-right.svg'
import type { MemorialEvent, Navigate } from '../../types/app'
import MemorialPrintPreview from './MemorialPrintPreview'

const monthNames = ['THÁNG MỘT', 'THÁNG HAI', 'THÁNG BA', 'THÁNG TƯ', 'THÁNG NĂM', 'THÁNG SÁU', 'THÁNG BẢY', 'THÁNG TÁM', 'THÁNG CHÍN', 'THÁNG MƯỜI', 'THÁNG MƯỜI MỘT', 'THÁNG MƯỜI HAI']
const weekDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

interface CalendarPageProps {
  status?: ReactNode
  onPlan: (id: string) => void
  user: AuthUser
  occasions: MemorialEvent[]
  onYearChange: (year: number) => void
  onNavigate: Navigate
  onLogout: () => void
}

export default function CalendarPage({ user, status, onPlan, occasions, onYearChange, onNavigate, onLogout }: CalendarPageProps) {
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selectedDate, setSelectedDate] = useState('')
  const [yearDraft, setYearDraft] = useState(() => String(new Date().getFullYear()))
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false)

  useEffect(() => {
    document.documentElement.classList.add('home-is-open')
    window.scrollTo(0, 0)
    return () => {
      document.documentElement.classList.remove('home-is-open')
    }
  }, [])

  const year = visibleMonth.getFullYear()
  const month = visibleMonth.getMonth()
  const days = getCalendarDays(year, month)
  const displayEvents = occasions.flatMap((event) => [
    { ...event, id: event.id ?? event.date, ceremony: 'Chính giỗ', ceremonyTime: event.time },
    ...(event.eve_date ? [{ ...event, id: (event.id ?? event.date) + ':eve', date: event.eve_date, lunar: event.eve_lunar ?? event.lunar, ceremony: 'Tiên thường', ceremonyTime: event.eve_time }] : []),
  ]).sort((a, b) => a.date.localeCompare(b.date))
  const eventsByDate = new Map<string, typeof displayEvents>()
  for (const event of displayEvents) eventsByDate.set(event.date, [...(eventsByDate.get(event.date) ?? []), event])
  const monthEvents = displayEvents.filter((event) => {
    const date = new Date(`${event.date}T00:00:00`)
    return date.getFullYear() === year && date.getMonth() === month
  })
  const selectedEvents = monthEvents.filter((event) => event.date === selectedDate)
  const details = selectedDate ? selectedEvents : monthEvents.slice(0, 1)

  const commitYear = () => {
    const next = Number(yearDraft)
    if (!/^\d{4}$/.test(yearDraft) || next < 1801 || next > 2198) { setYearDraft(String(year)); return }
    if (next !== year) { setVisibleMonth(new Date(next, month, 1)); setSelectedDate(''); onYearChange(next) }
  }

  const stepYear = (amount: number) => {
    const next = year + amount
    if (next < 1801 || next > 2198) return
    setVisibleMonth(new Date(next, month, 1))
    setYearDraft(String(next))
    setSelectedDate('')
    onYearChange(next)
  }

  const moveMonth = (amount: number) => {
    const next = new Date(year, month + amount, 1)
    if (next.getFullYear() < 1801 || next.getFullYear() > 2198) return
    setVisibleMonth(next)
    setYearDraft(String(next.getFullYear()))
    onYearChange(next.getFullYear())
    const prefix = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
    setSelectedDate(occasions.find((event) => event.date.startsWith(prefix))?.date ?? '')
  }

  return (
    <div className="calendar-page">
      <div className="calendar-stage">
        <div className="calendar-canvas">
          <AppHeader user={user} active="calendar" onNavigate={onNavigate} onLogout={onLogout} />
          <main className="calendar-content">
            <div className="calendar-heading">
              <div><p>GÌN GIỮ NGÀY ĐOÀN VIÊN</p><h1>Lịch giỗ gia đình</h1></div>
              <div className="calendar-heading__actions">
                <button type="button" className="is-secondary" onClick={() => setPrintPreviewOpen(true)}>▣&nbsp; Xem trước &amp; In lịch A4</button>
                <button type="button" onClick={() => onNavigate('family')}>Cấu hình ngày giỗ</button>
              </div>
            </div>

            {status && <div className="calendar-status">{status}</div>}

            <section className="calendar-layout">
              <div className="calendar-bloc">
                <img src={calendarScrollImage} alt="" />
                <div className="calendar-sheet">
                  <div className="calendar-month-switcher">
                    <button type="button" onClick={() => moveMonth(-1)} aria-label="Tháng trước">‹</button>
                    <div>
                      <strong>{monthNames[month]}</strong>
                      <div className="calendar-year-row">
                        <div className="calendar-year-control">
                          <button
                            type="button"
                            className="calendar-year-step"
                            onClick={() => stepYear(-1)}
                            disabled={year <= 1801}
                            aria-label="Năm trước"
                          >
                            ‹
                          </button>
                          <label className="calendar-year-field">
                            <span className="calendar-year-label">Năm</span>
                            <input
                              aria-label="Năm dương lịch đang xem"
                              type="text"
                              inputMode="numeric"
                              pattern="\d{4}"
                              maxLength={4}
                              value={yearDraft}
                              onChange={(event) => {
                                setYearDraft(event.target.value.replace(/\D/g, '').slice(0, 4))
                              }}
                              onBlur={commitYear}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  event.preventDefault()
                                  commitYear()
                                  event.currentTarget.blur()
                                } else if (event.key === 'ArrowUp') {
                                  event.preventDefault()
                                  stepYear(1)
                                } else if (event.key === 'ArrowDown') {
                                  event.preventDefault()
                                  stepYear(-1)
                                }
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            className="calendar-year-step"
                            onClick={() => stepYear(1)}
                            disabled={year >= 2198}
                            aria-label="Năm sau"
                          >
                            ›
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date()
                            const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
                            setVisibleMonth(new Date(now.getFullYear(), now.getMonth(), 1))
                            setYearDraft(String(now.getFullYear()))
                            setSelectedDate(todayKey)
                            onYearChange(now.getFullYear())
                          }}
                          className="calendar-today-btn"
                        >
                          Hôm nay
                        </button>
                      </div>
                    </div>
                    <button type="button" onClick={() => moveMonth(1)} aria-label="Tháng sau">›</button>
                  </div>
                  <div className="calendar-weekdays">{weekDays.map((day) => <span key={day}>{day}</span>)}</div>
                  <div className="calendar-grid">
                    {days.map((day) => {
                      const events = eventsByDate.get(day.key) ?? []
                      return (
                        <button
                          className={`${day.inMonth ? '' : 'is-outside'} ${events.length ? 'has-event' : ''} ${selectedDate === day.key ? 'is-selected' : ''}`}
                          type="button"
                          key={day.key}
                          onClick={() => setSelectedDate(day.key)}
                          aria-label={`${day.date.getDate()}/${day.date.getMonth() + 1}/${day.date.getFullYear()}${events.map((event) => `, ${event.ceremony}: ${event.title}`).join('')}`}
                        >
                          <span>{day.date.getDate()}</span>
                          {events.length > 0 && <i />}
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
                      <button className={selectedDate === event.date ? 'is-active' : ''} type="button" key={event.id} onClick={() => setSelectedDate(event.date)}>
                        <span className="calendar-event-date"><strong>{date.getDate()}</strong><small>THÁNG {date.getMonth() + 1}</small></span>
                        <span className="calendar-event-copy"><strong>{event.title}</strong><small>{event.ceremony} · {event.ceremonyTime} · {event.lunar}</small></span>
                      </button>
                    )
                  }) : <p className="calendar-events__empty">Tháng này chưa có ngày giỗ.</p>}
                </div>
                {details.map((selectedEvent) => (
                  <div className="calendar-event-detail" key={selectedEvent.id}>
                    <span>NGÀY ĐƯỢC CHỌN</span>
                    <h3>{selectedEvent.title}</h3>
                    <p>{selectedEvent.lunar}</p>
                    <p>{selectedEvent.ceremony} · {selectedEvent.ceremonyTime} (giờ Việt Nam)</p>
                    <p>{selectedEvent.kind}</p>
                    {selectedEvent.note && <p role="note">{selectedEvent.note}</p>}
                    <p>Địa điểm: {selectedEvent.place}</p>
                    <button type="button" onClick={() => onPlan(selectedEvent.id.replace(/:eve$/, ''))}>Xem kế hoạch <img src={arrowRightIcon} alt="" /></button>
                  </div>
                ))}
              </aside>
            </section>
          </main>
        </div>
      </div>
      {printPreviewOpen && (
        <MemorialPrintPreview
          year={year}
          occasions={occasions}
          onYearChange={(nextYear) => {
            setVisibleMonth(new Date(nextYear, month, 1))
            setYearDraft(String(nextYear))
            setSelectedDate('')
            onYearChange(nextYear)
          }}
          onClose={() => setPrintPreviewOpen(false)}
        />
      )}
    </div>
  )
}

