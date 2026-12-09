import { useEffect, useState, useMemo, useRef  } from 'react'
import AppHeader from '../../components/AppHeader'
import type { AuthUser } from '../../lib/api'
import backgroundImage from '../../assets/images/home/background.png'
import arrowRightIcon from '../../assets/images/home/icons/arrow-right.svg'
import chevronDownIcon from '../../assets/images/home/icons/chevron-down.svg'
import sunIcon from '../../assets/images/home/icons/sun.svg'
import type { MemorialEvent, MemorialTask, Navigate, UpdateOccasion } from '../../types/app'
import type { FamilyMemberRecord } from '../../data/familyStore'
import { countdownLabel, formatFull, formatShort, getUpcoming } from '../../data/calendar'

interface HomePageProps {
  user: AuthUser
  family: FamilyMemberRecord[]
  occasions: MemorialEvent[]
  onUpdateOccasion: UpdateOccasion
  onNavigate: Navigate
  onLogout: () => void
}

export default function HomePage({ user, family, occasions, onUpdateOccasion, onNavigate, onLogout }: HomePageProps) {
  const [scale, setScale] = useState(() => window.innerWidth / 1672)
  const canvasRef = useRef<HTMLDivElement>(null)
  const [canvasHeight, setCanvasHeight] = useState(1044)

  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const observer = new ResizeObserver(() => setCanvasHeight(Math.max(1044, el.offsetHeight)))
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

  const today = new Date()
  const upcoming = occasions.find((occasion) => new Date(`${occasion.date}T00:00:00`) >= today) ?? occasions.at(-1)!
  const upcomingDate = new Date(`${upcoming.date}T00:00:00`)
  const weekday = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][upcomingDate.getDay()]
  const currentWeekday = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][today.getDay()]
  const visibleTasks = upcoming.tasks.filter((task) => !task.done).slice(0, 3)

  const toggleTask = (taskId: MemorialTask['id']) => onUpdateOccasion(upcoming.date, (occasion) => ({
    ...occasion,
    tasks: occasion.tasks.map((task) => task.id === taskId ? { ...task, done: !task.done } : task),
  }))

  return (
    <div className="home-page">
      <div className="home-stage" style={{ width: 1672 * scale, height: canvasHeight * scale }}>
        <div className="home-canvas" ref= {canvasRef} style = {{transform : `scale(${scale})`} }>
          <AppHeader user={user} active="home" onNavigate={onNavigate} onLogout={onLogout} />
          <div className="home-upcoming" ><UpcomingMemorials family={family} />
          </div>
          <main className="home-content" style={{ backgroundImage: `url(${backgroundImage})` }}>
            <section className="home-welcome" aria-labelledby="home-greeting">
              <button className="home-family" type="button">Nhà họ Đoàn <img src={chevronDownIcon} alt="" /></button>
              <h1 id="home-greeting">Chào Phong</h1>
              <div className="home-memorial">
                <p className="home-memorial__eyebrow">NGÀY GIỖ SẮP TỚI</p>
                <h2>{upcoming.title}</h2>
                <p>{weekday}, {upcomingDate.getDate()}/{upcomingDate.getMonth() + 1} · {upcoming.lunar}</p>
                <p>{upcoming.place}</p>
                <button className="home-plan" type="button" onClick={() => onNavigate('preparation')}>Xem kế hoạch <img src={arrowRightIcon} alt="" /></button>
              </div>
            </section>

            <section className="home-tasks" aria-labelledby="home-tasks-title">
              <div className="home-date"><img src={sunIcon} alt="" /><span>{currentWeekday}, {today.getDate()}/{today.getMonth() + 1}</span></div>
              <div className="home-task-card">
                <h2 id="home-tasks-title">Việc của tôi</h2>
                <div className="home-task-list">
                  {visibleTasks.map((task) => (
                    <button className="home-task" type="button" key={task.id} onClick={() => toggleTask(task.id)}>
                      <span className="home-task__box" aria-hidden="true" />
                      <span className="home-task__copy"><strong>{task.title}</strong><small>{task.due && `Hạn ${task.due}`}</small></span>
                    </button>
                  ))}
                </div>
                <button className="home-task-more" type="button" onClick={() => onNavigate('preparation')}>Xem tất cả công việc <img src={arrowRightIcon} alt="" /></button>
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  )
}

function UpcomingMemorials({ family }: { family: FamilyMemberRecord[] }) {
  const [range, setRange] = useState<30 | 60>(60)
  const items = useMemo(() => getUpcoming(family, range), [family, range])

  return (
    <section className="upcoming" aria-label="Ngày giỗ sắp tới">
      <div className="upcoming__head">
        <div>
          <p>SẮP TỚI</p>
          <h2>Ngày giỗ trong {range} ngày tới</h2>
        </div>
        <div className="upcoming__range" role="group" aria-label="Khoảng thời gian">
          {([30, 60] as const).map((d) => (
            <button key={d} type="button" className={range === d ? 'is-active' : ''} onClick={() => setRange(d)}>{d} ngày</button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="upcoming__empty">Không có ngày giỗ nào trong {range} ngày tới.</p>
      ) : (
        <ul className="upcoming__list">
          {items.map((a) => (
            <li key={a.key} className={a.daysLeft <= 7 ? 'is-soon' : ''}>
              <span className="upcoming__count"><strong>{a.daysLeft}</strong><small>{countdownLabel(a.daysLeft)}</small></span>
              <span className="upcoming__who">
                <strong>{a.honorific ? `${a.honorific} ` : ''}{a.name}</strong>
                <small>{a.lunarLabel} · {formatFull(a.solar)}</small>
              </span>
              <span className="upcoming__time"><small>Tiên thường</small><strong>{a.tienThuongTime}</strong><em>{formatShort(a.tienThuong)}</em></span>
              <span className="upcoming__time"><small>Chính giỗ</small><strong>{a.chinhGioTime}</strong><em>{formatShort(a.solar)}</em></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

