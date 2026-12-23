import { useEffect, useMemo, useState } from 'react'
import AppHeader from '../../components/AppHeader'
import { calendarApi, preparationsApi, triggerBlobDownload } from '../../lib/api'
import type { AuthUser } from '../../lib/api'
import { countdownLabel, formatFullDate, formatShortDate, getUpcomingOccasions } from '../../data/calendar'
import { canToggleMemorialTask, formatTaskAssignee, selectMyHomeTasks } from '../../data/preparation'
import backgroundImage from '../../assets/images/home/background.png'
import arrowRightIcon from '../../assets/images/home/icons/arrow-right.svg'
import sunIcon from '../../assets/images/home/icons/sun.svg'
import type { MemorialEvent, MemorialTask, Navigate, UpdateOccasion } from '../../types/app'

interface HomePageProps {
  calendarState: 'loading' | 'error' | 'ready'
  onPlan: (id: string) => void
  user: AuthUser
  occasions: MemorialEvent[]
  onUpdateOccasion: UpdateOccasion
  onNavigate: Navigate
  onLogout: () => void
}

export default function HomePage({ user, calendarState, onPlan, occasions, onUpdateOccasion, onNavigate, onLogout }: HomePageProps) {
  const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null)
  const [taskError, setTaskError] = useState('')

  useEffect(() => {
    document.documentElement.classList.add('home-is-open')
    window.scrollTo(0, 0)
    return () => {
      document.documentElement.classList.remove('home-is-open')
    }
  }, [])

  const today = new Date(); today.setHours(0, 0, 0, 0)
  const upcoming = occasions.find((occasion) => new Date(`${occasion.date}T00:00:00`) >= today)
  const upcomingDate = new Date(`${upcoming?.date ?? '2000-01-01'}T00:00:00`)
  const weekday = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][upcomingDate.getDay()]
  const currentWeekday = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][today.getDay()]
  const visibleTasks = selectMyHomeTasks(upcoming?.tasks ?? [], user, 3)
  const familyLabel = user.family_name?.trim() || 'Gia đình'

  const toggleTask = async (task: MemorialTask) => {
    if (!upcoming || !canToggleMemorialTask(task, user)) return
    const taskId = String(task.id)
    if (togglingTaskId === taskId) return
    const occasionKey = upcoming.id ?? upcoming.date
    setTaskError('')
    setTogglingTaskId(taskId)
    try {
      const updated = await preparationsApi.updateTaskStatus(taskId, !task.done)
      onUpdateOccasion(occasionKey, (occasion) => ({
        ...occasion,
        tasks: occasion.tasks.map((item) => String(item.id) === taskId ? updated : item),
      }))
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Chưa cập nhật được trạng thái công việc.')
    } finally {
      setTogglingTaskId((current) => current === taskId ? null : current)
    }
  }

  return (
    <div className="home-page">
      <div className="home-stage">
        <div className="home-canvas">
          <AppHeader user={user} active="home" occasions={occasions} onNavigate={onNavigate} onLogout={onLogout} />

          <main className="home-content" style={{ backgroundImage: `url(${backgroundImage})` }}>
            <section className="home-welcome" aria-labelledby="home-greeting">
              <button className="home-family" type="button" onClick={() => onNavigate('family')}>
                {user.family_avatar_url ? (
                  <img
                    src={user.family_avatar_url}
                    alt=""
                    className="h-5 w-7 rounded-[4px] object-cover"
                    style={{ width: 26, height: 18 }}
                  />
                ) : (
                  <svg viewBox="0 0 90 60" width="24" height="16" className="rounded-[3px]" aria-hidden="true">
                    <rect width="90" height="60" rx="6" fill="#da251d" />
                    <polygon
                      fill="#ffde00"
                      points="45,12 49.4,25.5 63.6,25.5 52.1,33.9 56.5,47.4 45,39.1 33.5,47.4 37.9,33.9 26.4,25.5 40.6,25.5"
                    />
                  </svg>
                )}
                <span>{familyLabel}</span>
              </button>
              <h1 id="home-greeting">Chào {user.full_name?.trim() || user.email}</h1>
              <div className="home-memorial">
                <p className="home-memorial__eyebrow">NGÀY GIỖ SẮP TỚI</p>
                <h2>{upcoming?.title ?? (calendarState === 'loading' ? 'Đang tải lịch giỗ…' : calendarState === 'error' ? 'Chưa tải được lịch giỗ' : 'Chưa có ngày giỗ sắp tới')}</h2>
                <p>{upcoming && <>{weekday}, {upcomingDate.getDate()}/{upcomingDate.getMonth() + 1} · {upcoming.lunar}</>}</p>
                <p>{upcoming?.place}</p>
                <button disabled={!upcoming} className="home-plan" type="button" onClick={() => upcoming && onPlan(upcoming.id ?? upcoming.date)}>Xem kế hoạch <img src={arrowRightIcon} alt="" /></button>
              </div>
            </section>

            <section className="home-tasks" aria-labelledby="home-tasks-title">
              <div className="home-date"><img src={sunIcon} alt="" /><span>{currentWeekday}, {today.getDate()}/{today.getMonth() + 1}</span></div>
              <div className="home-task-card">
                <h2 id="home-tasks-title">Việc của tôi</h2>
                <div className="home-task-list">
                  {visibleTasks.length === 0 && (
                    <p className="home-task-empty">Không còn công việc nào chưa hoàn thành.</p>
                  )}
                  {visibleTasks.map((task) => {
                    const allowed = canToggleMemorialTask(task, user)
                    const busy = togglingTaskId === String(task.id)
                    const assigneeLabel = formatTaskAssignee(task, [], user.id)
                    const meta = [task.due ? `Hạn ${task.due}` : '', assigneeLabel].filter(Boolean).join(' · ')
                    return (
                      <button
                        className="home-task"
                        type="button"
                        role="checkbox"
                        aria-checked={false}
                        disabled={!allowed || busy}
                        title={!allowed ? `Công việc này được giao cho ${assigneeLabel}` : undefined}
                        key={task.id}
                        onClick={() => void toggleTask(task)}
                      >
                        <span className="home-task__box" aria-hidden="true" />
                        <span className="home-task__copy"><strong>{task.title}</strong><small>{meta}</small></span>
                      </button>
                    )
                  })}
                </div>
                {taskError && <p className="home-task-error" role="alert">{taskError}</p>}
                <button className="home-task-more" type="button" onClick={() => onNavigate('preparation')}>Xem tất cả công việc <img src={arrowRightIcon} alt="" /></button>
              </div>
            </section>
          </main>

          <div className="home-upcoming">
            <UpcomingMemorials occasions={occasions} onPlan={onPlan} />
          </div>
        </div>
      </div>
    </div>
  )
}

function UpcomingMemorials({ occasions, onPlan }: { occasions: MemorialEvent[]; onPlan: (id: string) => void }) {
  const [range, setRange] = useState<30 | 60>(60)
  const [icsBusyId, setIcsBusyId] = useState<string | null>(null)
  const [icsError, setIcsError] = useState('')
  const items = useMemo(() => getUpcomingOccasions(occasions, range), [occasions, range])

  const handleDownloadOccasion = async (occasionYear: number, occasionId: string) => {
    if (icsBusyId) return
    setIcsBusyId(occasionId)
    setIcsError('')
    try {
      const { blob, filename } = await calendarApi.downloadIcs(occasionYear, occasionId)
      triggerBlobDownload(blob, filename ?? `huong-hoa-${occasionYear}.ics`)
    } catch (cause) {
      setIcsError(cause instanceof Error ? cause.message : 'Chưa tải được lịch .ics.')
    } finally {
      setIcsBusyId(null)
    }
  }

  return (
    <section className="upcoming" aria-label="Ngày giỗ sắp tới">
      <div className="upcoming__head">
        <div>
          <p>SẮP TỚI</p>
          <h2>Ngày giỗ trong {range} ngày tới</h2>
        </div>
        <div className="upcoming__range" role="group" aria-label="Khoảng thời gian">
          {([30, 60] as const).map((days) => (
            <button key={days} type="button" className={range === days ? 'is-active' : ''} onClick={() => setRange(days)}>
              {days} ngày
            </button>
          ))}
        </div>
      </div>

      {icsError && <p className="home-task-error" role="alert">{icsError}</p>}

      {items.length === 0 ? (
        <p className="upcoming__empty">Không có ngày giỗ nào trong {range} ngày tới.</p>
      ) : (
        <ul className="upcoming__list">
          {items.map((item) => (
            <li key={item.id} className={item.daysLeft <= 7 ? 'is-soon' : ''}>
              <span className="upcoming__count">
                <strong>{item.daysLeft}</strong>
                <small>{countdownLabel(item.daysLeft)}</small>
              </span>
              <span className="upcoming__who">
                <strong>{item.title}</strong>
                <small>
                  {item.lunarLabel} · {formatFullDate(item.solar)}
                  {item.kind ? ` · ${item.kind}` : ''}
                </small>
              </span>
              <span className="upcoming__time">
                <small>Tiên thường</small>
                <strong>{item.eveTime}</strong>
                <em>{formatShortDate(item.eveSolar)}</em>
              </span>
              <span className="upcoming__time">
                <small>Chính giỗ</small>
                <strong>{item.chinhGioTime}</strong>
                <em>{formatShortDate(item.solar)}</em>
              </span>
              <div className="upcoming__actions">
                <button
                  type="button"
                  className="upcoming__action upcoming__action--ics"
                  disabled={icsBusyId !== null}
                  onClick={() => void handleDownloadOccasion(item.solar.getFullYear(), item.id)}
                >
                  {icsBusyId === item.id ? 'Đang tải…' : '↓ .ics'}
                </button>
                <button type="button" className="upcoming__action" onClick={() => onPlan(item.id)}>
                  Kế hoạch
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
