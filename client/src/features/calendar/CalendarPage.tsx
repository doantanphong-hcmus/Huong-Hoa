import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import AppHeader from '../../components/AppHeader'
import { calendarApi, triggerBlobDownload } from '../../lib/api'
import type { AuthUser } from '../../lib/api'
import { getCalendarDays } from '../../data/calendar'
import type { FamilyMemberRecord } from '../../data/familyStore'
import calendarScrollImage from '../../assets/images/calendar/calendar-scroll.webp'
import arrowRightIcon from '../../assets/images/home/icons/arrow-right.svg'
import type { MemorialEvent, Navigate } from '../../types/app'
import MemorialPrintPreview from './MemorialPrintPreview'

const monthNames = ['THÁNG MỘT', 'THÁNG HAI', 'THÁNG BA', 'THÁNG TƯ', 'THÁNG NĂM', 'THÁNG SÁU', 'THÁNG BẢY', 'THÁNG TÁM', 'THÁNG CHÍN', 'THÁNG MƯỜI', 'THÁNG MƯỜI MỘT', 'THÁNG MƯỜI HAI']
const weekDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const MIN_YEAR = 1801
const MAX_YEAR = 2198
const AVAILABLE_YEARS = Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, index) => MIN_YEAR + index)

interface CalendarPageProps {
  status?: ReactNode
  onPlan: (id: string) => void
  user: AuthUser
  family?: FamilyMemberRecord[]
  occasions: MemorialEvent[]
  onYearChange: (year: number) => void
  onNavigate: Navigate
  onLogout: () => void
}

export default function CalendarPage({ user, status, onPlan, occasions, onYearChange, onNavigate, onLogout }: CalendarPageProps) {
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selectedDate, setSelectedDate] = useState('')
  const [yearMenuOpen, setYearMenuOpen] = useState(false)
  const [yearMenuPinned, setYearMenuPinned] = useState(false)
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false)
  const [icsBusyKey, setIcsBusyKey] = useState<string | null>(null)
  const [icsError, setIcsError] = useState('')
  const yearPickerRef = useRef<HTMLDivElement>(null)
  const yearListRef = useRef<HTMLDivElement>(null)
  const yearTriggerRef = useRef<HTMLButtonElement>(null)
  const yearCloseTimer = useRef(0)

  const canHoverDevice = () => window.matchMedia('(hover: hover)').matches

  const closeYearMenu = useCallback(() => {
    window.clearTimeout(yearCloseTimer.current)
    setYearMenuOpen(false)
    setYearMenuPinned(false)
  }, [])

  useEffect(() => () => window.clearTimeout(yearCloseTimer.current), [])

  useEffect(() => {
    document.documentElement.classList.add('home-is-open')
    window.scrollTo(0, 0)
    return () => {
      document.documentElement.classList.remove('home-is-open')
    }
  }, [])

  useEffect(() => {
    if (!yearMenuOpen) return undefined
    const handleOutsideClick = (event: MouseEvent) => {
      if (yearPickerRef.current && !yearPickerRef.current.contains(event.target as Node)) {
        closeYearMenu()
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const focusInside = yearPickerRef.current?.contains(document.activeElement)
        closeYearMenu()
        if (focusInside) yearTriggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [yearMenuOpen, closeYearMenu])

  const year = visibleMonth.getFullYear()
  const month = visibleMonth.getMonth()

  useEffect(() => {
    if (!yearMenuOpen || !yearListRef.current) return
    const container = yearListRef.current
    const activeBtn = container.querySelector<HTMLElement>(`[data-year="${year}"]`)
    if (activeBtn) {
      container.scrollTop = activeBtn.offsetTop - container.clientHeight / 2 + activeBtn.offsetHeight / 2
    }
  }, [yearMenuOpen, year])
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

  const selectYear = (nextYear: number) => {
    if (nextYear < MIN_YEAR || nextYear > MAX_YEAR) return
    if (nextYear !== year) {
      setVisibleMonth(new Date(nextYear, month, 1))
      setSelectedDate('')
      onYearChange(nextYear)
    }
    closeYearMenu()
  }

  const handleYearEnter = (pointerType: string) => {
    if (pointerType === 'touch' || !canHoverDevice()) return
    window.clearTimeout(yearCloseTimer.current)
    setYearMenuOpen(true)
  }

  const handleYearLeave = (pointerType: string) => {
    if (pointerType === 'touch' || !canHoverDevice() || yearMenuPinned) return
    window.clearTimeout(yearCloseTimer.current)
    yearCloseTimer.current = window.setTimeout(() => {
      setYearMenuOpen(false)
    }, 150)
  }

  const handleYearTriggerClick = () => {
    window.clearTimeout(yearCloseTimer.current)
    if (yearMenuOpen && !yearMenuPinned) {
      setYearMenuPinned(true)
      return
    }
    const next = !yearMenuOpen
    setYearMenuOpen(next)
    setYearMenuPinned(next)
  }

  const moveMonth = (amount: number) => {
    const next = new Date(year, month + amount, 1)
    if (next.getFullYear() < MIN_YEAR || next.getFullYear() > MAX_YEAR) return
    setVisibleMonth(next)
    onYearChange(next.getFullYear())
    const prefix = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
    setSelectedDate(occasions.find((event) => event.date.startsWith(prefix))?.date ?? '')
  }

  const handleDownloadIcs = async (targetYear: number, occasionKey?: string) => {
    const busyId = occasionKey ?? `year:${targetYear}`
    if (icsBusyKey) return
    setIcsBusyKey(busyId)
    setIcsError('')
    try {
      const { blob, filename } = await calendarApi.downloadIcs(targetYear, occasionKey)
      triggerBlobDownload(blob, filename ?? `huong-hoa-lich-gio-${targetYear}.ics`)
    } catch (cause) {
      setIcsError(cause instanceof Error ? cause.message : 'Chưa tải được tệp lịch .ics.')
    } finally {
      setIcsBusyKey(null)
    }
  }

  return (
    <div className="calendar-page">
      <div className="calendar-stage">
        <div className="calendar-canvas">
          <AppHeader user={user} active="calendar" occasions={occasions} onNavigate={onNavigate} onLogout={onLogout} />
          <main className="calendar-content">
            <div className="calendar-heading">
              <div><p>GÌN GIỮ NGÀY ĐOÀN VIÊN</p><h1>Lịch giỗ gia đình</h1></div>
              <div className="calendar-heading__actions">
                <button
                  type="button"
                  className="is-secondary"
                  disabled={icsBusyKey !== null}
                  onClick={() => void handleDownloadIcs(year)}
                >
                  {icsBusyKey === `year:${year}` ? 'Đang tạo .ics…' : `↓ Tải lịch (.ics) ${year}`}
                </button>
                <button type="button" className="is-secondary" onClick={() => setPrintPreviewOpen(true)}>▣&nbsp; Xem trước &amp; In lịch A4</button>
                <button type="button" onClick={() => onNavigate('family')}>Cấu hình ngày giỗ</button>
              </div>
            </div>

            {icsError && <div className="calendar-status" role="alert">{icsError}</div>}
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
                        <div
                          ref={yearPickerRef}
                          className="calendar-year-picker"
                          onPointerEnter={(event) => handleYearEnter(event.pointerType)}
                          onPointerLeave={(event) => handleYearLeave(event.pointerType)}
                          onBlur={(event) => {
                            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                              closeYearMenu()
                            }
                          }}
                        >
                          <button
                            ref={yearTriggerRef}
                            type="button"
                            className={`calendar-year-trigger${yearMenuOpen ? ' is-open' : ''}`}
                            aria-label={`Chọn năm dương lịch (đang xem năm ${year})`}
                            aria-expanded={yearMenuOpen}
                            aria-haspopup="listbox"
                            onClick={handleYearTriggerClick}
                          >
                            <span className="calendar-year-label">Năm</span>
                            <span className="calendar-year-value">{year}</span>
                            <svg
                              className="calendar-year-chevron"
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="m6 9 6 6 6-6" />
                            </svg>
                          </button>
                          <div
                            className={`calendar-year-dropdown${yearMenuOpen ? ' is-open' : ''}`}
                            aria-hidden={!yearMenuOpen}
                            inert={!yearMenuOpen}
                          >
                            <div
                              ref={yearListRef}
                              className="calendar-year-grid"
                              role="listbox"
                              aria-label="Danh sách năm"
                            >
                              {AVAILABLE_YEARS.map((itemYear) => (
                                <button
                                  key={itemYear}
                                  type="button"
                                  role="option"
                                  aria-selected={itemYear === year}
                                  data-year={itemYear}
                                  className={itemYear === year ? 'is-selected' : ''}
                                  onClick={() => selectYear(itemYear)}
                                >
                                  {itemYear}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date()
                            const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
                            setVisibleMonth(new Date(now.getFullYear(), now.getMonth(), 1))
                            setSelectedDate(todayKey)
                            onYearChange(now.getFullYear())
                            closeYearMenu()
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
                    <div className="calendar-event-detail__actions">
                      <button type="button" onClick={() => onPlan(selectedEvent.id.replace(/:eve$/, ''))}>Xem kế hoạch <img src={arrowRightIcon} alt="" /></button>
                      <button
                        type="button"
                        className="is-secondary"
                        disabled={icsBusyKey !== null}
                        onClick={() => void handleDownloadIcs(year, selectedEvent.id.replace(/:eve$/, ''))}
                      >
                        {icsBusyKey === selectedEvent.id.replace(/:eve$/, '') ? 'Đang tải…' : '↓ Tải .ics'}
                      </button>
                    </div>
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
            setSelectedDate('')
            onYearChange(nextYear)
          }}
          onClose={() => setPrintPreviewOpen(false)}
        />
      )}
    </div>
  )
}

